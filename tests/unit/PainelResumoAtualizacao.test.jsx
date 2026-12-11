import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App.jsx'
import { MENSAGENS_DIA } from '../../src/constants/venda.js'
import DiaPage from '../../src/pages/DiaPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { buscarDiaAtual, listarEncerrados } from '../../src/services/diaService.js'
import {
  estornar,
  listar,
  registrarSaida,
  registrarVenda,
} from '../../src/services/lancamentoService.js'
import { obterResumo } from '../../src/services/resumoDiaService.js'
import { preencherSaida } from './apoioFormSaida.jsx'
import { venda } from './apoioMovimentos.js'
import { criarResumo, resumoDoExemplo, resumoZeradoPorDia } from './apoioResumo.js'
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
  listar: vi.fn(async (diaId) => ({ diaId, estado: 'EM_ANDAMENTO', itens: [] })),
  estornar: vi.fn(),
  registrarVenda: vi.fn(),
  registrarSaida: vi.fn(),
}))

vi.mock('../../src/services/resumoDiaService.js', () => ({
  obterResumo: vi.fn(),
}))

const FALHA = 'Não foi possível atualizar os totais.'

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

const normalizar = (texto) => texto.replace(/ /g, ' ')

function valorDo(rotulo) {
  const cartao = screen.getByText(rotulo, { exact: true }).closest('.kpi')
  return normalizar(cartao.querySelector('.kpi-valor').textContent)
}

async function esperarValor(rotulo, esperado) {
  await waitFor(() => expect(valorDo(rotulo)).toBe(esperado))
}

async function registrarUmaVenda(user, valor = '10,00') {
  await user.type(screen.getByLabelText('Valor da venda'), valor)
  await user.click(screen.getByRole('radio', { name: 'iFood', exact: true }))
  await user.click(screen.getByRole('radio', { name: 'PIX', exact: true }))
  await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
}

async function abrirTela() {
  render(<DiaPage />)
  await screen.findByText('Dinheiro em gaveta')
}

beforeEach(() => {
  vi.clearAllMocks()
  buscarDiaAtual.mockResolvedValue(dia())
  listarEncerrados.mockResolvedValue(HISTORICO_VAZIO)
  obterResumo.mockImplementation(async (diaId) => resumoZeradoPorDia(diaId))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PainelResumo, atualização depois dos lançamentos', () => {
  it('pede o resumo de novo depois de registrar uma venda, sem recarregar a página', async () => {
    const user = userEvent.setup()
    registrarVenda.mockResolvedValue({ id: 4800, diaId: 17 })
    await abrirTela()
    expect(obterResumo).toHaveBeenCalledTimes(1)

    obterResumo.mockResolvedValueOnce(criarResumo({ totalEntradas: '10.00', resultado: '10.00' }))
    await registrarUmaVenda(user)

    await esperarValor('Total de entradas', 'R$ 10,00')
    expect(obterResumo).toHaveBeenCalledTimes(2)
    expect(obterResumo).toHaveBeenLastCalledWith(17)
  })

  it('pede o resumo de novo depois de registrar uma saída', async () => {
    const user = userEvent.setup()
    registrarSaida.mockResolvedValue({ id: 9800, diaId: 17 })
    await abrirTela()

    await user.click(screen.getByRole('tab', { name: 'Nova saída' }))
    obterResumo.mockResolvedValueOnce(
      criarResumo({ despesas: '60.00', resultado: '-60.00', resultadoNegativo: true })
    )
    await preencherSaida(user)
    await user.click(screen.getByRole('button', { name: 'Registrar saída' }))

    await esperarValor('Despesas', 'R$ 60,00')
    expect(obterResumo).toHaveBeenCalledTimes(2)
  })

  it('pede o resumo de novo depois de um estorno confirmado', async () => {
    const user = userEvent.setup()
    const original = venda({
      id: 4822,
      valor: '40.00',
      formaPagamento: 'PIX',
      valorRecebido: null,
      troco: null,
    })
    listar.mockResolvedValueOnce({ diaId: 17, estado: 'EM_ANDAMENTO', itens: [original] })
    obterResumo.mockResolvedValueOnce(criarResumo({ totalEntradas: '40.00', resultado: '40.00' }))
    estornar.mockResolvedValueOnce({
      ...original,
      estornado: true,
      estornadoEm: '2026-12-02T12:41:17-03:00',
    })
    await abrirTela()
    await esperarValor('Total de entradas', 'R$ 40,00')

    listar.mockResolvedValueOnce({
      diaId: 17,
      estado: 'EM_ANDAMENTO',
      itens: [{ ...original, estornado: true, estornadoEm: '2026-12-02T12:41:17-03:00' }],
    })
    await user.click(await screen.findByRole('button', { name: 'Estornar' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar estorno' }))

    await esperarValor('Total de entradas', 'R$ 0,00')
    expect(obterResumo).toHaveBeenCalledTimes(2)
    expect(obterResumo).toHaveBeenLastCalledWith(17)
  })

  it('trocar entre venda e saída dentro da tela não pede o resumo', async () => {
    const user = userEvent.setup()
    await abrirTela()

    await user.click(screen.getByRole('tab', { name: 'Nova saída' }))
    await user.click(screen.getByRole('tab', { name: 'Nova venda' }))

    expect(obterResumo).toHaveBeenCalledTimes(1)
  })

  it('pede o resumo de novo quando a aba de vendas do dia volta a ser exibida', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText('Dinheiro em gaveta')
    expect(obterResumo).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Histórico' }))
    await screen.findByText('O histórico ainda está vazio.')
    await user.click(screen.getByRole('button', { name: 'Vendas do dia' }))

    await screen.findByText('Dinheiro em gaveta')
    expect(obterResumo).toHaveBeenCalledTimes(2)
  })

  it('descarta a resposta antiga que chega depois de uma mais nova', async () => {
    const user = userEvent.setup()
    registrarVenda.mockResolvedValue({ id: 4800, diaId: 17 })
    await abrirTela()

    const antigo = adiado()
    obterResumo.mockReturnValueOnce(antigo.promessa)
    await registrarUmaVenda(user, '10,00')
    await waitFor(() => expect(obterResumo).toHaveBeenCalledTimes(2))

    obterResumo.mockResolvedValueOnce(criarResumo({ totalEntradas: '30.00', resultado: '30.00' }))
    await registrarUmaVenda(user, '20,00')
    await esperarValor('Total de entradas', 'R$ 30,00')

    await act(async () => {
      antigo.resolver(criarResumo({ totalEntradas: '10.00', resultado: '10.00' }))
    })
    expect(valorDo('Total de entradas')).toBe('R$ 30,00')
  })

  it('não pede o resumo periodicamente', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await abrirTela()
    expect(obterResumo).toHaveBeenCalledTimes(1)

    await act(async () => {
      vi.advanceTimersByTime(30 * 60 * 1000)
    })

    expect(obterResumo).toHaveBeenCalledTimes(1)
  })
})

describe('PainelResumo, falhas', () => {
  it.each([
    ['o erro 500', new ErroApi(500, { message: 'Erro interno.' })],
    ['a falha de rede', new ErroApi(0, { mensagem: 'Sem conexão.' })],
  ])('com %s avisa e mantém os últimos valores', async (_nome, falha) => {
    const user = userEvent.setup()
    registrarVenda.mockResolvedValue({ id: 4800, diaId: 17 })
    obterResumo.mockResolvedValueOnce(resumoDoExemplo())
    await abrirTela()
    await esperarValor('Dinheiro em gaveta', 'R$ 55,00')

    obterResumo.mockRejectedValueOnce(falha)
    await registrarUmaVenda(user)

    expect(await screen.findByText(FALHA)).toHaveAttribute('role', 'alert')
    expect(valorDo('Dinheiro em gaveta')).toBe('R$ 55,00')
    expect(valorDo('Resultado do dia')).toBe('R$ 200,00')
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeEnabled()
  })

  it('tentar de novo pede o resumo outra vez e fica desabilitado enquanto espera', async () => {
    const user = userEvent.setup()
    obterResumo.mockRejectedValueOnce(new ErroApi(500, {}))
    render(<DiaPage />)
    const botao = await screen.findByRole('button', { name: 'Tentar de novo' })

    const pendente = adiado()
    obterResumo.mockReturnValueOnce(pendente.promessa)
    await user.click(botao)

    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeDisabled()
    expect(obterResumo).toHaveBeenCalledTimes(2)

    await act(async () => {
      pendente.resolver(resumoDoExemplo())
    })
    await esperarValor('Dinheiro em gaveta', 'R$ 55,00')
    expect(screen.queryByText(FALHA)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument()
  })

  it('na falha do primeiro resumo mostra só o aviso e o botão', async () => {
    obterResumo.mockRejectedValueOnce(new ErroApi(500, {}))
    render(<DiaPage />)

    expect(await screen.findByText(FALHA)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    expect(screen.queryByText('Carregando os totais do dia.')).not.toBeInTheDocument()
    expect(screen.queryByText('Dinheiro em gaveta')).not.toBeInTheDocument()
    expect(screen.queryByText('R$ 0,00')).not.toBeInTheDocument()
  })
})

describe('PainelResumo, troca do dia exibido', () => {
  it('venda recusada por dia encerrado recarrega o dia uma vez e pede o resumo do dia novo', async () => {
    const user = userEvent.setup()
    obterResumo.mockResolvedValueOnce(resumoDoExemplo({ dataInicio: '2026-12-02' }))
    buscarDiaAtual
      .mockResolvedValueOnce(dia())
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    registrarVenda.mockRejectedValueOnce(
      new ErroApi(422, { sucesso: false, mensagem: MENSAGENS_DIA.DIA_ENCERRADO })
    )
    await abrirTela()
    await esperarValor('Dinheiro em gaveta', 'R$ 55,00')

    const novo = adiado()
    obterResumo.mockReturnValueOnce(novo.promessa)
    await registrarUmaVenda(user)

    // Enquanto o resumo do dia novo não chega, nenhum valor do dia anterior.
    expect(await screen.findByText('Carregando os totais do dia.')).toHaveAttribute(
      'role',
      'status'
    )
    expect(screen.queryByText('R$ 55,00')).not.toBeInTheDocument()

    await act(async () => {
      novo.resolver(resumoZeradoPorDia(18))
    })
    expect(await screen.findByText('Dia em andamento desde 02/12/2026 23:48')).toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(obterResumo).toHaveBeenLastCalledWith(18)
    expect(obterResumo.mock.calls.filter(([id]) => id === 18)).toHaveLength(1)
  })

  it('no 404 do resumo recarrega o dia atual e mostra o resumo dele', async () => {
    buscarDiaAtual
      .mockResolvedValueOnce(dia())
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    obterResumo.mockRejectedValueOnce(
      new ErroApi(404, { sucesso: false, mensagem: 'Dia não encontrado.' })
    )

    render(<DiaPage />)

    expect(await screen.findByText('Dia em andamento desde 02/12/2026 23:48')).toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(obterResumo.mock.calls.map(([id]) => id)).toEqual([17, 18])
  })

  it('no 404 repetido recarrega uma vez só, sem laço, e avisa', async () => {
    buscarDiaAtual
      .mockResolvedValueOnce(dia())
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
      .mockResolvedValue(dia({ id: 19 }))
    obterResumo.mockRejectedValue(
      new ErroApi(404, { sucesso: false, mensagem: 'Dia não encontrado.' })
    )

    render(<DiaPage />)

    expect(await screen.findByText(FALHA)).toBeInTheDocument()
    await new Promise((resolver) => setTimeout(resolver, 50))
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(obterResumo).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('Dinheiro em gaveta')).not.toBeInTheDocument()
  })

  it('no 404 com o mesmo dia de volta não recarrega de novo', async () => {
    obterResumo.mockRejectedValue(
      new ErroApi(404, { sucesso: false, mensagem: 'Dia não encontrado.' })
    )

    render(<DiaPage />)

    expect(await screen.findByText(FALHA)).toBeInTheDocument()
    await new Promise((resolver) => setTimeout(resolver, 50))
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(obterResumo).toHaveBeenCalledTimes(2)
  })

  it('quando a recarga do dia falha avisa e o botão repete a recarga', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockResolvedValueOnce(dia())
      .mockRejectedValueOnce(new ErroApi(0, { mensagem: 'Sem conexão.' }))
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    obterResumo.mockRejectedValueOnce(
      new ErroApi(404, { sucesso: false, mensagem: 'Dia não encontrado.' })
    )

    render(<DiaPage />)

    expect(await screen.findByText(FALHA)).toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)

    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(await screen.findByText('Dia em andamento desde 02/12/2026 23:48')).toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(3)
    expect(obterResumo).toHaveBeenLastCalledWith(18)
  })
})
