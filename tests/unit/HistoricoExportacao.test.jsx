import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HistoricoPage from '../../src/pages/HistoricoPage.jsx'
import { listarEncerrados } from '../../src/services/diaService.js'
import { baixarCsvLista } from '../../src/services/exportacaoService.js'
import { imprimir } from '../../src/utils/impressao.js'
import { DIA_14, DIA_15, DIA_16, DIA_17, adiado, respostaHistorico } from './apoioHistorico.js'

vi.mock('../../src/services/diaService.js', () => ({
  listarEncerrados: vi.fn(),
}))

vi.mock('../../src/services/exportacaoService.js', () => ({
  baixarCsvLista: vi.fn(),
  baixarCsvDetalhe: vi.fn(),
}))

vi.mock('../../src/utils/impressao.js', () => ({
  imprimir: vi.fn(),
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
  baixarCsvLista.mockResolvedValue(undefined)
})

const exportar = () => screen.getByRole('button', { name: 'Exportar CSV' })

describe('Exportar CSV no histórico', () => {
  it('baixa todo o histórico sem filtro', async () => {
    const usuario = userEvent.setup()
    render(<HistoricoPage />)
    await screen.findByRole('table')

    await usuario.click(exportar())

    expect(baixarCsvLista).toHaveBeenCalledWith({ dataInicial: '', dataFinal: '' })
  })

  it('baixa o período do filtro exibido', async () => {
    const usuario = userEvent.setup()
    render(<HistoricoPage />)
    await screen.findByRole('table')

    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-29' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-30' } })
    await waitFor(() => expect(exportar()).toBeEnabled())
    await usuario.click(exportar())

    expect(baixarCsvLista).toHaveBeenCalledWith({
      dataInicial: '2026-11-29',
      dataFinal: '2026-11-30',
    })
  })

  it('fica indisponível no período sem dias encerrados', async () => {
    render(<HistoricoPage />)
    await screen.findByRole('table')

    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2027-01-01' } })

    await screen.findByText('Não há dias encerrados no período escolhido.')
    expect(exportar()).toBeDisabled()
  })

  it('fica indisponível enquanto a lista carrega e depois da falha', async () => {
    const pedido = adiado()
    listarEncerrados.mockReturnValueOnce(pedido.promessa)
    render(<HistoricoPage />)

    expect(exportar()).toBeDisabled()

    pedido.rejeitar(new Error('500'))
    await screen.findByText('Não foi possível carregar o histórico.')
    expect(exportar()).toBeDisabled()
  })

  it('a falha da exportação não muda a lista nem os totais', async () => {
    const usuario = userEvent.setup()
    baixarCsvLista.mockRejectedValue(new Error('500'))
    render(<HistoricoPage />)
    await screen.findByRole('table')
    const chamadas = listarEncerrados.mock.calls.length

    await usuario.click(exportar())

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível exportar o CSV.')
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(listarEncerrados.mock.calls.length).toBe(chamadas)
    expect(exportar()).toBeEnabled()
  })
})

describe('Imprimir no histórico', () => {
  const imprimirBotao = () => screen.getByRole('button', { name: 'Imprimir' })

  it('vem depois de Exportar CSV e abre a impressão no modo da lista', async () => {
    const usuario = userEvent.setup()
    render(<HistoricoPage />)
    await screen.findByRole('table')

    const nomes = screen
      .getAllByRole('button')
      .map((botao) => botao.textContent)
      .filter((nome) => ['Exportar CSV', 'Imprimir'].includes(nome))
    expect(nomes).toEqual(['Exportar CSV', 'Imprimir'])

    await usuario.click(imprimirBotao())

    expect(imprimir).toHaveBeenCalledTimes(1)
    expect(imprimir).toHaveBeenCalledWith('lista')
  })

  it('fica indisponível no período sem dias encerrados', async () => {
    render(<HistoricoPage />)
    await screen.findByRole('table')

    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2027-01-01' } })

    await screen.findByText('Não há dias encerrados no período escolhido.')
    expect(imprimirBotao()).toBeDisabled()
  })
})
