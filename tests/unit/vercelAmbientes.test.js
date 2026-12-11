// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const ENDERECO_PRODUCAO = 'https://91-90-80-167.sslip.io/api/:path*'

function ler(nome) {
  return JSON.parse(readFileSync(new URL(`../../${nome}`, import.meta.url), 'utf8'))
}

const homologacao = ler('vercel.json')
const producao = ler('vercel.producao.json')

function semDestino(configuracao) {
  return {
    ...configuracao,
    rewrites: configuracao.rewrites.map(({ destination: _destino, ...regra }) => regra),
  }
}

describe('configuração do Vercel por ambiente', () => {
  it('os dois arquivos têm as mesmas chaves e valores, menos o destino do repasse', () => {
    expect(Object.keys(producao).sort()).toEqual(Object.keys(homologacao).sort())
    expect(semDestino(producao)).toEqual(semDestino(homologacao))
  })

  it.each([
    ['vercel.json', homologacao],
    ['vercel.producao.json', producao],
  ])('%s tem uma única regra de repasse de /api/:path* por https', (_nome, configuracao) => {
    expect(configuracao.rewrites).toHaveLength(1)
    const [regra] = configuracao.rewrites
    expect(regra.source).toBe('/api/:path*')
    expect(regra.destination.startsWith('https://')).toBe(true)
    expect(regra.destination.endsWith('/api/:path*')).toBe(true)
  })

  it('a homologação continua repassando para o Render', () => {
    expect(homologacao.rewrites[0].destination).toBe(
      'https://bendito-fogao-homolog-api.onrender.com/api/:path*'
    )
    expect(new URL(homologacao.rewrites[0].destination.replace(':path*', 'x')).hostname).toMatch(
      /\.onrender\.com$/
    )
  })

  it('a produção repassa para o endereço interno da VPS, nunca para o Render', () => {
    const destino = producao.rewrites[0].destination
    expect(destino).not.toContain('onrender.com')
    expect(destino).toBe(ENDERECO_PRODUCAO)
  })

  it.each([
    ['vercel.json', homologacao],
    ['vercel.producao.json', producao],
  ])('%s não deixa o Vercel publicar sozinho pelo GitHub', (_nome, configuracao) => {
    expect(configuracao.git).toEqual({ deploymentEnabled: false })
  })
})
