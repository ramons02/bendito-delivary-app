import { requisitar } from './api.js'

const CONTAS = '/api/v1/contas'
const MINHA_CONTA = '/api/v1/minha-conta'

const caminhoDaConta = (id) => `${CONTAS}/${encodeURIComponent(String(id))}`

/**
 * Contas do administrador e a própria conta, pelo contrato de contas. Os
 * campos vão como digitados: o servidor apara e passa o usuário para
 * minúsculas, e as senhas nunca são aparadas. A falha chega como ErroApi, com
 * o status, o campo do prefixo, a mensagem e, no `429`, `segundosBloqueio`
 * (zero de status na falha de rede).
 */

/** Todas as contas, na ordem do servidor. */
export async function listar() {
  const dados = await requisitar(CONTAS)
  return Array.isArray(dados) ? dados : []
}

/** Cria uma conta ativa e devolve a conta gravada. */
export function criar({ usuario, senha, confirmacao }) {
  return requisitar(CONTAS, { metodo: 'POST', corpo: { usuario, senha, confirmacao } })
}

/** Redefine a senha de outra conta. Resolve sem corpo (`204`). */
export async function redefinirSenha(id, { senha, confirmacao }) {
  await requisitar(`${caminhoDaConta(id)}/senha`, { metodo: 'PUT', corpo: { senha, confirmacao } })
}

/** Desativa outra conta e devolve a conta. */
export function desativar(id) {
  return requisitar(`${caminhoDaConta(id)}/desativacao`, { metodo: 'POST' })
}

/** Reativa uma conta e devolve a conta. */
export function reativar(id) {
  return requisitar(`${caminhoDaConta(id)}/reativacao`, { metodo: 'POST' })
}

/** Troca a própria senha. Resolve sem corpo (`204`). */
export async function trocarSenha({ senhaAtual, senhaNova, confirmacao }) {
  await requisitar(`${MINHA_CONTA}/senha`, {
    metodo: 'PUT',
    corpo: { senhaAtual, senhaNova, confirmacao },
  })
}

/** Troca o próprio usuário e devolve o usuário gravado. */
export async function trocarUsuario({ senhaAtual, usuario }) {
  const dados = await requisitar(`${MINHA_CONTA}/usuario`, {
    metodo: 'PUT',
    corpo: { senhaAtual, usuario },
  })
  return dados?.usuario
}

export const contaService = {
  listar,
  criar,
  redefinirSenha,
  desativar,
  reativar,
  trocarSenha,
  trocarUsuario,
}
