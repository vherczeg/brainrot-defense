import { expect, test } from '@playwright/test';
import { startGame, unitCount } from './helpers';

test('the battle timer keeps the Guardian Ward button in place at whole seconds', async ({
  page,
}) => {
  await startGame(page);
  await page.getByTestId('battle-button').click();

  const positions = await page.getByTestId('battle-hud').evaluate((hud) => {
    const timer = hud.querySelector('[data-testid="battle-time"]');
    const ward = hud.querySelector('[data-testid="guardian-ward"]');
    if (!timer || !ward) throw new Error('Missing battle timer or Guardian Ward button');

    return new Promise<Record<string, { timerWidth: number; wardLeft: number }>>((resolve) => {
      const samples: Record<string, { timerWidth: number; wardLeft: number }> = {};
      const finish = () => {
        observer.disconnect();
        clearTimeout(timeout);
        resolve(samples);
      };
      const observer = new MutationObserver(() => {
        const time = timer.textContent?.replace(/\s+/g, ' ').trim();
        if (time !== 'Idő 1,0 s' && time !== 'Idő 1,2 s') return;
        samples[time] = {
          timerWidth: timer.getBoundingClientRect().width,
          wardLeft: ward.getBoundingClientRect().left,
        };
        if (samples['Idő 1,0 s'] && samples['Idő 1,2 s']) finish();
      });
      const timeout = setTimeout(finish, 8000);
      observer.observe(timer, { subtree: true, childList: true, characterData: true });
    });
  });

  expect(positions['Idő 1,0 s']).toBeDefined();
  expect(positions['Idő 1,2 s']).toEqual(positions['Idő 1,0 s']);
});

test('opening surrender pauses the battle and cancelling leaves it paused', async ({ page }) => {
  await startGame(page);
  await page.getByTestId('battle-button').click();
  await expect(page.getByTestId('battle-hud')).toBeVisible();

  await page.locator('.battle-live-bar').getByRole('button', { name: 'Feladás' }).click();
  await expect(page.getByTestId('surrender-modal')).toBeVisible();
  await page.getByTestId('surrender-modal').getByRole('button', { name: 'Mégse' }).click();
  await expect(page.getByTestId('pause-modal')).toBeVisible();

  await page
    .getByTestId('pause-modal')
    .getByRole('button', { name: 'Folytatás', exact: true })
    .click();
  await expect(page.getByTestId('pause-modal')).toHaveCount(0);
  await expect(page.getByTestId('battle-hud')).toBeVisible();
});

test('confirming surrender returns to preparation without losing the army', async ({ page }) => {
  await startGame(page);
  expect(await unitCount(page)).toBe(3);
  await page.getByTestId('battle-button').click();
  await expect(page.getByTestId('battle-hud')).toBeVisible();

  await page.locator('.battle-live-bar').getByRole('button', { name: 'Feladás' }).click();
  await page.getByTestId('surrender-confirm').click();
  await expect(page.getByTestId('battle-button')).toBeVisible();
  expect(await unitCount(page)).toBe(3);
});
