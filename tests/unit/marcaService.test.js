import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroApi } from '../../src/services/api.js'
import { ler, restaurar, salvar } from '../../src/services/marcaService.js'

function resposta(corpo, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    headers: new Headers(),
    text: async () => (corpo === undefined ? '' : JSON.stringify(corpo)),
  }
}

const MARCA = {
  nome: 'Casa da Ana',
  lema: 'Comida de verdade',
  whatsapp1: '91988887777',
  whatsapp2: null,
  instagram: 'casadaana',
  cor: 'ERVA',
  logoVersao: 3,
}

const CAMPOS = {
  nome: ' Casa da Ana ',
  lema: 'Comida de verdade',
  whatsapp1: '(91) 98888-7777',
  whatsapp2: '',
  instagram: '@CasaDaAna',
  cor: 'ERVA',
}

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

describe('marcaService: caminhos, métodos e corpos', () => {
  it('lê a identidade por GET /api/v1/marca', async () => {
    fetch.mockResolvedValue(resposta(MARCA))
    await expect(ler()).resolves.toEqual(MARCA)
    expect(pedidoFeito()).toEqual({
      endereco: '/api/v1/marca',
      metodo: 'GET',
      corpo: undefined,
      credenciais: 'include',
    })
  })

  it('salva por PUT com os campos como digitados e sem logo quando nenhuma foi escolhida', async () => {
    fetch.mockResolvedValue(resposta(MARCA))
    await expect(salvar(CAMPOS)).resolves.toEqual(MARCA)
    const pedido = pedidoFeito()
    expect(pedido).toMatchObject({ endereco: '/api/v1/marca', metodo: 'PUT' })
    expect(pedido.corpo).toEqual(CAMPOS)
    expect(pedido.corpo).not.toHaveProperty('logo')
  })

  it('salva com a imagem em Base64 no campo logo quando escolhida', async () => {
    fetch.mockResolvedValue(resposta(MARCA))
    await salvar(CAMPOS, 'iVBORw0KGgo=')
    expect(pedidoFeito().corpo).toEqual({ ...CAMPOS, logo: 'iVBORw0KGgo=' })
  })

  it('restaura por POST /api/v1/marca/restauracao, sem corpo', async () => {
    fetch.mockResolvedValue(resposta({ ...MARCA, nome: 'Bendito Fogão' }))
    await expect(restaurar()).resolves.toMatchObject({ nome: 'Bendito Fogão' })
    expect(pedidoFeito()).toEqual({
      endereco: '/api/v1/marca/restauracao',
      metodo: 'POST',
      corpo: undefined,
      credenciais: 'include',
    })
  })
})

describe('marcaService: erros', () => {
  it('recusa de campo chega como ErroApi com o campo do prefixo', async () => {
    fetch.mockResolvedValue(
      resposta(
        { message: '[whatsapp1] Informe o WhatsApp com DDD, 10 ou 11 números.', status: 400 },
        { ok: false, status: 400 }
      )
    )
    const erro = await salvar(CAMPOS).catch((e) => e)
    expect(erro).toBeInstanceOf(ErroApi)
    expect(erro).toMatchObject({
      status: 400,
      campo: 'whatsapp1',
      mensagemCampo: 'Informe o WhatsApp com DDD, 10 ou 11 números.',
    })
  })

  it('corpo ilegível chega sem campo', async () => {
    fetch.mockResolvedValue(
      resposta(
        { message: 'Não foi possível ler a identidade da marca.', status: 400 },
        { ok: false, status: 400 }
      )
    )
    const erro = await salvar(CAMPOS).catch((e) => e)
    expect(erro).toMatchObject({ status: 400, campo: null })
  })

  it('sem sessão chega como ErroApi 401', async () => {
    fetch.mockResolvedValue(
      resposta({ mensagem: 'Faça o login para continuar.' }, { ok: false, status: 401 })
    )
    await expect(restaurar()).rejects.toMatchObject({ status: 401 })
  })

  it('falha de rede chega como ErroApi de status zero', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(ler()).rejects.toMatchObject({ status: 0 })
  })
})
