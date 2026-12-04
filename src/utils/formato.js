/**
 * Formatação dos valores que a API devolve. As datas de início chegam como
 * AAAA-MM-DD e as horas como HH:MM:SS, sem fuso, e as datas e horas de registro
 * chegam com o fuso do restaurante. A tela mostra o horário do restaurante, sem
 * converter para o fuso do dispositivo.
 */

export function formatarData(data) {
  if (!data) return ''
  const [ano, mes, dia] = data.split('-')
  if (!ano || !mes || !dia) return data
  return `${dia}/${mes}/${ano}`
}

export function formatarHora(hora) {
  if (!hora) return ''
  return hora.slice(0, 5)
}

export function formatarDataHora(isoComFuso) {
  if (!isoComFuso) return ''
  const [data, resto] = isoComFuso.split('T')
  const hora = (resto || '').slice(0, 5)
  if (!hora) return formatarData(data)
  return `${formatarData(data)} às ${hora}`
}

export function formatarMoeda(valor) {
  const numero = Number(valor ?? 0)
  if (!Number.isFinite(numero)) return 'R$ 0,00'
  const sinal = numero < 0 ? '-' : ''
  const texto = Math.abs(numero).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${sinal}R$ ${texto}`
}

/**
 * Valor decimal da API, como "1234.50" ou "-50.00", mostrado como "R$ 1.234,50"
 * ou "-R$ 50,00". Trabalha só sobre o texto: não soma, não arredonda e não
 * depende do separador que o navegador usaria.
 */
export function formatarMoedaTexto(valor) {
  const texto = String(valor ?? '').trim()
  const encontrado = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(texto)
  if (!encontrado) return formatarMoeda(valor)
  const [, sinal, inteiro, decimais = ''] = encontrado
  const semZerosAEsquerda = inteiro.replace(/^0+(?=\d)/, '')
  const milhares = semZerosAEsquerda.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const centavos = decimais.padEnd(2, '0')
  const zero = /^0+$/.test(semZerosAEsquerda) && /^0+$/.test(centavos)
  return `${sinal && !zero ? '-' : ''}R$ ${milhares},${centavos}`
}

/**
 * Início do dia como "dd/mm/aaaa hh:mm", montado por troca de texto a partir da
 * data AAAA-MM-DD e da hora HH:MM:SS, sem criar data no fuso do dispositivo.
 */
export function formatarInicio(dataInicio, horaInicio) {
  const data = formatarData(dataInicio)
  const hora = formatarHora(horaInicio)
  return hora ? `${data} ${hora}` : data
}

/** Verdadeiro quando o texto decimal é maior que zero, sem converter em número. */
export function decimalPositivo(valor) {
  const texto = String(valor ?? '').trim()
  if (texto.startsWith('-')) return false
  return /[1-9]/.test(texto)
}

const FORMATO_RESTAURANTE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/**
 * Data e hora com fuso como "dd/mm/aaaa às hh:mm" no fuso do restaurante
 * (`America/Sao_Paulo`), qualquer que seja o fuso do aparelho. Vazio quando a
 * data não é válida.
 */
export function formatarDataHoraRestaurante(isoComFuso) {
  if (!isoComFuso) return ''
  const instante = new Date(isoComFuso)
  if (Number.isNaN(instante.getTime())) return ''
  const partes = Object.fromEntries(
    FORMATO_RESTAURANTE.formatToParts(instante).map(({ type, value }) => [type, value])
  )
  return `${partes.day}/${partes.month}/${partes.year} às ${partes.hour}:${partes.minute}`
}
