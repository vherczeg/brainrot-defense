# Gameplay rules (M4)

## Board

- Grid: 6 columns × 5 rows.
- Enemy deployment area: rows 1–3 (0-based indices 0–2).
- Allied deployment area: rows 4–5 (0-based indices 3–4), 12 cells.
- Player units occupy exactly one allied cell each.
- Wave definitions place enemies in the enemy area. Battle copies of units may move freely across
  the battlefield; persistent positions never leave the allied area.

Coordinates in code are 0-based (`col`, `row`). Hungarian UI labels are 1-based.

## Preparation

- Preparation has no timer and no forced battle.
- The player may buy, move, merge, inspect, pause, and change settings indefinitely.
- The player may tap-to-select and tap an empty allied cell to move, or drag a unit.
- A drag onto an allied unit swaps their positions if the pair cannot merge. Compatible pairs merge.
- Drops in the enemy area, on a locked expansion cell, or outside the board leave the formation unchanged.
- Enemy wave composition is previewed before the battle.

## Two progression dimensions

### Merge rank (1–10)

Merge rank is the evolution dimension. It is increased only by merging two characters of the same
type and rank.

Two characters can merge only if all are true:

1. same `typeId`;
2. same `mergeRank`;
3. rank is below the cap (`MAX_MERGE_RANK = 10`);
4. both exist in the active player's persistent army;
5. the interaction refers to two distinct units;
6. the game is in the preparation phase.

Character levels **do not** have to match. For example, a rank 3 / level 12 Laser Crocodile and a
rank 3 / level 8 Laser Crocodile merge into a rank 4 character with their combined XP.

On success:

- exactly two units are removed;
- exactly one new unit is created with `mergeRank + 1`, same type;
- the new unit occupies the **target** unit's cell;
- the new unit's XP is `min(MAX_CHARACTER_XP, xpA + xpB)`;
- a new unique ID is allocated;
- `nextCharacterId` advances;
- `lastSavedAt` updates;
- the transition is atomic and persisted.

At rank 10, merging is rejected and both units are kept. A unit cannot merge with itself. Duplicate
events are safe: after the first successful merge those IDs no longer exist, so a repeated command
fails.

Merging is intentionally the most powerful progression step: each rank multiplies attack by
`1.45` and HP by `1.5`, while XP levels add a smaller linear bonus.

### Character level (1–100, derived from XP)

The character level is never stored as an independent field. It is calculated from lifetime XP:

```text
xpRequiredForLevel(level) = 25 * (level - 1)^2
```

| Level | XP required |
| ----: | ----------: |
|     1 |           0 |
|     2 |          25 |
|    10 |       2 025 |
|    50 |      60 025 |
|   100 |     245 025 |

- XP is a nonnegative safe integer and is capped at `245 025`.
- Exactly hitting a threshold gives that level; one XP below stays on the previous level.
- `totalXp` is clamped to `0..245 025`; negative or non-finite inputs are normalized safely.
- Negative XP awards do nothing. XP is never averaged or replaced by the higher of two levels.
- At level 100, further XP is discarded. The UI shows `MAX. SZINT`.

## Combat XP rewards

XP is granted after victory, and partial combat XP is granted for a limited number of genuine defeats. Surrender grants nothing.

```text
baseWaveXp(wave) = 60 + 15 * wave
```

| Wave | Base XP per participating character |
| ---: | ----------------------------------: |
|    1 |                                  75 |
|    5 |                                 135 |
|   10 |                                 210 |

- First victory of a wave: each participant receives the full base XP.
- Repeat victory of an already completed wave: each participant receives `floor(base * 0.25)`.
  Replay is not exposed in the current UI; this rule is implemented and tested for a later
  wave-selector milestone.
- Defeat grants 20% of the wave's applicable victory XP to every battle participant for the first three XP-rewarded defeats of that wave. Further defeats grant gold only. Surrender grants **0 XP**.
- The participating persistent character IDs are captured when the battle starts. XP is applied
  to that roster only, even if the temporary battle copy died or the persistent formation changes
  later.
- Acquiring a character after the battle started does not grant XP for that battle.
- Persistent characters are never removed because of a combat death.
- XP is awarded exactly once per resolved battle. The result action advances to preparation; it
  cannot re-award XP. Reloading a completed battle does not repeat the grant.
- Coin rewards and XP rewards remain independent. A completed wave grants its first-clear coins
  once; a replay may still grant reduced XP without granting coins again.
- If the coin cap prevents a first-clear reward, the wave still completes and XP is granted; the
  player sees a coin-overflow notice.

## Character stats

```text
attack = round(baseAttack * 1.45^(mergeRank - 1) * (1 + 0.035 * (characterLevel - 1)))
maxHp  = round(baseHp     * 1.5 ^(mergeRank - 1) * (1 + 0.04  * (characterLevel - 1)))
```

- Rank is clamped to `1..10`; XP is normalized to `0..245 025`.
- Stats are rounded and clamped to `1..1_000_000_000` to avoid overflow.
- Attack interval, range, movement speed, chain behavior, and type do not change with rank or level.
- The same `characterStats` function feeds the UI inspector, shop preview, battle simulation, army
  power calculation, and balance simulation, so the multipliers are applied exactly once.
- Visuals add a merge-rank badge, increasing glow, and an original larger character drawing. The
  character's XP level is shown separately in the inspector.

### M0.1 migration balance note (M1.4 playtesting)

M0.1 scaled a unit's attack by `1.65^(level - 1)` while using its level as the merge rank. M1.1
keeps the same rank but uses the agreed merge-rank formula `1.45^(mergeRank - 1)` for attack (HP
still uses `1.5`). A migrated character therefore keeps its rank, IDs, position, coins and wave
progress, but its attack is lower than the old M0.1 stat at the same historical level. This is a
deliberate formula change, not a bug and not a reason to rewrite old saves. It is recorded as an
M1.4 balance/playtesting item; M1.1 must not silently change the agreed progression formulas.

### Characters

| ID                   | Hungarian name | Role              | Cost |  HP | ATK | Interval | Range | Special                                                                            |
| -------------------- | -------------- | ----------------- | ---: | --: | --: | -------: | ----: | ---------------------------------------------------------------------------------- |
| `laser-crocodile`    | Lézer Krokodil | Ranged damage     |  100 | 100 |  12 |    1.0 s |   3.0 | Laser projectile                                                                   |
| `lightning-scorpion` | Villám Skorpió | Area/chain damage |  150 |  80 |   8 |    1.5 s |   2.5 | Chains to 1 extra enemy for 60% damage within 1.6 grid units of the primary target |

## Enemies

| ID                      | Hungarian name        |   HP | ATK | Interval | Speed | Range | Armor |
| ----------------------- | --------------------- | ---: | --: | -------: | ----: | ----: | ----: |
| `mini-brainrot`         | Mini Brainrot         |   55 |   7 |    1.2 s |  1.05 |   1.0 |    0% |
| `armored-slug`          | Páncélozott Csiga     |  150 |   9 |    1.6 s |   0.5 |   1.0 |   35% |
| `shadow-runner`         | Árny Futó             |   80 |   9 |    0.9 s |   1.7 |   1.0 |    0% |
| `mega-brainrot-gorilla` | Mega Brainrot Gorilla | 1800 |  36 |    1.4 s |  0.55 |   1.2 |   25% |
| `green-venom-falcon`    | Zöld Méreg Sólyom     | 1700 |  36 |   1.15 s |   0.8 |   1.2 |   15% |

Enemy stat scaling per level: HP × `1.35^(level-1)`, ATK × `1.28^(level-1)` for ordinary enemies.
Bosses use their own growth values: Gorilla `1.35` HP / `1.28` ATK, Falcon `1.38` HP / `1.30` ATK.
The bosses are visually larger, have `isBoss`, and use wave-defined levels: Gorilla L3 on wave 10,
Falcon L6 on wave 20.

### Boss encounters

- **Wave 10 – Mega Brainrot Gorilla:** 3 281 HP, 59 ATK, 25% armor. It is a durable milestone
  supported by two Mini Brainrots and an Armored Slug. A narrow four-unit army can be focused down;
  a wider formation with several ranged attackers performs much better.
- **Wave 20 – Zöld Méreg Sólyom:** 8 508 HP, 134 ATK, 15% armor, six supporting enemies. Ábel's
  mechanics are unchanged: black-talon melee, poison over time, a spinning shield, spin aura
  damage, ranged shield-breaking with a 50% spin slow, and a two-second earthquake freeze on
  arrival. The battle is balanced around roughly 8–12 developed units with enough ranged damage to
  break the shield and enough spacing to survive poison and spin pressure.

## Economy

- Starting coins: **350**.
- Starting army: 2 × rank 1 Lézer Krokodil, 1 × rank 1 Villám Skorpió, all at 0 XP.
- Purchases create rank 1, level 1 units in the first empty allied cell (row-major order).
- Purchases validate funds and free space before any mutation.
- A full board blocks purchasing; the player can merge or sell a selected unit to free a cell.
- Wave coin rewards are claimable once per wave. A replay gives **35%** of the listed first-clear reward, so farming remains useful but cannot replace advancing.
- Defeat grants **50 vigaszdíj coins**. Units are never lost, and retries are free.
- Each profile and wave has a persistent defeat-XP counter. The first three genuine defeats grant
  20% of the applicable victory XP; the fourth and later defeats grant 50 coins and no XP. Normal
  and Hard share the same counter, while each wave has its own counter.
- Surrender, abandoning, refreshing during combat, and quitting to the menu grant no defeat reward.
- Coins have a hard persistence bound of **1,000,000,000**. A reward or comfort grant that would
  exceed it is rejected with a visible error; the profile is left unchanged and remains saveable.

### Selling units

- Selling is available only in preparation, and only for the friendly unit the player selected.
  The confirmation dialog always targets that exact unit; enemies and unselected units cannot be
  sold.
- Selling requires confirmation. The safe default is cancellation (`Mégse`); the destructive
  `Eladás` action must be chosen explicitly. The dialog shows the unit name, merge rank, character
  level, and the exact refund before confirmation.
- The refund is based on the unit's **merge investment**, not its current stats or XP level:

```text
purchaseValueForRank(rank) = baseCost * 2^(rank - 1)
sellRefund(rank)           = floor(purchaseValueForRank(rank) * 0.5)
```

| Rank | Laser Crocodile invested | Refund | Lightning Scorpion invested | Refund |
| ---: | -----------------------: | -----: | --------------------------: | -----: |
|    1 |                      100 |     50 |                         150 |     75 |
|    2 |                      200 |    100 |                         300 |    150 |
|    3 |                      400 |    200 |                         600 |    300 |
|    4 |                      800 |    400 |                       1 200 |    600 |
|   10 |                   51 200 | 25 600 |                      76 800 | 38 400 |

- XP and character level add no gold value, so levelling a unit cannot be used to farm refunds.
- Selling two rank-1 units gives the same refund as merging them and selling the rank-2 result
  (`50 + 50 = 100` for Laser Crocodile). Buying and immediately selling always loses half the
  purchase price, so buy/sell and merge/sell cycles cannot create gold.
- A successful sale removes exactly one unit, adds the integer refund exactly once, frees its cell,
  clears the selection, and is autosaved through the same profile write queue as other gameplay
  actions.
- Selling clears the merge UNDO stack. This conservative policy guarantees that a later UNDO can
  never resurrect a sold unit, duplicate a character, or restore a stale board position. UNDO
  becomes empty after a sale.
- A persistence error is reported visibly and can be retried with the normal save path; the domain
  transaction itself is still applied exactly once, so no duplicate unit or refund is produced.

### Waves

| Wave | Name                  | Enemies                                               | Reward |
| ---: | --------------------- | ----------------------------------------------------- | -----: |
|    1 | Első kopogás          | 2 × Mini L1                                           |    120 |
|    2 | Több kis szörny       | 3 × Mini L1                                           |    145 |
|    3 | Páncélos vendég       | 2 × Mini L1, 1 × Csiga L1                             |    170 |
|    4 | Gyors lábak           | 2 × Mini L2, 2 × Futó L1                              |    195 |
|    5 | Vegyes had            | 2 × Mini L1, 1 × Csiga L1, 2 × Futó L2                |    225 |
|    6 | Erősödő sereg         | 3 × Mini L4, 1 × Csiga L3                             |    255 |
|    7 | Acélfal               | 2 × Csiga L3, 2 × Mini L3                             |    285 |
|    8 | Árny roham            | 4 × Futó L3, 1 × Mini L3                              |    315 |
|    9 | Káosz kapuja          | 3 × Mini L4, 2 × Csiga L3, 1 × Futó L4                |    350 |
|   10 | Mega Brainrot Gorilla | 1 × Gorilla L3, 2 × Mini L3, 1 × Csiga L2             |    500 |
|   11 | Káosz utórezgés       | 3 × Mini L5, 1 × Csiga L4                             |    425 |
|   12 | Árny vihar            | 4 × Futó L5, 1 × Mini L5                              |    475 |
|   13 | Vastag fal            | 2 × Csiga L5, 3 × Mini L5, 1 × Futó L5                |    525 |
|   14 | Kettős szorítás       | 2 × Mini L5, 2 × Csiga L5, 2 × Futó L6                |    575 |
|   15 | Sűrű raj              | 3 × Mini L6, 2 × Csiga L5, 1 × Futó L5, 1 × Futó L6   |    625 |
|   16 | Mérges hullám         | 4 × Mini L6, 2 × Csiga L6, 2 × Futó L6                |    675 |
|   17 | Hétpróbás             | 4 × Mini L6, 2 × Csiga L6, 1 × Futó L6, 1 × Futó L7   |    725 |
|   18 | Acél és árnyék        | 4 × Mini L6, 2 × Csiga L6, 1 × Futó L6, 2 × Futó L7   |    775 |
|   19 | A sólyom árnyéka      | 4 × Mini L7, 2 × Csiga L6, 3 × Futó L6, 1 × Futó L7   |    825 |
|   20 | Zöld Méreg Sólyom     | 1 × Sólyom L6, 2 × Mini L6, 2 × Csiga L6, 1 × Futó L6 |   1200 |

Exact positions are data in `src/game/domain/waves.ts` and are validated by tests. First-clear
rewards total **9 385**; replays use 35% of the listed value. The wave 10→11 transition drops back
to the ordinary curve after the boss premium, preventing a permanent post-boss reward inflation.

### Difficulty modes (M3.6)

- **Normál** is the default for every profile, including migrated v1/v2/v3 saves.
- **Nehéz** applies global enemy multipliers after normal level scaling:
  - enemy HP ×1.40;
  - enemy attack ×1.20.
- Multipliers apply to every enemy, including both bosses.
- Armor, speed, range, attack intervals, ability durations, cooldowns, and all Green Venom Falcon
  mechanics remain unchanged. Poison and spin-aura damage scale only because they derive from the
  scaled attack value.
- Gold and XP rewards are identical in both modes. Completed-wave progress is shared per profile.
- Difficulty can be selected only during preparation and is captured when a battle starts. It is
  stored in `settings.difficulty` and persists across reloads and profile switches.

### M3.4.2 approved early/mid curve

- Wave 3 adds a level-2 Mini Brainrot and upgrades the Slug to L2.
- Wave 4 upgrades both runners to L2, so an untouched starting army can no longer coast through it.
- Wave 5 upgrades both minions and the Slug to L2.
- Wave 7 gains a third Mini Brainrot L3, removing the DPS dip after wave 6.
- Wave 11 gains a Mini Brainrot L4 and a Shadow Runner L4, so it is stronger than wave 9 again.
- Wave 17 gains a fifth Mini Brainrot L6, smoothing the jump into wave 18.
- All rewards, defender stats, prices, XP, saves, bosses, and Green Venom Falcon mechanics are
  unchanged.
- **M3.6 late-wave smoothing:** wave 18 removes one Shadow Runner L7; wave 19 removes one Shadow
  Runner L7 and downgrades another to L6. Wave 20 is unchanged.

### The 100-wave campaign (M4)

- Waves 21–100 extend the campaign in **ten chapters** of ten waves each (1–10: A káosz kapuja,
  11–20: Méreg az égen, 21–30: A rozsda földje, 31–40: Vihar éjszakája, 41–50: A mocsár királya,
  51–60: Az árnyék trónja, 61–70: Iker káosz, 71–80: A lávafolyosó, 81–90: A sárkány tornya,
  91–100: A végső kapu). The chapter name is shown on the wave preview.
- Every tenth wave is a **mandatory boss wave** (10, 20, 30, …, 100). The first 20 waves, their
  rewards, enemy lists and both original bosses are untouched.
- Ordinary rewards grow linearly from 850 (wave 21) to 2 800 (wave 99); boss waves pay a ~1.45×
  premium and the finale pays 5 000. Replays always pay 35%.
- **Wave modifiers** change a wave's rules and are announced on the wave preview:
  Vihar (allies attack 15% slower), Őrjöngés (enemy attack +20%), Sebes szél (enemy move +35%),
  Vastag páncél (enemy armor +0.05, capped at 0.9), Aranyláz (rewards ×1.5) and Sűrű köd
  (allies move 20% slower). Modifiers are deterministic wave data, never random.
- **Surprise bosses:** each 20-wave block contains exactly one hidden surprise-boss wave
  (5 per full run), chosen deterministically from the profile id. It never replaces a mandatory
  boss wave and never appears in waves 1–11. The surprise boss fights alone, pays 1.5× the wave
  reward, and is announced as "MEGLEPETÉS FŐELLENSÉG" on the preview. Losing does not change the
  selection; reloading does not reroll it.

### New characters (M4)

| Character      | Cost | Role           | Special                                                   |
| -------------- | ---: | -------------- | --------------------------------------------------------- |
| Lézer Krokodil |  100 | Ranged damage  | laser shots from range 3                                  |
| Villám Skorpió |  150 | Area damage    | chain lightning; breaks phase shift; arcs back when alone |
| Páncél Rinó    |  200 | Tank           | 30% armor; splash damage to nearby enemies                |
| Fagy Bagoly    |  200 | Support sniper | slows the victim's attack/move; breaks phase shift        |

All four use the same merge-rank (1–10) and XP-level (1–100) progression. Rank growth is
×1.45 attack / ×1.5 HP per rank; level growth is +3.5% attack / +4% HP per level.

### New enemies and boss mechanics (M4)

New regular enemies (from wave 22 onward): Méreg Darázs (ranged poison), Kő Varangy (thorns),
Vihar Varjú (chain lightning), Pajzs Rák (armor aura), Gyógy Gomba (heals allies), Köpködő Csiga
(ranged), Tükör Moly (phase shift – lightning/frost breaks it), Káosz Manó (very fast),
Bomba Manó (explodes on death) and Óriás Bogár (tank with enrage).

New boss mechanics, all deterministic and telegraphed with status texts:

- **Thorns** – melee attackers take a fraction of the thorned enemy's attack back.
- **Phase shift** – damage taken ×0.3 while active; lightning and frost attacks break it and
  start the cooldown.
- **Summon** – spawns minions at fixed cells on a timer, capped per battle.
- **Enrage** – one or more HP thresholds raise attack (and sometimes armor) with an "FELDÜHÖDÖTT!"
  announcement.
- **Explode** – on death, deals AoE damage around the unit.
- **Stun** – freezes the nearest ally briefly.
- **Heal** – restores the most wounded ally in range.
- **Armor aura** – nearby allies gain armor (additive, capped at 0.9).

### Army upgrades (M4)

A permanent upgrade shop ("Sereg fejlesztése") offers two gold sinks, both capped at level 25:

- **Sereg ereje:** +5% attack to every unit per level; cost 75 × (level+1)^1.5, rounded to 10.
- **Sereg szíve:** +5% HP to every unit per level; cost 60 × (level+1)^1.5, rounded to 10.

Upgrades apply at battle creation, affect every character and every rank, and are stored in the
existing `upgrades` save field (validated, backward compatible).

### Four difficulty modes (M4)

| Mode     | Enemy HP | Enemy attack | Comfort on defeat |
| -------- | -------: | -----------: | ----------------: |
| Könnyű   |     ×0.8 |         ×0.8 |                70 |
| Normál   |     ×1.0 |         ×1.0 |                50 |
| Nehéz    |     ×1.4 |         ×1.2 |                30 |
| Végtelen |     ×1.7 |        ×1.35 |                20 |

Victory gold and XP are identical in every mode. The mode is stored in `settings.difficulty`
and persists per profile. Old saves with normal/hard load unchanged.

On waves 1–10, Nehéz applies 72% of its listed bonus above Normal and Végtelen applies 64%.
The bonus increases each wave from 11 until it reaches the listed multiplier at wave 40.
Summoned units use the difficulty multiplier of the current wave.

### Wave-100 finale

The Mega Káosz Király (wave 100) fights in three enrage phases, summons Mini Brainrots, stuns
and explodes on death. Beating wave 100 shows the campaign-complete screen; the campaign stays
replayable at 35% rewards with no further progress gates.

## Combat simulation

- Fixed step: **1/30 s**. The accumulator is fed real elapsed time (clamped to 250 ms). At most 20
  ticks are processed per advance. Excess catch-up time is discarded to avoid a spiral.
- 1× and 2× battle speed scale simulated time, not tick size. The final outcome is identical.
- Rendering rate has no influence on the simulation; tests compare 5 ms and 50 ms frame feeding.
- Damage is applied synchronously at the attack tick. Projectile/beam visuals are cosmetic.
- A 90-second simulation limit ends the battle as a defeat if neither side has been eliminated.
- Persistent characters are copied into battle entities using their rank/XP-derived stats. Death
  in battle never deletes a persistent character.

### Action order

1. Decrement cooldowns by the fixed step.
2. Process living units in stable ascending ID order.
3. For each unit, acquire the nearest living opponent (Euclidean distance, lowest ID on ties).
4. If the target is outside range, move toward it by `moveSpeed * dt`, stopping at range.
5. Otherwise, if cooldown is ready, attack.
6. After all units, check victory/defeat/timeout.

Enemy IDs (`enemy-…`) sort before ally IDs (`unit-…`), so enemies act first in the current stable
ordering. This is explicit and tested; future balance changes can adjust IDs/order only with tests.

### Damage

- Base damage is the attacker's current attack.
- Armor mitigation: `max(1, round(rawDamage * (1 - armor)))`, with armor clamped to 0–90%.
- Armored Slug: 35% mitigation. Mega Brainrot Gorilla: 25%. Green Venom Falcon: 15%.
- Chain lightning: primary target takes full damage; exactly one additional enemy within 1.6 grid
  units of the primary takes `attack × 0.6` (after its armor). Ties resolved by distance then ID.
  The chain only jumps if the primary target survives the initial hit.
- Health is clamped at 0; a unit at 0 HP becomes dead and is no longer targetable/able to act.

### Targeting and movement

- Nearest living opponent by Euclidean distance in grid units.
- Distance ties resolved by lexicographically lowest stable ID.
- Movement is continuous in grid coordinates and clamped to the board bounds.
- Units stop moving once within attack range; no collision/occupancy restrictions in battle.

## Victory and defeat

- Victory: no living enemies remain.
- Defeat: no living allies remain, or the 90 s limit is reached.
- On victory, each battle-start participant receives XP, the wave coin reward is granted **once**,
  `completedWaves` is updated, and `currentWave` advances up to wave 20.
- On defeat, the persistent army is untouched. A genuine defeat grants 50 coins and, for the first three XP-rewarded defeats of that wave, 20% of the applicable victory XP to participants. Later defeats grant coins only.
- On surrender, no XP and no coins are granted; the army is untouched.
- The result is stored only after the battle resolves. A mid-battle browser close restores the
  last preparation save and grants no XP.

## Persistence timing

The game autosaves complete preparation snapshots after every persistent change, including XP
awards and merges. Autosaves are serialized and coalesced; import/delete/profile switches are
barriers that cannot be overwritten by older queued snapshots. No save is made for transient
visual animation state. See `docs/SAVE_SCHEMA.md`.

## Tutorial

First-time players see a three-step Hungarian tutorial:

1. buy characters with coins;
2. drag/tap equal characters of equal rank to merge;
3. press **HARCOLJ!** for the automatic battle and XP rewards.

The tutorial is marked seen and saved when dismissed. It can be reopened from the menu or the
preparation sidebar.
