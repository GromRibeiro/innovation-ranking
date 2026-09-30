import type { SvgIconComponent } from '@mui/icons-material'

interface IconProps {
  /** Ícone do Material UI (estilo Rounded), importado um a um para tree-shaking. */
  icon: SvgIconComponent
  /**
   * Tamanho e cor por classes de token (`text-lg`, `text-primary`...), aplicadas
   * no wrapper: o SVG herda `font-size` (`fontSize="inherit"`) e `currentColor`.
   * As classes ficam no wrapper porque os estilos do Emotion (sem camada) venceriam
   * as utilities do Tailwind (em `@layer utilities`) se aplicadas no próprio SVG.
   */
  className?: string
}

/** Ícone decorativo (`aria-hidden`): o texto ao lado ou o `aria-label` do botão dá o significado. */
export function Icon({ icon: Svg, className }: IconProps) {
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center leading-none ${className ?? ''}`}>
      <Svg fontSize="inherit" />
    </span>
  )
}
