import { expect, test, type Page } from '@playwright/test';
import { xpRequiredForLevel } from '../../src/game/domain/progression';
import {
  CAMPAIGN_MAX_MERGE_RANK,
  type CharacterInstance,
  type CharacterTypeId,
} from '../../src/game/domain/types';
import { openAccessiblePlacement, startGame } from './helpers';

async function loadWave17(page: Page, characters: CharacterInstance[]) {
  await startGame(page);
  await page.getByTestId('game-menu').click();
  await page.getByTestId('menu-save').click();
  await page.getByTestId('import-save-input').setInputFiles({
    name: 'wave-17-appearance.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'brainrot-defense-save',
        appId: 'brainrot-defense',
        schemaVersion: 4,
        exportedAt: new Date().toISOString(),
        profile: {
          profileId: 'appearance-regression',
          name: 'Grafikai teszt',
          coins: 750,
          characters,
          currentWave: 17,
          unlockedWave: 17,
          completedWaves: Array.from({ length: 16 }, (_, index) => index + 1),
          expansionCells: 0,
          upgrades: {},
          settings: {
            soundEnabled: false,
            reducedMotion: true,
            battleSpeed: 1,
            difficulty: 'normal',
          },
          tutorialSeen: true,
          nextCharacterId: characters.length + 1,
          createdAt: 1,
          lastSavedAt: 2,
        },
      }),
    ),
  });
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('accessible-unit-unit-1')).toBeAttached();
  await expect(page.getByTestId('battlefield')).toHaveAttribute('data-ready', 'true');
  await openAccessiblePlacement(page);
}

for (const kind of [
  'laser-crocodile',
  'lightning-scorpion',
  'armored-rhino',
  'frost-owl',
] as const) {
  test(`${kind} uses the correct artwork at ranks 1–10 across saved XP levels`, async ({
    page,
  }) => {
    test.slow(); // This case opens the inspector ten times on both Playwright devices.
    const levels = [1, 50, 100];
    const ranks = Array.from({ length: CAMPAIGN_MAX_MERGE_RANK }, (_, index) => ({
      id: `unit-${index + 1}`,
      typeId: kind,
      mergeRank: index + 1,
      totalXp: xpRequiredForLevel(levels[index % levels.length]!),
      col: index % 6,
      row: 3 + Math.floor(index / 6),
    }));
    await loadWave17(page, ranks);
    await expect(
      page.getByTestId(`shop-buy-${kind}`).locator('..').locator('image'),
    ).toHaveAttribute('href', `/assets/definitive/${kind}-portrait.webp`);
    for (const [index, unit] of ranks.entries()) {
      const card = page.getByTestId(`accessible-unit-${unit.id}`);
      const suffix = unit.mergeRank >= 8 ? '-rank-8' : unit.mergeRank >= 4 ? '-rank-4' : '';
      const path = `/assets/definitive/${kind}${suffix}-portrait.webp`;
      await expect(card.locator('image')).toHaveAttribute('href', path);
      await card.click();
      await expect(page.getByTestId('unit-inspector').locator('image')).toHaveAttribute(
        'href',
        path,
      );
      await expect(page.getByTestId('inspector-level')).toHaveText(
        String(levels[index % levels.length]),
      );
    }
  });
}

test('wave 17 E5 changes to new armor on merge, reloads offline, and never requests old creature art', async ({
  page,
  context,
}) => {
  const previousCache = 'brainrot-defense-shell-previous-build-staging';
  await page.route('**/qa-cache-fixture', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  );
  await page.goto('/qa-cache-fixture');
  await page.evaluate(async (name) => {
    const cache = await caches.open(name);
    await cache.put('/assets/definitive/laser-crocodile.webp', new Response('stale fixture'));
  }, previousCache);

  const legacy: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/assets\/units\/.*\.png$/.test(path) || path.startsWith('/assets/icons/')) {
      legacy.push(path);
    }
  });
  const kind: CharacterTypeId = 'laser-crocodile';
  const characters = [
    { col: 3, mergeRank: 3, totalXp: 0 },
    { col: 4, mergeRank: 3, totalXp: xpRequiredForLevel(50) },
    { col: 1, mergeRank: 7, totalXp: 0 },
    { col: 2, mergeRank: 7, totalXp: xpRequiredForLevel(100) },
  ].map((unit, index) => ({ ...unit, id: `unit-${index + 1}`, typeId: kind, row: 4 }));
  await loadWave17(page, characters);
  const e5 = page.getByTestId('accessible-cell-4-4');
  await expect(e5.locator('image')).toHaveAttribute(
    'href',
    '/assets/definitive/laser-crocodile-portrait.webp',
  );
  await page.getByTestId('accessible-unit-unit-1').click();
  await e5.click();
  await expect(e5.locator('image')).toHaveAttribute(
    'href',
    '/assets/definitive/laser-crocodile-rank-4-portrait.webp',
  );
  await expect(page.getByTestId('inspector-rank')).toHaveText('4 / 10');
  await page.getByTestId('accessible-unit-unit-3').click();
  const c5 = page.getByTestId('accessible-cell-2-4');
  await c5.click();
  await expect(c5.locator('image')).toHaveAttribute(
    'href',
    '/assets/definitive/laser-crocodile-rank-8-portrait.webp',
  );
  await expect(page.getByTestId('inspector-rank')).toHaveText('8 / 10');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((done) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => done(), { once: true }),
      );
    }
  });
  expect(await page.evaluate(() => caches.keys())).not.toContain(previousCache);
  await context.setOffline(true);
  try {
    await startGame(page);
    await openAccessiblePlacement(page);
    await expect(e5.locator('image')).toHaveAttribute(
      'href',
      '/assets/definitive/laser-crocodile-rank-4-portrait.webp',
    );
    await expect(c5.locator('image')).toHaveAttribute(
      'href',
      '/assets/definitive/laser-crocodile-rank-8-portrait.webp',
    );
    await expect(page.getByTestId('battlefield')).toHaveAttribute('data-ready', 'true');
  } finally {
    await context.setOffline(false);
  }
  expect(legacy).toEqual([]);
});
