import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { coins, openAccessiblePlacement, startGame, unitCount } from './helpers';

test('a double click on a unit buys one unit at its displayed price', async ({ page }) => {
  await startGame(page);
  await page.getByTestId('shop-buy-laser-crocodile').dblclick();
  await expect.poll(() => coins(page)).toBe(250);
  await expect.poll(() => unitCount(page)).toBe(4);
});

test('remembers the volume independently of muting', async ({ page }) => {
  await startGame(page);
  await page.getByTestId('open-settings').click();
  const volume = page.getByTestId('sound-volume');
  await volume.fill('35');
  const mute = page.getByTestId('sound-toggle');
  const soundTest = page.getByTestId('sound-test');
  await expect(soundTest).toBeEnabled();
  await soundTest.click();
  await mute.click();
  await expect(mute).toHaveAttribute('aria-checked', 'false');
  await expect(soundTest).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('save-status')).toContainText('Elmentve');
  await startGame(page);
  await page.getByTestId('open-settings').click();
  await expect(volume).toHaveValue('35');
  await expect(mute).toHaveAttribute('aria-checked', 'false');
  await expect(soundTest).toBeDisabled();
});

test('the guardian ward can be used once per battle', async ({ page }) => {
  await startGame(page);
  await page.getByTestId('battle-button').click();
  const ward = page.getByTestId('guardian-ward');
  await ward.click();
  await expect(ward).toBeDisabled();
  await expect(ward).toHaveText('Pajzs felhasználva');
});

test('loads the menu and starts a playable preparation screen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await startGame(page);
  await expect(page.getByTestId('battlefield')).toBeVisible();
  await expect(page.getByTestId('shop-buy-laser-crocodile')).toBeVisible();
  await expect(page.getByTestId('shop-buy-lightning-scorpion')).toBeVisible();
  expect(await coins(page)).toBe(350);
  expect(await unitCount(page)).toBe(3);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('remains usable at a tablet viewport', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'One tablet viewport check is enough');
  await page.setViewportSize({ width: 834, height: 1112 });
  await startGame(page);
  await expect(page.getByTestId('battlefield')).toBeVisible();
  await expect(page.getByTestId('battle-button')).toBeVisible();
  await page.getByTestId('shop-buy-laser-crocodile').click();
  await expect.poll(() => coins(page)).toBe(250);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test('can purchase a character and merge two matching characters', async ({ page }) => {
  await startGame(page);
  await expect(page.getByTestId('tutorial-modal')).toHaveCount(0);

  await page.getByTestId('shop-buy-laser-crocodile').click();
  await expect.poll(() => coins(page)).toBe(250);
  await expect.poll(() => unitCount(page)).toBe(4);

  await openAccessiblePlacement(page);
  await page.getByTestId('accessible-unit-unit-2').click();
  await page.getByTestId('accessible-cell-2-4').click();

  await expect.poll(() => unitCount(page)).toBe(3);
  const inspector = page.getByTestId('unit-inspector');
  await expect(inspector).toContainText('Lézer Krokodil');
  await expect(inspector).toContainText('2. rang');
  await expect(inspector).toContainText('3. oszlop, 5. sor');
  expect(await coins(page)).toBe(250);

  await page.getByTestId('accessible-cell-0-3').click();
  await expect.poll(() => unitCount(page)).toBe(3);
  await expect(inspector).toContainText('1. oszlop, 4. sor');
});

test('undoes the most recent merge and restores both units', async ({ page }) => {
  await startGame(page);
  await expect(page.getByTestId('tutorial-modal')).toHaveCount(0);

  await page.getByTestId('shop-buy-laser-crocodile').click();
  await expect.poll(() => unitCount(page)).toBe(4);

  const undoButton = page.getByTestId('undo-button');
  await expect(undoButton).toBeDisabled();

  await openAccessiblePlacement(page);
  await page.getByTestId('accessible-unit-unit-2').click();
  await page.getByTestId('accessible-cell-2-4').click();
  await expect.poll(() => unitCount(page)).toBe(3);
  await expect(undoButton).toBeEnabled();

  await undoButton.click();
  await expect.poll(() => unitCount(page)).toBe(4);
  await expect(undoButton).toBeDisabled();
});

test('fights a real battle, rewards the player, and persists progress after reload', async ({
  page,
}) => {
  await startGame(page);

  await page.getByTestId('battle-button').click();

  await expect(page.getByTestId('result-overlay')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('result-title')).toContainText('teljesítve');
  await expect(page.getByTestId('result-overlay')).toContainText('+120');
  await expect(page.getByTestId('result-first-bonus')).toContainText('+78');
  await expect(page.getByTestId('result-xp-reward')).toContainText('+75 TP / harcos');
  await expect(page.getByTestId('result-level-ups')).toContainText('SZINTLÉPÉS');
  await expect(page.locator('[data-victory-tier]')).toHaveAttribute('data-victory-tier', 'normal');
  await expect(page.getByTestId('result-xp-total').locator('[aria-hidden]')).toHaveText('Összesen +225 TP');

  await page.getByTestId('result-next').click();
  await expect(page.getByTestId('battle-button')).toBeVisible();
  await expect(page.locator('.game-topbar__title h1')).toContainText('2. hullám');
  expect(await coins(page)).toBe(470);

  await page.reload();
  await expect(page.getByTestId('menu-continue')).toBeVisible();
  await page.getByTestId('menu-continue').click();
  await expect(page.getByTestId('battle-button')).toBeVisible();
  await expect(page.locator('.game-topbar__title h1')).toContainText('2. hullám');
  expect(await coins(page)).toBe(470);
  await openAccessiblePlacement(page);
  await page.getByTestId('accessible-unit-unit-1').click();
  await expect(page.getByTestId('inspector-rank')).toHaveText('1 / 10');
  await expect(page.getByTestId('inspector-level')).toHaveText('2');
  await expect(page.getByTestId('inspector-xp')).toHaveText('75');
});

test('can pause, select 3×, and cycle battle speeds before completing the battle', async ({ page }) => {
  await page.clock.install();
  await startGame(page);
  await expect(page.getByTestId('battle-button')).toBeEnabled();
  // Hold the simulation while exercising controls which disappear when a fast battle ends.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.getByTestId('battle-button').dispatchEvent('click');
  await expect(page.getByTestId('battle-hud')).toBeVisible();
  await expect(page.getByTestId('allies-alive')).toHaveText('3');

  await page.getByTestId('battle-pause').dispatchEvent('click');
  const pause = page.getByTestId('pause-modal');
  await expect(pause).toBeVisible();
  const tripleSpeed = pause.getByRole('button', { name: '3×', exact: true });
  await tripleSpeed.dispatchEvent('click');
  await expect(tripleSpeed).toHaveAttribute('aria-pressed', 'true');
  await pause.getByRole('button', { name: 'Folytatás', exact: true }).dispatchEvent('click');
  await expect(pause).toHaveCount(0);
  const speed = page.getByTestId('battle-speed');
  await expect(speed).toContainText('3×');
  await speed.dispatchEvent('click');
  await expect(speed).toContainText('1×');
  await speed.dispatchEvent('click');
  await expect(speed).toContainText('2×');
  await speed.dispatchEvent('click');
  await expect(speed).toContainText('3×');

  await page.clock.resume();
  await expect(page.getByTestId('result-overlay')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('result-title')).toContainText('teljesítve');
});

test('rejects an invalid import and keeps the existing save', async ({ page }) => {
  await startGame(page);
  await page.getByTestId('game-menu').click();
  await page.getByTestId('menu-save').click();
  await expect(page.getByTestId('save-modal')).toBeVisible();

  await page.getByTestId('import-save-input').setInputFiles({
    name: 'serult.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{ this is not json'),
  });

  await expect(page.getByTestId('toast')).toContainText('érvénytelen');
  await expect(page.getByTestId('save-modal')).toBeVisible();
  await page.getByTestId('save-modal').getByRole('button', { name: 'Ablak bezárása' }).click();
  await page.getByTestId('menu-continue').click();
  await expect(page.getByTestId('battle-button')).toBeVisible();
  expect(await coins(page)).toBe(350);
});

test('exports a save, imports a valid modified save, and persists it', async ({ page }) => {
  await startGame(page);
  await page.getByTestId('game-menu').click();
  await page.getByTestId('menu-save').click();
  await expect(page.getByTestId('save-modal')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-save').click();
  const download = await downloadPromise;
  const path = await download.path();
  expect(path).not.toBeNull();
  if (!path) return;
  const text = await readFile(path, 'utf8');
  const envelope = JSON.parse(text) as {
    appId: string;
    schemaVersion: number;
    profile: { coins: number; name: string; profileId: string };
  };
  expect(envelope.appId).toBe('brainrot-defense');
  expect(envelope.schemaVersion).toBe(4);
  expect(envelope.profile.coins).toBe(350);

  envelope.profile.coins = 4321;
  await page.getByTestId('import-save-input').setInputFiles({
    name: 'modositott-mentes.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(envelope)),
  });
  await expect(page.getByTestId('import-confirm-modal')).toBeVisible();
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('battle-button')).toBeVisible();
  await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', '4321');

  await page.reload();
  await expect(page.getByTestId('menu-continue')).toBeVisible();
  await page.getByTestId('menu-continue').click();
  await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', '4321');
});

test('can create a new profile from the profiles screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('menu-continue')).toBeVisible();
  await page.getByTestId('menu-profiles').click();
  await expect(page.getByTestId('profiles-screen')).toBeVisible();
  await page.getByTestId('new-profile-name').fill('Bence');
  await page.getByTestId('create-profile').click();
  await expect(page.getByTestId('tutorial-modal')).toBeVisible();
  await page.getByTestId('tutorial-dismiss').click();
  await expect(page.getByTestId('battle-button')).toBeVisible();
  await expect(page.locator('.game-topbar .eyebrow')).toHaveText('Bence');
});

test('can merge two characters with a canvas drag gesture', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Desktop pointer drag test');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await startGame(page);
  const board = page.getByTestId('battlefield');
  const box = await board.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  const point = (col: number, row: number) => ({
    x: box.x + ((56 + (col + 0.5) * 108) / 760) * box.width,
    y: box.y + ((70 + (row + 0.5) * 108) / 740) * box.height,
  });
  const from = point(2, 4);
  const to = point(3, 4);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => unitCount(page)).toBe(2);
  await expect(page.getByTestId('unit-inspector')).toContainText('2. rang');
});

test('pays increasing defeat aid across reloads and lets the player buy reinforcements', async ({
  page,
}, testInfo) => {
  await startGame(page);
  await page.getByTestId('game-menu').click();
  await page.getByTestId('menu-save').click();
  const envelope = {
    format: 'brainrot-defense-save',
    appId: 'brainrot-defense',
    schemaVersion: 4,
    profile: {
      profileId: 'defeat-aid-e2e',
      name: 'Visszavágás',
      coins: 0,
      currentWave: 10,
      unlockedWave: 10,
      completedWaves: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      characters: [
        { id: 'unit-1', typeId: 'laser-crocodile', mergeRank: 1, totalXp: 0, col: 2, row: 4 },
      ],
      upgrades: {},
      settings: { soundEnabled: false, reducedMotion: true, battleSpeed: 2, difficulty: 'normal' },
      tutorialSeen: true,
      nextCharacterId: 2,
      createdAt: 1,
      lastSavedAt: 2,
    },
  };
  await page.getByTestId('import-save-input').setInputFiles({
    name: 'gyenge-sereg.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(envelope)),
  });
  await expect(page.getByTestId('import-confirm-modal')).toBeVisible();
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('battle-button')).toBeVisible();
  await expect(page.locator('.game-topbar__title h1')).toContainText('10. hullám');

  await page.getByTestId('battle-button').click();
  await expect(page.getByTestId('result-overlay')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId('result-title')).toContainText('VERESÉG');
  const gold = page.getByTestId('result-defeat-gold');
  await expect(gold).toContainText('Esélykiegyenlítő bónusz');
  await expect(gold).toContainText('+100');
  await expect(gold).toContainText('vágj vissza a Káosznak');
  await expect(page.getByTestId('result-overlay')).toContainText('Talpon maradt ellenfelek száma:');
  await expect(page.getByTestId('result-overlay')).toContainText('Állíts Rinót a boss elé');
  await expect(page.getByTestId('result-defeat-xp')).toContainText('Harci tapasztalat');
  await expect(page.getByTestId('result-defeat-xp')).toContainText('42 TP / részt vevő harcos');
  await expect(page.getByTestId('result-defeat-xp-count')).toContainText(
    'XP-jutalmazott vereségek: 1/3',
  );
  const difficultyTip = page.getByTestId('result-defeat-difficulty-tip');
  await expect(difficultyTip).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath('defeat-reward.png'),
    fullPage: true,
  });
  await page.getByTestId('result-retry').click();
  await expect(page.getByTestId('battle-button')).toBeVisible();
  await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', '100');

  await page.reload();
  await page.getByTestId('menu-continue').click();
  await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', '100');
  await page.getByTestId('battle-button').click();
  await expect(gold).toContainText('+200', { timeout: 20_000 });
  await expect(difficultyTip).toContainText('Tipp: Próbáld meg Könnyű fokozaton.');
  await page.getByTestId('result-retry').click();
  await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', '300');
  await page.getByTestId('shop-buy-armored-rhino').click();
  await expect(page.getByTestId('coins-value')).toHaveAttribute('data-coins', '100');
  await expect(page.getByTestId('unit-inspector')).toContainText('Páncél Rinó');
});
