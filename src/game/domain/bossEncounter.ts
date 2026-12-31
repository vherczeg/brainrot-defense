import { ENEMY_DEFINITIONS } from './enemies';
import type { EnemyDefinition, WaveDefinition } from './types';

export function bossTactics(boss: EnemyDefinition): string {
  const ability = boss.abilities;
  if (ability?.spinShield) return 'Forgópajzs. Távolsági találattal megtörhető.';
  if (ability?.heal) return 'Társakat gyógyít. Érdemes egy oldalról összpontosítani rá a tüzet.';
  if (ability?.phaseShift) return 'Szellemalak. A Skorpió villáma vagy a Bagoly fagya töri meg.';
  if (ability?.summon) return 'Erősítést idéz. A Skorpió és a Rinó több célpontot is támad.';
  if (ability?.armorAura) return 'Páncélt ad a közeli társainak. Sebezd meg távolról, amíg a Rinó leköti a kísérőket.';
  if (ability?.thorns) return 'Visszaüti a közelharci támadást. Válassz távolsági harcost.';
  if (ability?.explode) return 'Elestekor felrobban. A távol álló lövészeket nem éri el.';
  if (ability?.stun) return 'Bénítja a védőket. Érdemes széthúzni a frontharcosaidat.';
  if (ability?.poison) return 'Mérgez. Az Őrzőpajzs időt adhat a sebesült védőknek.';
  if (ability?.enrage) return 'Sebzetten feldühödik. A Bagoly lassíthatja a támadásait.';
  return 'Erős közelharcos. Egy Rinó feltarthatja, amíg a lövészek támadnak.';
}

export function encounterBossCount(wave: WaveDefinition | null): number {
  return wave?.enemies.filter(({ typeId }) => ENEMY_DEFINITIONS[typeId].isBoss).length ?? 0;
}

export function encounterBosses(wave: WaveDefinition | null): readonly EnemyDefinition[] {
  const kinds = new Set(wave?.enemies.map(({ typeId }) => typeId));
  return [...kinds].map((kind) => ENEMY_DEFINITIONS[kind]).filter(({ isBoss }) => isBoss);
}
