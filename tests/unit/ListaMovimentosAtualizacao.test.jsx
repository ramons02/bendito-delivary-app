import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App.jsx'
import { MENSAGENS_DIA } from '../../src/constants/venda.js'
import DiaPage from '../../src/pages/DiaPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { buscarDiaAtual, listarEncerrados } from '../../src/services/diaService.js'
import { listar, registrarSaida, registrarVenda } from '../../src/services/lancamentoService.js'
import { obterResumo } from '../../src/services/resumoDiaService.js'
import { preencherSaida } from './apoioFormSaida.jsx'
import { listagemDoExemplo, listagemVazia, saida, venda } from './apoioMovimentos.js'
import { resumoZeradoPorDia } from './apoioResumo.js'
import { HISTORICO_VAZIO } from './apoioHistorico.js'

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
  listar: vi.fn(),
  registrarVenda: vi.fn(),
  registrarSaida: vi.fn(),
}))

vi.mock('../../src/services/resumoDiaService.js', () => ({
  obterResumo: vi.fn(),
}))

const FALHA = 'Não foi possível atualizar as movimentações.'
const VAZIA = 'Ainda não houve lançamentos neste dia.'
const CARREGANDO = 'Carregando as movimentações do dia.'
const NAO_ENCONTRADO = new ErroApi(404, { sucesso: false, mensagem: 'Dia não encontrado.' })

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

function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((ok, falha) => {
    resolver = ok
    rejeitar = falha
  })
  return { promessa, resolver, rejeitar }
}

function secao() {
  return screen.getByRole('region', { name: 'Movimentações do dia' })
}

function linhas() {
  return within(secao()).queryAllByRole('listitem')
}

async function registrarUmaVenda(user, valor = '10,00') {
  await user.type(screen.getByLabelText('Valor da venda'), valor)
  await user.click(screen.getByRole('radio', { name: 'iFood', exact: true }))
  await user.click(screen.getByRole('radio', { name: 'PIX', exact: true }))
  await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
}

async function abrirTela() {
  render(<DiaPage />)
  await waitFor(() => expect(within(secao()).queryByRole('status')).not.toBeInTheDocument())
}

beforeEach(() => {
  vi.clearAllMocks()
  buscarDiaAtual.mockResolvedValue(dia())
  listarEncerrados.mockResolvedValue(HISTORICO_VAZIO)
  obterResumo.mockImplementation(async (diaId) => resumoZeradoPorDia(diaId))
  listar.mockImplementation(async (diaId) => listagemVazia(diaId))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Listagem, quando é pedida', () => {
  it('pede a listagem do dia exibido ao abrir a tela', async () => {
    listar.mockResolvedValueOnce(listagemDoExemplo())
    await abrirTela()

    expect(listar).toHaveBeenCalledTimes(1)
    expect(listar).toHaveBeenCalledWith(17)
    expect(linhas()).toHaveLength(4)
  })

  it('pede de novo depois de registrar uma venda e mostra a venda no topo', async () => {
    const user = userEvent.setup()
    registrarVenda.mockResolvedValue({ id: 4830, diaId: 17 })
    listar.mockResolvedValueOnce(listagemDoExemplo())
    await abrirTela()

    const nova = venda({
      id: 4830,
      valor: '10.00',
      canal: 'IFOOD',
      formaPagamento: 'PIX',
      valorRecebido: null,
      troco: null,
      descricao: null,
      registradoEm: '2026-12-01T13:00:00-03:00',
    })
    listar.mockResolvedValueOnce({
      ...listagemDoExemplo(),
      itens: [nova, ...listagemDoExemplo().itens],
    })
    await registrarUmaVenda(user)

    await waitFor(() => expect(linhas()).toHaveLength(5))
    expect(linhas()[0]).toHaveTextContent('13:00')
    expect(listar).toHaveBeenCalledTimes(2)
    expect(listar).toHaveBeenLastCalledWith(17)
  })

  it('pede de novo depois de registrar uma saída', async () => {
    const user = userEvent.setup()
    registrarSaida.mockResolvedValue({ id: 4831, diaId: 17 })
    await abrirTela()

    await user.click(screen.getByRole('tab', { name: 'Nova saída' }))
    listar.mockResolvedValueOnce({
      diaId: 17,
      estado: 'EM_ANDAMENTO',
      itens: [saida({ valor: '60.00' })],
    })
    await preencherSaida(user)
    await user.click(screen.getByRole('button', { name: 'Registrar saída' }))

    await waitFor(() => expect(linhas()).toHaveLength(1))
    expect(linhas()[0].textContent.replace(/ /g, ' ')).toContain('Saiu R$ 60,00')
    expect(listar).toHaveBeenCalledTimes(2)
  })

  it('trocar entre venda e saída não pede a listagem', async () => {
    const user = userEvent.setup()
    await abrirTela()

    await user.click(screen.getByRole('tab', { name: 'Nova saída' }))
    await user.click(screen.getByRole('tab', { name: 'Nova venda' }))

    expect(listar).toHaveBeenCalledTimes(1)
  })

  it('pede de novo quando a aba de vendas do dia volta a ser exibida', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText(VAZIA)
    expect(listar).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Histórico' }))
    await screen.findByText('O histórico ainda está vazio.')
    await user.click(screen.getByRole('button', { name: 'Vendas do dia' }))

    await screen.findByText(VAZIA)
    expect(listar).toHaveBeenCalledTimes(2)
  })

  it('não pede a listagem periodicamente', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await abrirTela()

    await act(async () => {
      vi.advanceTimersByTime(30 * 60 * 1000)
    })

    expect(listar).toHaveBeenCalledTimes(1)
  })

  it('descarta a resposta antiga que chega depois de uma mais nova', async () => {
    const user = userEvent.setup()
    registrarVenda.mockResolvedValue({ id: 4830, diaId: 17 })
    await abrirTela()

    const antigo = adiado()
    listar.mockReturnValueOnce(antigo.promessa)
    await registrarUmaVenda(user, '10,00')
    await waitFor(() => expect(listar).toHaveBeenCalledTimes(2))

    listar.mockResolvedValueOnce(listagemDoExemplo())
    await registrarUmaVenda(user, '20,00')
    await waitFor(() => expect(linhas()).toHaveLength(4))

    await act(async () => {
      antigo.resolver({ diaId: 17, estado: 'EM_ANDAMENTO', itens: [venda()] })
    })
    expect(linhas()).toHaveLength(4)
  })
})

describe('Listagem, falhas', () => {
  it.each([
    ['o erro 500', new ErroApi(500, { message: 'Erro interno.' })],
    ['a falha de rede', new ErroApi(0, { mensagem: 'Sem conexão.' })],
  ])('com %s avisa, mantém as últimas linhas e não mostra a lista vazia', async (_nome, falha) => {
    const user = userEvent.setup()
    registrarVenda.mockResolvedValue({ id: 4830, diaId: 17 })
    listar.mockResolvedValueOnce(listagemDoExemplo())
    await abrirTela()

    listar.mockRejectedValueOnce(falha)
    await registrarUmaVenda(user)

    const aviso = await within(secao()).findByText(FALHA)
    expect(aviso).toHaveAttribute('role', 'alert')
    expect(linhas()).toHaveLength(4)
    expect(screen.queryByText(VAZIA)).not.toBeInTheDocument()
    expect(within(secao()).getByRole('button', { name: 'Tentar de novo' })).toBeEnabled()
  })

  it('tentar de novo pede outra vez e fica desabilitado enquanto espera', async () => {
    const user = userEvent.setup()
    listar.mockRejectedValueOnce(new ErroApi(500, {}))
    render(<DiaPage />)
    const botao = await within(
      await screen.findByRole('region', { name: 'Movimentações do dia' })
    ).findByRole('button', { name: 'Tentar de novo' })

    const pendente = adiado()
    listar.mockReturnValueOnce(pendente.promessa)
    await user.click(botao)

    expect(within(secao()).getByRole('button', { name: 'Tentar de novo' })).toBeDisabled()
    expect(listar).toHaveBeenCalledTimes(2)

    await act(async () => {
      pendente.resolver(listagemDoExemplo())
    })
    expect(linhas()).toHaveLength(4)
    expect(screen.queryByText(FALHA)).not.toBeInTheDocument()
  })

  it('na falha da primeira listagem mostra só o aviso e o botão', async () => {
    listar.mockRejectedValueOnce(new ErroApi(500, {}))
    render(<DiaPage />)

    expect(await screen.findByText(FALHA)).toBeInTheDocument()
    expect(within(secao()).getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    expect(screen.queryByText(CARREGANDO)).not.toBeInTheDocument()
    expect(screen.queryByText(VAZIA)).not.toBeInTheDocument()
    expect(linhas()).toHaveLength(0)
  })
})

describe('Listagem, troca do dia exibido', () => {
  it('a recusa da venda por dia encerrado descarta as linhas e volta ao carregamento', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockResolvedValueOnce(dia())
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    registrarVenda.mockRejectedValueOnce(
      new ErroApi(422, { sucesso: false, mensagem: MENSAGENS_DIA.DIA_ENCERRADO })
    )
    listar.mockResolvedValueOnce(listagemDoExemplo())
    await abrirTela()
    expect(linhas()).toHaveLength(4)

    const novo = adiado()
    listar.mockReturnValueOnce(novo.promessa)
    await registrarUmaVenda(user)

    expect(await within(secao()).findByRole('status')).toHaveTextContent(CARREGANDO)
    expect(linhas()).toHaveLength(0)
    expect(screen.queryByText(VAZIA)).not.toBeInTheDocument()

    await act(async () => {
      novo.resolver(listagemVazia(18))
    })
    expect(await screen.findByText(VAZIA)).toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(listar.mock.calls.map(([id]) => id)).toEqual([17, 18])
    expect(obterResumo.mock.calls.map(([id]) => id)).toEqual([17, 18])
  })

  it('a listagem do dia exibido já encerrado mostra as linhas sem trocar de dia', async () => {
    listar.mockResolvedValueOnce(listagemDoExemplo({ estado: 'ENCERRADO' }))
    await abrirTela()

    expect(linhas()).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Estornar' })).not.toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(1)
  })

  it('no 404 da listagem e do resumo recarrega o dia atual uma única vez', async () => {
    buscarDiaAtual
      .mockResolvedValueOnce(dia())
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    listar.mockRejectedValueOnce(NAO_ENCONTRADO)
    obterResumo.mockRejectedValueOnce(NAO_ENCONTRADO)

    render(<DiaPage />)

    expect(await screen.findByText('Dia em andamento desde 02/12/2026 23:48')).toBeInTheDocument()
    expect(await screen.findByText(VAZIA)).toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(listar.mock.calls.map(([id]) => id)).toEqual([17, 18])
    expect(obterResumo.mock.calls.map(([id]) => id)).toEqual([17, 18])
  })

  it('no 404 só da listagem recarrega o dia e pede a listagem e o resumo do dia novo', async () => {
    buscarDiaAtual
      .mockResolvedValueOnce(dia())
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    listar.mockRejectedValueOnce(NAO_ENCONTRADO)

    render(<DiaPage />)

    expect(await screen.findByText('Dia em andamento desde 02/12/2026 23:48')).toBeInTheDocument()
    await waitFor(() => expect(listar).toHaveBeenLastCalledWith(18))
    await waitFor(() => expect(obterResumo).toHaveBeenLastCalledWith(18))
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
  })

  it('no 404 repetido recarrega uma vez só, sem laço, e avisa', async () => {
    buscarDiaAtual
      .mockResolvedValueOnce(dia())
      .mockResolvedValueOnce(dia({ id: 18 }))
      .mockResolvedValue(dia({ id: 19 }))
    listar.mockRejectedValue(NAO_ENCONTRADO)

    render(<DiaPage />)

    expect(await screen.findByText(FALHA)).toBeInTheDocument()
    await new Promise((resolver) => setTimeout(resolver, 50))
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(listar).toHaveBeenCalledTimes(2)
  })

  it('quando a recarga do dia falha avisa e o botão repete a recarga', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockResolvedValueOnce(dia())
      .mockRejectedValueOnce(new ErroApi(0, { mensagem: 'Sem conexão.' }))
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    listar.mockRejectedValueOnce(NAO_ENCONTRADO)

    render(<DiaPage />)

    expect(await screen.findByText(FALHA)).toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)

    await user.click(within(secao()).getByRole('button', { name: 'Tentar de novo' }))

    expect(await screen.findByText('Dia em andamento desde 02/12/2026 23:48')).toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(3)
    await waitFor(() => expect(listar).toHaveBeenLastCalledWith(18))
  })
})
