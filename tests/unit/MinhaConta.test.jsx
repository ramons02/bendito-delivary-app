import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MinhaConta from '../../src/components/MinhaConta.jsx'
import { ErroApi } from '../../src/services/api.js'
import { trocarSenha, trocarUsuario } from '../../src/services/contaService.js'

vi.mock('../../src/services/contaService.js', () => ({
  trocarSenha: vi.fn(),
  trocarUsuario: vi.fn(),
}))

const FALHA = 'Não foi possível salvar. Verifique a conexão e tente de novo.'
const USUARIO_ALTERADO = 'Usuário alterado. As outras sessões desta conta foram encerradas.'
const SENHA_ALTERADA = 'Senha alterada. As outras sessões desta conta foram encerradas.'

function montar(props = {}) {
  const aoTrocarUsuario = vi.fn()
  const resultado = render(
    <MinhaConta usuario="admin" aoTrocarUsuario={aoTrocarUsuario} {...props} />
  )
  return { aoTrocarUsuario, usuario: userEvent.setup(), ...resultado }
}

const formUsuario = () => screen.getByRole('form', { name: 'Trocar usuário' })
const formSenha = () => screen.getByRole('form', { name: 'Trocar senha' })
const campo = (form, rotulo) => within(form()).getByLabelText(rotulo)
const botaoUsuario = () => within(formUsuario()).getByRole('button', { name: 'Salvar usuário' })
const botaoSenha = () => within(formSenha()).getByRole('button', { name: 'Salvar senha' })

function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((res, rej) => {
    resolver = res
    rejeitar = rej
  })
  return { promessa, resolver, rejeitar }
}

const recusaDeCampo = (campoDaApi, mensagem) =>
  new ErroApi(400, { message: `[${campoDaApi}] ${mensagem}`, severity: 'WARNING', status: 400 })

async function preencherSenha(usuario, atual, nova, confirmacao = nova) {
  if (atual) await usuario.type(campo(formSenha, 'Senha atual'), atual)
  if (nova) await usuario.type(campo(formSenha, 'Senha nova'), nova)
  if (confirmacao) await usuario.type(campo(formSenha, 'Confirmar senha nova'), confirmacao)
}

async function preencherUsuario(usuario, novo, atual) {
  if (novo) await usuario.type(campo(formUsuario, 'Usuário novo'), novo)
  if (atual) await usuario.type(campo(formUsuario, 'Senha atual'), atual)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('MinhaConta: estrutura', () => {
  it('mostra o usuário atual, os dois formulários e campos de senha sempre ocultos', () => {
    montar()
    expect(screen.getByRole('region', { name: 'Minha conta' })).toBeInTheDocument()
    expect(screen.getByText('Usuário atual: admin')).toBeInTheDocument()
    expect(campo(formUsuario, 'Usuário novo')).toHaveAttribute('type', 'text')
    expect(campo(formUsuario, 'Senha atual')).toHaveAttribute('type', 'password')
    expect(campo(formSenha, 'Senha atual')).toHaveAttribute('type', 'password')
    expect(campo(formSenha, 'Senha nova')).toHaveAttribute('type', 'password')
    expect(campo(formSenha, 'Confirmar senha nova')).toHaveAttribute('type', 'password')
    expect(screen.queryByRole('button', { name: /mostrar senha/i })).not.toBeInTheDocument()
  })
})

describe('MinhaConta: Trocar senha', () => {
  it('recusa na tela sem enviar, com aria-invalid, aria-describedby e foco no primeiro campo', async () => {
    const { usuario } = montar()
    await preencherSenha(usuario, '', 'curta1', 'outra')
    await usuario.click(botaoSenha())

    expect(trocarSenha).not.toHaveBeenCalled()
    const atual = campo(formSenha, 'Senha atual')
    expect(atual).toHaveAttribute('aria-invalid', 'true')
    expect(atual).toHaveAccessibleDescription('Informe a senha atual.')
    expect(campo(formSenha, 'Senha nova')).toHaveAccessibleDescription(
      'A senha precisa ter ao menos 8 caracteres.'
    )
    expect(campo(formSenha, 'Confirmar senha nova')).toHaveAccessibleDescription(
      'A confirmação precisa ser igual à senha.'
    )
    expect(atual).toHaveFocus()
  })

  it('a recusa some ao editar o campo', async () => {
    const { usuario } = montar()
    await usuario.click(botaoSenha())
    expect(within(formSenha()).getByText('Informe a senha atual.')).toBeInTheDocument()
    await usuario.type(campo(formSenha, 'Senha atual'), 'x')
    expect(within(formSenha()).queryByText('Informe a senha atual.')).not.toBeInTheDocument()
  })

  it('no sucesso envia os três campos, limpa, mostra o aviso e leva o foco a ele', async () => {
    trocarSenha.mockResolvedValue(undefined)
    const { usuario } = montar()
    await preencherSenha(usuario, 'senha-atual-1', 'senha-nova-123')
    await usuario.click(botaoSenha())

    expect(trocarSenha).toHaveBeenCalledWith({
      senhaAtual: 'senha-atual-1',
      senhaNova: 'senha-nova-123',
      confirmacao: 'senha-nova-123',
    })
    const aviso = await screen.findByRole('status')
    expect(aviso).toHaveTextContent(SENHA_ALTERADA)
    expect(aviso).toHaveFocus()
    expect(botaoSenha()).toBeEnabled()
    expect(campo(formSenha, 'Senha atual')).toHaveValue('')
    expect(campo(formSenha, 'Senha nova')).toHaveValue('')
    expect(campo(formSenha, 'Confirmar senha nova')).toHaveValue('')
  })

  it('o aviso some ao editar qualquer campo da seção', async () => {
    trocarSenha.mockResolvedValue(undefined)
    const { usuario } = montar()
    await preencherSenha(usuario, 'senha-atual-1', 'senha-nova-123')
    await usuario.click(botaoSenha())
    await screen.findByRole('status')

    await usuario.type(campo(formUsuario, 'Usuário novo'), 'a')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it.each([
    ['senhaAtual', 'Senha atual incorreta.', 'Senha atual'],
    ['senhaNova', 'A senha nova precisa ser diferente da atual.', 'Senha nova'],
    ['confirmacao', 'A confirmação precisa ser igual à senha.', 'Confirmar senha nova'],
  ])(
    'a recusa [%s] do servidor vai abaixo do campo, com o foco nele',
    async (campoDaApi, mensagem, rotulo) => {
      trocarSenha.mockRejectedValue(recusaDeCampo(campoDaApi, mensagem))
      const { usuario } = montar()
      await preencherSenha(usuario, 'senha-atual-1', 'senha-nova-123')
      await usuario.click(botaoSenha())

      const alvo = campo(formSenha, rotulo)
      expect(await within(formSenha()).findByText(mensagem)).toBeInTheDocument()
      expect(alvo).toHaveAccessibleDescription(mensagem)
      expect(alvo).toHaveFocus()
      expect(botaoSenha()).toBeEnabled()
      expect(campo(formSenha, 'Senha nova')).toHaveValue('senha-nova-123')
    }
  )

  it.each([
    [30, 'Muitas tentativas erradas. O login está bloqueado por 30 segundos.'],
    [1, 'Muitas tentativas erradas. O login está bloqueado por 1 segundo.'],
  ])(
    'o 429 com %i segundos mostra o bloqueio no formulário, com o botão disponível',
    async (segundos, texto) => {
      const erro = new ErroApi(
        429,
        { mensagem: 'Muitas tentativas erradas. Tente de novo em instantes.' },
        new Headers({ 'Retry-After': String(segundos) })
      )
      trocarSenha.mockRejectedValue(erro)
      const { usuario } = montar()
      await preencherSenha(usuario, 'senha-atual-1', 'senha-nova-123')
      await usuario.click(botaoSenha())

      expect(await within(formSenha()).findByRole('alert')).toHaveTextContent(texto)
      expect(botaoSenha()).toBeEnabled()
      expect(within(formUsuario()).queryByRole('alert')).not.toBeInTheDocument()
    }
  )

  it.each([
    ['a falha de rede', new ErroApi(0, { mensagem: 'sem rede' })],
    ['o erro inesperado', new ErroApi(500, { message: 'Erro interno.' })],
    ['o 400 sem campo conhecido', new ErroApi(400, { message: 'Não foi possível ler o pedido.' })],
  ])('%s mostra a falha no formulário e mantém o digitado', async (_nome, erro) => {
    trocarSenha.mockRejectedValue(erro)
    const { usuario } = montar()
    await preencherSenha(usuario, 'senha-atual-1', 'senha-nova-123')
    await usuario.click(botaoSenha())

    expect(await within(formSenha()).findByRole('alert')).toHaveTextContent(FALHA)
    expect(campo(formSenha, 'Senha atual')).toHaveValue('senha-atual-1')
    expect(campo(formSenha, 'Senha nova')).toHaveValue('senha-nova-123')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('o 401 não mostra mensagem: a App leva à página inicial', async () => {
    trocarSenha.mockRejectedValue(new ErroApi(401, { mensagem: 'Faça o login para continuar.' }))
    const { usuario } = montar()
    await preencherSenha(usuario, 'senha-atual-1', 'senha-nova-123')
    await usuario.click(botaoSenha())
    await act(async () => {})
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('ignora o toque duplo e deixa o botão indisponível durante o envio', async () => {
    const pendente = adiado()
    trocarSenha.mockReturnValue(pendente.promessa)
    const { usuario } = montar()
    await preencherSenha(usuario, 'senha-atual-1', 'senha-nova-123')
    await usuario.click(botaoSenha())
    expect(botaoSenha()).toBeDisabled()
    await usuario.click(botaoSenha())
    expect(trocarSenha).toHaveBeenCalledTimes(1)

    await act(async () => pendente.resolver(undefined))
    expect(botaoSenha()).toBeEnabled()
  })
})

describe('MinhaConta: Trocar usuário', () => {
  it('recusa usuário vazio e senha atual vazia na tela, com foco no usuário novo', async () => {
    const { usuario } = montar()
    await usuario.type(campo(formUsuario, 'Usuário novo'), '   ')
    await usuario.click(botaoUsuario())

    expect(trocarUsuario).not.toHaveBeenCalled()
    expect(campo(formUsuario, 'Usuário novo')).toHaveAccessibleDescription('Informe o usuário.')
    expect(campo(formUsuario, 'Senha atual')).toHaveAccessibleDescription('Informe a senha atual.')
    expect(campo(formUsuario, 'Usuário novo')).toHaveFocus()
  })

  it('no sucesso avisa a App com o usuário gravado, limpa e mostra o aviso', async () => {
    trocarUsuario.mockResolvedValue('teste.um')
    const { usuario, aoTrocarUsuario, rerender } = montar()
    await preencherUsuario(usuario, '  Teste.Um ', 'senha-atual-1')
    await usuario.click(botaoUsuario())

    expect(trocarUsuario).toHaveBeenCalledWith({
      usuario: '  Teste.Um ',
      senhaAtual: 'senha-atual-1',
    })
    const aviso = await screen.findByRole('status')
    expect(aviso).toHaveTextContent(USUARIO_ALTERADO)
    expect(aviso).toHaveFocus()
    expect(aoTrocarUsuario).toHaveBeenCalledWith('teste.um')
    expect(campo(formUsuario, 'Usuário novo')).toHaveValue('')
    expect(campo(formUsuario, 'Senha atual')).toHaveValue('')

    rerender(<MinhaConta usuario="teste.um" aoTrocarUsuario={aoTrocarUsuario} />)
    expect(screen.getByText('Usuário atual: teste.um')).toBeInTheDocument()
  })

  it.each([
    ['usuario', 'Este usuário já está em uso.', 'Usuário novo'],
    ['usuario', 'Informe um usuário diferente do atual.', 'Usuário novo'],
    ['senhaAtual', 'Senha atual incorreta.', 'Senha atual'],
  ])('a recusa [%s] %s vai abaixo do campo', async (campoDaApi, mensagem, rotulo) => {
    trocarUsuario.mockRejectedValue(recusaDeCampo(campoDaApi, mensagem))
    const { usuario, aoTrocarUsuario } = montar()
    await preencherUsuario(usuario, 'caixa', 'senha-atual-1')
    await usuario.click(botaoUsuario())

    expect(await within(formUsuario()).findByText(mensagem)).toBeInTheDocument()
    expect(campo(formUsuario, rotulo)).toHaveFocus()
    expect(aoTrocarUsuario).not.toHaveBeenCalled()
    expect(screen.getByText('Usuário atual: admin')).toBeInTheDocument()
  })

  it('o 429 mostra o bloqueio só no formulário do usuário', async () => {
    trocarUsuario.mockRejectedValue(
      new ErroApi(429, { mensagem: 'x' }, new Headers({ 'Retry-After': '12' }))
    )
    const { usuario } = montar()
    await preencherUsuario(usuario, 'novo', 'senha-atual-1')
    await usuario.click(botaoUsuario())

    expect(await within(formUsuario()).findByRole('alert')).toHaveTextContent(
      'Muitas tentativas erradas. O login está bloqueado por 12 segundos.'
    )
    expect(botaoUsuario()).toBeEnabled()
  })

  it('a falha de rede mostra a falha e mantém o digitado', async () => {
    trocarUsuario.mockRejectedValue(new ErroApi(0, { mensagem: 'sem rede' }))
    const { usuario } = montar()
    await preencherUsuario(usuario, 'novo', 'senha-atual-1')
    await usuario.click(botaoUsuario())

    expect(await within(formUsuario()).findByRole('alert')).toHaveTextContent(FALHA)
    expect(campo(formUsuario, 'Usuário novo')).toHaveValue('novo')
  })
})
