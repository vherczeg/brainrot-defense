import { expect, test, type Page } from '@playwright/test';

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

async function importProfile(page: Page, profile: Record<string, unknown>): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 1000 });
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
  test.skip(testInfo.project.name !== 'chromium', 'Desktop upgrade shop verification');
  await importProfile(
    page,
    armyProfile({
      currentWave: 30,
      unlockedWave: 30,
      completedWaves: Array.from({ length: 29 }, (_, index) => index + 1),
    }),
  );

  await expect(page.getByTestId('upgrade-army-attack')).toBeVisible();
  await expect(page.getByTestId('upgrade-army-hp')).toBeVisible();

  await page.getByTestId('upgrade-buy-army-attack').click();
  await expect(page.getByTestId('upgrade-army-attack')).toContainText('13. szint');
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
  await expect(overlay.locator('[data-victory-tier]')).toHaveAttribute('data-victory-tier', 'finale');
  await expect(overlay.getByTestId('victory-banner')).toContainText('Mega Káosz Király');
  await expect(overlay.locator('[data-victory-tier]')).toHaveAttribute('data-celebrating', 'false');
});
