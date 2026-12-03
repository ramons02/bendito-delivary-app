/**
 * Atalhos de período do histórico, calculados sobre a data de hoje do
 * restaurante, que o servidor devolve como `AAAA-MM-DD`. A aritmética de
 * calendário usa `Date.UTC`, então nem o fuso nem o relógio do dispositivo
 * mudam o resultado.
 */

const DIA_EM_MS = 24 * 60 * 60 * 1000

function partes(hoje) {
  const [ano, mes, dia] = String(hoje).split('-').map(Number)
  return { ano, mes, dia }
}

function paraTexto(instanteUtc) {
  return new Date(instanteUtc).toISOString().slice(0, 10)
}

/** De seis dias antes de hoje até hoje, as duas pontas incluídas. */
export function ultimos7Dias(hoje) {
  const { ano, mes, dia } = partes(hoje)
  const inicio = Date.UTC(ano, mes - 1, dia) - 6 * DIA_EM_MS
  return { dataInicial: paraTexto(inicio), dataFinal: paraTexto(Date.UTC(ano, mes - 1, dia)) }
}

/** Do primeiro ao último dia do mês de hoje, contando o ano bissexto. */
export function esteMes(hoje) {
  const { ano, mes } = partes(hoje)
  return {
    dataInicial: paraTexto(Date.UTC(ano, mes - 1, 1)),
    // O dia zero do mês seguinte é o último dia deste mês.
    dataFinal: paraTexto(Date.UTC(ano, mes, 0)),
  }
}
