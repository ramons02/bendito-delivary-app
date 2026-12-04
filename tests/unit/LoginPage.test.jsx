import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { textoBloqueio } from '../../src/constants/sessao.js'
import LoginPage from '../../src/pages/LoginPage.jsx'
import { entrar } from '../../src/services/sessaoService.js'
import { conferirRedacao } from './apoioRedacao.js'

vi.mock('../../src/services/sessaoService.js', () => ({
  entrar: vi.fn(),
  confirmar: vi.fn(),
  sair: vi.fn(),
}))

const SESSAO = { usuario: 'admin', segundosRestantes: 28800 }

function abrir() {
  const aoEntrar = vi.fn()
  const aoVoltar = vi.fn()
  const resultado = render(<LoginPage aoEntrar={aoEntrar} aoVoltar={aoVoltar} />)
  return { aoEntrar, aoVoltar, ...resultado }
}

const campoUsuario = () => screen.getByLabelText('Usuário')
const campoSenha = () => screen.getByLabelText('Senha', { selector: 'input' })
const botaoEntrar = () => screen.getByRole('button', { name: 'Entrar' })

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

afterEach(() => {
  vi.clearAllMocks()
})

describe('LoginPage', () => {
  it('mostra os textos do login com o foco no usuário', () => {
    const { container } = abrir()

    expect(screen.getByRole('heading', { level: 1, name: 'Acesso ao caixa' })).toBeInTheDocument()
    expect(campoUsuario()).toHaveFocus()
    expect(campoSenha()).toHaveAttribute('type', 'password')
    expect(botaoEntrar()).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Voltar para o início' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    conferirRedacao(container.textContent)
  })

  it.each([
    ['os dois campos vazios', '', ''],
    ['só o usuário', 'admin', ''],
    ['só a senha', '', 'segredo'],
    ['usuário só de espaços', '   ', 'segredo'],
  ])('com %s recusa sem chamar o serviço', async (_caso, usuarioDigitado, senhaDigitada) => {
    const usuario = userEvent.setup()
    abrir()
    if (usuarioDigitado) await usuario.type(campoUsuario(), usuarioDigitado)
    if (senhaDigitada) await usuario.type(campoSenha(), senhaDigitada)

    await usuario.click(botaoEntrar())

    expect(screen.getByRole('alert')).toHaveTextContent('Informe o usuário e a senha.')
    expect(entrar).not.toHaveBeenCalled()
  })

  it('mostra a recusa da credencial com papel alert e não entra', async () => {
    const usuario = userEvent.setup()
    entrar.mockResolvedValue({ recusado: 'credencial' })
    const { aoEntrar } = abrir()

    await usuario.type(campoUsuario(), 'admin')
    await usuario.type(campoSenha(), 'errada')
    await usuario.click(botaoEntrar())

    expect(await screen.findByRole('alert')).toHaveTextContent('Usuário ou senha incorretos.')
    expect(entrar).toHaveBeenCalledWith('admin', 'errada')
    expect(aoEntrar).not.toHaveBeenCalled()
    expect(botaoEntrar()).toBeEnabled()
  })

  it('mostra Informe o usuário e a senha. na recusa de campos do servidor', async () => {
    const usuario = userEvent.setup()
    entrar.mockResolvedValue({ recusado: 'campos' })
    abrir()

    await usuario.type(campoUsuario(), 'admin')
    await usuario.type(campoSenha(), 'x')
    await usuario.click(botaoEntrar())

    expect(await screen.findByRole('alert')).toHaveTextContent('Informe o usuário e a senha.')
  })

  it('apaga a mensagem ao editar o usuário ou a senha', async () => {
    const usuario = userEvent.setup()
    entrar.mockResolvedValue({ recusado: 'credencial' })
    abrir()

    await usuario.type(campoUsuario(), 'admin')
    await usuario.type(campoSenha(), 'errada')
    await usuario.click(botaoEntrar())
    await screen.findByRole('alert')
    await usuario.type(campoSenha(), 'x')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await usuario.click(botaoEntrar())
    await screen.findByRole('alert')
    await usuario.type(campoUsuario(), 'y')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('alterna mostrar e ocultar a senha sem apagar o que foi digitado', async () => {
    const usuario = userEvent.setup()
    abrir()
    await usuario.type(campoSenha(), 'segredo')

    const olho = screen.getByRole('button', { name: 'Mostrar senha' })
    expect(olho).toHaveAttribute('aria-pressed', 'false')
    await usuario.click(olho)

    const ocultar = screen.getByRole('button', { name: 'Ocultar senha' })
    expect(ocultar).toHaveAttribute('aria-pressed', 'true')
    expect(campoSenha()).toHaveAttribute('type', 'text')
    expect(campoSenha()).toHaveValue('segredo')

    await usuario.click(ocultar)
    expect(campoSenha()).toHaveAttribute('type', 'password')
    expect(campoSenha()).toHaveValue('segredo')
  })

  it('Voltar para o início chama aoVoltar sem chamar o serviço', async () => {
    const usuario = userEvent.setup()
    const { aoVoltar } = abrir()

    await usuario.click(screen.getByRole('button', { name: 'Voltar para o início' }))

    expect(aoVoltar).toHaveBeenCalledTimes(1)
    expect(entrar).not.toHaveBeenCalled()
  })

  it('entra com a sessão devolvida', async () => {
    const usuario = userEvent.setup()
    entrar.mockResolvedValue(SESSAO)
    const { aoEntrar } = abrir()

    await usuario.type(campoUsuario(), '  ADMIN ')
    await usuario.type(campoSenha(), 'segredo')
    await usuario.click(botaoEntrar())

    await vi.waitFor(() => expect(aoEntrar).toHaveBeenCalledWith(SESSAO))
  })

  it('deixa Entrar indisponível durante o envio e envia uma única vez no duplo clique', async () => {
    const usuario = userEvent.setup()
    const pedido = adiado()
    entrar.mockReturnValue(pedido.promessa)
    abrir()

    await usuario.type(campoUsuario(), 'admin')
    await usuario.type(campoSenha(), 'errada')
    await usuario.dblClick(botaoEntrar())

    expect(botaoEntrar()).toBeDisabled()
    expect(entrar).toHaveBeenCalledTimes(1)

    pedido.resolver({ recusado: 'credencial' })
    await screen.findByRole('alert')
    expect(botaoEntrar()).toBeEnabled()
  })

  it('na falha de rede avisa e devolve o botão', async () => {
    const usuario = userEvent.setup()
    entrar.mockRejectedValue(new Error('rede'))
    const { aoEntrar } = abrir()

    await usuario.type(campoUsuario(), 'admin')
    await usuario.type(campoSenha(), 'segredo')
    await usuario.click(botaoEntrar())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível entrar. Verifique a conexão e tente de novo.'
    )
    expect(botaoEntrar()).toBeEnabled()
    expect(aoEntrar).not.toHaveBeenCalled()
  })

  it('escreve o bloqueio com 1 segundo no singular', () => {
    expect(textoBloqueio(1)).toBe(
      'Muitas tentativas erradas. O login está bloqueado por 1 segundo.'
    )
    expect(textoBloqueio(30)).toBe(
      'Muitas tentativas erradas. O login está bloqueado por 30 segundos.'
    )
  })
})
