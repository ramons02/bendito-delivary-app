import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App.jsx'
import { requisitar } from '../../src/services/api.js'
import { requisicao } from '../../src/services/http.js'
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

// Tela do caixa simulada: guarda um dado em memória e pede o dia pelo cliente real.
vi.mock('../../src/pages/DiaPage.jsx', () => ({
  default: function DiaSimulado() {
    const [lancamentos, setLancamentos] = useState(0)
    return (
      <div>
        <p>Lançamentos em memória: {lancamentos}</p>
        <button type="button" onClick={() => setLancamentos((n) => n + 1)}>
          Lançar
        </button>
        <button type="button" onClick={() => requisitar('/api/v1/dias/atual').catch(() => {})}>
          Pedir o dia
        </button>
      </div>
    )
  },
}))

const TITULO = 'Seu caixa de delivery, simples como pedir uma marmita.'

function resposta(status) {
  return { ok: status < 300, status, text: async () => '{}' }
}

async function esperarPromessas() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0)
  })
}

async function abrirComSessao(segundosRestantes = 60) {
  confirmar.mockResolvedValue({ usuario: 'admin', segundosRestantes })
  render(<App />)
  await esperarPromessas()
  expect(screen.getByText(/Lançamentos em memória/)).toBeInTheDocument()
}

function mostrarDaMemoria(persisted) {
  const evento = new Event('pageshow')
  Object.defineProperty(evento, 'persisted', { value: persisted })
  window.dispatchEvent(evento)
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn())
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('App, proteção da sessão', () => {
  it('401 de um pedido do caixa leva à página inicial e descarta os dados da memória', async () => {
    fetch.mockResolvedValue(resposta(401))
    await abrirComSessao()
    fireEvent.click(screen.getByRole('button', { name: 'Lançar' }))
    expect(screen.getByText('Lançamentos em memória: 1')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Pedir o dia' }))
    await esperarPromessas()

    expect(screen.getByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(screen.queryByText(/Lançamentos em memória/)).not.toBeInTheDocument()

    entrar.mockResolvedValue({ usuario: 'admin', segundosRestantes: 60 })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar no sistema' }))
    fireEvent.change(screen.getByLabelText('Usuário'), { target: { value: 'admin' } })
    fireEvent.change(screen.getByLabelText('Senha', { selector: 'input' }), {
      target: { value: 'segredo' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    await esperarPromessas()
    expect(screen.getByText('Lançamentos em memória: 0')).toBeInTheDocument()
  })

  it('vai à página inicial no fim de segundosRestantes, e não antes, mesmo com o relógio mudado', async () => {
    await abrirComSessao(60)

    vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(59999)
    })
    expect(screen.getByText(/Lançamentos em memória/)).toBeInTheDocument()

    vi.setSystemTime(Date.now() - 48 * 60 * 60 * 1000)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(screen.getByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(screen.queryByText(/Lançamentos em memória/)).not.toBeInTheDocument()
  })

  it('a página restaurada da memória confirma a sessão de novo e vai ao início com 401', async () => {
    await abrirComSessao()
    confirmar.mockResolvedValue(null)

    act(() => mostrarDaMemoria(true))
    expect(screen.queryByText(/Lançamentos em memória/)).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Carregando')
    await esperarPromessas()

    expect(confirmar).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
  })

  it('a página restaurada da memória com sessão volta ao sistema', async () => {
    await abrirComSessao()

    act(() => mostrarDaMemoria(true))
    await esperarPromessas()

    expect(confirmar).toHaveBeenCalledTimes(2)
    expect(screen.getByText(/Lançamentos em memória/)).toBeInTheDocument()
  })

  it('a página mostrada sem vir da memória não confirma de novo', async () => {
    await abrirComSessao()

    act(() => mostrarDaMemoria(false))
    await esperarPromessas()

    expect(confirmar).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/Lançamentos em memória/)).toBeInTheDocument()
  })

  it('desliga o temporizador e o aviso depois de Sair', async () => {
    sair.mockResolvedValue(undefined)
    await abrirComSessao(60)

    fireEvent.click(screen.getByRole('button', { name: 'Sair' }))
    await esperarPromessas()
    expect(screen.getByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(vi.getTimerCount()).toBe(0)

    fireEvent.click(screen.getByRole('button', { name: 'Entrar no sistema' }))
    fetch.mockResolvedValue(resposta(401))
    await act(async () => {
      await requisicao('/api/v1/dias/atual')
    })
    expect(screen.getByRole('heading', { name: 'Acesso ao caixa' })).toBeInTheDocument()

    act(() => mostrarDaMemoria(true))
    await esperarPromessas()
    expect(confirmar).toHaveBeenCalledTimes(1)
  })
})
