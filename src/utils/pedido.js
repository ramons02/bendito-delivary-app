import { FORMA_DINHEIRO } from '../constants/venda.js'
import { MENSAGENS_PEDIDO, QUANTIDADE_MAXIMA, TOTAL_MAXIMO_CENTAVOS } from '../constants/pedido.js'
import { centavosParaCampo, paraCentavos } from './troco.js'
import { valorParaApi } from './valor.js'

/**
 * Regras puras do pedido em montagem. Cada linha guarda o item do cardápio
 * (`itemCardapioId`), o nome e o preço como a API devolveu (texto decimal) e a
 * quantidade. As contas são feitas em centavos inteiros, sem ponto flutuante.
 */

/**
 * Acrescenta o item com quantidade 1 no fim do pedido ou, se ele já estiver no
 * pedido, soma 1 à quantidade, sem passar de 999.
 */
export function adicionarItem(linhas, item) {
  if (linhas.some((linha) => linha.itemCardapioId === item.id)) {
    return linhas.map((linha) =>
      linha.itemCardapioId === item.id
        ? { ...linha, quantidade: Math.min(linha.quantidade + 1, QUANTIDADE_MAXIMA) }
        : linha
    )
  }
  return [...linhas, { itemCardapioId: item.id, nome: item.nome, preco: item.preco, quantidade: 1 }]
}

/**
 * Soma `variacao` à quantidade da linha, sem passar de 999. A linha que chega a
 * zero sai do pedido.
 */
export function mudarQuantidade(linhas, itemCardapioId, variacao) {
  return linhas
    .map((linha) =>
      linha.itemCardapioId === itemCardapioId
        ? { ...linha, quantidade: Math.min(linha.quantidade + variacao, QUANTIDADE_MAXIMA) }
        : linha
    )
    .filter((linha) => linha.quantidade > 0)
}

export function removerItem(linhas, itemCardapioId) {
  return linhas.filter((linha) => linha.itemCardapioId !== itemCardapioId)
}

/** Subtotal da linha em centavos: preço vezes quantidade. */
export function subtotalEmCentavos(linha) {
  return (paraCentavos(linha.preco) ?? 0) * linha.quantidade
}

/** Centavos como o texto decimal da API, com duas casas: 6400 vira `64.00`. */
export function centavosParaTexto(centavos) {
  return centavosParaCampo(centavos).replace(',', '.')
}

/** Total do pedido em centavos exatos. */
export function totalEmCentavos(linhas) {
  return linhas.reduce((total, linha) => total + subtotalEmCentavos(linha), 0)
}

/** Texto sem acentos, sem diferença de maiúsculas e sem os espaços das pontas. */
export function normalizarBusca(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

/** Itens cujo nome contém a busca, sem diferenciar acentos nem maiúsculas. */
export function filtrarItens(itens, busca) {
  const procurado = normalizarBusca(busca)
  if (!procurado) return itens
  return itens.filter((item) => normalizarBusca(item.nome).includes(procurado))
}

export function soDigitos(texto) {
  return String(texto ?? '').replace(/\D/g, '')
}

/** Telefone com DDD: 10 ou 11 dígitos depois de tirar a máscara. */
export function telefoneValido(texto) {
  return /^[0-9]{10,11}$/.test(soDigitos(texto))
}

/**
 * Mensagem do valor recebido ou `null`, na ordem do contrato: presença,
 * formato, casas decimais, teto e menor que o total do pedido.
 */
function analisarValorRecebido(valorRecebido, totalCentavos) {
  const texto = valorParaApi(valorRecebido)
  if (!texto) return MENSAGENS_PEDIDO.VALOR_RECEBIDO_OBRIGATORIO
  if (!/^-?\d+(\.\d*)?$/.test(texto)) return MENSAGENS_PEDIDO.VALOR_RECEBIDO_INVALIDO
  if ((texto.split('.')[1] ?? '').length > 2) return MENSAGENS_PEDIDO.VALOR_RECEBIDO_CASAS_DECIMAIS
  const centavos = paraCentavos(texto)
  if (centavos === null) return MENSAGENS_PEDIDO.VALOR_RECEBIDO_INVALIDO
  if (centavos > TOTAL_MAXIMO_CENTAVOS) return MENSAGENS_PEDIDO.VALOR_RECEBIDO_ACIMA_DO_LIMITE
  if (centavos < totalCentavos) return MENSAGENS_PEDIDO.VALOR_RECEBIDO_MENOR
  return null
}

/**
 * Confere o pedido antes do envio e devolve todas as mensagens de uma vez, por
 * campo. Objeto vazio quando o pedido está pronto para enviar. O nome e a
 * observação têm o tamanho limitado na digitação.
 */
export function validarPedido({ cliente, telefone, linhas, canal, formaPagamento, valorRecebido }) {
  const erros = {}
  if (!String(cliente ?? '').trim()) erros.cliente = MENSAGENS_PEDIDO.CLIENTE_OBRIGATORIO
  if (String(telefone ?? '').trim() && !telefoneValido(telefone)) {
    erros.telefone = MENSAGENS_PEDIDO.TELEFONE_INVALIDO
  }
  if (!linhas || linhas.length === 0) erros.itens = MENSAGENS_PEDIDO.ITENS_OBRIGATORIOS
  const total = totalEmCentavos(linhas ?? [])
  if (total > TOTAL_MAXIMO_CENTAVOS) erros.total = MENSAGENS_PEDIDO.TOTAL_ACIMA_DO_LIMITE
  if (!canal) erros.canal = MENSAGENS_PEDIDO.CANAL_OBRIGATORIO
  if (!formaPagamento) erros.formaPagamento = MENSAGENS_PEDIDO.FORMA_PAGAMENTO_OBRIGATORIA
  if (formaPagamento === FORMA_DINHEIRO) {
    const erroRecebido = analisarValorRecebido(valorRecebido, total)
    if (erroRecebido) erros.valorRecebido = erroRecebido
  }
  return erros
}

/**
 * Corpo do pedido para a API: cliente e observação aparados, telefone só com
 * dígitos, o total que a tela mostra com duas casas, os itens na ordem do
 * pedido e o valor recebido só em dinheiro. Telefone e observação em branco
 * ficam de fora. A tela não envia preço, número, horário nem troco.
 */
export function montarCorpoPedido({
  cliente,
  telefone,
  observacao,
  canal,
  formaPagamento,
  valorRecebido,
  linhas,
}) {
  const corpo = { cliente: String(cliente ?? '').trim() }
  const digitos = soDigitos(telefone)
  if (digitos) corpo.telefone = digitos
  const texto = String(observacao ?? '').trim()
  if (texto) corpo.observacao = texto
  corpo.canal = canal
  corpo.formaPagamento = formaPagamento
  if (formaPagamento === FORMA_DINHEIRO) corpo.valorRecebido = valorParaApi(valorRecebido)
  corpo.total = centavosParaTexto(totalEmCentavos(linhas))
  corpo.itens = linhas.map((linha) => ({
    itemCardapioId: linha.itemCardapioId,
    quantidade: linha.quantidade,
  }))
  return corpo
}

/**
 * Linhas do pedido conferidas com o cardápio lido de novo: o nome e o preço
 * passam a ser os atuais, e as linhas cujo item não está mais entre os ativos
 * saem do pedido. A ordem e as quantidades ficam como estavam.
 */
export function atualizarLinhasComCardapio(linhas, itensAtivos) {
  const porId = new Map(itensAtivos.map((item) => [item.id, item]))
  return linhas
    .filter((linha) => porId.has(linha.itemCardapioId))
    .map((linha) => {
      const item = porId.get(linha.itemCardapioId)
      return { ...linha, nome: item.nome, preco: item.preco }
    })
}
