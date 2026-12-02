/**
 * Prévia do troco na tela, em centavos inteiros para não errar com ponto
 * flutuante. O troco que vale é o que o servidor calcula e grava.
 */

/**
 * Lê um valor digitado no padrão brasileiro ou com ponto e devolve os centavos.
 * Devolve null quando o texto está vazio, não é um número ou tem mais de duas
 * casas decimais, para não arredondar em silêncio.
 */
export function paraCentavos(valor) {
  let texto = String(valor ?? '').trim()
  if (!texto) return null
  if (texto.includes(',')) {
    texto = texto.replace(/\./g, '').replace(',', '.')
  }
  const encontrado = /^(-?)(\d+)(?:\.(\d*))?$/.exec(texto)
  if (!encontrado) return null
  const [, sinal, inteiros, casas = ''] = encontrado
  if (casas.length > 2) return null
  const centavos = Number(inteiros) * 100 + Number(casas.padEnd(2, '0'))
  if (!Number.isSafeInteger(centavos)) return null
  return sinal ? -centavos : centavos
}

/**
 * Situação do troco para o valor da venda e o valor recebido digitados:
 * `sem-calculo` quando falta um dos dois ou algum é inválido, `troco` com os
 * centavos a devolver, `sem-troco` quando os valores são iguais e `falta` com os
 * centavos que faltam para cobrir a venda.
 */
export function calcularTroco(valor, valorRecebido) {
  const venda = paraCentavos(valor)
  const recebido = paraCentavos(valorRecebido)
  if (venda === null || venda <= 0 || recebido === null) {
    return { situacao: 'sem-calculo' }
  }
  const diferenca = recebido - venda
  if (diferenca > 0) return { situacao: 'troco', centavos: diferenca }
  if (diferenca === 0) return { situacao: 'sem-troco', centavos: 0 }
  return { situacao: 'falta', centavos: -diferenca }
}

/** Texto do valor em centavos para preencher o campo, como `32,50`. */
export function centavosParaCampo(centavos) {
  const inteiros = Math.floor(centavos / 100)
  const casas = String(centavos % 100).padStart(2, '0')
  return `${inteiros},${casas}`
}
