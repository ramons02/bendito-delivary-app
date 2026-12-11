import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App.jsx'
import PaginaInicialPage from '../../src/pages/PaginaInicialPage.jsx'
import LoginPage from '../../src/pages/LoginPage.jsx'
import { buscarDiaAtual, listarEncerrados } from '../../src/services/diaService.js'
import { confirmar } from '../../src/services/sessaoService.js'

// A identidade da marca é lida junto com a sessão; aqui ela responde o padrão.
vi.mock('../../src/services/marcaService.js', async () => {
  const { MARCA_PADRAO } = await import('../../src/constants/marca.js')
  return { ler: vi.fn(() => Promise.resolve(MARCA_PADRAO)), salvar: vi.fn(), restaurar: vi.fn() }
})

vi.mock('../../src/services/sessaoService.js', () => ({
  confirmar: vi.fn(),
  entrar: vi.fn(),
  sair: vi.fn(),
}))

vi.mock('../../src/services/diaService.js', () => ({
  buscarDiaAtual: vi.fn(),
  encerrarDia: vi.fn(),
  conferirCaixa: vi.fn(),
  listarEncerrados: vi.fn(),
}))

vi.mock('../../src/pages/DiaPage.jsx', () => ({
  default: () => <p>Vendas do dia simuladas</p>,
}))

vi.mock('../../src/pages/LoginPage.jsx', () => ({
  default: vi.fn(({ aoVoltar }) => (
    <div>
      <h1>Acesso ao caixa</h1>
      <button type="button" onClick={aoVoltar}>
        Voltar para o início
      </button>
    </div>
  )),
}))

vi.mock('../../src/pages/PaginaInicialPage.jsx', async (importOriginal) => {
  const original = await importOriginal()
  return { default: vi.fn((propriedades) => original.default(propriedades)) }
})

const SESSAO = { usuario: 'admin', segundosRestantes: 28800 }
const TITULO = 'Seu caixa de delivery, simples como pedir uma marmita.'

/** Promessa controlada pelo teste. */
function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((sim, nao) => {
    resolver = sim
    rejeitar = nao
  })
  return { promessa, resolver, rejeitar }
}

const ultimaPropriedade = () => PaginaInicialPage.mock.lastCall[0]
const montagensDoLogin = () => new Set(LoginPage.mock.calls.map((chamada) => chamada[0])).size

beforeEach(() => {
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  window.history.replaceState(null, '', '/')
})

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  window.history.replaceState(null, '', '/')
})

describe('App, tela de entrada', () => {
  it('mostra a tela de espera enquanto a sessão é conferida', () => {
    confirmar.mockReturnValue(new Promise(() => {}))
    render(<App />)

    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
    expect(screen.queryByText(TITULO)).not.toBeInTheDocument()
    expect(screen.queryByText('Vendas do dia simuladas')).not.toBeInTheDocument()
  })

  it('com sessão mostra as vendas do dia e nunca monta a página inicial', async () => {
    confirmar.mockResolvedValue(SESSAO)
    render(<App />)

    expect(await screen.findByText('Vendas do dia simuladas')).toBeInTheDocument()
    expect(PaginaInicialPage).not.toHaveBeenCalled()
    expect(confirmar).toHaveBeenCalledTimes(1)
  })

  it('sem sessão mostra a página inicial, sem pedir dado do caixa', async () => {
    confirmar.mockResolvedValue(null)
    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(buscarDiaAtual).not.toHaveBeenCalled()
    expect(listarEncerrados).not.toHaveBeenCalled()
    expect(confirmar).toHaveBeenCalledTimes(1)
  })

  it('com a conferência rejeitada mostra a página inicial', async () => {
    confirmar.mockRejectedValue(new Error('rede'))
    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
  })

  it('aos 10000 milissegundos sem resposta mostra a página inicial e ignora a resposta tardia', async () => {
    vi.useFakeTimers()
    const conferencia = adiado()
    confirmar.mockReturnValue(conferencia.promessa)
    render(<App />)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(9999)
    })
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(screen.getByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()

    await act(async () => {
      conferencia.resolver(SESSAO)
      await vi.runAllTimersAsync()
    })
    expect(screen.getByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(screen.queryByText('Vendas do dia simuladas')).not.toBeInTheDocument()
    expect(confirmar).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['Entrar do topo', (tela) => within(tela.getByRole('banner')).getByRole('button')],
    [
      'Entrar do bloco de acesso',
      (tela) => within(tela.getByRole('main')).getByRole('button', { name: 'Entrar' }),
    ],
    ['Entrar no sistema', (tela) => tela.getByRole('button', { name: 'Entrar no sistema' })],
  ])('%s mostra o login', async (_nome, acesso) => {
    const usuario = userEvent.setup()
    confirmar.mockResolvedValue(null)
    render(<App />)
    await screen.findByRole('heading', { level: 1, name: TITULO })

    await usuario.click(acesso(screen))

    expect(screen.getByRole('heading', { name: 'Acesso ao caixa' })).toBeInTheDocument()
    expect(screen.queryByText(TITULO)).not.toBeInTheDocument()
    expect(buscarDiaAtual).not.toHaveBeenCalled()
  })

  it('dois acessos seguidos mostram um único login', async () => {
    confirmar.mockResolvedValue(null)
    render(<App />)
    await screen.findByRole('heading', { level: 1, name: TITULO })

    const { aoEntrar } = ultimaPropriedade()
    act(() => {
      aoEntrar()
      aoEntrar()
    })

    expect(screen.getAllByRole('heading', { name: 'Acesso ao caixa' })).toHaveLength(1)
    expect(montagensDoLogin()).toBe(1)
  })

  it('abre na âncora só na primeira decisão e volta do login no topo', async () => {
    const usuario = userEvent.setup()
    window.history.replaceState(null, '', '/#canais')
    confirmar.mockResolvedValue(null)
    render(<App />)
    await screen.findByRole('heading', { level: 1, name: TITULO })

    expect(ultimaPropriedade().abrirNaAncora).toBe(true)
    // A ida à seção roda num efeito depois da pintura: o título pode chegar antes dela.
    await vi.waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1))

    await usuario.click(screen.getByRole('button', { name: 'Entrar no sistema' }))
    window.scrollTo.mockClear()
    await usuario.click(screen.getByRole('button', { name: 'Voltar para o início' }))

    expect(screen.getByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(ultimaPropriedade().abrirNaAncora).toBe(false)
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1)
    expect(confirmar).toHaveBeenCalledTimes(1)
    expect(buscarDiaAtual).not.toHaveBeenCalled()
  })
})
