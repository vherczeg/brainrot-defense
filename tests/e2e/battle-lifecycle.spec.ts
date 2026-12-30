import { expect, test } from '@playwright/test';
import { formatSeconds } from '../../src/localization';
import { startGame, unitCount } from './helpers';

test('the battle timer keeps its width and the Guardian Ward position through 180 seconds', async ({
  page,
}) => {
  await startGame(page);
  await page.getByTestId('battle-button').click();
  await expect(page.getByTestId('battle-time')).toHaveText(/^Idő \d+,\d s$/);
  await page.getByTestId('battle-pause').click();
  await expect(page.getByTestId('pause-modal')).toBeVisible();

  const samples = [1, 1.2, 9.9, 10, 10.1, 99.9, 100, 100.1, 179.9, 180].map((time) =>
    formatSeconds(time),
  );
  expect(samples).toEqual([
    '1,0', '1,2', '9,9', '10,0', '10,1', '99,9', '100,0', '100,1', '179,9', '180,0',
  ]);

  // Vary the formatted number in the paused, real HUD so rendering never has to catch a frame.
  const layouts = await page.getByTestId('battle-hud').evaluate(async (hud, values) => {
    await document.fonts.ready;
    const timer = hud.querySelector('[data-testid="battle-time"]');
    const seconds = timer?.querySelector('.battle-hud__seconds');
    const ward = hud.querySelector('[data-testid="guardian-ward"]');
    const text = seconds?.firstChild;
    if (!timer || !seconds || !ward || !(text instanceof Text)) {
      throw new Error('Missing battle timer or Guardian Ward button');
    }

    const initialTime = text.data;
    const numberRange = document.createRange();
    try {
      return values.map((value) => {
        text.data = value;
        numberRange.selectNode(text);
        const box = seconds.getBoundingClientRect();
        const digits = numberRange.getBoundingClientRect();
        const wardBox = ward.getBoundingClientRect();
        return {
          value,
          timerWidth: timer.getBoundingClientRect().width,
          wardLeft: wardBox.left,
          wardTop: wardBox.top,
          fits: digits.left >= box.left - 1 && digits.right <= box.right + 1,
        };
      });
    } finally {
      text.data = initialTime;
    }
  }, samples);

  const first = layouts[0]!;
  for (const { value, timerWidth, wardLeft, wardTop, fits } of layouts) {
    expect(fits, `The timer digits fit at ${value} s`).toBe(true);
    expect({ timerWidth, wardLeft, wardTop }, `The HUD stays still at ${value} s`).toEqual({
      timerWidth: first.timerWidth,
      wardLeft: first.wardLeft,
      wardTop: first.wardTop,
    });
  }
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
