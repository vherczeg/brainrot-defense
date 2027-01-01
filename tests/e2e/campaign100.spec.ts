import { expect, test, type Page } from '@playwright/test';
import { openAccessiblePlacement } from './helpers';
import { MULTIVERSE_WORLDS } from '../../src/game/domain/multiverseWorlds';
import { getWaveForProfile, waveRewardCoins } from '../../src/game/domain/waves';
import { fieldMissionForWave } from '../../src/game/domain/fieldMissions';

function envelope(profile: Record<string, unknown>) {
  return {
    format: 'brainrot-defense-save',
    appId: 'brainrot-defense',
    schemaVersion: 4,
    exportedAt: new Date().toISOString(),
    profile,
  };
}

function armyProfile(overrides: Record<string, unknown> = {}) {
  return {
    profileId: 'campaign100-e2e',
    name: 'Kampány',
    coins: 999999,
    characters: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((index) => ({
      id: `unit-${index + 1}`,
      typeId: index < 8 ? 'laser-crocodile' : 'lightning-scorpion',
      mergeRank: 10,
      totalXp: 100000,
      col: index % 6,
      row: index < 6 ? 3 : 4,
    })),
    upgrades: { 'army-attack': 12, 'army-hp': 12 },
    settings: { soundEnabled: false, reducedMotion: true, battleSpeed: 2, difficulty: 'normal' },
    tutorialSeen: true,
    nextCharacterId: 13,
    createdAt: 1,
    lastSavedAt: 2,
    ...overrides,
  };
}

async function importProfile(
  page: Page,
  profile: Record<string, unknown>,
  desktopViewport = true,
): Promise<void> {
  if (desktopViewport) await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.getByTestId('menu-continue')).toBeVisible();
  await page.getByTestId('menu-continue').click();
  const dismiss = page.getByTestId('tutorial-dismiss');
  if (await dismiss.isVisible()) await dismiss.click();

  await page.getByTestId('game-menu').click();
  await page.getByTestId('menu-save').click();
  await page.getByTestId('import-save-input').setInputFiles({
    name: 'campaign.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(envelope(profile))),
  });
  await expect(page.getByTestId('import-confirm-modal')).toBeVisible();
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('battle-button')).toBeVisible();
}

for (const useWard of [false, true]) {
  test(`pays the optional first-clear field mission only when its goal is met (ward: ${useWard})`, async ({ page }) => {
    const profileId = 'field-mission-e2e';
    const progress = { currentWave: 5, unlockedWave: 5, completedWaves: [1, 2, 3, 4] };
    const wave = getWaveForProfile(profileId, 5)!;
    const mission = fieldMissionForWave(progress, wave)!;
    const characters = [
      { id: 'hero-1', typeId: 'armored-rhino', col: 2, row: 3, mergeRank: 2, totalXp: 175 },
      { id: 'hero-2', typeId: 'laser-crocodile', col: 2, row: 4, mergeRank: 2, totalXp: 175 },
      { id: 'hero-3', typeId: 'lightning-scorpion', col: 3, row: 4, mergeRank: 2, totalXp: 175 },
      { id: 'hero-4', typeId: 'frost-owl', col: 1, row: 4, mergeRank: 1, totalXp: 100 },
      { id: 'hero-5', typeId: 'armored-rhino', col: 3, row: 3, mergeRank: 1, totalXp: 100 },
    ];
    await importProfile(page, armyProfile({
      profileId,
      ...progress,
      characters,
      upgrades: {},
      settings: { soundEnabled: false, reducedMotion: true, battleSpeed: 1, difficulty: 'normal' },
    }), false);

    const card = page.getByTestId('field-mission');
    await expect(card).toContainText('Pajzs nélkül');
    const toggle = card.getByTestId('field-mission-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('battle-button').click();
    if (useWard) {
      await page.getByTestId('guardian-ward').click();
      await expect(page.getByTestId('guardian-ward')).toHaveText('Pajzs felhasználva');
    }
    await expect(page.getByTestId('result-title')).toContainText('5. hullám teljesítve', { timeout: 15_000 });
    const result = page.getByTestId('field-mission-result');
    await expect(result).toContainText(useWard ? 'A küldetés nem teljesült' : 'Küldetés teljesítve');
    if (!useWard) await expect(result).toContainText(`+${mission.rewardCoins} arany`);
    const balance = String(999999 + waveRewardCoins(wave) + (useWard ? 0 : mission.rewardCoins));
    await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', balance);

    await page.reload();
    await page.getByTestId('menu-continue').click();
    await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', balance);
    await page.getByTestId('open-practice').click();
    await page.getByTestId('practice-wave-5').click();
    await page.getByTestId('practice-start').click();
    await expect(card).toHaveCount(0);
  });
}

test('shows the Jungle finale and enters live combat on both screen sizes', async ({ page }, testInfo) => {
  await importProfile(
    page,
    armyProfile({
      currentWave: 200,
      unlockedWave: 200,
      completedWaves: Array.from({ length: 199 }, (_, index) => index + 1),
    }),
    testInfo.project.name === 'chromium',
  );

  await expect(page.getByRole('heading', { name: /A Méregszív ostroma/, level: 1 })).toBeVisible();
  await expect(page.getByText(/Világfinálé · A Dzsungel Méregszíve/)).toBeVisible();
  await expect(page.getByTestId('challenge-preview')).toContainText('A Méregszív két szárnya');
  await page.getByTestId('battle-button').click();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByText(/csata folyamatban van/i)).toBeVisible();
});

for (const world of MULTIVERSE_WORLDS) {
  test(`plays ${world.nameHu} with the world rules and selected tactic`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const wave = world.start;
    await importProfile(page, armyProfile({
      currentWave: wave, unlockedWave: wave,
      completedWaves: Array.from({ length: wave - 1 }, (_, index) => index + 1),
      settings: { soundEnabled: false, reducedMotion: true, battleSpeed: 3, difficulty: 'normal' },
    }), testInfo.project.name === 'chromium');

    await expect(page.locator(`[data-world="${world.id}"] canvas`)).toBeVisible();
    await expect(page.getByTestId('tactic-balanced')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('tactic-defensive').click();
    await expect(page.getByTestId('tactic-defensive')).toHaveAttribute('aria-pressed', 'true');
    if (wave === 101) {
      // Verify persistence before starting combat. A fast victory can close the live HUD.
      await expect(page.getByTestId('save-status')).toHaveClass(/save-status--saved/);
      await page.reload();
      await page.getByTestId('menu-continue').click();
      await expect(page.getByTestId('tactic-defensive')).toHaveAttribute('aria-pressed', 'true');
    }

    await page.getByTestId('battle-button').click();
    await expect(page.getByTestId('battle-time')).toHaveText(/^Idő (?:[89]|\d{2,}),\d s$/, { timeout: 15_000 });
    expect(errors).toEqual([]);
  });
}

test('announces the same special event and deadline after reload', async ({ page }, testInfo) => {
  const wave = Array.from({ length: 100 }, (_, index) => getWaveForProfile('campaign100-e2e', 101 + index))
    .find((entry) => entry?.multiverse?.event === 'sprint')!;
  await importProfile(page, armyProfile({
    currentWave: wave.id, unlockedWave: wave.id,
    completedWaves: Array.from({ length: wave.id - 1 }, (_, index) => index + 1),
  }), testInfo.project.name === 'chromium');
  const event = page.getByTestId('multiverse-event');
  await expect(event).toContainText('Verseny az idővel');
  await expect(event).toContainText('100 másodpercen belül');
  const preview = await event.textContent();
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await expect(event).toHaveText(preview!);
  await page.getByTestId('battle-button').click();
  await expect(page.getByText(/^Hátravan [0-9]+ s$/)).toBeVisible();
});

test('saves a Jungle trophy and exposes it in the main menu', async ({ page }, testInfo) => {
  await importProfile(page, armyProfile({
    currentWave: 200, unlockedWave: 200,
    completedWaves: Array.from({ length: 199 }, (_, index) => index + 1),
    upgrades: { 'army-attack': 25, 'army-hp': 25 },
    settings: { soundEnabled: false, reducedMotion: true, battleSpeed: 3, difficulty: 'normal' },
  }), testInfo.project.name === 'chromium');
  await page.getByTestId('battle-button').click();
  const result = page.getByTestId('result-overlay');
  await expect(result.getByTestId('world-trophy')).toContainText('A Dzsungel Méregszíve', { timeout: 35_000 });
  await expect(result.locator('[data-victory-tier]')).toHaveAttribute('data-victory-tier', 'finale');
  await expect(result.locator('[data-victory-tier]')).toHaveAttribute('data-celebrating', 'false');
  if (testInfo.project.name === 'mobile-chromium') {
    const banner = result.getByTestId('victory-banner');
    await expect(banner).toHaveCSS('flex-direction', 'column');
    const portraits = (await banner.locator('.victory-banner__portraits').boundingBox())!;
    const names = (await banner.locator('.victory-banner__name').boundingBox())!;
    expect(portraits.y + portraits.height).toBeLessThan(names.y);
  }
  await result.getByTestId('result-menu').click();
  await page.reload();
  await page.getByTestId('menu-trophies').click();
  const room = page.getByTestId('trophy-room');
  await expect(room.locator('[data-earned="true"]')).toContainText('A Dzsungel Méregszíve');
  await expect(room.getByText('200. hullám', { exact: true })).toBeVisible();
  await expect(room.getByRole('heading', { name: /Legyőzött Multiverzum-bossok · [1-9]/ })).toBeVisible();
});

test('explains a real Multiverse defeat and keeps the defeat reward', async ({ page }, testInfo) => {
  await importProfile(page, armyProfile({
    currentWave: 301, unlockedWave: 301,
    completedWaves: Array.from({ length: 300 }, (_, index) => index + 1),
    upgrades: {},
    nextCharacterId: 2,
    characters: [{ id: 'unit-1', typeId: 'laser-crocodile', mergeRank: 1, totalXp: 0, col: 2, row: 3 }],
    settings: { soundEnabled: false, reducedMotion: true, battleSpeed: 3, difficulty: 'normal' },
  }), testInfo.project.name === 'chromium');
  await page.getByTestId('battle-button').click();
  const result = page.getByTestId('result-overlay');
  await expect(result.getByTestId('defeat-analysis')).toContainText('Első elesett védő');
  await expect(result.getByTestId('defeat-analysis')).toContainText('Lézer Krokodil');
  await expect(result.getByTestId('result-defeat-gold')).toBeVisible();
});

test('shows all four difficulty options in the selector', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Desktop UI verification');
  await importProfile(page, armyProfile({ currentWave: 1, unlockedWave: 1, completedWaves: [] }));

  await expect(page.getByTestId('difficulty-easy')).toBeVisible();
  await expect(page.getByTestId('difficulty-normal')).toBeVisible();
  await expect(page.getByTestId('difficulty-hard')).toBeVisible();
  await expect(page.getByTestId('difficulty-extreme')).toBeVisible();

  await page.getByTestId('difficulty-easy').click();
  await expect(page.getByTestId('difficulty-easy')).toHaveAttribute('aria-pressed', 'true');
});

test('offers the army upgrade shop and purchases a level', async ({ page }, testInfo) => {
  await importProfile(
    page,
    armyProfile({
      currentWave: 30,
      unlockedWave: 30,
      completedWaves: Array.from({ length: 29 }, (_, index) => index + 1),
      upgrades: { 'army-attack': 21, 'army-hp': 21 },
      characters: [{ id: 'unit-1', typeId: 'frost-owl', mergeRank: 10, totalXp: 245025, col: 5, row: 3 }],
    }),
    testInfo.project.name === 'chromium',
  );

  const attackUpgrade = page.getByTestId('upgrade-army-attack');
  const hpUpgrade = page.getByTestId('upgrade-army-hp');
  await expect(attackUpgrade).toContainText('Támadás +105% az alapértékhez');
  await expect(hpUpgrade).toContainText('Életerő +105% az alapértékhez');
  await expect(attackUpgrade).toContainText('22. szint · +110% összesen');
  await openAccessiblePlacement(page);
  await page.getByTestId('accessible-unit-unit-1').click();
  const attack = page.getByTestId('inspector-attack');
  const hp = page.getByTestId('inspector-hp');
  await expect(attack).toContainText('3372');
  await expect(attack).toContainText('Alap 1645');
  await expect(attack).toContainText('+1727 a seregfejlesztésből');
  await expect(hp).toContainText(/42\s999/);
  await expect(hp).toContainText(/Alap 20\s975/);
  await expect(hp).toContainText(/\+22\s024 a seregfejlesztésből/);

  await page.getByTestId('upgrade-buy-army-attack').click();
  await expect(attackUpgrade).toContainText('Támadás +110% az alapértékhez');
  await expect(attackUpgrade).toContainText('23. szint · +115% összesen');
  await expect(attack).toContainText('3455');
  await expect(hp).toContainText(/42\s999/);
});

test('shows the chapter and modifier on the wave preview', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Desktop wave preview verification');
  await importProfile(
    page,
    armyProfile({
      currentWave: 35,
      unlockedWave: 35,
      completedWaves: Array.from({ length: 34 }, (_, index) => index + 1),
    }),
  );

  await expect(page.locator('.wave-preview .panel-label')).toContainText('4. fejezet');
  await expect(page.getByTestId('wave-modifier')).toBeVisible();
});

test('previews the new right-flank pressure on Normal wave 12', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Desktop wave preview verification');
  await importProfile(page, armyProfile({
    profileId: 'normal-audit-1',
    currentWave: 12,
    unlockedWave: 12,
    completedWaves: Array.from({ length: 11 }, (_, index) => index + 1),
  }));
  const preview = page.locator('.wave-preview');
  await expect(preview).toContainText('Védd az F oszlopot');
  await expect(preview).toContainText('Méreg Darázs');
  await expect(preview.getByTestId('wave-modifier')).toContainText('Sebes szél');
});

test('announces a surprise boss and saves its reward once when the celebration is skipped', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Desktop surprise boss verification');
  // Profile 'surprise-e2e' deterministically gets a surprise boss on wave 16.
  await importProfile(
    page,
    armyProfile({
      profileId: 'surprise-e2e',
      currentWave: 16,
      unlockedWave: 16,
      completedWaves: Array.from({ length: 15 }, (_, index) => index + 1),
      settings: { soundEnabled: false, reducedMotion: false, battleSpeed: 2, difficulty: 'normal' },
    }),
  );

  await expect(page.locator('.wave-preview .boss-chip')).toContainText('MEGLEPETÉS');
  await expect(page.locator('.wave-preview')).toContainText('Rém Álomlepke');
  await expect(page.getByTestId('boss-armor-bonus')).toHaveCount(0);
  await expect(page.locator('.wave-preview__footer')).toContainText(/1\s?013/);
  await page.getByTestId('battle-button').click();
  const overlay = page.getByTestId('result-overlay');
  await expect(overlay.getByTestId('result-title')).toContainText('16. hullám teljesítve!');
  await expect(overlay.locator('[data-victory-tier]')).toHaveAttribute('data-victory-tier', 'surprise');
  await expect(overlay.getByTestId('victory-banner')).toContainText('Rém Álomlepke');
  await expect(overlay.getByTestId('result-first-boss')).toHaveCount(0);
  await overlay.getByTestId('result-skip-celebration').click();
  await expect(overlay.locator('[data-victory-tier]')).toHaveAttribute('data-celebrating', 'false');
  await expect(overlay.locator('.victory-confetti, .reward-coins')).toHaveCount(0);
  await expect(overlay.getByTestId('result-xp-total').locator('[aria-hidden]')).toHaveText('Összesen +3600 TP');
  await expect(overlay.getByTestId('result-next')).toBeFocused();
  await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', '1001012');
  await overlay.getByTestId('result-next').click();
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', '1001012');
  await expect(page.locator('.game-topbar__title h1')).toContainText('17. hullám');
});

test('marks the first boss win for a profile even with system reduced motion', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Desktop first boss verification');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await importProfile(page, armyProfile({
    currentWave: 10,
    unlockedWave: 10,
    completedWaves: Array.from({ length: 9 }, (_, index) => index + 1),
    settings: { soundEnabled: false, reducedMotion: false, battleSpeed: 2, difficulty: 'normal' },
  }));
  await page.getByTestId('battle-button').click();
  const overlay = page.getByTestId('result-overlay');
  await expect(overlay.getByTestId('result-first-boss')).toContainText('első bossgyőzelmedet');
  await expect(overlay.getByTestId('victory-banner')).toContainText('Mega Brainrot Gorilla');
  await expect(overlay.locator('[data-victory-tier]')).toHaveAttribute('data-victory-tier', 'boss');
  await expect(overlay.locator('[data-victory-tier]')).toHaveAttribute('data-celebrating', 'false');
  await expect(overlay.locator('.victory-confetti, .reward-coins')).toHaveCount(0);
});

test('previews and defeats the reinforced wave 92 surprise boss', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Desktop late surprise boss verification');
  await importProfile(page, armyProfile({
    profileId: 'boss-armor-e2e-1',
    currentWave: 92,
    unlockedWave: 92,
    completedWaves: Array.from({ length: 91 }, (_, index) => index + 1),
  }));
  const boss = page.locator('.enemy-stack').filter({ hasText: 'Üresség Szem' });
  await expect(boss.getByTestId('boss-armor-bonus')).toHaveText('Páncél +20 százalékpont');
  await page.getByTestId('battle-button').click();
  const overlay = page.getByTestId('result-overlay');
  await expect(overlay).toBeVisible({ timeout: 20_000 });
  await expect(overlay.getByTestId('result-title')).toContainText('92. hullám teljesítve!');
  await expect(overlay.getByTestId('victory-banner')).toContainText('Üresség Szem');
});

test('defeats the wave 100 Mega Chaos King at a saved 3× speed and finishes the campaign', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Desktop finale verification');
  await importProfile(
    page,
    armyProfile({
      currentWave: 100,
      unlockedWave: 100,
      completedWaves: Array.from({ length: 99 }, (_, index) => index + 1),
    }),
  );

  await expect(page.locator('.wave-preview')).toContainText('Mega Káosz Király');
  await expect(page.getByTestId('boss-armor-bonus')).toHaveText('Páncél +30 százalékpont');
  await page.getByTestId('open-settings').click();
  const settings = page.getByTestId('settings-modal');
  const tripleSpeed = settings.getByRole('button', { name: '3×', exact: true });
  await tripleSpeed.click();
  await expect(tripleSpeed).toHaveAttribute('aria-pressed', 'true');
  await settings.getByRole('button', { name: 'Ablak bezárása' }).click();
  await expect(page.getByTestId('save-status')).toContainText('Elmentve');
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await page.getByTestId('open-settings').click();
  await expect(tripleSpeed).toHaveAttribute('aria-pressed', 'true');
  await settings.getByRole('button', { name: 'Ablak bezárása' }).click();
  await page.getByTestId('battle-button').click();
  await expect(page.getByTestId('result-overlay')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId('result-title')).toContainText('MINDEN HULLÁMOT TELJESÍTETTÉL');
  await expect(page.getByTestId('result-overlay')).toContainText('+5000');
  const overlay = page.getByTestId('result-overlay');
  await expect(overlay.locator('[data-victory-tier]')).toHaveAttribute(
    'data-victory-tier',
    'finale',
  );
  await expect(overlay.getByTestId('victory-banner')).toContainText('Mega Káosz Király');
  await expect(overlay.locator('[data-victory-tier]')).toHaveAttribute('data-celebrating', 'false');
  await expect(overlay).toContainText('Szuper Boss Multiverzumba');
  const practice = overlay.getByTestId('result-next');
  const multiverse = overlay.getByTestId('result-enter-multiverse');
  const menu = overlay.getByTestId('result-menu');
  await expect(practice).toHaveText('100. hullám gyakorlása');
  await expect(multiverse).toBeFocused();
  const desktopPractice = (await practice.boundingBox())!;
  const desktopMultiverse = (await multiverse.boundingBox())!;
  expect(desktopPractice.y).toBeCloseTo(desktopMultiverse.y, 0);
  expect(desktopPractice.x + desktopPractice.width).toBeLessThan(desktopMultiverse.x);
  expect((await menu.boundingBox())!.y).toBeGreaterThan(desktopMultiverse.y);

  await page.setViewportSize({ width: 393, height: 851 });
  const mobilePractice = (await practice.boundingBox())!;
  const mobileMultiverse = (await multiverse.boundingBox())!;
  expect(mobilePractice.x).toBeCloseTo(mobileMultiverse.x, 0);
  expect(mobilePractice.y + mobilePractice.height).toBeLessThan(mobileMultiverse.y);
  expect((await menu.boundingBox())!.y).toBeGreaterThan(mobileMultiverse.y);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await multiverse.click();
  await expect(page.locator('.game-topbar h1')).toContainText('101. hullám');
  await expect(page.locator('.wave-preview')).toContainText('2 főellenfél és 6 kísérő');
  await expect(page.getByTestId('multiverse-boss-challenge')).toHaveCount(0);
  await expect(page.getByTestId('save-status')).toContainText('Elmentve');
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await expect(page.locator('.game-topbar h1')).toContainText('101. hullám');
  await page.getByTestId('battle-button').click();
  await expect(page.getByTestId('result-title')).toContainText('101. hullám teljesítve', {
    timeout: 90000,
  });
  await page.getByTestId('result-next').click();
  await expect(page.locator('.game-topbar h1')).toContainText('102. hullám');
});

test('previews nine boss pairs and announces all 18 bosses in the finale', async ({ page }) => {
  await importProfile(page, armyProfile({
    currentWave: 999,
    unlockedWave: 999,
    completedWaves: Array.from({ length: 998 }, (_, index) => index + 1),
  }), false);

  const preview = page.locator('.wave-preview');
  await expect(preview.locator('.boss-chip')).toHaveText('18 főbossz');
  await expect(preview).toContainText('mind a 18 ellenséges mezőt');
  await expect(preview.getByTestId('multiverse-boss-challenge')).toContainText(
    '+10 százalékpont páncél és +15% támadás a bossoknak',
  );
  await expect(preview.getByTestId('boss-armor-bonus').first()).toHaveText('Páncél +30 százalékpont');
  const stacks = preview.locator('.enemy-stack');
  await expect(stacks).toHaveCount(9);
  await expect(stacks.filter({ hasText: '×2' })).toHaveCount(9);
  await page.getByTestId('battle-button').click();
  await expect(page.getByTestId('boss-entrance')).toContainText('18 főbossz érkezik!');
});

test('shows both lava strikes before battle and removes the preparation markers when fighting', async ({ page }) => {
  await importProfile(page, armyProfile({
    currentWave: 400,
    unlockedWave: 400,
    completedWaves: Array.from({ length: 399 }, (_, index) => index + 1),
  }), false);
  const warning = page.getByTestId('challenge-preview');
  await expect(warning).toContainText('8. mp · C3, D3, C4, D4, C5');
  await expect(warning).toContainText('14. mp · A3, B3, A4, B4, A5');
  await page.getByTestId('battle-button').click();
  await expect(warning).toHaveCount(0);
  await expect(page.getByTestId('battle-time')).toBeVisible();
});

test('can practice a completed campaign or Multiverse wave and return to the saved frontier', async ({
  page,
}, testInfo) => {
  const mobile = testInfo.project.name === 'mobile-chromium';
  await page.setViewportSize(mobile ? { width: 320, height: 680 } : { width: 1024, height: 720 });
  await importProfile(
    page,
    armyProfile({
      currentWave: 180,
      unlockedWave: 180,
      completedWaves: Array.from({ length: 179 }, (_, index) => index + 1),
    }),
    false,
  );
  await page.getByTestId('open-practice').click();
  const picker = page.getByTestId('practice-picker');
  await expect(picker.getByTestId('practice-wave-179')).toHaveAttribute('aria-pressed', 'true');
  await expect(picker.getByTestId('practice-wave-180')).toHaveCount(0);
  await picker.getByLabel('Hullámszám').fill('180');
  await picker.getByRole('button', { name: 'Ugrás', exact: true }).click();
  await expect(picker.getByRole('alert')).toContainText('179');
  await picker.getByLabel('Hullámszám').fill('1');
  await picker.getByRole('button', { name: 'Ugrás', exact: true }).click();
  await expect(picker.getByTestId('practice-wave-1')).toHaveAttribute('aria-pressed', 'true');
  await picker.getByTestId('practice-start').click();
  await expect(page.locator('.game-topbar h1')).toContainText('1. hullám');
  const battleButton = page.getByTestId('battle-button');
  const expectBattleButtonInsidePanel = async () => {
    const contained = await battleButton.evaluate((button) => {
      const panel = button.closest('.battle-launch');
      if (!panel) return false;
      const buttonBounds = button.getBoundingClientRect();
      const panelBounds = panel.getBoundingClientRect();
      return buttonBounds.left >= panelBounds.left && buttonBounds.right <= panelBounds.right;
    });
    expect(contained).toBe(true);
  };
  await expectBattleButtonInsidePanel();
  await battleButton.click();
  await expect(page.getByTestId('result-title')).toContainText('1. hullám teljesítve', {
    timeout: 60000,
  });
  await page.getByTestId('result-back-to-campaign').click();
  await expect(page.locator('.game-topbar h1')).toContainText('180. hullám');
  await page.getByTestId('open-practice').click();
  await picker.getByLabel('Hullámszám').fill('101');
  await picker.getByRole('button', { name: 'Ugrás', exact: true }).click();
  await picker.getByTestId('practice-start').click();
  await expect(page.locator('.wave-preview')).toContainText('2 főellenfél és 6 kísérő');
  await page.setViewportSize(mobile ? { width: 393, height: 851 } : { width: 1120, height: 720 });
  await expectBattleButtonInsidePanel();
  await battleButton.click();
  await expect(page.getByTestId('battle-hud')).toBeVisible();
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await expect(page.locator('.game-topbar h1')).toContainText('180. hullám');
});
