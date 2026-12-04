import { afterEach, describe, expect, it, vi } from 'vitest'
import { CORES, MARCA_PADRAO } from '../../src/constants/marca.js'
import {
  aplicarCor,
  contatosDaMarca,
  contatosWhatsApp,
  lerMarcaComPrazo,
  textoAlternativoLogo,
  urlLogo,
} from '../../src/utils/marca.js'

/** Luminância relativa de uma cor `#rrggbb` (WCAG 2). */
function luminancia(hex) {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contraste(a, b) {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (escuro + 0.05)
}

const TEXTO_DOS_BOTOES = '#1a0e05'
const FUNDO_CREME = '#fbf3e6'

describe('urlLogo', () => {
  it('sem logo própria usa a logo padrão', () => {
    expect(urlLogo(MARCA_PADRAO)).toBe('/logo.jpeg')
    expect(urlLogo({ ...MARCA_PADRAO, logoVersao: undefined })).toBe('/logo.jpeg')
  })

  it('com logo própria usa a rota da logo com a versão', () => {
    expect(urlLogo({ ...MARCA_PADRAO, logoVersao: 3 })).toBe('/api/v1/marca/logo?v=3')
    expect(urlLogo({ ...MARCA_PADRAO, logoVersao: 0 })).toBe('/api/v1/marca/logo?v=0')
  })
})

describe('contatos', () => {
  it('formata o WhatsApp de 11 e de 10 números e o Instagram com @', () => {
    const marca = { ...MARCA_PADRAO, whatsapp1: '62994007655', whatsapp2: '6232345678' }
    expect(contatosDaMarca(marca)).toEqual([
      'WhatsApp 62 99400-7655',
      'WhatsApp 62 3234-5678',
      '@benditofogaocaseiro2026',
    ])
  })

  it('só o segundo WhatsApp preenchido vira uma única linha', () => {
    const marca = { ...MARCA_PADRAO, whatsapp1: null, whatsapp2: '91988887777' }
    expect(contatosWhatsApp(marca)).toEqual(['WhatsApp 91 98888-7777'])
  })

  it('sem contatos devolve listas vazias', () => {
    const marca = { ...MARCA_PADRAO, whatsapp1: null, whatsapp2: null, instagram: null }
    expect(contatosWhatsApp(marca)).toEqual([])
    expect(contatosDaMarca(marca)).toEqual([])
  })

  it('só o Instagram, sem WhatsApp', () => {
    const marca = { ...MARCA_PADRAO, whatsapp1: null, whatsapp2: null }
    expect(contatosDaMarca(marca)).toEqual(['@benditofogaocaseiro2026'])
  })
})

describe('aplicarCor', () => {
  afterEach(() => {
    document.documentElement.style.removeProperty('--laranja')
    document.documentElement.style.removeProperty('--laranja-escuro')
  })

  it.each(CORES.map((cor) => [cor.codigo, cor]))('%s troca os dois tons', (codigo, cor) => {
    const elemento = document.createElement('div')
    aplicarCor(codigo, elemento)
    expect(elemento.style.getPropertyValue('--laranja')).toBe(cor.principal)
    expect(elemento.style.getPropertyValue('--laranja-escuro')).toBe(cor.escuro)
  })

  it('usa a raiz do documento por padrão e a cor padrão para código fora da lista', () => {
    aplicarCor('ROXO')
    expect(document.documentElement.style.getPropertyValue('--laranja')).toBe('#f58a1f')
    expect(document.documentElement.style.getPropertyValue('--laranja-escuro')).toBe('#d86c0c')
  })
})

describe('cores do FR-027', () => {
  it('tem exatamente as seis cores, com o laranja primeiro', () => {
    expect(CORES.map((cor) => [cor.codigo, cor.nome])).toEqual([
      ['LARANJA', 'Laranja chama'],
      ['TOMATE', 'Vermelho tomate'],
      ['MOSTARDA', 'Amarelo mostarda'],
      ['ERVA', 'Verde erva'],
      ['CEU', 'Azul céu'],
      ['GOIABA', 'Rosa goiaba'],
    ])
  })

  it.each(CORES.map((cor) => [cor.nome, cor]))(
    '%s passa nas três contas de contraste',
    (_, cor) => {
      expect(contraste(TEXTO_DOS_BOTOES, cor.principal)).toBeGreaterThanOrEqual(4.5)
      expect(contraste(TEXTO_DOS_BOTOES, cor.escuro)).toBeGreaterThanOrEqual(4.5)
      expect(contraste(cor.escuro, FUNDO_CREME)).toBeGreaterThanOrEqual(3)
    }
  )
})

describe('textoAlternativoLogo', () => {
  it('monta o nome com Marmitaria Delivery', () => {
    expect(textoAlternativoLogo({ nome: 'Casa da Ana' })).toBe('Casa da Ana Marmitaria Delivery')
  })
})

describe('lerMarcaComPrazo', () => {
  afterEach(() => vi.useRealTimers())

  it('devolve a identidade lida', async () => {
    const lida = { ...MARCA_PADRAO, nome: 'Casa da Ana', logoVersao: 2 }
    await expect(lerMarcaComPrazo(() => Promise.resolve(lida))).resolves.toEqual(lida)
  })

  it('usa o padrão na falha, na resposta fora do formato e no erro síncrono', async () => {
    await expect(lerMarcaComPrazo(() => Promise.reject(new Error('rede')))).resolves.toBe(
      MARCA_PADRAO
    )
    await expect(lerMarcaComPrazo(() => Promise.resolve({ qualquer: 1 }))).resolves.toBe(
      MARCA_PADRAO
    )
    await expect(
      lerMarcaComPrazo(() => {
        throw new Error('quebrou')
      })
    ).resolves.toBe(MARCA_PADRAO)
  })

  it('usa o padrão passado o prazo e ignora a resposta tardia', async () => {
    vi.useFakeTimers()
    let responder
    const resultado = lerMarcaComPrazo(() => new Promise((r) => (responder = r)), 10000)
    await vi.advanceTimersByTimeAsync(10000)
    responder({ ...MARCA_PADRAO, nome: 'Tarde demais' })
    await expect(resultado).resolves.toBe(MARCA_PADRAO)
  })
})
