/**
 * Massa do histórico de dias encerrados no formato da API, a do guia rápido da
 * HU-009: dia 17 com sobra, 16 com falta, 15 sem conferência e encerrado
 * depois da meia-noite, 14 exato.
 */
export function itemHistorico(extra = {}) {
  return {
    id: 17,
    dataInicio: '2026-11-30',
    horaInicio: '08:15:00',
    encerradoEm: '2026-11-30T23:48:12-03:00',
    totalLancamentos: 12,
    totalEntradas: '842.50',
    totalDespesas: '120.00',
    totalSangrias: '50.00',
    resultado: '722.50',
    diferenca: '5.00',
    situacao: 'SOBRA',
    ...extra,
  }
}

export const DIA_17 = itemHistorico()

export const DIA_16 = itemHistorico({
  id: 16,
  dataInicio: '2026-11-29',
  horaInicio: '08:02:00',
  encerradoEm: '2026-11-29T22:10:05-03:00',
  totalLancamentos: 9,
  totalEntradas: '610.00',
  totalDespesas: '95.50',
  totalSangrias: '0.00',
  resultado: '514.50',
  diferenca: '-3.00',
  situacao: 'FALTA',
})

export const DIA_15 = itemHistorico({
  id: 15,
  dataInicio: '2026-11-28',
  horaInicio: '19:40:00',
  encerradoEm: '2026-11-29T00:30:00-03:00',
  totalLancamentos: 4,
  totalEntradas: '70.00',
  totalDespesas: '120.00',
  totalSangrias: '0.00',
  resultado: '-50.00',
  diferenca: null,
  situacao: null,
})

export const DIA_14 = itemHistorico({
  id: 14,
  dataInicio: '2026-11-20',
  horaInicio: '08:00:00',
  encerradoEm: '2026-11-20T21:00:00-03:00',
  totalLancamentos: 2,
  totalEntradas: '30.00',
  totalDespesas: '0.00',
  totalSangrias: '0.00',
  resultado: '30.00',
  diferenca: '0.00',
  situacao: 'EXATO',
})

const centavos = (texto) => Math.round(Number(texto) * 100)
const deCentavos = (valor) => (valor / 100).toFixed(2)
const somar = (itens, campo) => deCentavos(itens.reduce((t, i) => t + centavos(i[campo]), 0))

/** Corpo da resposta com os totais somados dos itens, como o servidor faz. */
export function respostaHistorico(itens = [], extra = {}) {
  return {
    hoje: '2026-12-01',
    historicoVazio: false,
    totais: {
      quantidadeDias: itens.length,
      totalEntradas: somar(itens, 'totalEntradas'),
      totalDespesas: somar(itens, 'totalDespesas'),
      totalSangrias: somar(itens, 'totalSangrias'),
      resultado: somar(itens, 'resultado'),
    },
    itens,
    ...extra,
  }
}

export const HISTORICO_COMPLETO = respostaHistorico([DIA_17, DIA_16, DIA_15, DIA_14])

export const HISTORICO_VAZIO = respostaHistorico([], { historicoVazio: true })

/** Promessa controlada pelo teste, para simular pedidos em andamento. */
export function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((res, rej) => {
    resolver = res
    rejeitar = rej
  })
  return { promessa, resolver, rejeitar }
}

/** Texto com o espaço não separável trocado por espaço comum. */
export function normalizar(texto) {
  return String(texto ?? '').replace(/ /g, ' ')
}
