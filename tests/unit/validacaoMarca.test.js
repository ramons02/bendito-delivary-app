import { describe, expect, it } from 'vitest'
import { MENSAGENS_MARCA as M } from '../../src/constants/marca.js'
import {
  conferirImagem,
  imagemEmBase64,
  normalizarMarca,
  tipoDaImagem,
  validarMarca,
} from '../../src/utils/validacaoMarca.js'

const VALIDOS = {
  nome: 'Casa da Ana',
  lema: 'Comida de verdade',
  whatsapp1: '(62) 98111-2222',
  whatsapp2: '',
  instagram: '@CasaDaAna',
  cor: 'erva',
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]
const WEBP = [...'RIFF']
  .map((l) => l.charCodeAt(0))
  .concat(
    [0, 0, 0, 0],
    [...'WEBP'].map((l) => l.charCodeAt(0))
  )

function arquivo(bytes, tamanho = bytes.length, nome = 'logo.png') {
  const conteudo = new Uint8Array(tamanho)
  conteudo.set(bytes.slice(0, tamanho))
  return new File([conteudo], nome)
}

describe('normalizarMarca', () => {
  it('apara, deixa só dígitos, tira o @ e passa o Instagram para minúsculas e a cor para maiúsculas', () => {
    expect(normalizarMarca({ ...VALIDOS, nome: '  Casa da Ana  ' })).toEqual({
      nome: 'Casa da Ana',
      lema: 'Comida de verdade',
      whatsapp1: '62981112222',
      whatsapp2: null,
      instagram: 'casadaana',
      cor: 'ERVA',
    })
  })

  it('vazio vale como ausente, e WhatsApp sem dígito também', () => {
    expect(
      normalizarMarca({ ...VALIDOS, whatsapp1: '  ', whatsapp2: '()-', instagram: ' @ ' })
    ).toMatchObject({ whatsapp1: null, whatsapp2: null, instagram: null })
  })
})

describe('validarMarca', () => {
  it('aceita os campos válidos', () => {
    expect(validarMarca(VALIDOS).erros).toEqual({})
  })

  it('recusa cada campo com a mensagem do servidor, na ordem dos campos', () => {
    const { erros } = validarMarca({
      nome: ' ',
      lema: '',
      whatsapp1: '12345',
      whatsapp2: '123456789012',
      instagram: 'ana souza',
      cor: 'ROXO',
    })
    expect(Object.entries(erros)).toEqual([
      ['nome', M.NOME_OBRIGATORIO],
      ['lema', M.LEMA_OBRIGATORIO],
      ['whatsapp1', M.WHATSAPP_INVALIDO],
      ['whatsapp2', M.WHATSAPP_INVALIDO],
      ['instagram', M.INSTAGRAM_INVALIDO],
      ['cor', M.COR_INVALIDA],
    ])
  })

  it('nome com 40 caracteres com acento passa e com 41 é recusado', () => {
    expect(validarMarca({ ...VALIDOS, nome: 'ã'.repeat(40) }).erros).toEqual({})
    expect(validarMarca({ ...VALIDOS, nome: 'ã'.repeat(41) }).erros).toEqual({ nome: M.NOME_LONGO })
  })

  it('lema com 80 caracteres passa e com 81 é recusado', () => {
    expect(validarMarca({ ...VALIDOS, lema: 'é'.repeat(80) }).erros).toEqual({})
    expect(validarMarca({ ...VALIDOS, lema: 'é'.repeat(81) }).erros).toEqual({ lema: M.LEMA_LONGO })
  })

  it.each([
    ['123456789', false],
    ['6232345678', true],
    ['62981112222', true],
    ['629811122223', false],
  ])('WhatsApp %s aceito: %s', (numero, aceito) => {
    const { erros } = validarMarca({ ...VALIDOS, whatsapp2: numero })
    expect(erros).toEqual(aceito ? {} : { whatsapp2: M.WHATSAPP_INVALIDO })
  })

  it('Instagram com 30 caracteres passa e com 31 é recusado', () => {
    expect(validarMarca({ ...VALIDOS, instagram: 'a'.repeat(30) }).erros).toEqual({})
    expect(validarMarca({ ...VALIDOS, instagram: 'a'.repeat(31) }).erros).toEqual({
      instagram: M.INSTAGRAM_INVALIDO,
    })
  })

  it('aceita a cor em minúsculas e recusa a cor vazia', () => {
    expect(validarMarca({ ...VALIDOS, cor: ' goiaba ' }).erros).toEqual({})
    expect(validarMarca({ ...VALIDOS, cor: '' }).erros).toEqual({ cor: M.COR_INVALIDA })
  })
})

describe('imagem', () => {
  it('reconhece PNG, JPEG e WebP pelas assinaturas', () => {
    expect(tipoDaImagem(PNG)).toBe('image/png')
    expect(tipoDaImagem(JPEG)).toBe('image/jpeg')
    expect(tipoDaImagem(WEBP)).toBe('image/webp')
    expect(tipoDaImagem([...'texto qualquer'].map((l) => l.charCodeAt(0)))).toBeNull()
    expect(tipoDaImagem([0x89, 0x50])).toBeNull()
  })

  it('aceita as três imagens e recusa texto com extensão de imagem', async () => {
    await expect(conferirImagem(arquivo(PNG))).resolves.toEqual({ tipo: 'image/png' })
    await expect(conferirImagem(arquivo(JPEG, 12, 'a.jpg'))).resolves.toEqual({
      tipo: 'image/jpeg',
    })
    await expect(conferirImagem(arquivo(WEBP, 12, 'a.webp'))).resolves.toEqual({
      tipo: 'image/webp',
    })
    const falsa = new File(['não sou uma imagem'], 'falsa.png', { type: 'image/png' })
    await expect(conferirImagem(falsa)).resolves.toEqual({ erro: M.LOGO_TIPO_INVALIDO })
  })

  it('aceita 1 MB exato e recusa um byte a mais', async () => {
    await expect(conferirImagem(arquivo(PNG, 1048576))).resolves.toEqual({ tipo: 'image/png' })
    await expect(conferirImagem(arquivo(PNG, 1048577))).resolves.toEqual({ erro: M.LOGO_GRANDE })
  })

  it('confere o tipo antes do tamanho', async () => {
    const grandeFalsa = new File([new Uint8Array(1048577)], 'grande.png')
    await expect(conferirImagem(grandeFalsa)).resolves.toEqual({ erro: M.LOGO_TIPO_INVALIDO })
  })

  it('converte o conteúdo para Base64 sem cabeçalho', async () => {
    await expect(imagemEmBase64(arquivo(PNG.slice(0, 8)))).resolves.toBe('iVBORw0KGgo=')
  })
})
