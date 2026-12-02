import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DiaPage from './DiaPage.jsx'
import { buscarDiaAtual } from '../services/diaService.js'
import { obterResumo } from '../services/resumoDiaService.js'
import { listar } from '../services/lancamentoService.js'
import { resumoZeradoPorDia } from '../../tests/unit/apoioResumo.js'

vi.mock('../services/diaService.js', () => ({
  buscarDiaAtual: vi.fn(),
  encerrarDia: vi.fn(),
}))

vi.mock('../services/resumoDiaService.js', () => ({
  obterResumo: vi.fn(),
}))

vi.mock('../services/lancamentoService.js', () => ({
  listar: vi.fn(async (diaId) => ({ diaId, estado: 'EM_ANDAMENTO', itens: [] })),
  registrarVenda: vi.fn(),
}))

function dia(extra = {}) {
  return {
    id: 17,
    ativo: true,
    dataInicio: '2026-12-02',
    horaInicio: '08:15:00',
    estado: 'EM_ANDAMENTO',
    encerradoEm: null,
    iniciadoEmDataAnterior: false,
    totalLancamentos: 0,
    totalEntradas: '0.00',
    totalDespesas: '0.00',
    totalSangrias: '0.00',
    resultado: '0.00',
    ...extra,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  obterResumo.mockImplementation(async (diaId) => resumoZeradoPorDia(diaId))
})

describe('DiaPage, abertura sem etapa de caixa', () => {
  it('abre no dia em andamento com a data e o horário reais de início', async () => {
    buscarDiaAtual.mockResolvedValue(dia())

    render(<DiaPage />)

    expect(await screen.findByText('Vendas de hoje')).toBeInTheDocument()
    expect(
      await screen.findByText('Dia em andamento desde 02/12/2026 08:15')
    ).toBeInTheDocument()
    expect(screen.getByRole('form', { name: 'Registrar venda' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /abrir/i })).not.toBeInTheDocument()
  })

  it('mostra os totais zerados e o aviso de que não há lançamentos para fechar', async () => {
    buscarDiaAtual.mockResolvedValue(dia())

    render(<DiaPage />)
    await screen.findByText('Vendas de hoje')

    expect((await screen.findAllByText('R$ 0,00')).length).toBeGreaterThanOrEqual(4)
    expect(screen.getByText('0 lançamentos no dia')).toBeInTheDocument()
    expect(screen.getByText('Não há lançamentos para fechar.')).toBeInTheDocument()
    expect(await screen.findByText('Ainda não houve lançamentos neste dia.')).toBeInTheDocument()
    expect(listar).toHaveBeenCalledWith(17)
  })

  it('avisa quando o dia começou em data anterior sem bloquear o formulário', async () => {
    const user = userEvent.setup()
    buscarDiaAtual.mockResolvedValue(
      dia({ dataInicio: '2026-12-01', iniciadoEmDataAnterior: true })
    )

    render(<DiaPage />)

    expect(
      await screen.findByText(/Este dia começou em 01\/12\/2026 e ainda não foi fechado/)
    ).toBeInTheDocument()
    expect(screen.getByText('Dia em andamento')).toBeInTheDocument()

    const campo = screen.getByLabelText('Valor da venda')
    expect(campo).toBeEnabled()
    await user.type(campo, '20,00')
    expect(campo).toHaveValue('20,00')
  })
})
