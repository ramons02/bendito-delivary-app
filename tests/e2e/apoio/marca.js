/**
 * Identidade da marca na API simulada, pelo contrato `api-marca.md`. A esteira
 * do app não sobe a API nem o banco, então as rotas de `/api/v1/marca` são
 * respondidas aqui, com as mesmas regras, a mesma ordem e as mesmas mensagens
 * do servidor. A leitura e a logo respondem sem sessão; salvar e restaurar
 * exigem a sessão do estado da simulação (`apoio/sessao.js`). Cada pedido fica
 * em `estado.marca.pedidos`.
 */
const MARCA = '/api/v1/marca'
const LOGO = '/api/v1/marca/logo'
const RESTAURACAO = '/api/v1/marca/restauracao'
const CACHE_DA_LOGO = 'public, max-age=31536000, immutable'

export const MARCA_PADRAO = Object.freeze({
  nome: 'Bendito Fogão',
  lema: 'Feito no dia, feito com amor!',
  whatsapp1: '62994007655',
  whatsapp2: '62993239352',
  instagram: 'benditofogaocaseiro2026',
  cor: 'LARANJA',
  logoVersao: null,
})

export const CORES = {
  LARANJA: { nome: 'Laranja chama', principal: '#f58a1f', escuro: '#d86c0c' },
  TOMATE: { nome: 'Vermelho tomate', principal: '#f47a5f', escuro: '#df4a30' },
  MOSTARDA: { nome: 'Amarelo mostarda', principal: '#f2b232', escuro: '#a17717' },
  ERVA: { nome: 'Verde erva', principal: '#5cc066', escuro: '#22922e' },
  CEU: { nome: 'Azul céu', principal: '#5aaee6', escuro: '#1d84cd' },
  GOIABA: { nome: 'Rosa goiaba', principal: '#f2839f', escuro: '#e0466c' },
}

export const MENSAGENS_MARCA = {
  NOME_OBRIGATORIO: 'Informe o nome da marca.',
  NOME_LONGO: 'O nome da marca pode ter no máximo 40 caracteres.',
  LEMA_OBRIGATORIO: 'Informe o lema.',
  LEMA_LONGO: 'O lema pode ter no máximo 80 caracteres.',
  WHATSAPP_INVALIDO: 'Informe o WhatsApp com DDD, 10 ou 11 números.',
  INSTAGRAM_INVALIDO: 'Use só letras, números, ponto e sublinhado, até 30 caracteres.',
  COR_INVALIDA: 'Escolha uma cor da lista.',
  LOGO_TIPO_INVALIDO: 'Envie uma imagem PNG, JPEG ou WebP.',
  LOGO_GRANDE: 'A imagem pode ter no máximo 1 MB.',
  CORPO_INVALIDO_MARCA: 'Não foi possível ler a identidade da marca.',
  LOGO_PADRAO: 'A marca usa a logo padrão.',
}

const LOGO_MAXIMA_BYTES = 1048576

function json(corpo, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(corpo),
    headers: { 'Cache-Control': 'no-store' },
  }
}

function erroApi(mensagem, status) {
  return json({ sucesso: false, mensagem, dados: null, erros: [mensagem] }, status)
}

function erroDeCampo(campo, mensagem) {
  return json({ message: `[${campo}] ${mensagem}`, severity: 'WARNING', status: 400 }, 400)
}

/**
 * Estado da marca: a identidade gravada (o padrão, ou `marca` do teste), a
 * logo própria (`{ bytes, tipo }`) e os pedidos feitos pela tela.
 */
export function criarEstadoMarca(marca) {
  return {
    atual: { ...MARCA_PADRAO, ...(marca ?? {}) },
    logo: null,
    pedidos: [],
  }
}

class Recusa {
  constructor(campo, mensagem) {
    this.campo = campo
    this.mensagem = mensagem
  }
}

const texto = (valor) => (typeof valor === 'string' ? valor : '')

function textoObrigatorio(campo, valor, maximo, obrigatorio, longo) {
  const aparado = texto(valor).trim()
  if (!aparado) throw new Recusa(campo, obrigatorio)
  if ([...aparado].length > maximo) throw new Recusa(campo, longo)
  return aparado
}

function whatsapp(campo, valor) {
  const digitos = texto(valor).replace(/\D/g, '')
  if (!digitos) return null
  if (!/^[0-9]{10,11}$/.test(digitos)) throw new Recusa(campo, MENSAGENS_MARCA.WHATSAPP_INVALIDO)
  return digitos
}

function tipoDaImagem(bytes) {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (bytes.length >= 8 && png.every((b, i) => bytes[i] === b)) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}

function logo(valor) {
  if (typeof valor !== 'string' || !valor.trim()) return null
  const limpo = valor.trim()
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(limpo) || limpo.length % 4 !== 0) {
    throw new Recusa('logo', MENSAGENS_MARCA.LOGO_TIPO_INVALIDO)
  }
  const bytes = Buffer.from(limpo, 'base64')
  const tipo = tipoDaImagem(bytes)
  if (!tipo) throw new Recusa('logo', MENSAGENS_MARCA.LOGO_TIPO_INVALIDO)
  if (bytes.length > LOGO_MAXIMA_BYTES) throw new Recusa('logo', MENSAGENS_MARCA.LOGO_GRANDE)
  return { bytes, tipo }
}

/** Confere o corpo na ordem do servidor e devolve `{ marca, logo }` normalizados. */
function validar(corpo) {
  const instagram = texto(corpo.instagram).trim().replace(/^@/, '').toLowerCase()
  const cor = texto(corpo.cor).trim().toUpperCase()
  const marca = {
    nome: textoObrigatorio(
      'nome',
      corpo.nome,
      40,
      MENSAGENS_MARCA.NOME_OBRIGATORIO,
      MENSAGENS_MARCA.NOME_LONGO
    ),
    lema: textoObrigatorio(
      'lema',
      corpo.lema,
      80,
      MENSAGENS_MARCA.LEMA_OBRIGATORIO,
      MENSAGENS_MARCA.LEMA_LONGO
    ),
    whatsapp1: whatsapp('whatsapp1', corpo.whatsapp1),
    whatsapp2: whatsapp('whatsapp2', corpo.whatsapp2),
    instagram: instagram || null,
  }
  if (marca.instagram && !/^[a-z0-9._]{1,30}$/.test(marca.instagram)) {
    throw new Recusa('instagram', MENSAGENS_MARCA.INSTAGRAM_INVALIDO)
  }
  if (!CORES[cor]) throw new Recusa('cor', MENSAGENS_MARCA.COR_INVALIDA)
  marca.cor = cor
  return { marca, logo: logo(corpo.logo) }
}

/** Resposta da simulação para as rotas da marca. */
export function marcaSimulada(estado, { metodo, caminho, corpo }) {
  const marca = estado.marca
  if (caminho === LOGO && metodo === 'GET') {
    if (!marca.logo) return erroApi(MENSAGENS_MARCA.LOGO_PADRAO, 404)
    return {
      status: 200,
      contentType: marca.logo.tipo,
      body: marca.logo.bytes,
      headers: { 'Cache-Control': CACHE_DA_LOGO },
    }
  }
  if (caminho === MARCA && metodo === 'GET') return json(marca.atual)
  if (!estado.sessao.ativa) return erroApi('Faça o login para continuar.', 401)
  if (caminho === RESTAURACAO && metodo === 'POST') {
    marca.atual = { ...MARCA_PADRAO }
    marca.logo = null
    return json(marca.atual)
  }
  if (caminho === MARCA && metodo === 'PUT') {
    if (corpo === null || typeof corpo !== 'object') {
      return json(
        { message: MENSAGENS_MARCA.CORPO_INVALIDO_MARCA, severity: 'WARNING', status: 400 },
        400
      )
    }
    try {
      const validado = validar(corpo)
      let logoVersao = marca.atual.logoVersao
      if (validado.logo) {
        marca.logo = validado.logo
        logoVersao = (logoVersao ?? 0) + 1
      }
      marca.atual = { ...validado.marca, logoVersao }
      return json(marca.atual)
    } catch (erro) {
      if (erro instanceof Recusa) return erroDeCampo(erro.campo, erro.mensagem)
      throw erro
    }
  }
  return erroApi('Método não permitido neste endereço.', 405)
}

function corpoDoPedido(requisicao) {
  try {
    return requisicao.postDataJSON() ?? null
  } catch {
    return null
  }
}

/**
 * Atende as rotas da marca: registra o pedido, deixa o teste responder antes
 * (`responderMarca`, que devolve a resposta pronta ou `'abortada'`) e, sem
 * resposta dele, usa a simulação. Devolve `true` quando a rota era da marca.
 */
export async function atenderMarca(rota, estado, responderMarca) {
  const requisicao = rota.request()
  const caminho = new URL(requisicao.url()).pathname
  if (caminho !== MARCA && !caminho.startsWith(`${MARCA}/`)) return false
  const metodo = requisicao.method()
  const corpo = metodo === 'PUT' ? corpoDoPedido(requisicao) : undefined
  const pedido = { metodo, caminho, corpo }
  estado.marca.pedidos.push(pedido)
  if (responderMarca) {
    const resposta = await responderMarca({ pedido, estado, rota })
    if (resposta === 'abortada') return true
    if (resposta) {
      await rota.fulfill(resposta)
      return true
    }
  }
  await rota.fulfill(marcaSimulada(estado, pedido))
  return true
}

/** Pedidos da marca feitos pela tela, com o método e o caminho. */
export function pedidosDaMarca(estado, metodo) {
  return estado.marca.pedidos.filter((pedido) => !metodo || pedido.metodo === metodo)
}

/** Bytes de uma imagem PNG pequena e válida (1 x 1), para as escolhas de arquivo. */
export function imagemPng(tamanho = 0) {
  const base = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  )
  return tamanho > base.length ? Buffer.concat([base, Buffer.alloc(tamanho - base.length)]) : base
}
