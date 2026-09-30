import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PodiumSkeleton, RankingTableSkeleton, InsightsChartSkeleton } from './RankingSkeletons'

describe('PodiumSkeleton', () => {
  it('deve anunciar o carregamento do pódio quando renderizado', () => {
    render(<PodiumSkeleton />)

    expect(screen.getByRole('status', { name: 'Carregando pódio' })).toHaveTextContent(
      'Carregando pódio…',
    )
  })
})

describe('RankingTableSkeleton', () => {
  it('deve anunciar o carregamento da classificação quando renderizado', () => {
    render(<RankingTableSkeleton />)

    expect(screen.getByRole('status', { name: 'Carregando classificação' })).toHaveTextContent(
      'Carregando classificação…',
    )
  })

  it('deve aceitar a quantidade de linhas quando rows é informado', () => {
    render(<RankingTableSkeleton rows={2} />)

    expect(screen.getByRole('status', { name: 'Carregando classificação' })).toBeInTheDocument()
  })
})

describe('InsightsChartSkeleton', () => {
  it('deve anunciar o carregamento dos gráficos quando renderizado', () => {
    render(<InsightsChartSkeleton />)

    expect(screen.getByRole('status', { name: 'Carregando gráficos do período' })).toHaveTextContent(
      'Carregando gráficos do período…',
    )
  })
})
