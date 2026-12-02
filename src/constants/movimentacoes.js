import { formatarDataHora, formatarMoedaTexto } from '../utils/formato.js'
import { CATEGORIAS_SAIDA, ORIGENS_RECURSO } from './saida.js'
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from './venda.js'

/** Textos fixos da listagem das movimentações do dia. */
export const TEXTOS_MOVIMENTACOES = {
  TITULO: 'Movimentações do dia',
  VENDA: 'Venda',
  SAIDA: 'Saída',
  SAIU: 'Saiu',
  ESTORNADA: 'Estornada',
  ESTORNAR: 'Estornar',
  CONFIRMAR_ESTORNO: 'Confirmar estorno',
  CANCELAR: 'Cancelar',
  VAZIA: 'Ainda não houve lançamentos neste dia.',
  CARREGANDO: 'Carregando as movimentações do dia.',
  FALHA_LISTAGEM: 'Não foi possível atualizar as movimentações.',
  TENTAR_DE_NOVO: 'Tentar de novo',
  FALHA_ESTORNO: 'Não foi possível estornar a movimentação.',
}

/** Mensagens fixas do servidor para o estorno, sem o código de erro. */
export const MENSAGENS_ESTORNO = {
  MOVIMENTACAO_NAO_ENCONTRADA: 'Movimentação não encontrada.',
  JA_ESTORNADA: 'Esta movimentação já foi estornada.',
}

const nomePorCodigo = (lista, codigo) =>
  lista.find((item) => item.codigo === codigo)?.nome ?? codigo ?? ''

export const nomeCanal = (codigo) => nomePorCodigo(CANAIS_VENDA, codigo)
export const nomeFormaPagamento = (codigo) => nomePorCodigo(FORMAS_PAGAMENTO, codigo)
export const nomeCategoria = (codigo) => nomePorCodigo(CATEGORIAS_SAIDA, codigo)
export const nomeOrigemRecurso = (codigo) => nomePorCodigo(ORIGENS_RECURSO, codigo)

/** `Recebido R$ 50,00, troco R$ 17,50`, a partir dos textos decimais da API. */
export function textoRecebidoETroco(valorRecebido, troco) {
  return `Recebido ${formatarMoedaTexto(valorRecebido)}, troco ${formatarMoedaTexto(troco)}`
}

/** `Estornada em dd/mm/aaaa às hh:mm`, recortado do texto, sem fuso do dispositivo. */
export function textoEstornadaEm(estornadoEm) {
  return `Estornada em ${formatarDataHora(estornadoEm)}`
}

/** Horário `hh:mm` recortado do texto de `registradoEm`. */
export function horaDoRegistro(registradoEm) {
  const resto = String(registradoEm ?? '').split('T')[1] ?? ''
  return resto.slice(0, 5)
}
