/**
 * Textos fixos do histórico de dias encerrados. A tela não escreve nenhum texto
 * fora daqui.
 */
export const TEXTOS_HISTORICO = {
  TITULO: 'Histórico',
  REGIAO: 'Histórico de dias encerrados',
  FILTRO: 'Filtro por período',
  DE: 'De',
  ATE: 'Até',
  LIMPAR_FILTRO: 'Limpar filtro',
  ATALHOS: 'Atalhos de período',
  ULTIMOS_7_DIAS: 'Últimos 7 dias',
  ESTE_MES: 'Este mês',
  TUDO: 'Tudo',
  TOTAIS_TUDO: 'Totais de todo o histórico',
  TOTAIS_PERIODO: 'Totais do período escolhido',
  DIAS_ENCERRADOS: 'Dias encerrados',
  VER_DETALHES: 'Ver detalhes',
  HISTORICO_VAZIO: 'O histórico ainda está vazio.',
  PERIODO_SEM_DIAS: 'Não há dias encerrados no período escolhido.',
  CARREGANDO: 'Carregando o histórico.',
  FALHA: 'Não foi possível carregar o histórico.',
  TENTAR_DE_NOVO: 'Tentar de novo',
}

/** Rótulos dos totais do período, na ordem da tela. */
export const ROTULOS_TOTAIS = {
  DIAS: 'Dias',
  ENTRADAS: 'Entradas',
  DESPESAS: 'Despesas',
  SANGRIAS: 'Sangrias',
  RESULTADO: 'Resultado',
}

/** Colunas da lista de dias encerrados, na ordem da tela. */
export const COLUNAS_HISTORICO = {
  DATA: 'Data',
  INICIO: 'Início',
  FECHAMENTO: 'Fechamento',
  LANCAMENTOS: 'Lançamentos',
  ENTRADAS: 'Entradas',
  DESPESAS: 'Despesas',
  RESULTADO: 'Resultado do dia',
  DIFERENCA: 'Diferença do caixa',
}

/** Texto do dia encerrado sem valor contado, de antes da conferência cega. */
export const SEM_CONFERENCIA = 'Sem conferência'

/**
 * Situação da diferença do fechamento, como o servidor a classifica. O
 * `prefixo` vem antes do valor sem sinal; sem prefixo, o texto é o próprio
 * rótulo. A `classe` dá a cor, que nunca é a única indicação.
 */
export const SITUACOES_DIFERENCA = {
  SOBRA: { prefixo: 'Sobra de', rotulo: 'Sobra', classe: 'dif-sobra' },
  FALTA: { prefixo: 'Falta de', rotulo: 'Falta', classe: 'dif-falta' },
  EXATO: { prefixo: null, rotulo: 'Exato', classe: 'dif-exato' },
}

/** Classe da etiqueta do dia sem conferência. */
export const CLASSE_SEM_CONFERENCIA = 'dif-sem-conferencia'
