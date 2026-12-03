import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HistoricoPage from '../../src/pages/HistoricoPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { listarEncerrados } from '../../src/services/diaService.js'
import {
  DIA_15,
  DIA_17,
  HISTORICO_COMPLETO,
  HISTORICO_VAZIO,
  adiado,
  normalizar,
  respostaHistorico,
} from './apoioHistorico.js'

vi.mock('../../src/services/diaService.js', () => ({
  listarEncerrados: vi.fn(),
}))

const FALHA = 'Não foi possível carregar o histórico.'
const CARREGANDO = 'Carregando o histórico.'

beforeEach(() => {
  vi.clearAllMocks()
})

/**
 * Células de dados de uma linha da tabela, com o NBSP da moeda normalizado,
 * sem a célula do Ver detalhes (HU-010).
 */
function celulas(linha) {
  return within(linha)
    .getAllByRole('cell')
    .filter((celula) => !celula.classList.contains('acao'))
    .map((celula) => normalizar(celula.textContent))
}

function linhaDoDia(data) {
  const tabela = screen.getByRole('table')
  return within(tabela)
    .getAllByRole('row')
    .find((linha) => linha.textContent.includes(data))
}

function cartaoTotais() {
  return screen.getByRole('region', { name: /^Totais/ })
}

/** Pares rótulo e valor dos totais, na ordem da tela. */
function totais() {
  const cartao = cartaoTotais()
  const rotulos = within(cartao).getAllByRole('term')
  const valores = within(cartao).getAllByRole('definition')
  return rotulos.map((rotulo, i) => [rotulo.textContent, normalizar(valores[i].textContent)])
}

describe('HistoricoPage, lista e totais', () => {
  it('pede a lista ao montar, sem filtro', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_COMPLETO)

    render(<HistoricoPage />)
    await screen.findByRole('table')

    expect(listarEncerrados).toHaveBeenCalledTimes(1)
    const filtro = listarEncerrados.mock.calls[0][0] ?? {}
    expect(filtro.dataInicial || '').toBe('')
    expect(filtro.dataFinal || '').toBe('')
  })

  it('mostra as colunas da lista na ordem da tela', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_COMPLETO)

    render(<HistoricoPage />)
    const tabela = await screen.findByRole('table')

    expect(screen.getByRole('heading', { name: 'Dias encerrados' })).toBeInTheDocument()
    expect(
      within(tabela)
        .getAllByRole('columnheader')
        .map((c) => c.textContent)
    ).toEqual([
      'Data',
      'Início',
      'Fechamento',
      'Lançamentos',
      'Entradas',
      'Despesas',
      'Resultado do dia',
      'Diferença do caixa',
    ])
  })

  it('monta a linha por troca de texto, do mais recente para o mais antigo', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_COMPLETO)

    render(<HistoricoPage />)
    const tabela = await screen.findByRole('table')

    const linhas = within(tabela).getAllByRole('row').slice(1)
    expect(linhas.map((linha) => celulas(linha)[0])).toEqual([
      '30/11/2026',
      '29/11/2026',
      '28/11/2026',
      '20/11/2026',
    ])
    expect(celulas(linhas[0])).toEqual([
      '30/11/2026',
      '08:15',
      '23:48',
      '12',
      'R$ 842,50',
      'R$ 120,00',
      'R$ 722,50',
      'Sobra de R$ 5,00',
    ])
  })

  it('mostra só a hora do fechamento depois da meia-noite', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_COMPLETO)

    render(<HistoricoPage />)
    await screen.findByRole('table')

    const linha = celulas(linhaDoDia('28/11/2026'))
    expect(linha[1]).toBe('19:40')
    expect(linha[2]).toBe('00:30')
    expect(linha.join(' ')).not.toContain('29/11/2026')
  })

  it('identifica sobra, falta, exato e sem conferência', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_COMPLETO)

    render(<HistoricoPage />)
    await screen.findByRole('table')

    expect(celulas(linhaDoDia('30/11/2026'))[7]).toBe('Sobra de R$ 5,00')
    expect(celulas(linhaDoDia('29/11/2026'))[7]).toBe('Falta de R$ 3,00')
    expect(celulas(linhaDoDia('28/11/2026'))[7]).toBe('Sem conferência')
    expect(celulas(linhaDoDia('20/11/2026'))[7]).toBe('Exato')
  })

  it('mostra valores negativos com o sinal antes da moeda', async () => {
    listarEncerrados.mockResolvedValue(respostaHistorico([DIA_15]))

    render(<HistoricoPage />)
    await screen.findByRole('table')

    expect(celulas(linhaDoDia('28/11/2026'))[6]).toBe('-R$ 50,00')
    expect(totais()).toContainEqual(['Resultado', '-R$ 50,00'])
  })

  it('mostra os totais de todo o histórico com os cinco rótulos', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_COMPLETO)

    render(<HistoricoPage />)
    await screen.findByRole('table')

    expect(
      within(cartaoTotais()).getByRole('heading', { name: 'Totais de todo o histórico' })
    ).toBeInTheDocument()
    expect(totais()).toEqual([
      ['Dias', '4'],
      ['Entradas', 'R$ 1.552,50'],
      ['Despesas', 'R$ 335,50'],
      ['Sangrias', 'R$ 50,00'],
      ['Resultado', 'R$ 1.217,00'],
    ])
  })

  it('mostra o histórico vazio com os totais zerados', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_VAZIO)

    render(<HistoricoPage />)

    expect(await screen.findByText('O histórico ainda está vazio.')).toBeInTheDocument()
    expect(screen.queryByText('Não há dias encerrados no período escolhido.')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(totais()).toEqual([
      ['Dias', '0'],
      ['Entradas', 'R$ 0,00'],
      ['Despesas', 'R$ 0,00'],
      ['Sangrias', 'R$ 0,00'],
      ['Resultado', 'R$ 0,00'],
    ])
  })

  it('mostra o período sem dias quando há histórico mas a lista vem vazia', async () => {
    listarEncerrados.mockResolvedValue(respostaHistorico([]))

    render(<HistoricoPage />)

    expect(
      await screen.findByText('Não há dias encerrados no período escolhido.')
    ).toBeInTheDocument()
    expect(screen.queryByText('O histórico ainda está vazio.')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('mostra o carregamento como estado, sem zeros nem lista', async () => {
    const pedido = adiado()
    listarEncerrados.mockReturnValue(pedido.promessa)

    render(<HistoricoPage />)

    expect(screen.getByRole('status')).toHaveTextContent(CARREGANDO)
    expect(screen.queryByText(/R\$/)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('region', { name: /^Totais/ })).toBeNull()

    await act(async () => pedido.resolver(HISTORICO_COMPLETO))
    expect(screen.queryByText(CARREGANDO)).toBeNull()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it.each([
    ['o erro 500', new ErroApi(500, { message: 'Erro interno.' })],
    ['a recusa 400', new ErroApi(400, { message: '[dataInicial] Informe a data inicial.' })],
    ['a falha de rede', new ErroApi(0, { mensagem: 'Sem conexão.' })],
  ])('na falha por %s avisa sem lista, sem totais e sem mover o foco', async (_, erro) => {
    listarEncerrados.mockRejectedValue(erro)
    const focoAntes = document.activeElement

    render(<HistoricoPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(FALHA)
    expect(screen.queryByText(erro.message)).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('region', { name: /^Totais/ })).toBeNull()
    expect(screen.queryByText(/R\$/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeEnabled()
    expect(document.activeElement).toBe(focoAntes)
  })

  it('Tentar de novo fica desabilitado durante o pedido e volta na nova falha', async () => {
    const usuario = userEvent.setup()
    listarEncerrados.mockRejectedValueOnce(new ErroApi(500, {}))
    render(<HistoricoPage />)
    const botao = await screen.findByRole('button', { name: 'Tentar de novo' })

    const segundo = adiado()
    listarEncerrados.mockReturnValueOnce(segundo.promessa)
    await usuario.click(botao)

    expect(botao).toBeDisabled()
    expect(listarEncerrados).toHaveBeenCalledTimes(2)
    await act(async () => segundo.rejeitar(new ErroApi(500, {})))
    expect(botao).toBeEnabled()
    expect(screen.getByRole('alert')).toHaveTextContent(FALHA)

    listarEncerrados.mockResolvedValueOnce(HISTORICO_COMPLETO)
    await usuario.click(botao)

    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(listarEncerrados).toHaveBeenCalledTimes(3)
  })

  it('descarta a resposta antiga de uma tela já desmontada', async () => {
    const antigo = adiado()
    listarEncerrados.mockReturnValueOnce(antigo.promessa)
    const primeira = render(<HistoricoPage />)
    primeira.unmount()

    listarEncerrados.mockResolvedValueOnce(respostaHistorico([DIA_17]))
    render(<HistoricoPage />)
    await screen.findByRole('table')

    await act(async () => antigo.resolver(HISTORICO_COMPLETO))

    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2))
    expect(screen.queryByText('20/11/2026')).toBeNull()
  })

  it('não oferece ação de lançar, alterar, estornar, cancelar ou reabrir', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_COMPLETO)

    render(<HistoricoPage />)
    await screen.findByRole('table')

    expect(
      screen.queryByRole('button', {
        name: /lançar|registrar|alterar|editar|estornar|cancelar|reabrir|excluir|fechar/i,
      })
    ).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('nenhum texto da tela tem travessão', async () => {
    listarEncerrados.mockResolvedValue(HISTORICO_COMPLETO)

    const { container } = render(<HistoricoPage />)
    await screen.findByRole('table')

    expect(container.textContent).not.toMatch(/[‒–—―]/)
  })
})
