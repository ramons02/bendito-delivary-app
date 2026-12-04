import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App.jsx'
import { MARCA_PADRAO } from '../../src/constants/marca.js'
import { ler, salvar } from '../../src/services/marcaService.js'
import { confirmar } from '../../src/services/sessaoService.js'

vi.mock('../../src/services/sessaoService.js', () => ({
  confirmar: vi.fn(),
  entrar: vi.fn(),
  sair: vi.fn(),
}))

vi.mock('../../src/services/marcaService.js', () => ({
  ler: vi.fn(),
  salvar: vi.fn(),
  restaurar: vi.fn(),
}))

vi.mock('../../src/services/contaService.js', () => ({
  listar: vi.fn(() => Promise.resolve([])),
  criar: vi.fn(),
  redefinirSenha: vi.fn(),
  desativar: vi.fn(),
  reativar: vi.fn(),
  trocarSenha: vi.fn(),
  trocarUsuario: vi.fn(),
}))

vi.mock('../../src/pages/DiaPage.jsx', () => ({
  default: () => <p>Vendas do dia simuladas</p>,
}))

const SESSAO = { usuario: 'admin', segundosRestantes: 28800 }
const TITULO = 'Seu caixa de delivery, simples como pedir uma marmita.'
const MARCA = {
  nome: 'Casa da Ana',
  lema: 'Comida de verdade',
  whatsapp1: '62981112222',
  whatsapp2: null,
  instagram: 'casadaana',
  cor: 'ERVA',
  logoVersao: 2,
}

function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((res, rej) => {
    resolver = res
    rejeitar = rej
  })
  return { promessa, resolver, rejeitar }
}

const corDeAcao = () => document.documentElement.style.getPropertyValue('--laranja')
const corEscura = () => document.documentElement.style.getPropertyValue('--laranja-escuro')

beforeEach(() => {
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  window.history.replaceState(null, '', '/')
  document.title = 'Bendito Fogão Caixa'
})

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  document.documentElement.style.removeProperty('--laranja')
  document.documentElement.style.removeProperty('--laranja-escuro')
})

describe('App, identidade da marca', () => {
  it('lê a identidade junto com a sessão e só sai da espera quando as duas terminam', async () => {
    const leitura = adiado()
    confirmar.mockResolvedValue(null)
    ler.mockReturnValue(leitura.promessa)
    render(<App />)

    expect(confirmar).toHaveBeenCalledTimes(1)
    expect(ler).toHaveBeenCalledTimes(1)
    await act(async () => {})
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
    expect(screen.queryByText(TITULO)).toBeNull()

    await act(async () => leitura.resolver(MARCA))
    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(screen.getByText('Acesse o caixa do Casa da Ana')).toBeInTheDocument()
  })

  it('também espera a sessão quando a identidade chega antes', async () => {
    const sessao = adiado()
    confirmar.mockReturnValue(sessao.promessa)
    ler.mockResolvedValue(MARCA)
    render(<App />)

    await act(async () => {})
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
    await act(async () => sessao.resolver(SESSAO))
    expect(await screen.findByText('Vendas do dia simuladas')).toBeInTheDocument()
    expect(screen.getByText('Casa da Ana')).toHaveClass('marca-nome')
  })

  it('aplica o título da aba e a cor da identidade lida', async () => {
    confirmar.mockResolvedValue(null)
    ler.mockResolvedValue(MARCA)
    render(<App />)

    await screen.findByRole('heading', { level: 1, name: TITULO })
    expect(document.title).toBe('Casa da Ana Caixa')
    expect(corDeAcao()).toBe('#5cc066')
    expect(corEscura()).toBe('#22922e')
  })

  it('na falha da leitura usa o padrão, sem aviso', async () => {
    confirmar.mockResolvedValue(null)
    ler.mockRejectedValue(new Error('rede'))
    render(<App />)

    await screen.findByRole('heading', { level: 1, name: TITULO })
    expect(screen.getByText('Acesse o caixa do Bendito Fogão')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.title).toBe('Bendito Fogão Caixa')
    expect(corDeAcao()).toBe('#f58a1f')
  })

  it('passado o prazo de 10 segundos usa o padrão e ignora a resposta tardia', async () => {
    vi.useFakeTimers()
    const leitura = adiado()
    confirmar.mockResolvedValue(null)
    ler.mockReturnValue(leitura.promessa)
    render(<App />)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(9999)
    })
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(screen.getByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(screen.getByText('Acesse o caixa do Bendito Fogão')).toBeInTheDocument()

    await act(async () => leitura.resolver(MARCA))
    expect(screen.getByText('Acesse o caixa do Bendito Fogão')).toBeInTheDocument()
    expect(document.title).toBe('Bendito Fogão Caixa')
  })

  it('a identidade salva na configuração vale na hora no topo, no título e na cor', async () => {
    confirmar.mockResolvedValue(SESSAO)
    ler.mockResolvedValue(MARCA_PADRAO)
    salvar.mockResolvedValue(MARCA)
    const usuario = userEvent.setup()
    render(<App />)

    await screen.findByText('Vendas do dia simuladas')
    await usuario.click(
      within(screen.getByRole('navigation', { name: 'Seções' })).getByRole('button', {
        name: 'Configuração',
      })
    )
    const secao = screen.getByRole('region', { name: 'Identidade da marca' })
    await usuario.click(within(secao).getByRole('button', { name: 'Salvar identidade' }))

    await within(secao).findByText('Identidade salva.')
    expect(screen.getByText('Casa da Ana', { selector: '.marca-nome' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Casa da Ana Marmitaria Delivery' })).toHaveAttribute(
      'src',
      '/api/v1/marca/logo?v=2'
    )
    await waitFor(() => expect(document.title).toBe('Casa da Ana Caixa'))
    expect(corDeAcao()).toBe('#5cc066')
  })
})
