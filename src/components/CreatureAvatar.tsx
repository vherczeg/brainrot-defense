import type { CreatureKind } from '../game/rendering/creatureArt';
import { definitiveAppearance } from '../game/rendering/definitiveSprites';
import { resolvePublicAssetUrl } from '../game/rendering/publicAssets';

interface CreatureAvatarProps {
  readonly kind: CreatureKind;
  readonly size?: number;
  readonly title?: string;
  readonly className?: string;
  readonly mergeRank?: number;
}

export function CreatureAvatar({
  kind,
  size = 64,
  title,
  className,
  mergeRank = 1,
}: CreatureAvatarProps) {
  const appearance = definitiveAppearance(kind, mergeRank);
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      data-legendary-rank={mergeRank >= 10 ? mergeRank : undefined}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <image
        href={resolvePublicAssetUrl(appearance.portraitPath)}
        width="100"
        height="100"
        preserveAspectRatio="xMidYMid meet"
      />
    </svg>
  );
}
