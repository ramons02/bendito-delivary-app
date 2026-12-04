import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import {
  criar,
  desativar,
  listar,
  reativar,
  redefinirSenha,
  trocarSenha,
  trocarUsuario,
} from '../../src/services/contaService.js'

function resposta(corpo, { ok = true, status = 200, cabecalhos = {} } = {}) {
  return {
    ok,
    status,
    headers: new Headers(cabecalhos),
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const CONTA = { id: 2, usuario: 'ana', ativa: true, ultimoAcesso: null, propria: false }

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function pedidoFeito() {
  const [endereco, opcoes] = fetch.mock.calls[0]
  return {
    endereco,
    metodo: opcoes.method,
    corpo: opcoes.body === undefined ? undefined : JSON.parse(opcoes.body),
    credenciais: opcoes.credentials,
  }
}

describe('contaService: caminhos, métodos e corpos', () => {
  it('lista as contas por GET /api/v1/contas', async () => {
    fetch.mockResolvedValue(resposta([CONTA]))
    await expect(listar()).resolves.toEqual([CONTA])
    expect(pedidoFeito()).toMatchObject({
      endereco: '/api/v1/contas',
      metodo: 'GET',
      corpo: undefined,
      credenciais: 'include',
    })
  })

  it('devolve lista vazia quando a resposta não é lista', async () => {
    fetch.mockResolvedValue(resposta({}))
    await expect(listar()).resolves.toEqual([])
  })

  it('cria por POST com usuário, senha e confirmação como digitados', async () => {
    fetch.mockResolvedValue(resposta(CONTA, { status: 201 }))
    const dados = { usuario: ' Ana ', senha: ' senha-da-ana ', confirmacao: ' senha-da-ana ' }
    await expect(criar(dados)).resolves.toEqual(CONTA)
    expect(pedidoFeito()).toMatchObject({
      endereco: '/api/v1/contas',
      metodo: 'POST',
      corpo: dados,
    })
  })

  it('redefine a senha por PUT /api/v1/contas/{id}/senha e resolve no 204', async () => {
    fetch.mockResolvedValue(resposta(undefined, { status: 204 }))
    await expect(
      redefinirSenha(2, { senha: 'senha-nova-1', confirmacao: 'senha-nova-1' })
    ).resolves.toBeUndefined()
    expect(pedidoFeito()).toMatchObject({
      endereco: '/api/v1/contas/2/senha',
      metodo: 'PUT',
      corpo: { senha: 'senha-nova-1', confirmacao: 'senha-nova-1' },
    })
  })

  it('desativa por POST /desativacao, sem corpo', async () => {
    fetch.mockResolvedValue(resposta({ ...CONTA, ativa: false }))
    await expect(desativar(2)).resolves.toMatchObject({ ativa: false })
    expect(pedidoFeito()).toMatchObject({
      endereco: '/api/v1/contas/2/desativacao',
      metodo: 'POST',
      corpo: undefined,
    })
  })

  it('reativa por POST /reativacao, sem corpo', async () => {
    fetch.mockResolvedValue(resposta(CONTA))
    await expect(reativar(2)).resolves.toEqual(CONTA)
    expect(pedidoFeito()).toMatchObject({
      endereco: '/api/v1/contas/2/reativacao',
      metodo: 'POST',
      corpo: undefined,
    })
  })

  it('troca a própria senha por PUT /api/v1/minha-conta/senha', async () => {
    fetch.mockResolvedValue(resposta(undefined, { status: 204 }))
    const dados = { senhaAtual: 'atual-123', senhaNova: 'nova-12345', confirmacao: 'nova-12345' }
    await expect(trocarSenha(dados)).resolves.toBeUndefined()
    expect(pedidoFeito()).toMatchObject({
      endereco: '/api/v1/minha-conta/senha',
      metodo: 'PUT',
      corpo: dados,
    })
  })

  it('troca o próprio usuário por PUT /api/v1/minha-conta/usuario e devolve o usuário gravado', async () => {
    fetch.mockResolvedValue(resposta({ usuario: 'teste.um' }))
    await expect(trocarUsuario({ senhaAtual: 'atual-123', usuario: '  Teste.Um ' })).resolves.toBe(
      'teste.um'
    )
    expect(pedidoFeito()).toMatchObject({
      endereco: '/api/v1/minha-conta/usuario',
      metodo: 'PUT',
      corpo: { senhaAtual: 'atual-123', usuario: '  Teste.Um ' },
    })
  })
})

describe('contaService: falhas', () => {
  it('rejeita o 400 com o campo do prefixo e a mensagem sem ele', async () => {
    fetch.mockResolvedValue(
      resposta(
        { message: '[senhaAtual] Senha atual incorreta.', severity: 'WARNING', status: 400 },
        { ok: false, status: 400 }
      )
    )
    const falha = await trocarSenha({}).catch((erro) => erro)
    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(400)
    expect(falha.campo).toBe('senhaAtual')
    expect(falha.mensagemCampo).toBe('Senha atual incorreta.')
    expect(falha.segundosBloqueio).toBeNull()
  })

  it('rejeita o 422 com a mensagem do ErrorResponse, sem campo', async () => {
    fetch.mockResolvedValue(
      resposta(
        { message: 'Você não pode desativar a sua própria conta.', status: 422 },
        { ok: false, status: 422 }
      )
    )
    const falha = await desativar(1).catch((erro) => erro)
    expect(falha.status).toBe(422)
    expect(falha.campo).toBeNull()
    expect(falha.message).toBe('Você não pode desativar a sua própria conta.')
  })

  it('rejeita o 404 com a mensagem do ApiResponse', async () => {
    fetch.mockResolvedValue(
      resposta({ sucesso: false, mensagem: 'Conta não encontrada.' }, { ok: false, status: 404 })
    )
    const falha = await reativar(99).catch((erro) => erro)
    expect(falha.status).toBe(404)
    expect(falha.message).toBe('Conta não encontrada.')
  })

  it.each([
    ['12', 12],
    ['1', 1],
    ['0', 1],
    ['2.4', 3],
    ['abc', 1],
  ])('no 429 com Retry-After %s, segundosBloqueio vale %i', async (cabecalho, esperado) => {
    fetch.mockResolvedValue(
      resposta(
        { sucesso: false, mensagem: 'Muitas tentativas erradas. Tente de novo em instantes.' },
        { ok: false, status: 429, cabecalhos: { 'Retry-After': cabecalho } }
      )
    )
    const falha = await trocarUsuario({}).catch((erro) => erro)
    expect(falha.status).toBe(429)
    expect(falha.segundosBloqueio).toBe(esperado)
  })

  it('no 429 sem Retry-After, segundosBloqueio vale 1', async () => {
    fetch.mockResolvedValue(resposta({ mensagem: 'x' }, { ok: false, status: 429 }))
    const falha = await trocarSenha({}).catch((erro) => erro)
    expect(falha.segundosBloqueio).toBe(1)
  })

  it('rejeita a falha de rede com status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    const falha = await listar().catch((erro) => erro)
    expect(falha).toBeInstanceOf(ErroApi)
    expect(falha.status).toBe(0)
    expect(falha.segundosBloqueio).toBeNull()
  })
})
