// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { enderecoConferencia } from '../../scripts/endereco-conferencia.js'

function lerTexto(caminho) {
  return readFileSync(new URL(`../../${caminho}`, import.meta.url), 'utf8')
}

const configuracaoProducao = JSON.parse(lerTexto('vercel.producao.json'))
const fluxo = lerTexto('.github/workflows/publicar-producao.yml')
const fluxoTestes = lerTexto('.github/workflows/testes-app.yml')

/** Texto de um bloco de primeiro nível (ex.: `on:`) até o próximo bloco de primeiro nível. */
function blocoRaiz(texto, nome) {
  const linhas = texto.split('\n')
  const inicio = linhas.findIndex((linha) => linha.startsWith(`${nome}:`))
  if (inicio < 0) return ''
  const fim = linhas.findIndex((linha, i) => i > inicio && /^\S/.test(linha))
  return linhas.slice(inicio, fim < 0 ? undefined : fim).join('\n')
}

/** Texto de um job (indentado em dois espaços dentro de `jobs:`). */
function job(texto, nome) {
  const linhas = blocoRaiz(texto, 'jobs').split('\n')
  const inicio = linhas.findIndex((linha) => linha === `  ${nome}:`)
  if (inicio < 0) return ''
  const fim = linhas.findIndex((linha, i) => i > inicio && /^ {2}\S/.test(linha))
  return linhas.slice(inicio, fim < 0 ? undefined : fim).join('\n')
}

function modelo(destination) {
  return { ...configuracaoProducao, rewrites: [{ source: '/api/:path*', destination }] }
}

describe('enderecoConferencia', () => {
  it('monta CONFERIR_API a partir do vercel.producao.json real', () => {
    expect(enderecoConferencia(configuracaoProducao)).toBe(
      'https://91-90-80-167.sslip.io/api/v1/marca'
    )
  })

  it.each([
    'http://91-90-80-167.sslip.io/api/:path*',
    'https://91-90-80-167.sslip.io/api/v1/:path*',
    'https://91-90-80-167.sslip.io/api/:path',
    'https:///api/:path*',
    undefined,
  ])('recusa o destino fora do formato %s', (destino) => {
    expect(() => enderecoConferencia(modelo(destino))).toThrow()
  })

  it('recusa configuração sem uma única regra de repasse', () => {
    expect(() => enderecoConferencia({ rewrites: [] })).toThrow()
    expect(() =>
      enderecoConferencia({
        rewrites: [...configuracaoProducao.rewrites, ...configuracaoProducao.rewrites],
      })
    ).toThrow()
    expect(() => enderecoConferencia({})).toThrow()
  })
})

describe('fluxo publicar-producao.yml', () => {
  const disparo = blocoRaiz(fluxo, 'on')
  const testes = job(fluxo, 'testes')
  const publicacao = job(fluxo, 'publicacao')

  it('dispara só no envio para a main', () => {
    expect(disparo).toBe('on:\n  push:\n    branches: [main]\n')
  })

  it('usa a concorrência publicar-producao sem cancelar a execução em andamento', () => {
    const concorrencia = blocoRaiz(fluxo, 'concurrency')
    expect(concorrencia).toMatch(/group: publicar-producao\n/)
    expect(concorrencia).toMatch(/cancel-in-progress: false\n/)
  })

  it('roda os testes do app antes de publicar', () => {
    expect(testes).toMatch(/uses: \.\/\.github\/workflows\/testes-app\.yml/)
    expect(publicacao).toMatch(/\n {4}needs: testes\n/)
  })

  it('só o job que publica usa o environment producao', () => {
    expect(publicacao).toMatch(/\n {4}environment: producao\n/)
    expect(testes).not.toContain('environment')
    expect(fluxo.match(/environment:/g)).toHaveLength(1)
  })

  it('confere a API pelo endereço montado do vercel.producao.json antes de publicar', () => {
    expect(publicacao).toContain('node scripts/endereco-conferencia.js')
    expect(publicacao).toContain('A API da produção não respondeu. Nada foi publicado.')
    expect(publicacao.indexOf('CONFERIR_API')).toBeLessThan(publicacao.indexOf('vercel deploy'))
  })

  it('usa só os três segredos do Vercel, pelos nomes', () => {
    const segredos = [...fluxo.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]).sort()
    expect(segredos).toEqual(['VERCEL_ORG_ID', 'VERCEL_PROJECT_ID', 'VERCEL_TOKEN'])
    expect(fluxo).not.toMatch(/secrets\[/)
  })

  it('não mostra segredo em echo', () => {
    const linhasComEcho = fluxo.split('\n').filter((linha) => /\becho\b/.test(linha))
    for (const linha of linhasComEcho) {
      expect(linha).not.toMatch(/secrets\.|VERCEL_TOKEN|VERCEL_ORG_ID|VERCEL_PROJECT_ID/)
    }
  })

  it('publica em produção com a configuração da produção e uma versão fixada do Vercel', () => {
    expect(publicacao).toMatch(
      /vercel deploy --prod --local-config vercel\.producao\.json --token "\$VERCEL_TOKEN" --yes/
    )
    expect(publicacao).toMatch(/npm install --global vercel@\d+\.\d+\.\d+\n/)
  })

  it('escreve ambiente, projeto e commit no resumo da execução', () => {
    expect(publicacao).toContain('Ambiente: producao')
    expect(publicacao).toContain('Projeto: bendito-fogao')
    expect(publicacao).toContain('Commit: ')
    expect(publicacao).toContain('$GITHUB_STEP_SUMMARY')
  })
})

describe('fluxo testes-app.yml', () => {
  const disparo = blocoRaiz(fluxoTestes, 'on')

  it('pode ser chamado pelo fluxo de publicação e segue nos pedidos de merge', () => {
    expect(disparo).toMatch(/\n {2}workflow_call:/)
    expect(disparo).toMatch(/\n {2}pull_request:\n {4}branches: \[main, dev\]/)
  })

  it('não roda mais no envio para a main, que é do fluxo de publicação', () => {
    expect(disparo).not.toMatch(/\n {2}push:/)
  })
})
