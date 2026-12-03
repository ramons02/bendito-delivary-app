import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TEXTOS_FECHAMENTO } from '../../src/constants/fechamento.js'
import { TEXTOS_MOVIMENTACOES } from '../../src/constants/movimentacoes.js'
import { MENSAGENS_DIA } from '../../src/constants/venda.js'
import DiaPage from '../../src/pages/DiaPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { buscarDiaAtual, conferirCaixa, encerrarDia } from '../../src/services/diaService.js'
import { estornar, listar, registrarVenda } from '../../src/services/lancamentoService.js'
import { obterResumo } from '../../src/services/resumoDiaService.js'
import { conferencia } from './apoioFechamento.js'
import { listagemDoExemplo, listagemVazia, venda } from './apoioMovimentos.js'
import { resumoZeradoPorDia } from './apoioResumo.js'

vi.mock('../../src/services/diaService.js', () => ({
  buscarDiaAtual: vi.fn(),
  conferirCaixa: vi.fn(),
  encerrarDia: vi.fn(),
}))

vi.mock('../../src/services/lancamentoService.js', () => ({
  listar: vi.fn(),
  estornar: vi.fn(),
  registrarVenda: vi.fn(),
  registrarSaida: vi.fn(),
}))

vi.mock('../../src/services/resumoDiaService.js', () => ({
  obterResumo: vi.fn(),
}))

function dia(extra = {}) {
  return {
    id: 17,
    dataInicio: '2026-12-02',
    horaInicio: '08:15:00',
    estado: 'EM_ANDAMENTO',
    iniciadoEmDataAnterior: false,
    totalLancamentos: 0,
    ...extra,
  }
}

const botaoFechar = () => screen.getByRole('button', { name: TEXTOS_FECHAMENTO.BOTAO })

beforeEach(() => {
  vi.clearAllMocks()
  obterResumo.mockImplementation(async (diaId) => resumoZeradoPorDia(diaId))
  listar.mockImplementation(async (diaId) => listagemVazia(diaId))
  conferirCaixa.mockResolvedValue(conferencia())
})

describe('DiaPage, estado do botão de fechar', () => {
  it('fica indisponível sem lançamentos e disponível pelo total do dia atual', async () => {
    buscarDiaAtual.mockResolvedValue(dia())
    const { unmount } = render(<DiaPage />)
    await screen.findByText('Vendas de hoje')
    expect(botaoFechar()).toBeDisabled()
    expect(screen.getByText(TEXTOS_FECHAMENTO.SEM_LANCAMENTOS)).toBeInTheDocument()
    unmount()

    buscarDiaAtual.mockResolvedValue(dia({ totalLancamentos: 1 }))
    render(<DiaPage />)
    await waitFor(() => expect(botaoFechar()).toBeEnabled())
  })

  it('fica disponível depois de uma venda registrada com sucesso', async () => {
    const user = userEvent.setup()
    // O dia relido ainda diz zero: o botão vem da venda registrada.
    buscarDiaAtual.mockResolvedValue(dia())
    registrarVenda.mockResolvedValue({ id: 1, diaId: 17 })
    render(<DiaPage />)
    await screen.findByText('Vendas de hoje')
    await user.type(screen.getByLabelText('Valor da venda'), '10')
    await user.click(screen.getByRole('radio', { name: 'iFood', exact: true }))
    await user.click(screen.getByRole('radio', { name: 'PIX', exact: true }))
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
    await waitFor(() => expect(botaoFechar()).toBeEnabled())
  })

  it('fica disponível quando a listagem traz movimentações, inclusive só estornadas', async () => {
    buscarDiaAtual.mockResolvedValue(dia())
    listar.mockResolvedValue({
      diaId: 17,
      estado: 'EM_ANDAMENTO',
      itens: [venda({ estornado: true, estornadoEm: '2026-12-02T10:00:00-03:00' })],
    })
    render(<DiaPage />)
    await waitFor(() => expect(botaoFechar()).toBeEnabled())
  })

  it('volta a ficar indisponível depois da troca para um novo dia vazio', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockResolvedValueOnce(dia({ totalLancamentos: 1 }))
      .mockResolvedValue(dia({ id: 18 }))
    encerrarDia.mockResolvedValue({ diaEncerrado: dia(), diaEmAndamento: dia({ id: 18 }) })
    render(<DiaPage />)
    await waitFor(() => expect(botaoFechar()).toBeEnabled())
    await user.click(botaoFechar())
    await user.type(screen.getByLabelText(TEXTOS_FECHAMENTO.ROTULO_CONTADO), '80')
    await user.click(screen.getByRole('button', { name: TEXTOS_FECHAMENTO.CONFERIR }))
    await user.click(await screen.findByRole('button', { name: TEXTOS_FECHAMENTO.CONFIRMAR }))
    expect(await screen.findByText(TEXTOS_FECHAMENTO.ENCERRADO)).toBeInTheDocument()
    await waitFor(() => expect(botaoFechar()).toBeDisabled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('DiaPage, janela de fechamento', () => {
  it('Cancelar fecha a janela, devolve o foco ao botão e reabre com os campos vazios', async () => {
    const user = userEvent.setup()
    buscarDiaAtual.mockResolvedValue(dia({ totalLancamentos: 1 }))
    render(<DiaPage />)
    await waitFor(() => expect(botaoFechar()).toBeEnabled())

    await user.click(botaoFechar())
    await user.type(screen.getByLabelText(TEXTOS_FECHAMENTO.ROTULO_CONTADO), '80')
    await user.click(screen.getByRole('button', { name: TEXTOS_FECHAMENTO.CANCELAR }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(botaoFechar()).toHaveFocus())
    expect(conferirCaixa).not.toHaveBeenCalled()

    await user.click(botaoFechar())
    expect(screen.getByLabelText(TEXTOS_FECHAMENTO.ROTULO_CONTADO)).toHaveValue('')
  })

  it('abrir o fechamento fecha a confirmação de estorno aberta, sem estornar', async () => {
    const user = userEvent.setup()
    buscarDiaAtual.mockResolvedValue(dia({ totalLancamentos: 4 }))
    listar.mockImplementation(async () => listagemDoExemplo())
    render(<DiaPage />)
    const secao = await screen.findByRole('region', { name: 'Movimentações do dia' })
    await waitFor(() =>
      expect(within(secao).getAllByRole('button', { name: 'Estornar' }).length).toBeGreaterThan(0)
    )
    await user.click(within(secao).getAllByRole('button', { name: 'Estornar' })[0])
    expect(
      within(secao).getByRole('button', { name: TEXTOS_MOVIMENTACOES.CONFIRMAR_ESTORNO })
    ).toBeInTheDocument()

    await user.click(botaoFechar())

    expect(
      within(secao).queryByRole('button', { name: TEXTOS_MOVIMENTACOES.CONFIRMAR_ESTORNO })
    ).toBeNull()
    expect(estornar).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('recusa de dia fecha a janela, mostra a mensagem e recarrega o dia atual uma vez', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockResolvedValueOnce(dia({ totalLancamentos: 1 }))
      .mockResolvedValue(dia({ id: 18 }))
    conferirCaixa.mockRejectedValue(new ErroApi(422, { mensagem: MENSAGENS_DIA.DIA_JA_ENCERRADO }))
    render(<DiaPage />)
    await waitFor(() => expect(botaoFechar()).toBeEnabled())
    await user.click(botaoFechar())
    await user.type(screen.getByLabelText(TEXTOS_FECHAMENTO.ROTULO_CONTADO), '80')
    await user.click(screen.getByRole('button', { name: TEXTOS_FECHAMENTO.CONFERIR }))

    expect(await screen.findByText(MENSAGENS_DIA.DIA_JA_ENCERRADO)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(buscarDiaAtual).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(listar).toHaveBeenLastCalledWith(18))
  })

  it('falha da recarga depois da recusa oferece Tentar de novo', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockResolvedValueOnce(dia({ totalLancamentos: 1 }))
      .mockRejectedValueOnce(new ErroApi(0, { mensagem: 'sem rede' }))
      .mockResolvedValue(dia({ id: 18 }))
    conferirCaixa.mockRejectedValue(new ErroApi(422, { mensagem: MENSAGENS_DIA.DIA_JA_ENCERRADO }))
    render(<DiaPage />)
    await waitFor(() => expect(botaoFechar()).toBeEnabled())
    await user.click(botaoFechar())
    await user.type(screen.getByLabelText(TEXTOS_FECHAMENTO.ROTULO_CONTADO), '80')
    await user.click(screen.getByRole('button', { name: TEXTOS_FECHAMENTO.CONFERIR }))

    const tentar = await screen.findAllByRole('button', { name: 'Tentar de novo' })
    await user.click(tentar[0])
    await waitFor(() => expect(listar).toHaveBeenLastCalledWith(18))
  })
})
