import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HistoricoPage from '../../src/pages/HistoricoPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { listarEncerrados } from '../../src/services/diaService.js'
import { HISTORICO_VAZIO, itemHistorico, respostaHistorico } from './apoioHistorico.js'

vi.mock('../../src/services/diaService.js', () => ({
  listarEncerrados: vi.fn(),
}))

/**
 * Dia encerrado da HU-002, agora no corpo da HU-009: a linha mostra a data, a
 * hora de início, a hora do fechamento, os lançamentos, entradas, despesas e
 * resultado, e as sangrias ficam só nos totais.
 */
function dia(extra = {}) {
  return itemHistorico({
    id: 16,
    dataInicio: '2026-12-01',
    horaInicio: '08:10:00',
    encerradoEm: '2026-12-01T22:05:00-03:00',
    totalLancamentos: 3,
    totalEntradas: '120.00',
    totalDespesas: '20.00',
    totalSangrias: '10.00',
    resultado: '100.00',
    diferenca: '0.00',
    situacao: 'EXATO',
    ...extra,
  })
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('HistoricoPage', () => {
  it('mostra o carregamento antes da lista', async () => {
    listarEncerrados.mockResolvedValue(respostaHistorico([dia()]))

    render(<HistoricoPage />)

    expect(screen.getByRole('status')).toHaveTextContent('Carregando o histórico.')
    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('mostra o estado sem dias encerrados', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_VAZIO)

    render(<HistoricoPage />)

    expect(await screen.findByText('O histórico ainda está vazio.')).toBeInTheDocument()
  })

  it('lista data, hora de início, fechamento, lançamentos e valores do dia', async () => {
    listarEncerrados.mockResolvedValue(respostaHistorico([dia()]))

    render(<HistoricoPage />)
    const tabela = await screen.findByRole('table')
    const linha = within(tabela).getAllByRole('row')[1]

    expect(within(tabela).getByRole('columnheader', { name: 'Lançamentos' })).toBeInTheDocument()
    expect(within(linha).getByText('01/12/2026')).toBeInTheDocument()
    expect(within(linha).getByText('08:10')).toBeInTheDocument()
    expect(within(linha).getByText('22:05')).toBeInTheDocument()
    expect(within(linha).getByText('3')).toBeInTheDocument()
    expect(within(linha).getByText('R$ 120,00')).toBeInTheDocument()
    expect(within(linha).getByText('R$ 20,00')).toBeInTheDocument()
    expect(within(linha).getByText('R$ 100,00')).toBeInTheDocument()
  })

  it('a linha não mostra as sangrias, que ficam nos totais', async () => {
    listarEncerrados.mockResolvedValue(respostaHistorico([dia()]))

    render(<HistoricoPage />)
    const tabela = await screen.findByRole('table')

    expect(within(tabela).queryByRole('columnheader', { name: 'Sangrias' })).toBeNull()
    expect(within(tabela).queryByText('R$ 10,00')).toBeNull()
    const totais = screen.getByRole('region', { name: 'Totais de todo o histórico' })
    expect(within(totais).getByText('Sangrias')).toBeInTheDocument()
    expect(within(totais).getByText('R$ 10,00')).toBeInTheDocument()
  })

  it('não oferece ação de escrita em dia encerrado', async () => {
    listarEncerrados.mockResolvedValue(respostaHistorico([dia()]))

    render(<HistoricoPage />)
    const tabela = await screen.findByRole('table')

    // O único botão da linha é Ver detalhes, que só abre a consulta (HU-010).
    expect(
      within(tabela)
        .queryAllByRole('button')
        .map((botao) => botao.textContent)
    ).toEqual(['Ver detalhes'])
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('mostra a falha de carregamento sem a mensagem técnica da API', async () => {
    listarEncerrados.mockRejectedValue(
      new ErroApi(500, { mensagem: 'Erro interno. Tente novamente em instantes.' })
    )

    render(<HistoricoPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar o histórico.'
    )
    expect(screen.queryByText('Erro interno. Tente novamente em instantes.')).toBeNull()
  })
})
