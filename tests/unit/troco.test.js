import { describe, expect, it } from 'vitest'
import { calcularTroco, centavosParaCampo, paraCentavos } from '../../src/utils/troco.js'

describe('calcularTroco', () => {
  it('calcula o troco positivo em centavos exatos', () => {
    expect(calcularTroco('32,50', '50,00')).toEqual({ situacao: 'troco', centavos: 1750 })
    expect(calcularTroco('32,50', '100,00')).toEqual({ situacao: 'troco', centavos: 6750 })
    expect(calcularTroco('0,10', '0,30')).toEqual({ situacao: 'troco', centavos: 20 })
  })

  it('indica troco zero quando o recebido é igual ao valor', () => {
    expect(calcularTroco('32,50', '32,50')).toEqual({ situacao: 'sem-troco', centavos: 0 })
    expect(calcularTroco('32,5', '32.50')).toEqual({ situacao: 'sem-troco', centavos: 0 })
  })

  it('mostra quanto falta quando o recebido é insuficiente', () => {
    expect(calcularTroco('32,50', '20,00')).toEqual({ situacao: 'falta', centavos: 1250 })
    expect(calcularTroco('32,50', '32,49')).toEqual({ situacao: 'falta', centavos: 1 })
    expect(calcularTroco('32,50', '0')).toEqual({ situacao: 'falta', centavos: 3250 })
  })

  it('não calcula com valor ou recebido vazio ou inválido', () => {
    expect(calcularTroco('', '50,00')).toEqual({ situacao: 'sem-calculo' })
    expect(calcularTroco('32,50', '')).toEqual({ situacao: 'sem-calculo' })
    expect(calcularTroco('   ', '   ')).toEqual({ situacao: 'sem-calculo' })
    expect(calcularTroco('abc', '50')).toEqual({ situacao: 'sem-calculo' })
    expect(calcularTroco('32,50', 'abc')).toEqual({ situacao: 'sem-calculo' })
    expect(calcularTroco('32,50', '1e3')).toEqual({ situacao: 'sem-calculo' })
    expect(calcularTroco('0', '50')).toEqual({ situacao: 'sem-calculo' })
    expect(calcularTroco('-5,00', '50')).toEqual({ situacao: 'sem-calculo' })
  })

  it('não arredonda em silêncio o recebido com mais de duas casas', () => {
    expect(calcularTroco('32,50', '50,555')).toEqual({ situacao: 'sem-calculo' })
    expect(calcularTroco('32,505', '50,00')).toEqual({ situacao: 'sem-calculo' })
  })

  it('aceita vírgula ou ponto e o separador de milhar com vírgula', () => {
    expect(calcularTroco('1.032,50', '1.100,00')).toEqual({ situacao: 'troco', centavos: 6750 })
    expect(calcularTroco('32.50', '50.00')).toEqual({ situacao: 'troco', centavos: 1750 })
    expect(calcularTroco(' 32,50 ', ' 50 ')).toEqual({ situacao: 'troco', centavos: 1750 })
  })
})

describe('paraCentavos e centavosParaCampo', () => {
  it('converte texto em centavos e centavos em texto de campo', () => {
    expect(paraCentavos('32,5')).toBe(3250)
    expect(paraCentavos('10.')).toBe(1000)
    expect(paraCentavos('-5,00')).toBe(-500)
    expect(paraCentavos(null)).toBeNull()
    expect(centavosParaCampo(3250)).toBe('32,50')
    expect(centavosParaCampo(5000)).toBe('50,00')
    expect(centavosParaCampo(5)).toBe('0,05')
  })
})
