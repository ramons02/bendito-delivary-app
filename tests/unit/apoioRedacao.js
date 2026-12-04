import { expect } from 'vitest'

const EMOJI = /\p{Extended_Pictographic}/u
const TRAVESSAO = /[\u2013\u2014]/
const HIFEN_SOLTO = /(^|\s)-(\s|$)/
const CODIGO_DE_HISTORIA = /\b(HU|US)[-\s]?\d+/i

/** Confere a redação do Artigo IV no texto visível. */
export function conferirRedacao(texto) {
  expect(texto).not.toMatch(EMOJI)
  expect(texto).not.toMatch(TRAVESSAO)
  expect(texto).not.toMatch(HIFEN_SOLTO)
  expect(texto).not.toMatch(CODIGO_DE_HISTORIA)
}
