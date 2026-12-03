import { SEM_CONFERENCIA, SITUACOES_DIFERENCA } from './historico.js'

/**
 * Textos fixos da janela de detalhe de um dia encerrado. A janela não escreve
 * nenhum texto fora daqui. Os da etiqueta da diferença são os mesmos da lista
 * do histórico, de onde vêm, e os da seção de movimentações são os da listagem
 * do dia.
 */
export const TEXTOS_DETALHE = {
  TITULO_JANELA: 'Detalhe do caixa',
  VENDAS_DE: 'Vendas de',
  DIA_INICIADO_AS: 'Dia iniciado às',
  E_FECHADO_AS: 'e fechado às',
  SOBRA_DE: SITUACOES_DIFERENCA.SOBRA.prefixo,
  FALTA_DE: SITUACOES_DIFERENCA.FALTA.prefixo,
  EXATO: SITUACOES_DIFERENCA.EXATO.rotulo,
  SEM_CONFERENCIA,
  NAO_REGISTRADO: 'Não registrado',
  ITENS_VENDIDOS: 'Itens vendidos',
  PEDIDOS_DO_DIA: 'Pedidos do dia',
  PEDIDO: 'Pedido',
  ITEM: 'item',
  ITENS: 'itens',
  CANCELADO: 'Cancelado',
  VOLTAR: 'Voltar ao histórico',
  CARREGANDO: 'Carregando o detalhe do dia.',
  FALHA: 'Não foi possível carregar o detalhe do dia.',
  TENTAR_DE_NOVO: 'Tentar de novo',
}

/**
 * Valores da janela, na ordem da tela: o rótulo e de onde vem o valor. Os do
 * fechamento podem chegar nulos, no dia encerrado sem conferência.
 */
export const VALORES_DETALHE = [
  { rotulo: 'Troco que estava na gaveta', bloco: 'fechamento', campo: 'trocoInicial' },
  { rotulo: 'Vendas em dinheiro', bloco: 'resumo', campo: 'vendasEmDinheiro' },
  { rotulo: 'Recebimentos digitais', bloco: 'resumo', campo: 'recebimentosDigitais' },
  { rotulo: 'Total de entradas', bloco: 'resumo', campo: 'totalEntradas' },
  { rotulo: 'Despesas', bloco: 'resumo', campo: 'despesas' },
  { rotulo: 'Sangrias', bloco: 'resumo', campo: 'sangrias' },
  { rotulo: 'Resultado do dia', bloco: 'resumo', campo: 'resultado' },
  { rotulo: 'Esperado em gaveta', bloco: 'fechamento', campo: 'valorEsperado' },
  { rotulo: 'Contado em gaveta', bloco: 'fechamento', campo: 'valorContado' },
]

/** Status das recusas do detalhe que mostram a mensagem recebida, sem nova tentativa. */
export const STATUS_RECUSA_DETALHE = [404, 422]
