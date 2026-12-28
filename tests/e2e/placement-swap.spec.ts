import { expect, test, type Page } from '@playwright/test';
import { coins, startGame, unitCount } from './helpers';

type Cell = readonly [col: number, row: number];
const crocodile = [2, 4] as const;
const scorpion = [2, 3] as const;
const empty = [1, 4] as const;

async function cellPositions(page: Page) {
  const board = page.getByTestId('battlefield');
  await expect(board).toHaveAttribute('data-ready', 'true');
  const canvas = board.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('The board canvas has no bounding box');
  return ([col, row]: Cell) => ({
    x: box.x + ((56 + (col + 0.5) * 108) / 760) * box.width,
    y: box.y + ((70 + (row + 0.5) * 108) / 740) * box.height,
  });
}

async function drag(page: Page, touch: boolean, source: Cell, target: Cell, cancel = false) {
  const point = await cellPositions(page);
  const from = point(source);
  const to = point(target);
  if (!touch) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    if (cancel) await page.mouse.move(1, 1);
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let step = 1; step <= 8; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          {
            x: from.x + ((to.x - from.x) * step) / 8,
            y: from.y + ((to.y - from.y) * step) / 8,
          },
        ],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: cancel ? 'touchCancel' : 'touchEnd',
      touchPoints: [],
    });
  } finally {
    await cdp.detach();
  }
}

function occupant(page: Page, [col, row]: Cell) {
  return page.getByTestId(`accessible-cell-${col}-${row}`);
}

test('dragging over another allied unit swaps both positions and saves the formation', async ({
  page,
}, testInfo) => {
  await startGame(page);
  const touch = testInfo.project.use.hasTouch === true;
  const balance = await coins(page);
  await drag(page, touch, crocodile, scorpion);
  await expect(occupant(page, crocodile)).toHaveAttribute('data-occupant', 'unit-3');
  await expect(occupant(page, scorpion)).toHaveAttribute('data-occupant', 'unit-1');
  await expect(page.getByTestId('inspector-rank')).toHaveText('1 / 10');
  expect(await unitCount(page)).toBe(3);
  expect(await coins(page)).toBe(balance);
  await expect(page.getByTestId('save-status')).toContainText('Elmentve');

  await startGame(page);
  await expect(occupant(page, crocodile)).toHaveAttribute('data-occupant', 'unit-3');
  await expect(occupant(page, scorpion)).toHaveAttribute('data-occupant', 'unit-1');

  await drag(page, touch, scorpion, empty);
  await expect(occupant(page, scorpion)).toHaveAttribute('data-occupant', '');
  await expect(occupant(page, empty)).toHaveAttribute('data-occupant', 'unit-1');
});

test('cancelled, enemy and locked-cell drops leave both units in place', async ({
  page,
}, testInfo) => {
  await startGame(page);
  const touch = testInfo.project.use.hasTouch === true;
  await drag(page, touch, crocodile, scorpion, true);
  await drag(page, touch, crocodile, [2, 1]);
  await drag(page, touch, crocodile, [2, 5]);
  await expect(occupant(page, crocodile)).toHaveAttribute('data-occupant', 'unit-1');
  await expect(occupant(page, scorpion)).toHaveAttribute('data-occupant', 'unit-3');
  await expect(occupant(page, [2, 5])).toHaveAttribute('data-occupant', '');

  const matching = [3, 4] as const;
  await drag(page, touch, crocodile, matching);
  await expect.poll(() => unitCount(page)).toBe(2);
  await expect(page.getByTestId('inspector-rank')).toHaveText('2 / 10');
});
