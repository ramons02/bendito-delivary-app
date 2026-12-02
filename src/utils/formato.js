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
