import { MARCA_PADRAO } from '../constants/marca.js'
import { TEXTOS_WHATSAPP as T } from '../constants/whatsapp.js'
import { nomeForma } from './cupom.js'
import { formatarMoedaTexto } from './formato.js'

/**
 * Mensagens prontas para o cliente, montadas na tela a partir do pedido já
 * lido. Funções puras: nada é enviado ao servidor nem gravado. O link `wa.me`
 * só abre a conversa com o texto escrito; quem envia é o atendente.
 */

/** As três mensagens, na ordem da seção. */
export const ETAPAS_WHATSAPP = [
  { chave: 'recebido', rotulo: T.PEDIDO_RECEBIDO },
  { chave: 'entrega', rotulo: T.SAIU_PARA_ENTREGA },
  { chave: 'retirada', rotulo: T.PRONTO_PARA_RETIRADA },
]

const soDigitos = (texto) => String(texto ?? '').replace(/\D/g, '')

/** Linhas `<quantidade> x <nome>`, na ordem do pedido, com o nome gravado. */
function linhasDosItens(pedido) {
  const itens = Array.isArray(pedido?.itens) ? pedido.itens : []
  return itens.map((item) => `${item.quantidade} x ${item.nome}`)
}

/** Texto da mensagem da etapa, com `\n` entre as linhas, o nome e o lema da marca. */
export function mensagemPedido(pedido, etapa, marca = MARCA_PADRAO) {
  const nome = pedido?.cliente ?? ''
  const { nome: nomeMarca, lema } = marca
  const numero = pedido?.numero ?? ''
  if (etapa === 'entrega') {
    return `Olá, ${nome}! O seu pedido ${numero} do ${nomeMarca} saiu para entrega. Bom apetite!\n\n${lema}`
  }
  if (etapa === 'retirada') {
    return `Olá, ${nome}! O seu pedido ${numero} do ${nomeMarca} está pronto para retirada no balcão.\n\n${lema}`
  }
  const observacao = String(pedido?.observacao ?? '').trim()
  const corpo = [...linhasDosItens(pedido)]
  if (observacao) corpo.push(`Observação: ${pedido.observacao}`)
  return [
    `Olá, ${nome}! Recebemos o seu pedido ${numero} no ${nomeMarca}.`,
    '',
    ...corpo,
    '',
    `Total: ${formatarMoedaTexto(pedido?.total)}`,
    `Pagamento: ${nomeForma(pedido?.formaPagamento)}`,
    '',
    lema,
  ].join('\n')
}

/** `(DD) NNNNN-NNNN` com 11 dígitos, `(DD) NNNN-NNNN` com 10, o próprio valor em outro caso. */
export function formatarTelefone(telefone) {
  const digitos = soDigitos(telefone)
  if (digitos.length === 11) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`
  }
  if (digitos.length === 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`
  }
  return telefone ?? ''
}

/**
 * Endereço `wa.me` com o `55` antes do telefone só com dígitos e o texto
 * codificado; sem telefone, a conversa é escolhida no próprio WhatsApp.
 */
export function linkWhatsApp(telefone, texto) {
  const destino = telefone ? `55${soDigitos(telefone)}` : ''
  return `https://wa.me/${destino}?text=${encodeURIComponent(texto)}`
}
