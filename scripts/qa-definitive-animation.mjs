/* global Blob, FileReader, MediaRecorder, document, window */
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import process from 'node:process';
import { chromium, devices } from 'playwright';
import { preview } from 'vite';

const port = 4182;
const output = resolve(process.argv[2] ?? 'test-results/definitive-visual');
const server = await preview({
  configFile: false,
  preview: { host: '127.0.0.1', port, strictPort: true },
});
const url = `http://127.0.0.1:${port}/`;
const heroes = ['laser-crocodile', 'lightning-scorpion', 'armored-rhino', 'frost-owl'];
const errors = [];
let browser;
let fallbackBrowser;

async function openGame(page) {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => {
    if (request.url().includes('/assets/definitive/')) errors.push(request.url());
  });
  await page.goto(url);
  await page.getByTestId('menu-continue').click();
  const dismiss = page.getByTestId('tutorial-dismiss');
  if (await dismiss.isVisible()) await dismiss.click();
  await page.locator('[data-testid="battlefield"][data-ready="true"]').waitFor();
}

async function importWave(page, wave, size = 8, expansionCells = 0) {
  const characters = Array.from({ length: size }, (_, index) => ({
    id: `unit-${index + 1}`,
    typeId: heroes[index % heroes.length],
    mergeRank: index < 6 ? 1 : index < 12 ? 4 : 8,
    totalXp: wave > 70 ? 150000 : 1000,
    col: index % 6,
    row: 3 + Math.floor(index / 6),
  }));
  if (wave === 17) {
    const kinds = [heroes[0], heroes[2], heroes[0], null, heroes[1], heroes[2]];
    for (const [index, unit] of characters.entries()) {
      unit.typeId = kinds[index] ?? heroes[0];
      unit.mergeRank = index === 1 ? 5 : index === 10 ? 4 : index > 5 ? 3 : 1;
    }
    characters.splice(3, 1);
  }
  const envelope = {
    format: 'brainrot-defense-save',
    appId: 'brainrot-defense',
    schemaVersion: 4,
    exportedAt: new Date().toISOString(),
    profile: {
      profileId: wave === 17 ? 'wave-17-hetprobas' : `definitive-visual-${wave}`,
      name: 'Ábel',
      coins: 750,
      characters,
      currentWave: wave,
      unlockedWave: wave,
      completedWaves: Array.from({ length: wave - 1 }, (_, index) => index + 1),
      expansionCells,
      upgrades: {},
      settings: { soundEnabled: false, reducedMotion: false, battleSpeed: 1, difficulty: 'normal' },
      tutorialSeen: true,
      nextCharacterId: size + 1,
      createdAt: 1,
      lastSavedAt: 2,
    },
  };
  await page.getByTestId('game-menu').click();
  await page.getByTestId('menu-save').click();
  await page.getByTestId('import-save-input').setInputFiles({
    name: 'definitive-visual.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(envelope)),
  });
  await page.getByTestId('import-confirm').click();
  await page.getByTestId('battle-button').waitFor();
  await page.locator('[data-testid="battlefield"][data-ready="true"]').waitFor();
  const toast = page.getByTestId('toast');
  if (await toast.isVisible()) await toast.click();
}

async function startRecording(page) {
  return page.locator('canvas').evaluate((canvas) => {
    // Sample the actual canvas presented by Phaser, including the simulation and its effects.
    const stream = canvas.captureStream(60);
    const recorder = new MediaRecorder(stream, { videoBitsPerSecond: 4_000_000 });
    const chunks = [];
    recorder.ondataavailable = ({ data }) => chunks.push(data);
    recorder.start();
    window.finishBattleRecording = () =>
      new Promise((done) => {
        recorder.onstop = () => {
          const reader = new FileReader();
          reader.onloadend = () => done(reader.result);
          reader.readAsDataURL(new Blob(chunks, { type: recorder.mimeType }));
          for (const track of stream.getTracks()) track.stop();
        };
        recorder.stop();
      });
    return canvas.getContext('webgl') ? 'WebGL' : 'Canvas';
  });
}

async function saveRecording(page, name) {
  const clip = await page.evaluate(() => window.finishBattleRecording());
  await writeFile(resolve(output, name), Buffer.from(clip.split(',')[1], 'base64'));
}

try {
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHROME === '1' ? 'chrome' : undefined,
    args: ['--enable-unsafe-swiftshader'],
  });
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const screenshot = (name) => desktop.screenshot({ path: resolve(output, name) });
  await desktop.goto(url);
  await desktop.getByTestId('menu-continue').waitFor();
  await screenshot('after-menu.png');
  await openGame(desktop);
  await desktop.waitForTimeout(600);
  await screenshot('after-arena.png');
  await importWave(desktop, 20);
  await desktop.waitForTimeout(600);
  const renderer = await startRecording(desktop);
  await desktop.getByTestId('battle-button').click();
  await desktop.getByTestId('boss-entrance').waitFor();
  await desktop.waitForTimeout(350);
  await screenshot('after-falcon-entrance.png');
  await desktop.waitForTimeout(2200);
  const ward = desktop.getByTestId('guardian-ward');
  if (await ward.isEnabled()) await ward.click();
  await desktop.waitForTimeout(350);
  await screenshot('after-falcon-battle.png');
  await desktop.waitForTimeout(5500);
  await saveRecording(desktop, 'falcon-battle.webm');
  await desktop.close();

  const regression = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await openGame(regression);
  await importWave(regression, 17, 12);
  await regression.getByText('Hétpróbás', { exact: true }).first().waitFor();
  await regression.locator('canvas').screenshot({ path: resolve(output, 'wave-17-e5.png') });
  await startRecording(regression);
  await regression.getByTestId('battle-button').click();
  await regression.waitForTimeout(7200);
  await saveRecording(regression, 'wave-17-battle.webm');
  await regression.close();

  const finale = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await openGame(finale);
  await importWave(finale, 100, 18, 6);
  await finale.waitForTimeout(600);
  await finale.screenshot({ path: resolve(output, 'after-finale-full-board.png') });
  await finale.getByTestId('battle-button').click();
  await finale.getByTestId('boss-entrance').waitFor();
  await finale.waitForTimeout(400);
  await finale.screenshot({ path: resolve(output, 'after-finale-entrance.png') });
  await finale.close();

  const mobile = await browser.newPage({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  await openGame(mobile);
  await mobile.waitForTimeout(600);
  await mobile.screenshot({ path: resolve(output, 'after-mobile.png') });
  const overflow = await mobile.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  await mobile.close();
  fallbackBrowser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHROME === '1' ? 'chrome' : undefined,
    args: ['--disable-webgl'],
  });
  const fallback = await fallbackBrowser.newPage({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  const cdp = await fallback.context().newCDPSession(fallback);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await openGame(fallback);
  const canvasFallback = await fallback.locator('canvas').evaluate((canvas) => Boolean(canvas.getContext('2d')));
  await fallback.getByTestId('battle-button').click();
  await fallback.getByTestId('result-overlay').waitFor();
  // Use native speed on a populated board to record the actual Canvas fallback poses.
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const canvasBoss = await fallbackBrowser.newPage({ viewport: { width: 1180, height: 880 } });
  await openGame(canvasBoss);
  await importWave(canvasBoss, 20, 12);
  await startRecording(canvasBoss);
  await canvasBoss.getByTestId('battle-button').click();
  await canvasBoss.getByTestId('boss-entrance').waitFor();
  await canvasBoss.waitForTimeout(6500);
  await canvasBoss.locator('canvas').screenshot({ path: resolve(output, 'canvas-falcon-battle.png') });
  await saveRecording(canvasBoss, 'canvas-falcon-battle.webm');
  await canvasBoss.close();
  console.log(
    JSON.stringify(
      {
        renderer,
        mobileHorizontalOverflow: overflow,
        canvasFallbackBattleFinished: canvasFallback,
        errors,
      },
      null,
      2,
    ),
  );
  if (overflow > 0 || !canvasFallback || errors.length) process.exitCode = 1;
} finally {
  await fallbackBrowser?.close();
  await browser?.close();
  await server.close();
}
