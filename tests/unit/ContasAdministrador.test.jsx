import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ContasAdministrador from '../../src/components/ContasAdministrador.jsx'
import { ErroApi } from '../../src/services/api.js'
import {
  criar,
  desativar,
  listar,
  reativar,
  redefinirSenha,
} from '../../src/services/contaService.js'

vi.mock('../../src/services/contaService.js', () => ({
  listar: vi.fn(),
  criar: vi.fn(),
  redefinirSenha: vi.fn(),
  desativar: vi.fn(),
  reativar: vi.fn(),
}))

const FALHA = 'Não foi possível salvar. Verifique a conexão e tente de novo.'

const ADMIN = {
  id: 1,
  usuario: 'admin',
  ativa: true,
  ultimoAcesso: '2026-12-04T09:12:00-03:00',
  propria: true,
}
const ANA = { id: 2, usuario: 'ana', ativa: true, ultimoAcesso: null, propria: false }
const YURE = {
  id: 3,
  usuario: 'yure',
  ativa: false,
  ultimoAcesso: '2026-12-03T21:05:00-03:00',
  propria: false,
}
const LISTA = [ADMIN, ANA, YURE]

function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((res, rej) => {
    resolver = res
    rejeitar = rej
  })
  return { promessa, resolver, rejeitar }
}

async function montar() {
  const usuario = userEvent.setup()
  render(<ContasAdministrador />)
  await screen.findByRole('table')
  return usuario
}

const linha = (nome) => screen.getByRole('row', { name: new RegExp(`^${nome}`) })
const formNova = () => screen.getByRole('form', { name: 'Nova conta' })
const formRedefinir = (nome) => screen.getByRole('form', { name: `Redefinir a senha de ${nome}` })
const pergunta = (nome) =>
  `Desativar a conta ${nome}? Ela sai do sistema na hora e não entra mais até ser reativada.`

beforeEach(() => {
  vi.clearAllMocks()
  listar.mockResolvedValue(LISTA)
})

describe('ContasAdministrador: leitura', () => {
  it('mostra Carregando as contas. enquanto lê', async () => {
    const pendente = adiado()
    listar.mockReturnValue(pendente.promessa)
    render(<ContasAdministrador />)
    expect(screen.getByRole('status')).toHaveTextContent('Carregando as contas.')
    await act(async () => pendente.resolver(LISTA))
    expect(screen.queryByText('Carregando as contas.')).not.toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('na falha mostra o alerta e Tentar de novo lê outra vez', async () => {
    listar.mockRejectedValueOnce(new ErroApi(0, { mensagem: 'sem rede' }))
    const usuario = userEvent.setup()
    render(<ContasAdministrador />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as contas.'
    )
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(listar).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('mostra as colunas, a situação, o último acesso e Nunca entrou', async () => {
    await montar()
    const cabecalhos = screen.getAllByRole('columnheader').map((c) => c.textContent)
    expect(cabecalhos).toEqual(['Usuário', 'Situação', 'Último acesso', 'Ações'])

    expect(within(linha('admin')).getByText('Ativa')).toBeInTheDocument()
    expect(within(linha('admin')).getByText('04/12/2026 às 09:12')).toBeInTheDocument()
    expect(within(linha('ana')).getByText('Nunca entrou')).toBeInTheDocument()
    expect(within(linha('yure')).getByText('Desativada')).toBeInTheDocument()
    expect(within(linha('yure')).getByText('03/12/2026 às 21:05')).toBeInTheDocument()
  })

  it('mantém a ordem do servidor', async () => {
    await montar()
    const usuarios = screen
      .getAllByRole('row')
      .slice(1)
      .map((r) => r.getAttribute('data-usuario'))
    expect(usuarios).toEqual(['admin', 'ana', 'yure'])
  })

  it('a conta da sessão tem Você e nenhuma ação', async () => {
    await montar()
    expect(within(linha('admin')).getByText('Você')).toBeInTheDocument()
    expect(within(linha('admin')).queryAllByRole('button')).toHaveLength(0)
    expect(within(linha('ana')).queryByText('Você')).not.toBeInTheDocument()
  })

  it('as outras contas têm ações com nome acessível completado pelo usuário', async () => {
    await montar()
    expect(screen.getByRole('button', { name: 'Redefinir senha de ana' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Desativar ana' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reativar ana' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Redefinir senha de yure' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reativar yure' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Desativar yure' })).not.toBeInTheDocument()
  })
})

describe('ContasAdministrador: Nova conta', () => {
  it('recusa na tela sem enviar, com foco no primeiro campo', async () => {
    const usuario = await montar()
    await usuario.type(within(formNova()).getByLabelText('Senha inicial'), 'curta1')
    await usuario.click(within(formNova()).getByRole('button', { name: 'Criar conta' }))

    expect(criar).not.toHaveBeenCalled()
    const campoUsuario = within(formNova()).getByLabelText('Usuário')
    expect(campoUsuario).toHaveAccessibleDescription('Informe o usuário.')
    expect(within(formNova()).getByLabelText('Senha inicial')).toHaveAccessibleDescription(
      'A senha precisa ter ao menos 8 caracteres.'
    )
    expect(within(formNova()).getByLabelText('Confirmar senha')).toHaveAccessibleDescription(
      'A confirmação precisa ser igual à senha.'
    )
    expect(campoUsuario).toHaveFocus()
  })

  it('cria, mostra Conta criada., limpa os campos e relê a lista', async () => {
    criar.mockResolvedValue({
      id: 4,
      usuario: 'bia',
      ativa: true,
      ultimoAcesso: null,
      propria: false,
    })
    const usuario = await montar()
    listar.mockResolvedValue([
      ...LISTA.slice(0, 2),
      { id: 4, usuario: 'bia', ativa: true, ultimoAcesso: null, propria: false },
      YURE,
    ])

    await usuario.type(within(formNova()).getByLabelText('Usuário'), 'Bia')
    await usuario.type(within(formNova()).getByLabelText('Senha inicial'), 'senha-da-bia')
    await usuario.type(within(formNova()).getByLabelText('Confirmar senha'), 'senha-da-bia')
    await usuario.click(within(formNova()).getByRole('button', { name: 'Criar conta' }))

    expect(criar).toHaveBeenCalledWith({
      usuario: 'Bia',
      senha: 'senha-da-bia',
      confirmacao: 'senha-da-bia',
    })
    const aviso = await screen.findByRole('status')
    expect(aviso).toHaveTextContent('Conta criada.')
    expect(aviso).toHaveFocus()
    expect(await screen.findByRole('row', { name: /^bia/ })).toBeInTheDocument()
    expect(listar).toHaveBeenCalledTimes(2)
    expect(within(formNova()).getByLabelText('Usuário')).toHaveValue('')
    expect(within(formNova()).getByLabelText('Senha inicial')).toHaveValue('')
  })

  it('usuário em uso vai abaixo do campo Usuário', async () => {
    criar.mockRejectedValue(
      new ErroApi(400, { message: '[usuario] Este usuário já está em uso.', status: 400 })
    )
    const usuario = await montar()
    await usuario.type(within(formNova()).getByLabelText('Usuário'), 'ana')
    await usuario.type(within(formNova()).getByLabelText('Senha inicial'), 'senha-da-ana')
    await usuario.type(within(formNova()).getByLabelText('Confirmar senha'), 'senha-da-ana')
    await usuario.click(within(formNova()).getByRole('button', { name: 'Criar conta' }))

    const campoUsuario = within(formNova()).getByLabelText('Usuário')
    expect(await within(formNova()).findByText('Este usuário já está em uso.')).toBeInTheDocument()
    expect(campoUsuario).toHaveFocus()
    expect(campoUsuario).toHaveValue('ana')
  })

  it('o limite de contas (422) aparece acima da tabela e a lista é relida', async () => {
    criar.mockRejectedValue(
      new ErroApi(422, { message: 'O limite de 50 contas foi atingido.', status: 422 })
    )
    const usuario = await montar()
    await usuario.type(within(formNova()).getByLabelText('Usuário'), 'nova')
    await usuario.type(within(formNova()).getByLabelText('Senha inicial'), 'senha-nova-1')
    await usuario.type(within(formNova()).getByLabelText('Confirmar senha'), 'senha-nova-1')
    await usuario.click(within(formNova()).getByRole('button', { name: 'Criar conta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'O limite de 50 contas foi atingido.'
    )
    expect(listar).toHaveBeenCalledTimes(2)
  })

  it('a falha de rede aparece no formulário e mantém o digitado', async () => {
    criar.mockRejectedValue(new ErroApi(0, { mensagem: 'sem rede' }))
    const usuario = await montar()
    await usuario.type(within(formNova()).getByLabelText('Usuário'), 'nova')
    await usuario.type(within(formNova()).getByLabelText('Senha inicial'), 'senha-nova-1')
    await usuario.type(within(formNova()).getByLabelText('Confirmar senha'), 'senha-nova-1')
    await usuario.click(within(formNova()).getByRole('button', { name: 'Criar conta' }))

    expect(await within(formNova()).findByRole('alert')).toHaveTextContent(FALHA)
    expect(within(formNova()).getByLabelText('Usuário')).toHaveValue('nova')
  })

  it('ignora o toque duplo em Criar conta', async () => {
    const pendente = adiado()
    criar.mockReturnValue(pendente.promessa)
    const usuario = await montar()
    await usuario.type(within(formNova()).getByLabelText('Usuário'), 'nova')
    await usuario.type(within(formNova()).getByLabelText('Senha inicial'), 'senha-nova-1')
    await usuario.type(within(formNova()).getByLabelText('Confirmar senha'), 'senha-nova-1')
    const botao = within(formNova()).getByRole('button', { name: 'Criar conta' })
    await usuario.click(botao)
    expect(botao).toBeDisabled()
    await usuario.click(botao)
    expect(criar).toHaveBeenCalledTimes(1)
    await act(async () => pendente.resolver(ANA))
    expect(botao).toBeEnabled()
  })
})

describe('ContasAdministrador: redefinir senha', () => {
  it('abre o formulário com foco na senha nova; Cancelar fecha e devolve o foco', async () => {
    const usuario = await montar()
    const abrir = screen.getByRole('button', { name: 'Redefinir senha de ana' })
    await usuario.click(abrir)

    const form = formRedefinir('ana')
    expect(within(form).getByLabelText('Senha nova')).toHaveFocus()
    await usuario.click(within(form).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('form', { name: /Redefinir a senha/ })).not.toBeInTheDocument()
    expect(abrir).toHaveFocus()
    expect(redefinirSenha).not.toHaveBeenCalled()
  })

  it('recusa na tela e envia só com a senha válida', async () => {
    redefinirSenha.mockResolvedValue(undefined)
    const usuario = await montar()
    await usuario.click(screen.getByRole('button', { name: 'Redefinir senha de ana' }))
    const form = formRedefinir('ana')
    await usuario.click(within(form).getByRole('button', { name: 'Salvar senha' }))
    expect(redefinirSenha).not.toHaveBeenCalled()
    expect(within(form).getByLabelText('Senha nova')).toHaveAccessibleDescription(
      'Informe a senha.'
    )

    await usuario.type(within(form).getByLabelText('Senha nova'), 'senha-nova-ana')
    await usuario.type(within(form).getByLabelText('Confirmar senha nova'), 'senha-nova-ana')
    await usuario.click(within(form).getByRole('button', { name: 'Salvar senha' }))

    expect(redefinirSenha).toHaveBeenCalledWith(2, {
      senha: 'senha-nova-ana',
      confirmacao: 'senha-nova-ana',
    })
    const aviso = await screen.findByRole('status')
    expect(aviso).toHaveTextContent(
      'Senha redefinida. As sessões abertas dessa conta foram encerradas.'
    )
    expect(aviso).toHaveFocus()
    expect(screen.queryByRole('form', { name: /Redefinir a senha/ })).not.toBeInTheDocument()
  })

  it('a recusa da própria conta (422) vai acima da tabela, fecha o formulário e relê', async () => {
    redefinirSenha.mockRejectedValue(
      new ErroApi(422, { message: 'Para trocar a sua senha, use Minha conta.', status: 422 })
    )
    const usuario = await montar()
    await usuario.click(screen.getByRole('button', { name: 'Redefinir senha de ana' }))
    const form = formRedefinir('ana')
    await usuario.type(within(form).getByLabelText('Senha nova'), 'senha-nova-ana')
    await usuario.type(within(form).getByLabelText('Confirmar senha nova'), 'senha-nova-ana')
    await usuario.click(within(form).getByRole('button', { name: 'Salvar senha' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Para trocar a sua senha, use Minha conta.'
    )
    expect(screen.queryByRole('form', { name: /Redefinir a senha/ })).not.toBeInTheDocument()
    expect(listar).toHaveBeenCalledTimes(2)
  })

  it('a falha de rede fica no formulário aberto, com o digitado', async () => {
    redefinirSenha.mockRejectedValue(new ErroApi(0, { mensagem: 'sem rede' }))
    const usuario = await montar()
    await usuario.click(screen.getByRole('button', { name: 'Redefinir senha de ana' }))
    const form = formRedefinir('ana')
    await usuario.type(within(form).getByLabelText('Senha nova'), 'senha-nova-ana')
    await usuario.type(within(form).getByLabelText('Confirmar senha nova'), 'senha-nova-ana')
    await usuario.click(within(form).getByRole('button', { name: 'Salvar senha' }))

    expect(await within(form).findByRole('alert')).toHaveTextContent(FALHA)
    expect(within(form).getByLabelText('Senha nova')).toHaveValue('senha-nova-ana')
  })
})

describe('ContasAdministrador: desativar e reativar', () => {
  it('pede confirmação com foco em Cancelar; Cancelar não envia e devolve o foco', async () => {
    const usuario = await montar()
    const abrir = screen.getByRole('button', { name: 'Desativar ana' })
    await usuario.click(abrir)

    expect(screen.getByText(pergunta('ana'))).toBeInTheDocument()
    const cancelar = screen.getByRole('button', { name: 'Cancelar' })
    expect(cancelar).toHaveFocus()
    await usuario.click(cancelar)
    expect(screen.queryByText(pergunta('ana'))).not.toBeInTheDocument()
    expect(abrir).toHaveFocus()
    expect(desativar).not.toHaveBeenCalled()
  })

  it('confirmada, desativa, mostra Conta desativada. e relê a lista', async () => {
    desativar.mockResolvedValue({ ...ANA, ativa: false })
    const usuario = await montar()
    listar.mockResolvedValue([ADMIN, { ...ANA, ativa: false }, YURE])
    await usuario.click(screen.getByRole('button', { name: 'Desativar ana' }))
    const confirmacao = screen.getByText(pergunta('ana')).parentElement
    await usuario.click(within(confirmacao).getByRole('button', { name: 'Desativar' }))

    expect(desativar).toHaveBeenCalledWith(2)
    const aviso = await screen.findByRole('status')
    expect(aviso).toHaveTextContent('Conta desativada.')
    expect(aviso).toHaveFocus()
    expect(await within(linha('ana')).findByText('Desativada')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reativar ana' })).toBeInTheDocument()
  })

  it('a conta não encontrada (404) vai acima da tabela e a lista é relida', async () => {
    desativar.mockRejectedValue(new ErroApi(404, { mensagem: 'Conta não encontrada.' }))
    const usuario = await montar()
    listar.mockResolvedValue([ADMIN, YURE])
    await usuario.click(screen.getByRole('button', { name: 'Desativar ana' }))
    const confirmacao = screen.getByText(pergunta('ana')).parentElement
    await usuario.click(within(confirmacao).getByRole('button', { name: 'Desativar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Conta não encontrada.')
    expect(screen.queryByText(pergunta('ana'))).not.toBeInTheDocument()
    await screen.findByRole('row', { name: /^yure/ })
    expect(screen.queryByRole('row', { name: /^ana/ })).not.toBeInTheDocument()
  })

  it('reativa direto, mostra Conta reativada. e relê a lista', async () => {
    reativar.mockResolvedValue({ ...YURE, ativa: true })
    const usuario = await montar()
    listar.mockResolvedValue([ADMIN, ANA, { ...YURE, ativa: true }])
    await usuario.click(screen.getByRole('button', { name: 'Reativar yure' }))

    expect(reativar).toHaveBeenCalledWith(3)
    const aviso = await screen.findByRole('status')
    expect(aviso).toHaveTextContent('Conta reativada.')
    expect(aviso).toHaveFocus()
    expect(await screen.findByRole('button', { name: 'Desativar yure' })).toBeInTheDocument()
  })

  it('só um formulário ou confirmação fica aberto por vez', async () => {
    const usuario = await montar()
    await usuario.click(screen.getByRole('button', { name: 'Redefinir senha de ana' }))
    await usuario.type(within(formRedefinir('ana')).getByLabelText('Senha nova'), 'abc')
    await usuario.click(screen.getByRole('button', { name: 'Desativar ana' }))
    expect(screen.queryByRole('form', { name: /Redefinir a senha/ })).not.toBeInTheDocument()
    expect(screen.getByText(pergunta('ana'))).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: 'Redefinir senha de yure' }))
    expect(screen.queryByText(pergunta('ana'))).not.toBeInTheDocument()
    expect(within(formRedefinir('yure')).getByLabelText('Senha nova')).toHaveValue('')
  })

  it('abrir outro formulário apaga o aviso de sucesso', async () => {
    reativar.mockResolvedValue({ ...YURE, ativa: true })
    const usuario = await montar()
    await usuario.click(screen.getByRole('button', { name: 'Reativar yure' }))
    await screen.findByRole('status')
    await usuario.click(screen.getByRole('button', { name: 'Redefinir senha de ana' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
