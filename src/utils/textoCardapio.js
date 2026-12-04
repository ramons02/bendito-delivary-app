import { cabecalhoCardapio } from '../constants/cardapio.js'
import { MARCA_PADRAO } from '../constants/marca.js'
import { compararItensPorNome } from './itemCardapio.js'

const MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** Preço em texto decimal (`"28.00"`) como `R$ 28,00`, com espaço comum depois de `R$`. */
function precoNoTexto(preco) {
  return MOEDA.format(Number(preco)).replace(/ /g, ' ')
}

/**
 * Texto do cardápio para enviar ao cliente, montado a partir da lista da aba
 * (ativos e inativos): o título, uma linha vazia, uma linha `Nome: R$ 28,00`
 * por item ativo na ordem alfabética, uma linha vazia e o lema. Sem item
 * ativo, só o título. O título e o lema vêm da marca. Função pura: não
 * altera a lista e não depende do dia.
 */
export function textoCardapio(itens, marca = MARCA_PADRAO) {
  const cabecalho = cabecalhoCardapio(marca.nome)
  const ativos = (itens ?? []).filter((item) => item.ativo).sort(compararItensPorNome)
  if (ativos.length === 0) return cabecalho
  return [
    cabecalho,
    '',
    ...ativos.map((item) => `${item.nome}: ${precoNoTexto(item.preco)}`),
    '',
    marca.lema,
  ].join('\n')
}
