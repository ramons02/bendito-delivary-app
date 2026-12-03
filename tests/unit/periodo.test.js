import { afterEach, describe, expect, it, vi } from 'vitest'
import { esteMes, ultimos7Dias } from '../../src/utils/periodo.js'

const FUSO_ORIGINAL = process.env.TZ

afterEach(() => {
  process.env.TZ = FUSO_ORIGINAL
  vi.useRealTimers()
})

const CASOS_7_DIAS = [
  ['2026-12-01', '2026-11-25'],
  ['2026-03-03', '2026-02-25'],
  ['2024-03-03', '2024-02-26'],
  ['2027-01-04', '2026-12-29'],
  ['2026-01-01', '2025-12-26'],
  ['2026-11-07', '2026-11-01'],
]

const CASOS_MES = [
  ['2026-12-01', '2026-12-01', '2026-12-31'],
  ['2024-02-10', '2024-02-01', '2024-02-29'],
  ['2026-02-28', '2026-02-01', '2026-02-28'],
  ['2100-02-15', '2100-02-01', '2100-02-28'],
  ['2000-02-15', '2000-02-01', '2000-02-29'],
  ['2026-04-30', '2026-04-01', '2026-04-30'],
  ['2026-01-31', '2026-01-01', '2026-01-31'],
]

// Fusos dos dois lados da linha de data, para provar que o fuso do
// dispositivo não muda as datas calculadas.
const FUSOS = ['America/Sao_Paulo', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC']

describe.each(FUSOS)('funções de período no fuso %s', (fuso) => {
  it.each(CASOS_7_DIAS)('últimos 7 dias com hoje %s começa em %s', (hoje, inicio) => {
    process.env.TZ = fuso

    expect(ultimos7Dias(hoje)).toEqual({ dataInicial: inicio, dataFinal: hoje })
  })

  it.each(CASOS_MES)('este mês com hoje %s vai de %s a %s', (hoje, inicio, fim) => {
    process.env.TZ = fuso

    expect(esteMes(hoje)).toEqual({ dataInicial: inicio, dataFinal: fim })
  })
})

describe('funções de período sem o relógio do dispositivo', () => {
  it('usa só a data recebida, mesmo com o dispositivo em outra data', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2030-07-15T03:00:00Z'))
    process.env.TZ = 'Asia/Tokyo'

    expect(ultimos7Dias('2026-12-01')).toEqual({
      dataInicial: '2026-11-25',
      dataFinal: '2026-12-01',
    })
    expect(esteMes('2026-12-01')).toEqual({ dataInicial: '2026-12-01', dataFinal: '2026-12-31' })
  })
})
