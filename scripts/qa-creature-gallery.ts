import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { CHARACTER_DEFINITIONS } from '../src/game/domain/characters';
import { ENEMY_DEFINITIONS } from '../src/game/domain/enemies';
import { MAX_MERGE_RANK, type CharacterTypeId, type EnemyTypeId } from '../src/game/domain/types';
import { definitiveAppearance } from '../src/game/rendering/definitiveSprites';

const output = resolve(process.argv[2] ?? 'test-results/creature-gallery');
const heroes = Object.keys(CHARACTER_DEFINITIONS) as CharacterTypeId[];
const enemies = Object.keys(ENEMY_DEFINITIONS) as EnemyTypeId[];
const ranks = Array.from({ length: MAX_MERGE_RANK }, (_, index) => index + 1);
const heroRows = heroes.map((kind) => ({
  name: CHARACTER_DEFINITIONS[kind].nameHu,
  cards: ranks.map((rank) => ({ rank, appearance: definitiveAppearance(kind, rank) })),
}));
const enemyCards = enemies.map((kind) => ({
  ...ENEMY_DEFINITIONS[kind],
  appearance: definitiveAppearance(kind),
}));
const appearances = new Map(
  [...heroRows.flatMap((row) => row.cards), ...enemyCards].map(({ appearance }) => [
    appearance.textureKey,
    appearance,
  ]),
);

async function inlineWebp(asset: string) {
  const contents = await readFile(resolve('dist', asset));
  return `data:image/webp;base64,${contents.toString('base64')}`;
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROME === '1' ? { channel: 'chrome' } : {},
);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const sources = await Promise.all(
    [...appearances.values()].map(async (appearance) => ({
      key: appearance.textureKey,
      portrait: await inlineWebp(appearance.portraitPath),
      texture: await inlineWebp(appearance.spritePath),
      idleFrame: appearance.idleFrame,
      sheet: appearance.sheet,
    })),
  );
  const idleImages = new Map(
    await page.evaluate(async (skins) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 144;
      const ctx = canvas.getContext('2d')!;
      const decode = async (url: string) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      };
      return Promise.all(
        skins.map(async ({ key, portrait, texture, idleFrame, sheet }) => {
          const [face, body] = await Promise.all([decode(portrait), decode(texture)]);
          if (
            face.width !== 192 ||
            face.height !== 192 ||
            body.width !== (sheet ? 864 : 144) ||
            body.height !== (sheet ? 720 : 144)
          ) {
            throw new Error(`Invalid portrait or sheet dimensions for ${key}`);
          }
          ctx.clearRect(0, 0, 144, 144);
          ctx.drawImage(
            body,
            (idleFrame % 6) * 144,
            Math.floor(idleFrame / 6) * 144,
            144,
            144,
            0,
            0,
            144,
            144,
          );
          const data = ctx.getImageData(0, 0, 144, 144).data;
          const opaque = data.filter((value, index) => index % 4 === 3 && value >= 128).length;
          if (opaque < 500 || opaque > 144 * 120)
            throw new Error(`Invalid alpha coverage for ${key}`);
          return [key, canvas.toDataURL('image/webp', 0.9)] as const;
        }),
      );
    }, sources),
  );
  const portraits = new Map(sources.map(({ key, portrait }) => [key, portrait]));
  const card = (key: string, label: string, tier = 1) => `<figure class="tier-${tier}">
    <figcaption>${label}</figcaption>
    <img alt="Portré" width="82" height="82" src="${portraits.get(key)}">
    <img alt="Harctéri alapképkocka" width="82" height="82" src="${idleImages.get(key)}">
  </figure>`;
  const html = `<!doctype html>
<html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Brainrot Defense – Karaktergaléria</title><style>
  *{box-sizing:border-box}
  body{margin:0;background:#101b25;color:#eff5f5;font:16px system-ui}
  main{max-width:1450px;margin:auto;padding:28px}
  h1{font-size:30px;margin:0 0 8px} h2{margin:24px 0 10px;font-size:19px}
  p{margin:0 0 12px;color:#c5d5db}
  .scroll{overflow-x:auto}.ranks,.enemies{display:grid;gap:8px;grid-template-columns:repeat(10,minmax(84px,1fr))}
  .enemies{grid-template-columns:repeat(auto-fit,minmax(126px,1fr))}
  figure{margin:0;border:1px solid #477070;border-radius:10px;padding:5px;text-align:center;background:#182a34}
  figure.tier-4{border-color:#47aa9c}figure.tier-8{border-color:#e4b85c}
  figcaption{font-size:13px;font-weight:650;min-height:20px;align-content:center}
  .enemies figcaption{height:40px}
  img{display:block;margin:auto;object-fit:contain}
  img+img{border-top:1px solid #38585d;background:radial-gradient(ellipse,#34584c,transparent)}
</style></head><body><main>
  <h1>Brainrot Defense – Karaktergaléria</h1>
  <p>Minden kártyán felül a játékban használt portré, alul a harctéri textúra alapképkockája látható.</p>
  <p>A páncél a 4. és 8. rangon változik. Az 1–100. XP-szint a képességeket és a szintjelzést módosítja.</p>
  ${heroRows
    .map(
      ({ name, cards }) => `<section><h2>${name}</h2><div class="scroll"><div class="ranks">
    ${cards.map(({ rank, appearance }) => card(appearance.textureKey, `${rank}. rang`, appearance.tier)).join('')}
  </div></div></section>`,
    )
    .join('')}
  ${[true, false]
    .map(
      (boss) => `<section><h2>${boss ? 'Főellenfelek' : 'Ellenfelek'}</h2><div class="enemies">
    ${enemyCards
      .filter((enemy) => enemy.isBoss === boss)
      .map(({ nameHu, appearance }) => card(appearance.textureKey, nameHu))
      .join('')}
  </div></section>`,
    )
    .join('')}
</main></body></html>`;
  await writeFile(resolve(output, 'karaktergaleria.html'), html);
  await page.setContent(html);
  await page.evaluate(() => Promise.all(Array.from(document.images, (image) => image.decode())));
  await page.screenshot({ path: resolve(output, 'karaktergaleria.png'), fullPage: true });
  console.log(
    `Checked ${heroRows.length * ranks.length} ranks, ${enemies.length} enemies and ${appearances.size} distinct skins.`,
  );
} finally {
  await browser.close();
}
