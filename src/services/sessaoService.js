import { requisicao } from './http.js'

const CAMINHO = '/api/v1/sessao'

/** Erro de pedido de sessão sem resposta esperada: rede ou status inesperado. */
export class ErroSessao extends Error {
  constructor(status) {
    super(status ? `Resposta inesperada da sessão: ${status}` : 'Falha de rede na sessão')
    this.name = 'ErroSessao'
    this.status = status
  }
}

async function pedir(metodo, corpo) {
  try {
    return await requisicao(CAMINHO, { metodo, corpo })
  } catch {
    throw new ErroSessao(0)
  }
}

/** Corpo `{ usuario, segundosRestantes }` da sessão; rejeita se não vier assim. */
async function lerSessao(resposta) {
  let dados
  try {
    dados = JSON.parse(await resposta.text())
  } catch {
    throw new ErroSessao(resposta.status)
  }
  if (!dados || typeof dados.segundosRestantes !== 'number') {
    throw new ErroSessao(resposta.status)
  }
  return { usuario: dados.usuario, segundosRestantes: dados.segundosRestantes }
}

/** Segundos do `Retry-After`, inteiros e no mínimo 1. */
function segundosDoBloqueio(resposta) {
  const valor = Number(resposta.headers?.get?.('Retry-After'))
  return Number.isFinite(valor) && valor > 0 ? Math.ceil(valor) : 1
}

/**
 * Entra com usuário e senha. Devolve a sessão `{ usuario, segundosRestantes }`,
 * `{ bloqueado: segundos }` no bloqueio, `{ recusado: 'credencial' }` na
 * credencial errada ou `{ recusado: 'campos' }` com campo em branco. Rejeita
 * em falha de rede ou em outro status.
 */
export async function entrar(usuario, senha) {
  const resposta = await pedir('POST', { usuario, senha })
  if (resposta.status === 200) return lerSessao(resposta)
  if (resposta.status === 429) return { bloqueado: segundosDoBloqueio(resposta) }
  if (resposta.status === 401) return { recusado: 'credencial' }
  if (resposta.status === 400) return { recusado: 'campos' }
  throw new ErroSessao(resposta.status)
}

/**
 * Confere a sessão com o servidor, sem criar nem renovar. Devolve a sessão
 * ou `null` sem sessão (`401`). Rejeita em falha de rede ou em outro status.
 */
export async function confirmar() {
  const resposta = await pedir('GET')
  if (resposta.status === 200) return lerSessao(resposta)
  if (resposta.status === 401) return null
  throw new ErroSessao(resposta.status)
}

/** Encerra a sessão do aparelho. Resolve com `204`; rejeita no resto. */
export async function sair() {
  const resposta = await pedir('DELETE')
  if (resposta.status === 204 || resposta.status === 200) return undefined
  throw new ErroSessao(resposta.status)
}

export const sessaoService = { entrar, confirmar, sair }
