import { CORES, LOGO_PADRAO, MARCA_PADRAO, ROTA_LOGO } from '../constants/marca.js'
import { PRAZO_CONFERENCIA_SESSAO_MS } from '../constants/paginaInicial.js'
import { caminhoApi } from '../services/http.js'

/**
 * Funções puras da identidade da marca, usadas pelas telas que mostram o
 * nome, a logo, os contatos e a cor.
 */

const digitos = (valor) => String(valor ?? '').replace(/\D/g, '')

/** `/api/v1/marca/logo?v=<logoVersao>` com logo própria, `/logo.jpeg` sem ela. */
export function urlLogo(marca) {
  const versao = marca?.logoVersao
  if (versao === null || versao === undefined) return LOGO_PADRAO
  return caminhoApi(`${ROTA_LOGO}?v=${encodeURIComponent(String(versao))}`)
}

/** `WhatsApp DD NNNNN-NNNN` (11 números) ou `WhatsApp DD NNNN-NNNN` (10 números). */
export function rotuloWhatsApp(numero) {
  const d = digitos(numero)
  const meio = d.length === 11 ? 7 : 6
  return `WhatsApp ${d.slice(0, 2)} ${d.slice(2, meio)}-${d.slice(meio)}`
}

/** Uma linha por WhatsApp preenchido, na ordem. */
export function contatosWhatsApp(marca) {
  return [marca?.whatsapp1, marca?.whatsapp2]
    .filter((numero) => digitos(numero))
    .map(rotuloWhatsApp)
}

/** Os WhatsApp preenchidos e o Instagram como `@<instagram>`, na ordem. */
export function contatosDaMarca(marca) {
  const instagram = marca?.instagram ? [`@${marca.instagram}`] : []
  return [...contatosWhatsApp(marca), ...instagram]
}

/** Cor do código, ou a padrão quando o código não está na lista. */
export function corDoCodigo(codigo) {
  return CORES.find((cor) => cor.codigo === codigo) ?? CORES[0]
}

/** Troca só os dois tons da cor de ação, nas variáveis `--laranja` e `--laranja-escuro`. */
export function aplicarCor(codigo, elemento = document.documentElement) {
  const cor = corDoCodigo(codigo)
  elemento.style.setProperty('--laranja', cor.principal)
  elemento.style.setProperty('--laranja-escuro', cor.escuro)
  return cor
}

/** Texto alternativo da logo: `<nome> Marmitaria Delivery`. */
export function textoAlternativoLogo(marca) {
  return `${marca.nome} Marmitaria Delivery`
}

/** Identidade lida que dá para usar: nome, lema e cor em texto. */
function ehMarca(dados) {
  return (
    dados !== null &&
    typeof dados === 'object' &&
    typeof dados.nome === 'string' &&
    dados.nome !== '' &&
    typeof dados.lema === 'string' &&
    dados.lema !== '' &&
    typeof dados.cor === 'string'
  )
}

/**
 * Corre a leitura da identidade contra o prazo. Resolve com a identidade lida
 * ou, na falha, com resposta fora do formato ou passado o prazo, com
 * `MARCA_PADRAO`, sem aviso. Nunca rejeita, e a resposta que chega depois do
 * prazo é descartada.
 */
export function lerMarcaComPrazo(ler, prazoMs = PRAZO_CONFERENCIA_SESSAO_MS) {
  return new Promise((resolver) => {
    let decidido = false
    const decidir = (valor) => {
      if (decidido) return
      decidido = true
      clearTimeout(relogio)
      resolver(valor)
    }
    const relogio = setTimeout(() => decidir(MARCA_PADRAO), prazoMs)
    let pedido
    try {
      pedido = Promise.resolve(ler())
    } catch {
      pedido = Promise.resolve(null)
    }
    pedido.then(
      (dados) => decidir(ehMarca(dados) ? { ...MARCA_PADRAO, ...dados } : MARCA_PADRAO),
      () => decidir(MARCA_PADRAO)
    )
  })
}
