import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HistoricoPage from '../../src/pages/HistoricoPage.jsx'
import { listarEncerrados } from '../../src/services/diaService.js'
import { obterDetalhe } from '../../src/services/detalheDiaService.js'
import { detalheDoExemplo } from './apoioDetalhe.js'
import { DIA_14, DIA_15, DIA_16, DIA_17, respostaHistorico } from './apoioHistorico.js'

vi.mock('../../src/services/diaService.js', () => ({
  listarEncerrados: vi.fn(),
}))

vi.mock('../../src/services/detalheDiaService.js', () => ({
  obterDetalhe: vi.fn(),
}))

const MASSA = [DIA_17, DIA_16, DIA_15, DIA_14]

beforeEach(() => {
  vi.clearAllMocks()
  listarEncerrados.mockImplementation(async ({ dataInicial, dataFinal } = {}) =>
    respostaHistorico(
      MASSA.filter(
        (dia) =>
          (!dataInicial || dia.dataInicio >= dataInicial) &&
          (!dataFinal || dia.dataInicio <= dataFinal)
      )
    )
  )
  obterDetalhe.mockImplementation(async (diaId) => {
    const dia = MASSA.find((item) => item.id === diaId)
    return detalheDoExemplo({
      diaId,
      dataInicio: dia.dataInicio,
      horaInicio: dia.horaInicio,
      encerradoEm: dia.encerradoEm,
    })
  })
})

function linhas() {
  return within(screen.getByRole('table')).getAllByRole('row').slice(1)
}

describe('Ver detalhes no histórico', () => {
  it('cada linha tem o botão Ver detalhes, e só ele', async () => {
    render(<HistoricoPage />)
    await screen.findByRole('table')

    expect(linhas()).toHaveLength(4)
    for (const linha of linhas()) {
      const botoes = within(linha).getAllByRole('button')
      expect(botoes.map((botao) => botao.textContent)).toEqual(['Ver detalhes'])
    }
  })

  it('abre o detalhe com o identificador da linha escolhida', async () => {
    const usuario = userEvent.setup()
    render(<HistoricoPage />)
    await screen.findByRole('table')

    await usuario.click(within(linhas()[2]).getByRole('button', { name: 'Ver detalhes' }))

    expect(obterDetalhe).toHaveBeenCalledTimes(1)
    expect(obterDetalhe).toHaveBeenCalledWith(15)
    const janela = screen.getByRole('dialog', { name: 'Detalhe do caixa' })
    expect(
      await within(janela).findByRole('heading', { name: 'Vendas de 28/11/2026' })
    ).toBeInTheDocument()
  })

  it('com o detalhe aberto, o filtro e a lista continuam montados, sem novo pedido', async () => {
    const usuario = userEvent.setup()
    render(<HistoricoPage />)
    await screen.findByRole('table')
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-29' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-30' } })
    await waitFor(() => expect(linhas()).toHaveLength(2))
    const tabela = screen.getByRole('table')
    const regiao = screen.getByRole('region', { name: 'Histórico de dias encerrados' })
    const pedidos = listarEncerrados.mock.calls.length

    await usuario.click(within(linhas()[1]).getByRole('button', { name: 'Ver detalhes' }))
    await screen.findByRole('heading', { name: 'Vendas de 29/11/2026' })

    expect(screen.getByRole('table')).toBe(tabela)
    expect(screen.getByRole('region', { name: 'Histórico de dias encerrados' })).toBe(regiao)
    expect(screen.getByLabelText('De')).toHaveValue('2026-11-29')
    expect(screen.getByLabelText('Até')).toHaveValue('2026-11-30')
    expect(linhas()).toHaveLength(2)
    expect(listarEncerrados).toHaveBeenCalledTimes(pedidos)
  })
})
