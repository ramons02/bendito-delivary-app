import { LIMITES_CONTA, MENSAGENS_CONTA } from '../constants/configuracao.js'

/**
 * Conferência na tela dos quatro formulários de contas, com as regras, a ordem
 * e as mensagens do servidor. As recusas que só o servidor conhece (senha
 * atual incorreta, usuário em uso, usuário igual ao atual e senha nova igual à
 * atual) ficam de fora. Cada função devolve `{ campo: mensagem }` só com os
 * campos recusados, na ordem dos campos do formulário.
 */

const pontosDeCodigo = (texto) => [...texto].length
const bytesUtf8 = (texto) => new TextEncoder().encode(texto).length
const texto = (valor) => (typeof valor === 'string' ? valor : '')

/** Usuário aparado: vazio, depois mais de 60 pontos de código. */
export function erroUsuario(usuario) {
  const aparado = texto(usuario).trim()
  if (!aparado) return MENSAGENS_CONTA.USUARIO_OBRIGATORIO
  if (pontosDeCodigo(aparado) > LIMITES_CONTA.USUARIO_MAXIMO) return MENSAGENS_CONTA.USUARIO_LONGO
  return ''
}

/** Senha sem aparar: vazia, menos de 8 pontos de código, mais de 72 bytes em UTF-8. */
export function erroSenha(senha) {
  const valor = texto(senha)
  if (!valor) return MENSAGENS_CONTA.SENHA_OBRIGATORIA
  if (pontosDeCodigo(valor) < LIMITES_CONTA.SENHA_MINIMA) return MENSAGENS_CONTA.SENHA_CURTA
  if (bytesUtf8(valor) > LIMITES_CONTA.SENHA_MAXIMA_BYTES) return MENSAGENS_CONTA.SENHA_LONGA
  return ''
}

export function erroConfirmacao(senha, confirmacao) {
  return texto(senha) !== texto(confirmacao) ? MENSAGENS_CONTA.CONFIRMACAO_DIFERENTE : ''
}

export function erroSenhaAtual(senhaAtual) {
  return texto(senhaAtual) ? '' : MENSAGENS_CONTA.SENHA_ATUAL_OBRIGATORIA
}

function soRecusados(erros) {
  return Object.fromEntries(Object.entries(erros).filter(([, mensagem]) => mensagem))
}

/** Trocar usuário: usuário novo, depois senha atual. */
export function validarTrocaUsuario({ usuario, senhaAtual }) {
  return soRecusados({ usuario: erroUsuario(usuario), senhaAtual: erroSenhaAtual(senhaAtual) })
}

/** Trocar senha: senha atual, senha nova e confirmação. */
export function validarTrocaSenha({ senhaAtual, senhaNova, confirmacao }) {
  return soRecusados({
    senhaAtual: erroSenhaAtual(senhaAtual),
    senhaNova: erroSenha(senhaNova),
    confirmacao: erroConfirmacao(senhaNova, confirmacao),
  })
}

/** Nova conta: usuário, senha inicial e confirmação. */
export function validarNovaConta({ usuario, senha, confirmacao }) {
  return soRecusados({
    usuario: erroUsuario(usuario),
    senha: erroSenha(senha),
    confirmacao: erroConfirmacao(senha, confirmacao),
  })
}

/** Redefinir a senha de outra conta: senha nova e confirmação. */
export function validarRedefinicao({ senha, confirmacao }) {
  return soRecusados({ senha: erroSenha(senha), confirmacao: erroConfirmacao(senha, confirmacao) })
}
