import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ListaMovimentos from '../../src/components/ListaMovimentos.jsx'
import { MENSAGENS_DIA } from '../../src/constants/venda.js'
import DiaPage from '../../src/pages/DiaPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { estornar, listar } from '../../src/services/lancamentoService.js'
import { obterResumo } from '../../src/services/resumoDiaService.js'
import { listagemDoExemplo, listagemVazia, venda } from './apoioMovimentos.js'
import { resumoZeradoPorDia } from './apoioResumo.js'

vi.mock('../../src/services/diaService.js', () => ({
  buscarDiaAtual: vi.fn(),
  encerrarDia: vi.fn(),
  listarEncerrados: vi.fn(),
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

const FALHA_ESTORNO = 'Não foi possível estornar a movimentação.'

function dia(extra = {}) {
  return {
    id: 17,
    ativo: true,
    dataInicio: '2026-12-02',
    horaInicio: '08:15:00',
    estado: 'EM_ANDAMENTO',
    encerradoEm: null,
    iniciadoEmDataAnterior: false,
    totalLancamentos: 4,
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

const secao = () => screen.getByRole('region', { name: 'Movimentações do dia' })
const linhas = () => within(secao()).queryAllByRole('listitem')
const linhaDe = (id) => secao().querySelector(`li[data-id="${id}"]`)

async function abrirTela() {
  render(<DiaPage />)
  await waitFor(() => expect(linhas()).toHaveLength(4))
}

/** A venda em dinheiro do exemplo, a última linha, é a que se estorna. */
async function abrirConfirmacao(user, id = 4822) {
  await user.click(within(linhaDe(id)).getByRole('button', { name: 'Estornar' }))
}

const estornadaNoExemplo = () => ({
  ...listagemDoExemplo(),
  itens: listagemDoExemplo().itens.map((item) =>
    item.id === 4822 ? { ...item, estornado: true, estornadoEm: '2026-12-01T12:50:00-03:00' } : item
  ),
})

beforeEach(() => {
  vi.clearAllMocks()
  buscarDiaAtual.mockResolvedValue(dia())
  obterResumo.mockImplementation(async (diaId) => resumoZeradoPorDia(diaId))
  listar.mockImplementation(async () => listagemDoExemplo())
})

describe('ListaMovimentos, onde aparece o Estornar', () => {
  it('só nas não estornadas, com o dia em andamento', () => {
    render(<ListaMovimentos lista={listagemDoExemplo()} onEstornar={vi.fn()} />)

    expect(screen.getAllByRole('button', { name: 'Estornar' })).toHaveLength(3)
    expect(
      within(linhaDe(4823)).queryByRole('button', { name: 'Estornar' })
    ).not.toBeInTheDocument()
  })

  it('nunca com o dia encerrado', () => {
    render(
      <ListaMovimentos lista={listagemDoExemplo({ estado: 'ENCERRADO' })} onEstornar={vi.fn()} />
    )

    expect(screen.queryByRole('button', { name: 'Estornar' })).not.toBeInTheDocument()
  })
})

describe('Estorno, confirmação na linha', () => {
  it('Estornar mostra Confirmar estorno e Cancelar com o foco em Cancelar', async () => {
    const user = userEvent.setup()
    await abrirTela()

    await abrirConfirmacao(user)

    const linha = within(linhaDe(4822))
    expect(linha.getByRole('button', { name: 'Confirmar estorno' })).toBeInTheDocument()
    expect(linha.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    expect(linha.queryByRole('button', { name: 'Estornar' })).not.toBeInTheDocument()
  })

  it('abrir a confirmação de outra linha fecha a anterior sem chamar o serviço', async () => {
    const user = userEvent.setup()
    await abrirTela()

    await abrirConfirmacao(user, 4822)
    await abrirConfirmacao(user, 4824)

    expect(screen.getAllByRole('button', { name: 'Confirmar estorno' })).toHaveLength(1)
    expect(
      within(linhaDe(4824)).getByRole('button', { name: 'Confirmar estorno' })
    ).toBeInTheDocument()
    expect(within(linhaDe(4822)).getByRole('button', { name: 'Estornar' })).toBeInTheDocument()
    expect(estornar).not.toHaveBeenCalled()
  })

  it('Cancelar fecha sem chamar o serviço e devolve o foco a Estornar', async () => {
    const user = userEvent.setup()
    await abrirTela()

    await abrirConfirmacao(user)
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('button', { name: 'Confirmar estorno' })).not.toBeInTheDocument()
    expect(within(linhaDe(4822)).getByRole('button', { name: 'Estornar' })).toHaveFocus()
    expect(estornar).not.toHaveBeenCalled()
    expect(listar).toHaveBeenCalledTimes(1)
  })

  it('Confirmar estorno fica desabilitado durante o pedido e um segundo toque não chama de novo', async () => {
    const user = userEvent.setup()
    const pendente = adiado()
    estornar.mockReturnValueOnce(pendente.promessa)
    await abrirTela()

    await abrirConfirmacao(user)
    const confirmar = screen.getByRole('button', { name: 'Confirmar estorno' })
    await user.click(confirmar)
    expect(confirmar).toBeDisabled()
    await user.click(confirmar)

    expect(estornar).toHaveBeenCalledTimes(1)
    expect(estornar).toHaveBeenCalledWith(17, 4822)

    await act(async () => {
      pendente.resolver(venda({ estornado: true, estornadoEm: '2026-12-01T12:50:00-03:00' }))
    })
  })
})

describe('Estorno, resultado', () => {
  it('no sucesso pede a listagem e o resumo de novo e leva o foco à linha estornada', async () => {
    const user = userEvent.setup()
    estornar.mockResolvedValueOnce(
      venda({ estornado: true, estornadoEm: '2026-12-01T12:50:00-03:00' })
    )
    await abrirTela()
    listar.mockImplementation(async () => estornadaNoExemplo())

    await abrirConfirmacao(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar estorno' }))

    await waitFor(() => expect(linhaDe(4822)).toHaveTextContent('Estornada em 01/12/2026 às 12:50'))
    expect(linhaDe(4822)).toHaveFocus()
    expect(listar).toHaveBeenCalledTimes(2)
    expect(obterResumo).toHaveBeenCalledTimes(2)
    expect(obterResumo).toHaveBeenLastCalledWith(17)
    expect(
      within(linhaDe(4822)).queryByRole('button', { name: 'Estornar' })
    ).not.toBeInTheDocument()
  })

  it.each([
    [
      '422 de dia encerrado',
      new ErroApi(422, { mensagem: MENSAGENS_DIA.DIA_ENCERRADO }),
      MENSAGENS_DIA.DIA_ENCERRADO,
    ],
    [
      '404 de dia não encontrado',
      new ErroApi(404, { mensagem: 'Dia não encontrado.' }),
      'Dia não encontrado.',
    ],
  ])(
    'com %s mostra a mensagem e passa ao dia atual numa única recarga',
    async (_nome, falha, mensagem) => {
      const user = userEvent.setup()
      buscarDiaAtual
        .mockResolvedValueOnce(dia())
        .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12', totalLancamentos: 0 }))
      estornar.mockRejectedValueOnce(falha)
      await abrirTela()
      listar.mockImplementation(async (diaId) => listagemVazia(diaId))

      await abrirConfirmacao(user)
      await user.click(screen.getByRole('button', { name: 'Confirmar estorno' }))

      expect(await screen.findByText(mensagem)).toHaveAttribute('role', 'alert')
      expect(await screen.findByText('Dia em andamento desde 02/12/2026 23:48')).toBeInTheDocument()
      expect(await screen.findByText('Ainda não houve lançamentos neste dia.')).toBeInTheDocument()
      expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
      expect(listar.mock.calls.map(([id]) => id)).toEqual([17, 18])
      expect(obterResumo.mock.calls.map(([id]) => id)).toEqual([17, 18])
    }
  )

  it('com 404 de movimentação mostra a mensagem, fecha a confirmação e pede a listagem', async () => {
    const user = userEvent.setup()
    estornar.mockRejectedValueOnce(new ErroApi(404, { mensagem: 'Movimentação não encontrada.' }))
    await abrirTela()

    await abrirConfirmacao(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar estorno' }))

    expect(await screen.findByText('Movimentação não encontrada.')).toHaveAttribute('role', 'alert')
    expect(screen.queryByRole('button', { name: 'Confirmar estorno' })).not.toBeInTheDocument()
    await waitFor(() => expect(listar).toHaveBeenCalledTimes(2))
    expect(obterResumo).toHaveBeenCalledTimes(1)
    expect(buscarDiaAtual).toHaveBeenCalledTimes(1)
  })

  it('com 422 de já estornada mostra a mensagem, fecha e pede a listagem e o resumo', async () => {
    const user = userEvent.setup()
    estornar.mockRejectedValueOnce(
      new ErroApi(422, { mensagem: 'Esta movimentação já foi estornada.' })
    )
    await abrirTela()
    listar.mockImplementation(async () => estornadaNoExemplo())

    await abrirConfirmacao(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar estorno' }))

    expect(await screen.findByText('Esta movimentação já foi estornada.')).toHaveAttribute(
      'role',
      'alert'
    )
    expect(screen.queryByRole('button', { name: 'Confirmar estorno' })).not.toBeInTheDocument()
    await waitFor(() => expect(linhaDe(4822)).toHaveTextContent('Estornada'))
    expect(listar).toHaveBeenCalledTimes(2)
    expect(obterResumo).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['o erro 500', new ErroApi(500, { message: 'Erro interno.' })],
    ['a falha de rede', new ErroApi(0, { mensagem: 'Sem conexão.' })],
  ])('com %s avisa, mantém a confirmação aberta e habilitada e nada muda', async (_nome, falha) => {
    const user = userEvent.setup()
    estornar.mockRejectedValueOnce(falha)
    await abrirTela()

    await abrirConfirmacao(user)
    await user.click(screen.getByRole('button', { name: 'Confirmar estorno' }))

    expect(await screen.findByText(FALHA_ESTORNO)).toHaveAttribute('role', 'alert')
    expect(screen.getByRole('button', { name: 'Confirmar estorno' })).toBeEnabled()
    expect(listar).toHaveBeenCalledTimes(1)
    expect(obterResumo).toHaveBeenCalledTimes(1)
    expect(linhaDe(4822)).not.toHaveClass('estornada')

    estornar.mockResolvedValueOnce(
      venda({ estornado: true, estornadoEm: '2026-12-01T12:50:00-03:00' })
    )
    await user.click(screen.getByRole('button', { name: 'Confirmar estorno' }))
    await waitFor(() => expect(estornar).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByText(FALHA_ESTORNO)).not.toBeInTheDocument())
  })
})
