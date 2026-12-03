import {
  FORMA_DINHEIRO,
  MENSAGENS_VENDA,
  TAMANHO_MAXIMO_DESCRICAO,
  VALOR_MAXIMO_VENDA,
} from '../constants/venda.js'

// Validação da venda feita na tela antes do envio, separada do FormVenda para o
// arquivo do componente exportar só o componente.

/**
 * Lê o valor digitado no padrão brasileiro e devolve o número ou a mensagem do
 * primeiro problema, na mesma ordem do contrato: formato, casas decimais, maior
 * que zero e teto.
 */
export function analisarValor(valor) {
  let texto = String(valor ?? '').trim()
  if (!texto) return { erro: MENSAGENS_VENDA.VALOR_INVALIDO }
  if (texto.includes(',')) {
    texto = texto.replace(/\./g, '').replace(',', '.')
  }
  if (!/^-?\d+(\.\d*)?$/.test(texto)) {
    return { erro: MENSAGENS_VENDA.VALOR_INVALIDO }
  }
  const partes = texto.split('.')
  if (partes[1] && partes[1].length > 2) {
    return { erro: MENSAGENS_VENDA.VALOR_CASAS_DECIMAIS }
  }
  const numero = Number(texto)
  if (!Number.isFinite(numero)) {
    return { erro: MENSAGENS_VENDA.VALOR_INVALIDO }
  }
  if (numero <= 0) {
    return { erro: MENSAGENS_VENDA.VALOR_MAIOR_QUE_ZERO }
  }
  if (numero > VALOR_MAXIMO_VENDA) {
    return { erro: MENSAGENS_VENDA.VALOR_ACIMA_DO_LIMITE }
  }
  return { valor: numero, texto }
}

/**
 * Confere o valor recebido da venda em dinheiro, na ordem do contrato: presença,
 * formato, casas decimais, teto e menor que o valor da venda. A comparação com a
 * venda só é feita quando o valor da venda é válido.
 */
export function analisarValorRecebido(valorRecebido, valorVenda) {
  let texto = String(valorRecebido ?? '').trim()
  if (!texto) return MENSAGENS_VENDA.VALOR_RECEBIDO_OBRIGATORIO
  if (texto.includes(',')) {
    texto = texto.replace(/\./g, '').replace(',', '.')
  }
  if (!/^-?\d+(\.\d*)?$/.test(texto)) return MENSAGENS_VENDA.VALOR_RECEBIDO_INVALIDO
  const partes = texto.split('.')
  if (partes[1] && partes[1].length > 2) return MENSAGENS_VENDA.VALOR_RECEBIDO_CASAS_DECIMAIS
  const centavos = Math.round(Number(texto) * 100)
  if (!Number.isFinite(centavos)) return MENSAGENS_VENDA.VALOR_RECEBIDO_INVALIDO
  if (centavos > Math.round(VALOR_MAXIMO_VENDA * 100)) {
    return MENSAGENS_VENDA.VALOR_RECEBIDO_ACIMA_DO_LIMITE
  }
  if (valorVenda !== undefined && centavos < Math.round(valorVenda * 100)) {
    return MENSAGENS_VENDA.VALOR_RECEBIDO_MENOR
  }
  return null
}

export function validarVenda({ valor, canal, formaPagamento, valorRecebido, descricao }) {
  const erros = {}
  const analise = analisarValor(valor)
  if (analise.erro) erros.valor = analise.erro
  if (!canal) erros.canal = MENSAGENS_VENDA.CANAL_OBRIGATORIO
  if (!formaPagamento) {
    erros.formaPagamento = MENSAGENS_VENDA.FORMA_PAGAMENTO_OBRIGATORIA
  }
  if (formaPagamento === FORMA_DINHEIRO) {
    const erroRecebido = analisarValorRecebido(valorRecebido, analise.valor)
    if (erroRecebido) erros.valorRecebido = erroRecebido
  }
  const textoDescricao = (descricao ?? '').trim()
  if (textoDescricao.length > TAMANHO_MAXIMO_DESCRICAO) {
    erros.descricao = MENSAGENS_VENDA.DESCRICAO_LONGA
  }
  return { erros, valor: analise.valor }
}
