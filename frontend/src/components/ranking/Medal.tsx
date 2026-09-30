import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded'
import { Icon } from '../ui/Icon'

export type MedalRank = 1 | 2 | 3

const MEDALS: Record<MedalRank, { name: string; className: string }> = {
  1: { name: 'ouro', className: 'bg-gold' },
  2: { name: 'prata', className: 'bg-silver' },
  3: { name: 'bronze', className: 'bg-bronze' },
}

function medalLabel(rank: MedalRank): string {
  return `${rank}º lugar — ${MEDALS[rank].name}`
}

interface MedalProps {
  rank: MedalRank
  size?: 'md' | 'lg'
}

const SIZES = {
  md: { medal: 'size-11', icon: 'text-base', rank: 'text-xs' },
  lg: { medal: 'size-14', icon: 'text-xl', rank: 'text-sm' },
} as const

/**
 * Medalha do Top 3: troféu + posição sobre o metal. Único componente que usa as
 * cores gold/silver/bronze (o ícone fica em `ink` para manter o contraste).
 */
export function Medal({ rank, size = 'md' }: MedalProps) {
  const sizes = SIZES[size]
  return (
    <span
      role="img"
      aria-label={medalLabel(rank)}
      className={`inline-flex shrink-0 flex-col items-center justify-center rounded-full leading-none font-bold text-ink ring-4 ring-surface ${sizes.medal} ${MEDALS[rank].className}`}
    >
      <Icon icon={EmojiEventsRounded} className={sizes.icon} />
      <span aria-hidden="true" className={sizes.rank}>
        {rank}º
      </span>
    </span>
  )
}
