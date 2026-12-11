import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App.jsx'
import LoginPage from '../../src/pages/LoginPage.jsx'
import { confirmar, entrar, sair } from '../../src/services/sessaoService.js'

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

vi.mock('../../src/pages/DiaPage.jsx', () => ({
  default: () => <p>Vendas do dia simuladas</p>,
}))

vi.mock('../../src/pages/LoginPage.jsx', async (importOriginal) => {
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

beforeEach(() => {
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  vi.clearAllMocks()
})

async function abrirComSessao() {
  confirmar.mockResolvedValue(SESSAO)
  render(<App />)
  await screen.findByText('Vendas do dia simuladas')
}

describe('App, entrada e saída', () => {
  it('a entrada pelo login leva às vendas do dia', async () => {
    const usuario = userEvent.setup()
    confirmar.mockResolvedValue(null)
    entrar.mockResolvedValue(SESSAO)
    render(<App />)
    await screen.findByRole('heading', { level: 1, name: TITULO })

    await usuario.click(screen.getByRole('button', { name: 'Entrar no sistema' }))
    await usuario.type(screen.getByLabelText('Usuário'), 'admin')
    await usuario.type(screen.getByLabelText('Senha', { selector: 'input' }), 'segredo')
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByText('Vendas do dia simuladas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sair' })).toBeEnabled()
    expect(screen.queryByRole('heading', { name: 'Acesso ao caixa' })).not.toBeInTheDocument()
  })

  it('abrir com sessão ativa nunca mostra o login', async () => {
    await abrirComSessao()

    expect(LoginPage).not.toHaveBeenCalled()
    expect(screen.queryByText(TITULO)).not.toBeInTheDocument()
  })

  it('Sair com 204 leva à página inicial', async () => {
    const usuario = userEvent.setup()
    sair.mockResolvedValue(undefined)
    await abrirComSessao()

    await usuario.click(screen.getByRole('button', { name: 'Sair' }))

    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(screen.queryByText('Vendas do dia simuladas')).not.toBeInTheDocument()
    expect(sair).toHaveBeenCalledTimes(1)
  })

  it('Sair fica indisponível durante o pedido', async () => {
    const usuario = userEvent.setup()
    const pedido = adiado()
    sair.mockReturnValue(pedido.promessa)
    await abrirComSessao()

    await usuario.click(screen.getByRole('button', { name: 'Sair' }))

    expect(screen.getByRole('button', { name: 'Sair' })).toBeDisabled()
    pedido.resolver(undefined)
    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
  })

  it('Sair com falha mantém o sistema, avisa e deixa Sair disponível', async () => {
    const usuario = userEvent.setup()
    sair.mockRejectedValueOnce(new Error('rede'))
    await abrirComSessao()

    await usuario.click(screen.getByRole('button', { name: 'Sair' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível sair. Tente de novo.'
    )
    expect(screen.getByText('Vendas do dia simuladas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sair' })).toBeEnabled()

    sair.mockResolvedValueOnce(undefined)
    await usuario.click(screen.getByRole('button', { name: 'Sair' }))
    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(sair).toHaveBeenCalledTimes(2)
  })
})
