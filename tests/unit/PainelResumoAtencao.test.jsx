import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PainelResumo from '../../src/components/PainelResumo.jsx'
import DiaPage from '../../src/pages/DiaPage.jsx'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { obterResumo } from '../../src/services/resumoDiaService.js'
import { criarResumo } from './apoioResumo.js'

vi.mock('../../src/services/diaService.js', () => ({
  buscarDiaAtual: vi.fn(),
  encerrarDia: vi.fn(),
}))

vi.mock('../../src/services/lancamentoService.js', () => ({
  listar: vi.fn(async (diaId) => ({ diaId, estado: 'EM_ANDAMENTO', itens: [] })),
  registrarVenda: vi.fn(),
  registrarSaida: vi.fn(),
}))

vi.mock('../../src/services/resumoDiaService.js', () => ({
  obterResumo: vi.fn(),
}))

const GAVETA = 'Atenção: o dinheiro em gaveta ficou negativo. Confira os lançamentos.'
const RESULTADO = 'Atenção: o resultado do dia está negativo.'

const negativo = () =>
  criarResumo({
    saidasDaGaveta: '80.00',
    dinheiroEmGaveta: '-80.00',
    despesas: '80.00',
    resultado: '-80.00',
    dinheiroEmGavetaNegativo: true,
    resultadoNegativo: true,
  })

function cartao(rotulo) {
  return screen.getByText(rotulo, { exact: true }).closest('.kpi')
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('PainelResumo, destaques de valor negativo', () => {
  it('destaca o dinheiro em gaveta negativo com o texto de orientação', () => {
    render(
      <PainelResumo
        resumo={criarResumo({ dinheiroEmGaveta: '-15.00', dinheiroEmGavetaNegativo: true })}
      />
    )

    expect(cartao('Dinheiro em gaveta')).toHaveClass('kpi-negativo')
    expect(cartao('Dinheiro em gaveta')).toHaveTextContent(GAVETA)
    expect(screen.queryByText(RESULTADO)).not.toBeInTheDocument()
  })

  it('destaca o resultado negativo com o texto de atenção', () => {
    render(
      <PainelResumo resumo={criarResumo({ resultado: '-20.00', resultadoNegativo: true })} />
    )

    expect(cartao('Resultado do dia')).toHaveClass('kpi-alerta')
    expect(cartao('Resultado do dia')).toHaveTextContent(RESULTADO)
    expect(screen.queryByText(GAVETA)).not.toBeInTheDocument()
  })

  it('não destaca nada com zero exato', () => {
    render(<PainelResumo resumo={criarResumo()} />)

    expect(cartao('Dinheiro em gaveta')).not.toHaveClass('kpi-negativo')
    expect(cartao('Resultado do dia')).not.toHaveClass('kpi-alerta')
    expect(screen.queryByText(GAVETA)).not.toBeInTheDocument()
    expect(screen.queryByText(RESULTADO)).not.toBeInTheDocument()
  })

  it('o destaque some quando o valor deixa de ser negativo', () => {
    const { rerender } = render(<PainelResumo resumo={negativo()} />)
    expect(screen.getByText(GAVETA)).toBeInTheDocument()
    expect(screen.getByText(RESULTADO)).toBeInTheDocument()

    rerender(<PainelResumo resumo={criarResumo({ dinheiroEmGaveta: '5.00', resultado: '5.00' })} />)

    expect(screen.queryByText(GAVETA)).not.toBeInTheDocument()
    expect(screen.queryByText(RESULTADO)).not.toBeInTheDocument()
  })

  it('com os dois valores negativos os formulários de venda e de saída continuam liberados', async () => {
    const user = userEvent.setup()
    buscarDiaAtual.mockResolvedValue({
      id: 17,
      dataInicio: '2026-12-02',
      horaInicio: '08:15:00',
      estado: 'EM_ANDAMENTO',
      iniciadoEmDataAnterior: false,
      totalLancamentos: 1,
    })
    obterResumo.mockResolvedValue(negativo())

    render(<DiaPage />)

    expect(await screen.findByText(GAVETA)).toBeInTheDocument()
    expect(screen.getByText(RESULTADO)).toBeInTheDocument()
    expect(screen.getByLabelText('Valor da venda')).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Registrar venda' })).toBeEnabled()

    await user.click(screen.getByRole('tab', { name: 'Nova saída' }))
    await waitFor(() => expect(screen.getByLabelText('Valor da saída')).toBeEnabled())
    expect(screen.getByRole('button', { name: 'Registrar saída' })).toBeEnabled()
  })
})
