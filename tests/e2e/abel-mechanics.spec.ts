import { expect, test, type Page } from '@playwright/test';
import { FIRST_STAR_DURATION_MS, isLuckyStarWave } from '../../src/game/domain/luckyStar';
import { directPurchaseCost } from '../../src/game/domain/characters';
import type { CharacterInstance } from '../../src/game/domain/types';
import { coins, openAccessiblePlacement, unitCount } from './helpers';

const WAVE = 125;
const setupFullBoard = (): CharacterInstance[] =>
  Array.from({ length: 12 }, (_, i) => ({
    id: `fighter-${i}`,
    typeId: 'armored-rhino',
    mergeRank: i === 1 ? 10 : 9,
    totalXp: 500,
    col: i % 6,
    row: 3 + Math.floor(i / 6),
  }));

function eligibleWave(id: string): number {
  return [5, 6, 7, 8, 9].find((wave) => isLuckyStarWave(id, wave))!;
}

async function loadProfile(
  page: Page,
  profileId: string,
  wave: number,
  characters: CharacterInstance[],
): Promise<void> {
  await page.goto('/');
  await page.getByTestId('menu-save').click();
  const profile = {
    profileId,
    name: 'Ábel próbája',
    coins: 950000,
    currentWave: wave,
    unlockedWave: wave,
    completedWaves: Array.from({ length: wave - 1 }, (_, index) => index + 1),
    characters,
    upgrades: {},
    expansionCells: 0,
    tutorialSeen: true,
    nextCharacterId: 100,
    createdAt: 1,
    lastSavedAt: 2,
    settings: { soundEnabled: false, reducedMotion: true, battleSpeed: 3, difficulty: 'normal' },
  };
  await page.getByTestId('import-save-input').setInputFiles({
    name: 'abel-fixture.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'brainrot-defense-save',
        appId: 'brainrot-defense',
        schemaVersion: 4,
        exportedAt: new Date(0).toISOString(),
        profile,
      }),
    ),
  });
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('battlefield')).toHaveAttribute('data-ready', 'true');
}

async function dragToStar(
  page: Page,
  col: number,
  rank: number,
  mobile: boolean,
): Promise<void> {
  const target = page.getByTestId('lucky-star-target');
  const canvas = page.getByTestId('battlefield').locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  await target.scrollIntoViewIfNeeded();
  const board = (await canvas.boundingBox())!;
  const star = (await target.boundingBox())!;
  const from = {
    x: board.x + (56 + (col + 0.5) * 108) * (board.width / 760),
    y: board.y + (70 + 3.5 * 108) * (board.height / 740),
  };
  const to = { x: star.x + star.width / 2, y: star.y + star.height / 2 };
  const hit = await page.evaluate(({ from, to }) => ({
    from: document.elementFromPoint(from.x, from.y)?.tagName,
    to: document.elementFromPoint(to.x, to.y)?.closest('[data-testid]')?.getAttribute('data-testid'),
  }), { from, to });
  expect(hit).toEqual({ from: 'CANVAS', to: 'lucky-star-target' });

  const selectedRank = page.getByTestId('inspector-rank');
  if (!mobile) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await expect(selectedRank).toHaveText(`${rank} / 10`);
    await page.mouse.move(to.x, to.y, { steps: 9 });
    await page.mouse.up();
    return;
  }

  const input = await page.context().newCDPSession(page);
  const touchPosition = await page.evaluateHandle(() => {
    let point: { x: number; y: number } | null = null;
    const record = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (touch) point = { x: touch.clientX, y: touch.clientY };
    };
    window.addEventListener('touchmove', record, true);
    return {
      get point() { return point; },
      dispose() { window.removeEventListener('touchmove', record, true); },
    };
  });

  try {
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    await expect(selectedRank).toHaveText(`${rank} / 10`);
    for (let step = 1; step <= 8; step += 1) {
      await input.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{
          x: from.x + ((to.x - from.x) * step) / 8,
          y: from.y + ((to.y - from.y) * step) / 8,
        }],
      });
    }
    await page.waitForFunction(({ point, x, y }) => {
      const latest = point.point;
      return latest && Math.abs(latest.x - x) <= 2 && Math.abs(latest.y - y) <= 2;
    }, { point: touchPosition, ...to });
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await touchPosition.evaluate((position) => position.dispose());
    await touchPosition.dispose();
    await input.detach();
  }
}

test('drags a warrior to Ábel’s star on a full board and cannot spend the star twice', async ({
  page,
}, testInfo) => {
  const profileId = 'star-full-board';
  // Control the offer's wall clock while exercising real browser drag events.
  // The expiry test below verifies the running clock independently.
  await page.clock.setFixedTime(new Date());
  await loadProfile(page, profileId, eligibleWave(profileId), setupFullBoard());
  const mobile = testInfo.project.name === 'mobile-chromium';
  const star = page.getByTestId('lucky-star-target');
  const dock = page.locator('.lucky-star-dock');
  await page.locator('.lucky-star-anchor').scrollIntoViewIfNeeded();
  await expect(star).toHaveAttribute('data-first', 'true');
  await expect(dock).toBeVisible();
  const gemstone = (await star.locator('.lucky-star-gem').boundingBox())!;
  expect(Math.abs(gemstone.width - gemstone.height)).toBeLessThan(2);
  await dragToStar(page, 1, 10, mobile); // Campaign rank 10 is already maxed.
  // Timers can wake while the wall clock still says the offer is open.
  await page.clock.fastForward(FIRST_STAR_DURATION_MS + 1);
  await expect(star).toBeVisible();
  await expect(page.getByTestId('inspector-rank')).toHaveText('10 / 10');
  await dragToStar(page, 0, 9, mobile);
  await expect(page.getByTestId('inspector-rank')).toHaveText('10 / 10');
  await expect(page.getByTestId('inspector-xp')).toHaveText('500');
  await expect(star).toHaveCount(0);
  await expect(dock).toHaveCount(0);
  expect(await coins(page)).toBe(950000);
  expect(await unitCount(page)).toBe(12);
  await expect(page.getByTestId('save-status')).toHaveClass(/save-status--saved/);
  await page.reload();
  await page.getByTestId('menu-trophies').click();
  await expect(
    page.getByTestId('trophy-room').locator('[data-medal-earned="true"]').getByText('Ábel szerencséje'),
  ).toBeVisible();
  await expect(
    page.getByTestId('trophy-room').getByText(/Felhasznált Szerencsecsillagok · 1/),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('menu-continue').click();
  await expect(page.getByTestId('battlefield')).toHaveAttribute('data-ready', 'true');
  await expect(star).toHaveCount(0);
  await expect(dock).toHaveCount(0);
});

test('allows an accessible star claim after the player selects a warrior', async ({ page }) => {
  const profileId = 'star-accessible';
  const wave = Array.from({ length: 60 }, (_, i) => 101 + i).find((id) =>
    isLuckyStarWave(profileId, id),
  )!;
  await loadProfile(page, profileId, wave, setupFullBoard());
  await openAccessiblePlacement(page);
  await page.getByTestId('accessible-unit-fighter-1').click();
  const action = page.getByTestId('accessible-lucky-star');
  await action.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('inspector-rank')).toHaveText('11 / 12');
  await expect(page.getByTestId('inspector-level')).toHaveText('5');
  await expect(page.getByTestId('lucky-star-target')).toHaveCount(0);
});

test('a late reload keeps the expiry of a previously visible star', async ({ page }) => {
  const profileId = 'star-expiry';
  await loadProfile(page, profileId, eligibleWave(profileId), setupFullBoard());
  const star = page.getByTestId('lucky-star-target');
  await page.locator('.lucky-star-anchor').scrollIntoViewIfNeeded();
  const deadline = await star.getAttribute('data-expires-at');
  expect(Number(deadline)).toBeGreaterThan(Date.now());
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await expect(page.getByTestId('battlefield')).toHaveAttribute('data-ready', 'true');
  expect(await star.getAttribute('data-expires-at', { timeout: 5000 })).toBe(deadline);
  const dock = page.locator('.lucky-star-dock');
  await expect(dock).toHaveCount(0, { timeout: 12000 });
  await expect(star).toHaveCount(0);
  await page.reload();
  await page.getByTestId('menu-continue').click();
  await expect(page.getByTestId('battlefield')).toHaveAttribute('data-ready', 'true');
  await expect(dock).toHaveCount(0);
  await expect(star).toHaveCount(0);
  expect(await unitCount(page)).toBe(12);
});

test('merges to mythic and buys a single allowed rank at its quoted price', async ({
  page,
}, testInfo) => {
  const wave = isLuckyStarWave('legendary-shop', WAVE) ? WAVE + 1 : WAVE;
  const fighters = [10, 10, 11].map((mergeRank, col) => ({
    ...setupFullBoard()[0]!,
    id: `fighter-${col}`,
    mergeRank,
    col,
  }));
  await loadProfile(page, 'legendary-shop', wave, fighters);
  await openAccessiblePlacement(page);
  await page.getByTestId('accessible-unit-fighter-0').click();
  await page.getByTestId('accessible-cell-1-3').click();
  await expect(page.getByTestId('inspector-rank')).toHaveText('11 / 12');
  await expect(
    page.getByTestId('unit-inspector').locator('svg[data-legendary-rank="11"]'),
  ).toBeVisible();
  await page.getByTestId('accessible-cell-2-3').click();
  await expect(page.getByTestId('inspector-rank')).toHaveText('12 / 12');
  await expect(
    page.getByTestId('unit-inspector').locator('svg[data-legendary-rank="12"] image'),
  ).toHaveAttribute('href', '/assets/definitive/armored-rhino-rank-8-portrait.webp');

  const buy = page.getByTestId('shop-buy-armored-rhino');
  const rank = page.getByTestId('shop-rank-armored-rhino');
  await rank.selectOption('12');
  const cost = directPurchaseCost('armored-rhino', 12);
  expect(await unitCount(page)).toBe(1);
  expect(await coins(page)).toBe(950000);
  await expect(page.getByTestId('shop-rank-laser-crocodile')).toHaveCount(0);
  if (testInfo.project.name === 'mobile-chromium') await buy.tap();
  else await buy.dblclick();

  expect(await unitCount(page)).toBe(2);
  expect(await coins(page)).toBe(950000 - cost);
  await expect(page.getByTestId('inspector-rank')).toHaveText('12 / 12');
  await expect(page.getByTestId('inspector-xp')).toHaveText('0');
  await expect(page.getByTestId('save-status')).toHaveClass(/save-status--saved/);
  await page.reload();
  await page.getByTestId('menu-continue').click();
  expect(await coins(page)).toBe(950000 - cost);
  expect(await unitCount(page)).toBe(2);
});
