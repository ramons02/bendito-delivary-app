// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { planoPublicacao } from '../../scripts/publicar-tela.js'

const DESCONHECIDO = 'Ambiente desconhecido: use homologacao ou producao.'
const PRODUCAO_FORA_DA_MAIN = 'A produção só é publicada da main.'
const HOMOLOGACAO_FORA_DA_DEV = 'A homologação só é publicada da dev.'
const ARVORE_SUJA = 'Há mudanças não gravadas. Grave ou descarte antes de publicar.'

describe('planoPublicacao', () => {
  it('produção na main com árvore limpa publica no bendito-fogao com vercel.producao.json', () => {
    expect(planoPublicacao({ ambiente: 'producao', ramo: 'main', arvoreLimpa: true })).toEqual({
      projeto: 'bendito-fogao',
      configuracao: 'vercel.producao.json',
    })
  })

  it('homologação na dev com árvore limpa publica no bendito-fogao-homolog com vercel.json', () => {
    expect(planoPublicacao({ ambiente: 'homologacao', ramo: 'dev', arvoreLimpa: true })).toEqual({
      projeto: 'bendito-fogao-homolog',
      configuracao: 'vercel.json',
    })
  })

  it.each([
    [{ ambiente: 'teste', ramo: 'dev', arvoreLimpa: true }, DESCONHECIDO],
    [{ ambiente: undefined, ramo: 'main', arvoreLimpa: true }, DESCONHECIDO],
    [{ ambiente: 'toString', ramo: 'main', arvoreLimpa: true }, DESCONHECIDO],
    [{ ambiente: 'producao', ramo: 'dev', arvoreLimpa: true }, PRODUCAO_FORA_DA_MAIN],
    [{ ambiente: 'homologacao', ramo: 'main', arvoreLimpa: true }, HOMOLOGACAO_FORA_DA_DEV],
    [{ ambiente: 'producao', ramo: 'main', arvoreLimpa: false }, ARVORE_SUJA],
    [{ ambiente: 'homologacao', ramo: 'dev', arvoreLimpa: false }, ARVORE_SUJA],
  ])('recusa %o com a mensagem fixa', (entrada, mensagem) => {
    expect(() => planoPublicacao(entrada)).toThrow(new Error(mensagem))
  })

  it('com mais de uma falha, recusa pela primeira na ordem do contrato', () => {
    expect(() => planoPublicacao({ ambiente: 'teste', ramo: 'dev', arvoreLimpa: false })).toThrow(
      new Error(DESCONHECIDO)
    )
    expect(() =>
      planoPublicacao({ ambiente: 'producao', ramo: 'dev', arvoreLimpa: false })
    ).toThrow(new Error(PRODUCAO_FORA_DA_MAIN))
    expect(() =>
      planoPublicacao({ ambiente: 'homologacao', ramo: 'main', arvoreLimpa: false })
    ).toThrow(new Error(HOMOLOGACAO_FORA_DA_DEV))
  })
})
