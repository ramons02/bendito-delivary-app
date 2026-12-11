import { CORES, LIMITES_MARCA, MENSAGENS_MARCA } from '../constants/marca.js'

/**
 * Conferência na tela da identidade da marca, com a normalização, a ordem e as
 * mensagens do servidor: nome e lema aparados; WhatsApp só com os dígitos;
 * Instagram aparado, sem o `@` inicial e em minúsculas; cor aparada e em
 * maiúsculas. Vazio, depois de normalizado, vale como ausente. Os tamanhos
 * contam pontos de código (um acento vale um caractere).
 */

const texto = (valor) => (typeof valor === 'string' ? valor : '')
const pontosDeCodigo = (valor) => [...valor].length
const INSTAGRAM = /^[a-z0-9._]{1,30}$/
const WHATSAPP = /^[0-9]{10,11}$/

/** Campos normalizados, prontos para enviar; os ausentes como `null`. */
export function normalizarMarca(campos) {
  const instagram = texto(campos?.instagram).trim().replace(/^@/, '').toLowerCase()
  const whatsapp = (valor) => texto(valor).replace(/\D/g, '') || null
  return {
    nome: texto(campos?.nome).trim(),
    lema: texto(campos?.lema).trim(),
    whatsapp1: whatsapp(campos?.whatsapp1),
    whatsapp2: whatsapp(campos?.whatsapp2),
    instagram: instagram || null,
    cor: texto(campos?.cor).trim().toUpperCase(),
  }
}

function erroTexto(valor, maximo, obrigatorio, longo) {
  if (!valor) return obrigatorio
  if (pontosDeCodigo(valor) > maximo) return longo
  return ''
}

const erroWhatsApp = (valor) =>
  valor && !WHATSAPP.test(valor) ? MENSAGENS_MARCA.WHATSAPP_INVALIDO : ''

/**
 * Confere os campos na ordem do servidor (nome, lema, WhatsApp 1, WhatsApp 2,
 * Instagram e cor). Devolve `{ marca, erros }`: a identidade normalizada e
 * `{ campo: mensagem }` só com os campos recusados, na ordem dos campos.
 */
export function validarMarca(campos) {
  const marca = normalizarMarca(campos)
  const erros = {
    nome: erroTexto(
      marca.nome,
      LIMITES_MARCA.NOME_MAXIMO,
      MENSAGENS_MARCA.NOME_OBRIGATORIO,
      MENSAGENS_MARCA.NOME_LONGO
    ),
    lema: erroTexto(
      marca.lema,
      LIMITES_MARCA.LEMA_MAXIMO,
      MENSAGENS_MARCA.LEMA_OBRIGATORIO,
      MENSAGENS_MARCA.LEMA_LONGO
    ),
    whatsapp1: erroWhatsApp(marca.whatsapp1),
    whatsapp2: erroWhatsApp(marca.whatsapp2),
    instagram:
      marca.instagram && !INSTAGRAM.test(marca.instagram) ? MENSAGENS_MARCA.INSTAGRAM_INVALIDO : '',
    cor: CORES.some((cor) => cor.codigo === marca.cor) ? '' : MENSAGENS_MARCA.COR_INVALIDA,
  }
  return {
    marca,
    erros: Object.fromEntries(Object.entries(erros).filter(([, mensagem]) => mensagem)),
  }
}

const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const ASSINATURA_JPEG = [0xff, 0xd8, 0xff]

const comecaCom = (bytes, assinatura, desde = 0) =>
  bytes.length >= desde + assinatura.length &&
  assinatura.every((byte, posicao) => bytes[desde + posicao] === byte)

const ascii = (texto) => [...texto].map((letra) => letra.charCodeAt(0))

/** Tipo da imagem pelos primeiros bytes: PNG, JPEG ou WebP; `null` em outro caso. */
export function tipoDaImagem(bytes) {
  if (comecaCom(bytes, ASSINATURA_PNG)) return 'image/png'
  if (comecaCom(bytes, ASSINATURA_JPEG)) return 'image/jpeg'
  if (comecaCom(bytes, ascii('RIFF')) && comecaCom(bytes, ascii('WEBP'), 8)) return 'image/webp'
  return null
}

/** Bytes de um arquivo ou de parte dele, pelo `arrayBuffer` ou pelo `FileReader`. */
function lerBytes(blob) {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer().then((buffer) => new Uint8Array(buffer))
  }
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader()
    leitor.onload = () => resolver(new Uint8Array(leitor.result))
    leitor.onerror = () => rejeitar(leitor.error)
    leitor.readAsArrayBuffer(blob)
  })
}

/**
 * Confere a imagem escolhida: tipo pelo conteúdo, depois tamanho, como o
 * servidor. Devolve `{ tipo }` aceita ou `{ erro }` com a mensagem.
 */
export async function conferirImagem(arquivo) {
  const inicio = await lerBytes(arquivo.slice(0, 12))
  const tipo = tipoDaImagem(inicio)
  if (!tipo) return { erro: MENSAGENS_MARCA.LOGO_TIPO_INVALIDO }
  if (arquivo.size > LIMITES_MARCA.LOGO_MAXIMA_BYTES) return { erro: MENSAGENS_MARCA.LOGO_GRANDE }
  return { tipo }
}

/** Conteúdo do arquivo em Base64, sem o cabeçalho `data:`. */
export async function imagemEmBase64(arquivo) {
  const bytes = await lerBytes(arquivo)
  let binario = ''
  const PASSO = 0x8000
  for (let i = 0; i < bytes.length; i += PASSO) {
    binario += String.fromCharCode(...bytes.subarray(i, i + PASSO))
  }
  return btoa(binario)
}
