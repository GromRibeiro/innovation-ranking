import AccountTreeRounded from '@mui/icons-material/AccountTreeRounded'
import CategoryRounded from '@mui/icons-material/CategoryRounded'
import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded'
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded'
import SavingsRounded from '@mui/icons-material/SavingsRounded'
import SpaRounded from '@mui/icons-material/SpaRounded'
import type { SvgIconComponent } from '@mui/icons-material'
import { IDEA_CATEGORY_LABELS, UNCATEGORIZED_LABEL } from '../../lib/labels'
import type { IdeaCategory } from '../../services/ideasApi'
import { Icon } from '../ui/Icon'

const BADGE_CLASS =
  'inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-xs'

const CATEGORY_ICONS: Record<IdeaCategory, SvgIconComponent> = {
  PROCESS: AccountTreeRounded,
  PRODUCT: Inventory2Rounded,
  COST: SavingsRounded,
  SUSTAINABILITY: SpaRounded,
  OTHER: CategoryRounded,
}

interface IdeaCategoryBadgeProps {
  /** null = ideia sem categoria (classificação falhou). */
  category: IdeaCategory | null
}

/**
 * Categoria da ideia com ícone e rótulo pt-BR. Formato retangular e cores
 * neutras, para não se confundir com o badge de status (pílula colorida) nem
 * com as medalhas; a diferença entre categorias é o próprio texto.
 */
export function IdeaCategoryBadge({ category }: IdeaCategoryBadgeProps) {
  if (category === null) {
    return (
      <span className={`${BADGE_CLASS} text-ink-muted`}>
        <Icon icon={HelpOutlineRounded} className="text-sm" />
        {UNCATEGORIZED_LABEL}
      </span>
    )
  }
  return (
    <span className={BADGE_CLASS}>
      <Icon icon={CATEGORY_ICONS[category]} className="text-sm text-ink-muted" />
      <span className="text-ink-muted">Categoria:</span>
      <span className="font-semibold text-ink">{IDEA_CATEGORY_LABELS[category]}</span>
    </span>
  )
}
