import { precoParaEnvio } from '../utils/itemCardapio.js'
import { requisitar } from './api.js'

const CAMINHO = '/api/v1/itens-cardapio'

/**
 * Itens do cardápio. Sem `incluirInativos`, só os ativos, como a montagem de
 * pedidos usa; com ele, todos, como a aba Cardápio usa. Devolve a lista como
 * veio, em ordem de identificador. A falha chega como ErroApi, com o status e
 * a mensagem do corpo (zero na falha de rede).
 */
export async function listar({ incluirInativos = false } = {}) {
  const dados = await requisitar(incluirInativos ? `${CAMINHO}?inativos=true` : CAMINHO)
  return Array.isArray(dados) ? dados : []
}

function corpoDoItem({ nome, preco }) {
  return { nome: String(nome ?? '').trim(), preco: precoParaEnvio(preco) }
}

/** Cadastra um item com o preço convertido para texto com ponto e devolve o item gravado. */
export function criar(item) {
  return requisitar(CAMINHO, { metodo: 'POST', corpo: corpoDoItem(item) })
}

/**
 * Altera o nome e o preço do item, com o preço convertido como no cadastro, e
 * devolve o item gravado. A situação não muda.
 */
export function atualizar(id, item) {
  return requisitar(`${CAMINHO}/${encodeURIComponent(String(id))}`, {
    metodo: 'PUT',
    corpo: corpoDoItem(item),
  })
}

function alterarSituacao(id, acao) {
  return requisitar(`${CAMINHO}/${encodeURIComponent(String(id))}/${acao}`, { metodo: 'PATCH' })
}

/** Deixa o item inativo, mesmo que ele já esteja, e devolve o item. Não envia corpo. */
export function inativar(id) {
  return alterarSituacao(id, 'inativar')
}

/** Deixa o item ativo, mesmo que ele já esteja, e devolve o item. Não envia corpo. */
export function reativar(id) {
  return alterarSituacao(id, 'reativar')
}
