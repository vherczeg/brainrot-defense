import { describe, expect, it } from 'vitest';
import {
  mergeCharacters,
  purchaseCharacter,
  sellCharacter,
} from '../../src/game/commands/profileCommands';
import {
  CHARACTER_TYPE_IDS,
  characterStats,
  directPurchaseCost,
  maxPurchasableRank,
  purchaseValueForRank,
} from '../../src/game/domain/characters';
import {
  claimLuckyStar,
  isLuckyStarWave,
  keepLuckyStarHistory,
  offerLuckyStar,
} from '../../src/game/domain/luckyStar';
import { maxRankForProfile, recordLegendaryRanks } from '../../src/game/domain/legendaryProgress';
import { createBattleState } from '../../src/game/simulation/battle';
import {
  parseProfileFromImport,
  serializeEnvelope,
} from '../../src/persistence/import-export/saveCodec';
import { FakeRepository, makeController } from './fakeRepository';
import { NOW, oneEnemyWave, profileWith, unit } from './testFixtures';

function controlledStarWaves(profileId: string): number[] {
  return Array.from({ length: 999 }, (_, index) => index + 1).filter((wave) =>
    isLuckyStarWave(profileId, wave),
  );
}

const buyRankPricing = [
  { kind: 'laser-crocodile', base: 100 },
  { kind: 'lightning-scorpion', base: 150 },
  { kind: 'armored-rhino', base: 200 },
  { kind: 'frost-owl', base: 200 },
] as const;

const waveProgress = (wave: number) => ({
  currentWave: wave,
  unlockedWave: wave,
  completedWaves: Array.from({ length: wave - 1 }, (_, index) => index + 1),
  tutorialSeen: true,
});

describe('Ábel Szerencsecsillaga', () => {
  it('sets deterministic but varied opportunities at least twenty completed waves apart', () => {
    const firstWaves = new Set<number>();
    for (let id = 0; id < 48; id++) {
      const profileId = `star-player-${id}`;
      const scheduled = controlledStarWaves(profileId);
      expect(scheduled).toEqual(controlledStarWaves(profileId));
      expect(scheduled[0]).toBeLessThan(11);
      expect(scheduled.some((wave) => wave > 100)).toBe(true);
      firstWaves.add(scheduled[0]!);
      for (let index = 1; index < scheduled.length; index++) {
        expect(scheduled[index]! - scheduled[index - 1]!).toBeGreaterThanOrEqual(20);
        expect(scheduled[index]! - scheduled[index - 1]!).toBeLessThanOrEqual(31);
      }
    }
    expect(firstWaves.size).toBeGreaterThan(1);
  });

  it('counts expiration and offers the next scheduled star for five seconds', () => {
    const [first, second] = controlledStarWaves('test-profile');
    const original = profileWith(
      [unit('unit-1', 'laser-crocodile', 2, 0, 3)],
      waveProgress(first!),
    );
    const offered = offerLuckyStar(original, NOW);
    expect(offered.legendaryProgress?.star).toEqual({
      wave: first,
      expiresAt: NOW + 10000,
      first: true,
      used: false,
    });
    const parsed = parseProfileFromImport(serializeEnvelope(offered));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(offerLuckyStar(parsed.value, NOW + 10001)).toBe(parsed.value);
    expect(claimLuckyStar(parsed.value, 'unit-1', NOW + 10000)).toEqual({
      ok: false,
      error: 'star-unavailable',
    });
    const next = offerLuckyStar({ ...parsed.value, ...waveProgress(second!) }, NOW + 10500);
    expect(next.legendaryProgress?.star).toMatchObject({
      wave: second,
      expiresAt: NOW + 15500,
      first: false,
      used: false,
    });
    expect(next.legendaryProgress?.starsUsed).toBe(0);
  });

  it('keeps a full formation, XP and gold, rejects a max-rank target and consumes exactly once', () => {
    const first = controlledStarWaves('test-profile')[0]!;
    const army = Array.from({ length: 12 }, (_, i) =>
      unit(`unit-${i}`, 'armored-rhino', i === 1 ? 10 : 9, i % 6, 3 + Math.floor(i / 6), 2910),
    );
    const original = profileWith(army, waveProgress(first));
    const offered = offerLuckyStar(original, NOW);
    expect(claimLuckyStar(offered, 'missing', NOW + 1)).toMatchObject({ ok: false });
    expect(claimLuckyStar(offered, 'unit-1', NOW + 1)).toEqual({ ok: false, error: 'max-rank' });
    expect(offered.legendaryProgress?.star?.used).toBe(false);
    const result = claimLuckyStar(offered, 'unit-0', NOW + 9999);
    if (!result.ok) throw new Error(result.error);
    const saved = result.value.profile;
    expect(result.value.promoted).toEqual({ ...army[0], mergeRank: 10 });
    expect(saved.characters).toHaveLength(12);
    expect(saved.coins).toBe(original.coins);
    expect(saved.legendaryProgress).toMatchObject({
      starsUsed: 1,
      bestRank: 10,
      star: { used: true },
    });
    expect(claimLuckyStar(saved, 'unit-2', NOW + 9999)).toMatchObject({ ok: false });
  });

  it('reserves the offer durably, blocks practice and saves a single promotion across re-entry', async () => {
    let now = NOW;
    const first = controlledStarWaves('test-profile')[0]!;
    const initial = profileWith([unit('player', 'frost-owl', 3, 0, 3, 500)], waveProgress(first));
    const repository = new FakeRepository([initial], initial.profileId);
    const controller = makeController(repository, { now: () => now });
    await controller.initialize();
    controller.enterGame(first - 1);
    controller.offerLuckyStarOnVisibleBoard();
    expect(controller.getLuckyStarOffer()).toBeUndefined();
    controller.enterGame();
    controller.openModal('settings');
    controller.offerLuckyStarOnVisibleBoard();
    expect(controller.getSnapshot().activeProfile?.legendaryProgress).toBeUndefined();
    controller.closeModal();
    controller.offerLuckyStarOnVisibleBoard();
    expect(controller.getLuckyStarOffer()).toBeUndefined();
    await repository.settle();
    expect(controller.getLuckyStarOffer()?.expiresAt).toBe(NOW + 10000);
    const reloaded = makeController(repository, { now: () => now });
    await reloaded.initialize();
    reloaded.enterGame();
    now += 9000;
    reloaded.offerLuckyStarOnVisibleBoard();
    expect(reloaded.getLuckyStarOffer()?.expiresAt).toBe(NOW + 10000);
    reloaded.useLuckyStar('player');
    reloaded.useLuckyStar('player');
    await repository.settle();
    expect(repository.lastSaved?.characters[0]).toMatchObject({ mergeRank: 4, totalXp: 500 });
    expect(repository.lastSaved?.legendaryProgress?.starsUsed).toBe(1);
    expect(repository.lastSaved?.legendaryProgress?.star?.used).toBe(true);
  });

  it('keeps the latest star history when an older save replaces the same profile', async () => {
    const first = controlledStarWaves('test-profile')[0]!;
    const original = profileWith([unit('unit-1', 'frost-owl', 5, 0, 3)], waveProgress(first));
    const earned = claimLuckyStar(offerLuckyStar(original, NOW), 'unit-1', NOW + 100);
    if (!earned.ok) throw new Error(earned.error);
    const repo = new FakeRepository([earned.value.profile], original.profileId);
    const controller = makeController(repo, { now: () => NOW + 300 });
    await controller.initialize();
    expect(await controller.prepareImport(serializeEnvelope(original), 'earlier-save.json')).toBe(
      true,
    );
    await controller.confirmImport();
    controller.offerLuckyStarOnVisibleBoard();
    controller.useLuckyStar('unit-1');
    const snapshot = controller.getSnapshot().activeProfile!;
    expect(snapshot.characters[0]?.mergeRank).toBe(5);
    expect(snapshot.legendaryProgress).toMatchObject({
      starsUsed: 1,
      star: { used: true, expiresAt: NOW + 10000 },
    });
    const earlier = keepLuckyStarHistory({ ...original, ...waveProgress(1) }, earned.value.profile);
    expect(parseProfileFromImport(serializeEnvelope(earlier)).ok).toBe(true);
    expect(
      keepLuckyStarHistory({ ...original, profileId: 'independent' }, earned.value.profile)
        .legendaryProgress,
    ).toBeUndefined();
  });

  it('does not reissue an expired offer after a surrendered battle or reload', async () => {
    const first = controlledStarWaves('test-profile')[0]!;
    const initial = profileWith([unit('player', 'frost-owl', 6, 0, 3)], waveProgress(first));
    let now = NOW;
    const repository = new FakeRepository([initial], initial.profileId);
    const controller = makeController(repository, { now: () => now });
    await controller.initialize();
    controller.enterGame();
    controller.offerLuckyStarOnVisibleBoard();
    await repository.settle();
    controller.startBattle();
    expect(controller.getLuckyStarOffer()).toBeUndefined();
    controller.surrenderBattle();
    now += 15000;
    controller.offerLuckyStarOnVisibleBoard();
    controller.useLuckyStar('player');
    expect(controller.getSnapshot().activeProfile?.characters[0]?.mergeRank).toBe(6);
    expect(controller.getLuckyStarOffer()?.expiresAt).toBe(NOW + 10000);
  });
});

describe('Legendás rangok és közvetlen vásárlás', () => {
  it('unlocks two merge steps for every type at wave 101, including while practicing', async () => {
    for (const kind of CHARACTER_TYPE_IDS) {
      const army = [unit('unit-1', kind, 10, 0, 3, 110), unit('unit-2', kind, 10, 1, 3, 220)];
      const original = profileWith(army, {
        ...waveProgress(100),
        completedWaves: Array.from({ length: 100 }, (_, i) => i + 1),
      });
      expect(maxRankForProfile(original)).toBe(10);
      expect(mergeCharacters(original, 'unit-1', 'unit-2')).toEqual({
        ok: false,
        error: 'max-rank',
      });
      const repo = new FakeRepository([original], original.profileId);
      const controller = makeController(repo);
      await controller.initialize();
      controller.enterMultiverse();
      controller.enterGame(50);
      expect(controller.getSnapshot().practiceWaveId).toBe(50);
      expect(controller.getPrepView().maxRank).toBe(12);
      controller.dragUnitToCell('unit-1', 1, 3);
      const merged = controller.getSnapshot().activeProfile;
      expect(merged?.characters).toMatchObject([{ typeId: kind, mergeRank: 11, totalXp: 330 }]);
      expect(merged?.legendaryProgress?.bestRank).toBe(11);
      const second = {
        ...merged!,
        characters: [...merged!.characters, unit('unit-50', kind, 11, 0, 3, 111)],
      };
      const mythic = mergeCharacters(second, merged!.characters[0]!.id, 'unit-50', NOW);
      if (!mythic.ok) throw new Error(mythic.error);
      expect(mythic.value.merged).toMatchObject({ mergeRank: 12, totalXp: 441 });
      expect(mythic.value.profile.legendaryProgress?.bestRank).toBe(12);
    }
  });

  it('allows a star to promote ranks ten and eleven only beyond the campaign', () => {
    const wave = controlledStarWaves('test-profile').find((id) => id > 100)!;
    for (const rank of [10, 11, 12]) {
      const base = profileWith(
        [unit('player', 'frost-owl', rank, 0, 3, 16200), unit('other', 'frost-owl', 2, 1, 3)],
        waveProgress(wave),
      );
      const outcome = claimLuckyStar(offerLuckyStar(base, NOW), 'player', NOW + 300);
      if (rank === 12) expect(outcome).toEqual({ ok: false, error: 'max-rank' });
      else
        expect(outcome.ok && outcome.value.promoted).toMatchObject({
          mergeRank: rank + 1,
          totalXp: 16200,
        });
    }
  });

  it('keeps legendary records after sale and validates imports against the unlocked cap', () => {
    const characters = Array.from({ length: 18 }, (_, i) =>
      unit(`unit-${i}`, 'armored-rhino', 12, i % 6, 3 + Math.floor(i / 6)),
    );
    const full = recordLegendaryRanks(
      profileWith(characters, { ...waveProgress(111), expansionCells: 6, coins: 100 }),
    );
    expect(full.legendaryProgress).toMatchObject({ bestRank: 12, mythicArmy: true });
    const sold = sellCharacter(full, 'unit-0', NOW);
    if (!sold.ok) throw new Error(sold.error);
    const loaded = parseProfileFromImport(serializeEnvelope(sold.value.profile));
    expect(loaded.ok && loaded.value.legendaryProgress).toMatchObject({
      bestRank: 12,
      mythicArmy: true,
    });
    expect(
      parseProfileFromImport(serializeEnvelope(profileWith([characters[0]!], waveProgress(100)))),
    ).toMatchObject({ ok: false });
  });

  it.each(buyRankPricing)(
    'charges the original and premium prices for $kind at every rank',
    ({ kind, base }) => {
      for (let rank = 1; rank <= 12; rank++) {
        expect(purchaseValueForRank(kind, rank)).toBe(base * 2 ** (rank - 1));
        expect(directPurchaseCost(kind, rank)).toBe(
          base * 2 ** (rank - 1) * (rank === 1 ? 1 : 1.5),
        );
      }
    },
  );

  it('caps ranks by the current strongest unit of that type, with no free XP or changed failed state', () => {
    const profile = profileWith(
      [
        unit('r-1', 'armored-rhino', 12, 0, 3),
        unit('r-2', 'armored-rhino', 6, 3, 4),
        unit('c-1', 'laser-crocodile', 4, 1, 3),
      ],
      { ...waveProgress(110), coins: 900_000 },
    );
    expect(maxPurchasableRank(profile, 'laser-crocodile')).toBe(4);
    expect(maxPurchasableRank(profile, 'frost-owl')).toBe(1);
    for (const rank of [0, 5, 12, 2.5, NaN]) {
      expect(purchaseCharacter(profile, 'laser-crocodile', NOW, rank)).toEqual({
        ok: false,
        error: 'rank-unavailable',
      });
    }
    const sale = sellCharacter(profile, 'r-1', NOW);
    expect(sale.ok && maxPurchasableRank(sale.value.profile, 'armored-rhino')).toBe(6);
    const cost = directPurchaseCost('armored-rhino', 12);
    expect(purchaseCharacter({ ...profile, coins: cost - 1 }, 'armored-rhino', NOW, 12)).toEqual({
      ok: false,
      error: 'insufficient-coins',
    });
    const purchased = purchaseCharacter(profile, 'armored-rhino', NOW, 12);
    if (!purchased.ok) throw new Error(purchased.error);
    expect(purchased.value.profile.coins).toBe(profile.coins - cost);
    expect(purchased.value.purchased.totalXp).toBe(0);
    const sameRank = unit('r-3', 'armored-rhino', 11, 5, 4);
    const manual = mergeCharacters(
      { ...profile, characters: [sameRank, { ...sameRank, id: 'r-4', col: 3 }] },
      'r-3',
      'r-4',
      NOW,
    );
    if (!manual.ok) throw new Error(manual.error);
    const statsA = createBattleState([purchased.value.purchased], oneEnemyWave()).units[0]!;
    const statsB = createBattleState([manual.value.merged], oneEnemyWave()).units[0]!;
    expect(statsA.attack).toBe(statsB.attack);
    expect(statsA.maxHp).toBe(statsB.maxHp);
    const full = profileWith(
      Array.from({ length: 12 }, (_, i) =>
        unit(`unit-${i}`, 'armored-rhino', 12, i % 6, 3 + Math.floor(i / 6)),
      ),
      { ...waveProgress(110), coins: 900000 },
    );
    expect(purchaseCharacter(full, 'armored-rhino', NOW, 12)).toEqual({
      ok: false,
      error: 'board-full',
    });
  });

  it('keeps the original progression through ten and adds a gentler legendary curve', () => {
    const gold = characterStats('laser-crocodile', 10, 0);
    const legendary = characterStats('laser-crocodile', 11, 0);
    const mythic = characterStats('laser-crocodile', 12, 0);
    expect(gold.attack).toBe(Math.round(12 * 1.45 ** 9));
    expect(gold.maxHp).toBe(Math.round(100 * 1.5 ** 9));
    expect(legendary.attack / gold.attack).toBeCloseTo(1.24, 2);
    expect(mythic.maxHp / legendary.maxHp).toBeCloseTo(1.27, 2);
  });
});
