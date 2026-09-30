import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ChartContainer, ChartLegendContent, ChartTooltipContent, type ChartConfig } from './chart'

const config = {
  value: { label: 'Pontos', color: 'var(--color-chart-1)' },
  previous: { label: 'Período anterior', theme: { light: 'var(--color-chart-5)', dark: 'var(--color-chart-5)' } },
} satisfies ChartConfig

const tooltipItem = {
  name: 'value',
  dataKey: 'value',
  value: 1460,
  color: 'var(--color-chart-1)',
  payload: { label: 'Envio' },
  graphicalItemId: 'bar-value',
}

/**
 * jsdom não faz layout (tamanho 0) e o ResponsiveContainer do Recharts só
 * renderiza o conteúdo com dimensões positivas: damos 320×200 ao container.
 */
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 320, height: 200 }))
})

function renderInChart(children: ReactElement) {
  return render(
    <ChartContainer config={config} aria-label="Gráfico de teste">
      {children}
    </ChartContainer>,
  )
}

describe('chart (shadcn/ui)', () => {
  describe('ChartTooltipContent', () => {
    it('deve exibir rótulo, nome da série e valor em pt-BR quando o tooltip está ativo', () => {
      renderInChart(<ChartTooltipContent active payload={[tooltipItem]} label="Envio" />)

      expect(screen.getByText('Envio')).toBeInTheDocument()
      expect(screen.getByText('Pontos')).toBeInTheDocument()
      expect(screen.getByText('1.460')).toBeInTheDocument()
    })

    it('deve não renderizar nada quando o tooltip está inativo', () => {
      renderInChart(<ChartTooltipContent active={false} payload={[tooltipItem]} label="Envio" />)

      expect(screen.queryByText('Pontos')).not.toBeInTheDocument()
    })

    it('deve usar o formatter do rótulo quando informado', () => {
      renderInChart(
        <ChartTooltipContent active payload={[tooltipItem]} label="Envio" labelFormatter={(value) => `Tipo: ${value}`} />,
      )

      expect(screen.getByText('Tipo: Envio')).toBeInTheDocument()
    })

    it('deve delegar a linha ao formatter quando informado', () => {
      const formatter = vi.fn(() => <span>linha customizada</span>)

      renderInChart(<ChartTooltipContent active payload={[tooltipItem]} label="Envio" formatter={formatter} />)

      expect(screen.getByText('linha customizada')).toBeInTheDocument()
      expect(formatter).toHaveBeenCalledWith(1460, 'value', tooltipItem, 0, tooltipItem.payload)
    })

    it('deve esconder o rótulo e aninhar o valor quando hideLabel e indicador de linha são usados', () => {
      renderInChart(<ChartTooltipContent active payload={[tooltipItem]} label="Envio" hideLabel indicator="line" />)

      expect(screen.queryByText('Envio')).not.toBeInTheDocument()
      expect(screen.getByText('1.460')).toBeInTheDocument()
    })

    it('deve exibir valores não numéricos como texto quando a série não é numérica', () => {
      renderInChart(
        <ChartTooltipContent active payload={[{ ...tooltipItem, value: 'n/d' }]} label="Envio" indicator="dashed" />,
      )

      expect(screen.getByText('n/d')).toBeInTheDocument()
    })

    it('deve falhar com mensagem clara quando usado fora do ChartContainer', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})

      expect(() => render(<ChartTooltipContent active payload={[tooltipItem]} />)).toThrow(
        'useChart must be used within a <ChartContainer />',
      )
    })
  })

  describe('ChartLegendContent', () => {
    it('deve listar os rótulos da configuração quando recebe o payload da legenda', () => {
      renderInChart(
        <ChartLegendContent
          payload={[
            { value: 'value', dataKey: 'value', color: 'var(--color-chart-1)', type: 'rect' },
            { value: 'previous', dataKey: 'previous', color: 'var(--color-chart-5)', type: 'rect' },
          ]}
          verticalAlign="top"
        />,
      )

      expect(screen.getByText('Pontos')).toBeInTheDocument()
      expect(screen.getByText('Período anterior')).toBeInTheDocument()
    })

    it('deve não renderizar nada quando a legenda não tem itens', () => {
      renderInChart(<ChartLegendContent payload={[]} />)

      expect(screen.queryByText('Pontos')).not.toBeInTheDocument()
    })
  })
})
