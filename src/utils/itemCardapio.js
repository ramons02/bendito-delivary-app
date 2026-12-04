import { MENSAGENS_CARDAPIO, PRECO_MAXIMO, TAMANHO_MAXIMO_NOME } from '../constants/cardapio.js'
import { valorParaApi } from './valor.js'

/**
 * Preço digitado convertido para o texto decimal que a API espera, aparado e
 * com a vírgula decimal trocada por ponto, como no registro da venda.
 */
export function precoParaEnvio(texto) {
  return valorParaApi(texto)
}

/** Nome comparado como no servidor: sem os espaços das pontas e sem diferenciar maiúsculas. */
function chaveDoNome(nome) {
  return String(nome ?? '')
    .trim()
    .toLowerCase()
}

/**
 * Mensagem do nome ou `null`. O tamanho é contado em pontos de código, como a
 * coluna do banco conta, e o nome repetido é conferido contra a lista exibida,
 * sem contar o próprio item (`idAtual`).
 */
function analisarNome(nome, itens, idAtual) {
  const texto = String(nome ?? '').trim()
  if (!texto) return MENSAGENS_CARDAPIO.NOME_OBRIGATORIO
  if ([...texto].length > TAMANHO_MAXIMO_NOME) return MENSAGENS_CARDAPIO.NOME_LONGO
  const chave = chaveDoNome(texto)
  const repetido = (itens ?? []).some(
    (item) => item.id !== idAtual && chaveDoNome(item.nome) === chave
  )
  return repetido ? MENSAGENS_CARDAPIO.NOME_REPETIDO : null
}

/**
 * Mensagem do preço ou `null`, na ordem do contrato: formato, casas decimais,
 * maior que zero e teto. Aceita vírgula ou ponto como separador decimal e não
 * arredonda.
 */
function analisarPreco(preco) {
  const texto = precoParaEnvio(preco)
  if (!texto || !/^-?\d+(\.\d*)?$/.test(texto)) return MENSAGENS_CARDAPIO.PRECO_INVALIDO
  const casas = texto.split('.')[1] ?? ''
  if (casas.length > 2) return MENSAGENS_CARDAPIO.PRECO_CASAS_DECIMAIS
  const numero = Number(texto)
  if (numero <= 0) return MENSAGENS_CARDAPIO.PRECO_MAIOR_QUE_ZERO
  if (numero > PRECO_MAXIMO) return MENSAGENS_CARDAPIO.PRECO_ACIMA_DO_LIMITE
  return null
}

/**
 * Confere o item antes do envio e devolve todas as mensagens de uma vez, por
 * campo (`nome` e `preco`). Objeto vazio quando o item está pronto para enviar.
 */
export function validarItem({ nome, preco }, itens = [], idAtual = null) {
  const erros = {}
  const erroNome = analisarNome(nome, itens, idAtual)
  if (erroNome) erros.nome = erroNome
  const erroPreco = analisarPreco(preco)
  if (erroPreco) erros.preco = erroPreco
  return erros
}

const COLACAO = new Intl.Collator('pt-BR', { sensitivity: 'base' })

/**
 * Comparação dos itens pelo nome, na ordem alfabética do português, sem
 * diferenciar maiúsculas, minúsculas e acentos, com empate pelo identificador.
 * A mesma da lista da aba e do texto do cardápio para enviar.
 */
export function compararItensPorNome(a, b) {
  return COLACAO.compare(a.nome, b.nome) || a.id - b.id
}

/**
 * Ordem da lista do cardápio: ativos primeiro e, em cada grupo, o nome em
 * ordem alfabética do português, com empate pelo identificador.
 */
export function ordenarItens(itens) {
  return [...itens].sort((a, b) => Number(b.ativo) - Number(a.ativo) || compararItensPorNome(a, b))
}
