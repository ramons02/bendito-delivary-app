import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App.jsx'
import HistoricoPage from '../../src/pages/HistoricoPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { buscarDiaAtual, listarEncerrados } from '../../src/services/diaService.js'
import { obterResumo } from '../../src/services/resumoDiaService.js'
import { resumoZeradoPorDia } from './apoioResumo.js'
import {
  DIA_14,
  DIA_15,
  DIA_16,
  DIA_17,
  HISTORICO_COMPLETO,
  adiado,
  respostaHistorico,
} from './apoioHistorico.js'

// Desde a HU-013 o App confere a sessão antes de mostrar o caixa: aqui ela está ativa.
vi.mock('../../src/services/sessaoService.js', () => ({
  confirmar: vi.fn(async () => ({ usuario: 'admin', segundosRestantes: 28800 })),
  entrar: vi.fn(),
  sair: vi.fn(),
}))

vi.mock('../../src/services/diaService.js', () => ({
  buscarDiaAtual: vi.fn(),
  encerrarDia: vi.fn(),
  listarEncerrados: vi.fn(),
}))

vi.mock('../../src/services/lancamentoService.js', () => ({
  listar: vi.fn(async (diaId) => ({ diaId, estado: 'EM_ANDAMENTO', itens: [] })),
  estornar: vi.fn(),
  registrarVenda: vi.fn(),
  registrarSaida: vi.fn(),
}))

vi.mock('../../src/services/resumoDiaService.js', () => ({
  obterResumo: vi.fn(),
}))

const PERIODO_SEM_DIAS = 'Não há dias encerrados no período escolhido.'
const FALHA = 'Não foi possível carregar o histórico.'

/** Resposta simulada pelo filtro, como o servidor faria com a massa padrão. */
function responderPeloFiltro({ dataInicial, dataFinal } = {}) {
  const itens = [DIA_17, DIA_16, DIA_15, DIA_14].filter(
    (dia) =>
      (!dataInicial || dia.dataInicio >= dataInicial) && (!dataFinal || dia.dataInicio <= dataFinal)
  )
  return Promise.resolve(respostaHistorico(itens))
}

function campoDe() {
  return screen.getByLabelText('De')
}

function campoAte() {
  return screen.getByLabelText('Até')
}

function escolherData(campo, valor) {
  fireEvent.change(campo, { target: { value: valor } })
}

function ultimoFiltro() {
  const chamadas = listarEncerrados.mock.calls
  return chamadas[chamadas.length - 1][0]
}

/** Datas preenchidas do último pedido, sem as vazias, como a API as recebe. */
function datasDoUltimoPedido() {
  const filtro = ultimoFiltro() ?? {}
  return Object.fromEntries(Object.entries(filtro).filter(([, valor]) => valor))
}

async function abrirPagina() {
  render(<HistoricoPage />)
  await screen.findByRole('table')
}

beforeEach(() => {
  vi.clearAllMocks()
  listarEncerrados.mockImplementation(responderPeloFiltro)
})

describe('HistoricoPage, filtro por período', () => {
  it('mostra os campos De e Até em branco e sem Limpar filtro', async () => {
    await abrirPagina()

    expect(campoDe()).toHaveValue('')
    expect(campoAte()).toHaveValue('')
    expect(campoDe()).toHaveAttribute('type', 'date')
    expect(campoAte()).toHaveAttribute('type', 'date')
    expect(screen.queryByRole('button', { name: 'Limpar filtro' })).toBeNull()
  })

  it('cada mudança de De ou Até pede a lista só com as datas preenchidas', async () => {
    await abrirPagina()

    escolherData(campoDe(), '2026-11-29')
    await waitFor(() => expect(listarEncerrados).toHaveBeenCalledTimes(2))
    expect(datasDoUltimoPedido()).toEqual({ dataInicial: '2026-11-29' })

    escolherData(campoAte(), '2026-11-30')
    await waitFor(() => expect(listarEncerrados).toHaveBeenCalledTimes(3))
    expect(datasDoUltimoPedido()).toEqual({ dataInicial: '2026-11-29', dataFinal: '2026-11-30' })

    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3))
  })

  it('só Até deixa o período aberto no começo', async () => {
    await abrirPagina()

    escolherData(campoAte(), '2026-11-28')

    await waitFor(() => expect(datasDoUltimoPedido()).toEqual({ dataFinal: '2026-11-28' }))
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(3))
  })

  it('com alguma data os totais passam a ser do período escolhido', async () => {
    await abrirPagina()
    expect(screen.getByRole('heading', { name: 'Totais de todo o histórico' })).toBeInTheDocument()

    escolherData(campoAte(), '2026-11-30')

    expect(
      await screen.findByRole('heading', { name: 'Totais do período escolhido' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Totais de todo o histórico' })).toBeNull()
  })

  it('Limpar filtro aparece com data preenchida e esvazia as duas', async () => {
    const usuario = userEvent.setup()
    await abrirPagina()

    escolherData(campoDe(), '2026-11-29')
    escolherData(campoAte(), '2026-11-30')
    const limpar = await screen.findByRole('button', { name: 'Limpar filtro' })
    await usuario.click(limpar)

    expect(campoDe()).toHaveValue('')
    expect(campoAte()).toHaveValue('')
    expect(screen.queryByRole('button', { name: 'Limpar filtro' })).toBeNull()
    await waitFor(() => expect(datasDoUltimoPedido()).toEqual({}))
    expect(
      await screen.findByRole('heading', { name: 'Totais de todo o histórico' })
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(5))
  })

  it('datas invertidas mostram o período sem dias e os totais zerados', async () => {
    await abrirPagina()

    escolherData(campoDe(), '2026-11-30')
    escolherData(campoAte(), '2026-11-20')

    expect(await screen.findByText(PERIODO_SEM_DIAS)).toBeInTheDocument()
    expect(datasDoUltimoPedido()).toEqual({ dataInicial: '2026-11-30', dataFinal: '2026-11-20' })
    expect(screen.queryByRole('table')).toBeNull()
    const totais = screen.getByRole('region', { name: 'Totais do período escolhido' })
    expect(within(totais).getByText('0')).toBeInTheDocument()
  })

  it('aplica só a resposta do pedido mais recente', async () => {
    await abrirPagina()
    const antigo = adiado()
    const novo = adiado()
    listarEncerrados.mockReturnValueOnce(antigo.promessa).mockReturnValueOnce(novo.promessa)

    escolherData(campoDe(), '2026-11-20')
    escolherData(campoDe(), '2026-11-30')

    await act(async () => novo.resolver(respostaHistorico([DIA_17])))
    await act(async () => antigo.resolver(HISTORICO_COMPLETO))

    expect(screen.getAllByRole('row')).toHaveLength(2)
    expect(screen.queryByText('20/11/2026')).toBeNull()
    expect(campoDe()).toHaveValue('2026-11-30')
  })

  it('mantém o filtro na falha e repete o mesmo pedido em Tentar de novo', async () => {
    const usuario = userEvent.setup()
    await abrirPagina()
    listarEncerrados.mockRejectedValueOnce(new ErroApi(500, {}))

    escolherData(campoDe(), '2026-11-29')

    expect(await screen.findByRole('alert')).toHaveTextContent(FALHA)
    expect(campoDe()).toHaveValue('2026-11-29')
    expect(screen.getByRole('button', { name: 'Limpar filtro' })).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(datasDoUltimoPedido()).toEqual({ dataInicial: '2026-11-29' })
    expect(campoDe()).toHaveValue('2026-11-29')
    expect(
      await screen.findByRole('heading', { name: 'Totais do período escolhido' })
    ).toBeInTheDocument()
  })

  it('os campos do filtro continuam disponíveis durante o carregamento', async () => {
    await abrirPagina()
    const pedido = adiado()
    listarEncerrados.mockReturnValueOnce(pedido.promessa)

    escolherData(campoDe(), '2026-11-29')

    expect(screen.getByRole('status')).toHaveTextContent('Carregando o histórico.')
    expect(campoDe()).toBeEnabled()
    expect(campoAte()).toBeEnabled()
    await act(async () => pedido.resolver(respostaHistorico([DIA_17, DIA_16])))
  })

  it('descarta o filtro ao sair da aba e pede a lista sem filtro ao voltar', async () => {
    const usuario = userEvent.setup()
    buscarDiaAtual.mockResolvedValue({
      id: 18,
      dataInicio: '2026-12-01',
      horaInicio: '08:00:00',
      estado: 'EM_ANDAMENTO',
      totalLancamentos: 0,
      totalEntradas: '0.00',
      totalDespesas: '0.00',
      totalSangrias: '0.00',
      resultado: '0.00',
    })
    obterResumo.mockImplementation(async (diaId) => resumoZeradoPorDia(diaId))
    render(<App />)

    await usuario.click(await screen.findByRole('button', { name: 'Histórico' }))
    await screen.findByRole('table')
    escolherData(campoDe(), '2026-11-29')
    await waitFor(() => expect(datasDoUltimoPedido()).toEqual({ dataInicial: '2026-11-29' }))

    await usuario.click(screen.getByRole('button', { name: 'Vendas do dia' }))
    const pedidosAntes = listarEncerrados.mock.calls.length
    await usuario.click(screen.getByRole('button', { name: 'Histórico' }))

    expect(campoDe()).toHaveValue('')
    expect(campoAte()).toHaveValue('')
    await waitFor(() => expect(listarEncerrados.mock.calls.length).toBeGreaterThan(pedidosAntes))
    expect(datasDoUltimoPedido()).toEqual({})
    expect(
      await screen.findByRole('heading', { name: 'Totais de todo o histórico' })
    ).toBeInTheDocument()
  })
})
