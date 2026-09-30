import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { scoringRulesFixture } from '../../test/fixtures'
import { ScoringRulesEditor } from './ScoringRulesEditor'

function ruleForm(name: string) {
  return screen.getByRole('form', { name })
}

function renderEditor(props: Partial<Parameters<typeof ScoringRulesEditor>[0]> = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined)
  render(<ScoringRulesEditor rules={scoringRulesFixture} onSave={onSave} {...props} />)
  return { onSave }
}

describe('ScoringRulesEditor', () => {
  it('deve listar as regras com nome em pt-BR e peso vigente quando renderizado', () => {
    renderEditor()

    expect(within(ruleForm('Envio de ideia')).getByText('10 pontos')).toBeInTheDocument()
    expect(within(ruleForm('Ideia aprovada para avaliação')).getByText('50 pontos')).toBeInTheDocument()
    expect(within(ruleForm('Projeto executado')).getByText('200 pontos')).toBeInTheDocument()
  })

  it('deve avisar que eventos passados não são recalculados quando renderizado', () => {
    renderEditor()

    expect(screen.getByRole('note')).toHaveTextContent('Pontos já lançados não são recalculados')
  })

  it('deve mostrar quem alterou por último quando a regra já foi editada', () => {
    renderEditor()

    expect(ruleForm('Projeto executado')).toHaveTextContent('por Administrador do Programa')
    expect(ruleForm('Envio de ideia')).toHaveTextContent('Valor padrão (nunca alterado)')
  })

  it('deve exigir justificativa quando o peso é alterado', async () => {
    renderEditor()
    const form = ruleForm('Ideia aprovada para avaliação')

    await userEvent.clear(within(form).getByRole('spinbutton', { name: 'Novo peso (pontos) *' }))
    await userEvent.type(within(form).getByRole('spinbutton', { name: 'Novo peso (pontos) *' }), '60')

    expect(within(form).getByRole('button', { name: 'Salvar peso' })).toBeDisabled()
    expect(within(form).getByText(/faltam 10/)).toBeInTheDocument()
  })

  it('deve não chamar onSave quando o formulário é enviado com justificativa de 9 caracteres', async () => {
    const { onSave } = renderEditor()
    const form = ruleForm('Ideia aprovada para avaliação')
    const points = within(form).getByRole('spinbutton', { name: 'Novo peso (pontos) *' })

    await userEvent.type(within(form).getByRole('textbox', { name: 'Justificativa *' }), '123456789')
    await userEvent.clear(points)
    await userEvent.type(points, '60')
    fireEvent.submit(form)

    expect(onSave).not.toHaveBeenCalled()
    expect(within(form).getByRole('button', { name: 'Salvar peso' })).toBeDisabled()
    expect(within(form).getByText(/faltam 1\)/)).toBeInTheDocument()
  })

  it('deve enviar tipo, peso e justificativa e limpar a justificativa quando o salvamento tem sucesso', async () => {
    const { onSave } = renderEditor()
    const form = ruleForm('Ideia aprovada para avaliação')
    const points = within(form).getByRole('spinbutton', { name: 'Novo peso (pontos) *' })
    const justification = within(form).getByRole('textbox', { name: 'Justificativa *' })

    await userEvent.clear(points)
    await userEvent.type(points, '60')
    await userEvent.type(justification, 'Incentivo trimestral')
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar peso' }))

    expect(onSave).toHaveBeenCalledWith('IDEA_APPROVED', { points: 60, justification: 'Incentivo trimestral' })
    expect(justification).toHaveValue('')
  })

  it('deve avisar que nada será alterado quando o peso digitado é igual ao vigente', () => {
    renderEditor()

    expect(within(ruleForm('Envio de ideia')).getByText('Igual ao peso vigente: nada será alterado.')).toBeInTheDocument()
  })

  it('deve bloquear o envio quando o peso está fora de 0 a 10000', async () => {
    renderEditor()
    const form = ruleForm('Envio de ideia')
    const points = within(form).getByRole('spinbutton', { name: 'Novo peso (pontos) *' })

    await userEvent.clear(points)
    await userEvent.type(points, '10001')
    await userEvent.type(within(form).getByRole('textbox', { name: 'Justificativa *' }), 'Peso muito alto')

    expect(points).toHaveAttribute('aria-invalid', 'true')
    expect(within(form).getByRole('button', { name: 'Salvar peso' })).toBeDisabled()
  })

  it('deve manter a justificativa quando o salvamento falha', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('falhou'))
    renderEditor({ onSave })
    const form = ruleForm('Envio de ideia')
    const justification = within(form).getByRole('textbox', { name: 'Justificativa *' })

    await userEvent.type(justification, 'Justificativa qualquer')
    await userEvent.click(within(form).getByRole('button', { name: 'Salvar peso' }))

    expect(justification).toHaveValue('Justificativa qualquer')
  })

  it('deve mostrar "Salvando…" só na regra em andamento quando savingEventType é informado', () => {
    renderEditor({ savingEventType: 'IDEA_IMPLEMENTED' })

    expect(within(ruleForm('Projeto executado')).getByRole('button', { name: 'Salvando…' })).toBeDisabled()
    expect(within(ruleForm('Envio de ideia')).getByRole('button', { name: 'Salvar peso' })).toBeInTheDocument()
  })
})
