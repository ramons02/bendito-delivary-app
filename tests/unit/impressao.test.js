import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { imprimir } from '../../src/utils/impressao.js'

let impressoes

beforeEach(() => {
  impressoes = []
  vi.spyOn(window, 'print').mockImplementation(() => {
    impressoes.push(document.body.dataset.imprimir)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  delete document.body.dataset.imprimir
})

describe('imprimir', () => {
  it.each(['lista', 'detalhe'])('marca o body com %s e chama a impressão uma vez', (modo) => {
    imprimir(modo)

    expect(window.print).toHaveBeenCalledTimes(1)
    expect(impressoes).toEqual([modo])
    expect(document.body.getAttribute('data-imprimir')).toBe(modo)
  })

  it('modo pedido: marca o body, chama a impressão uma vez e remove a marca no afterprint', () => {
    imprimir('pedido')

    expect(window.print).toHaveBeenCalledTimes(1)
    expect(impressoes).toEqual(['pedido'])
    expect(document.body.getAttribute('data-imprimir')).toBe('pedido')

    window.dispatchEvent(new Event('afterprint'))

    expect(document.body.hasAttribute('data-imprimir')).toBe(false)
  })

  it('modo ambos: marca o body, chama a impressão uma vez e remove a marca no afterprint', () => {
    imprimir('ambos')

    expect(window.print).toHaveBeenCalledTimes(1)
    expect(impressoes).toEqual(['ambos'])
    expect(document.body.getAttribute('data-imprimir')).toBe('ambos')

    window.dispatchEvent(new Event('afterprint'))

    expect(document.body.hasAttribute('data-imprimir')).toBe(false)
  })

  it('remove a marca no afterprint', () => {
    imprimir('lista')

    window.dispatchEvent(new Event('afterprint'))

    expect(document.body.hasAttribute('data-imprimir')).toBe(false)
  })

  it('remove o ouvinte no afterprint, sem apagar a marca de uma impressão seguinte', () => {
    const remover = vi.spyOn(window, 'removeEventListener')
    imprimir('lista')
    window.dispatchEvent(new Event('afterprint'))
    expect(remover).toHaveBeenCalledWith('afterprint', expect.any(Function))

    document.body.dataset.imprimir = 'detalhe'
    window.dispatchEvent(new Event('afterprint'))

    expect(document.body.getAttribute('data-imprimir')).toBe('detalhe')
  })

  it('a impressão seguinte troca o modo e só um ouvinte fica ativo', () => {
    const adicionar = vi.spyOn(window, 'addEventListener')
    imprimir('lista')
    imprimir('detalhe')

    expect(impressoes).toEqual(['lista', 'detalhe'])
    expect(document.body.getAttribute('data-imprimir')).toBe('detalhe')
    window.dispatchEvent(new Event('afterprint'))
    expect(document.body.hasAttribute('data-imprimir')).toBe(false)
    const ouvintes = adicionar.mock.calls.filter(([evento]) => evento === 'afterprint')
    expect(ouvintes).toHaveLength(2)
  })
})
