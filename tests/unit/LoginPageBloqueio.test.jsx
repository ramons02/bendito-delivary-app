import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LoginPage from '../../src/pages/LoginPage.jsx'
import { entrar } from '../../src/services/sessaoService.js'

vi.mock('../../src/services/sessaoService.js', () => ({
  entrar: vi.fn(),
  confirmar: vi.fn(),
  sair: vi.fn(),
}))

const BLOQUEIO_30 = 'Muitas tentativas erradas. O login está bloqueado por 30 segundos.'

const campoUsuario = () => screen.getByLabelText('Usuário')
const campoSenha = () => screen.getByLabelText('Senha', { selector: 'input' })
const botaoEntrar = () => screen.getByRole('button', { name: 'Entrar' })

function abrir() {
  const aoEntrar = vi.fn()
  render(<LoginPage aoEntrar={aoEntrar} aoVoltar={vi.fn()} />)
  return { aoEntrar }
}

/** Preenche e envia o formulário, esperando a resposta simulada do serviço. */
async function tentar(usuario = 'admin', senha = 'errada') {
  fireEvent.change(campoUsuario(), { target: { value: usuario } })
  fireEvent.change(campoSenha(), { target: { value: senha } })
  await act(async () => {
    fireEvent.click(botaoEntrar())
  })
}

/** Avança o relógio simulado, um segundo por vez. */
function passar(segundos) {
  for (let i = 0; i < segundos; i += 1) {
    act(() => {
      vi.advanceTimersByTime(1000)
    })
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('LoginPage no bloqueio do login', () => {
  it('mostra o bloqueio de 30 segundos com papel alert e Entrar indisponível', async () => {
    entrar.mockResolvedValue({ bloqueado: 30 })
    const { aoEntrar } = abrir()

    await tentar()

    expect(screen.getByRole('alert')).toHaveTextContent(BLOQUEIO_30)
    expect(botaoEntrar()).toBeDisabled()
    expect(botaoEntrar()).toHaveAttribute('aria-disabled', 'true')
    expect(aoEntrar).not.toHaveBeenCalled()
  })

  it('diminui a contagem a cada segundo e escreve 1 segundo no singular', async () => {
    entrar.mockResolvedValue({ bloqueado: 30 })
    abrir()
    await tentar()

    passar(1)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Muitas tentativas erradas. O login está bloqueado por 29 segundos.'
    )
    passar(27)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Muitas tentativas erradas. O login está bloqueado por 2 segundos.'
    )
    passar(1)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Muitas tentativas erradas. O login está bloqueado por 1 segundo.'
    )
    expect(botaoEntrar()).toBeDisabled()
  })

  it('em zero a mensagem some e Entrar volta a ficar disponível', async () => {
    entrar.mockResolvedValue({ bloqueado: 3 })
    abrir()
    await tentar()

    passar(2)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    passar(1)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(botaoEntrar()).toBeEnabled()
    expect(botaoEntrar()).toHaveAttribute('aria-disabled', 'false')
  })

  it('não envia nada durante o bloqueio, nem pelo envio do formulário', async () => {
    entrar.mockResolvedValue({ bloqueado: 30 })
    abrir()
    await tentar()

    await act(async () => {
      fireEvent.submit(screen.getByRole('form', { name: 'Acesso ao caixa' }))
    })

    expect(entrar).toHaveBeenCalledTimes(1)
  })

  it('editar o usuário ou a senha não apaga a mensagem do bloqueio', async () => {
    entrar.mockResolvedValue({ bloqueado: 30 })
    abrir()
    await tentar()

    fireEvent.change(campoSenha(), { target: { value: 'outra' } })
    fireEvent.change(campoUsuario(), { target: { value: 'outro' } })

    expect(screen.getByRole('alert')).toHaveTextContent(BLOQUEIO_30)
    expect(botaoEntrar()).toBeDisabled()
  })

  it('nova resposta de bloqueio retoma a contagem pelo número recebido', async () => {
    entrar.mockResolvedValueOnce({ bloqueado: 2 }).mockResolvedValueOnce({ bloqueado: 12 })
    abrir()
    await tentar()
    passar(2)
    expect(botaoEntrar()).toBeEnabled()

    await tentar('admin', 'senha-correta')

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Muitas tentativas erradas. O login está bloqueado por 12 segundos.'
    )
    expect(botaoEntrar()).toBeDisabled()
    passar(1)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Muitas tentativas erradas. O login está bloqueado por 11 segundos.'
    )
  })

  it('depois do bloqueio, a credencial errada volta a mostrar a recusa', async () => {
    entrar.mockResolvedValueOnce({ bloqueado: 1 }).mockResolvedValueOnce({ recusado: 'credencial' })
    abrir()
    await tentar()
    passar(1)

    await tentar()

    expect(screen.getByRole('alert')).toHaveTextContent('Usuário ou senha incorretos.')
    expect(botaoEntrar()).toBeEnabled()
  })
})
