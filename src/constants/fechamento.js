/**
 * Textos fixos do fechamento do caixa com conferência cega. As mensagens de
 * validação são as do servidor sem o prefixo do campo.
 */
export const TEXTOS_FECHAMENTO = {
  TITULO: 'Fechar o caixa do dia',
  BOTAO: 'Fechar o caixa do dia',
  SEM_LANCAMENTOS: 'Não há lançamentos para fechar.',
  INSTRUCAO:
    'Conte o dinheiro que está na gaveta e informe o total. O valor esperado só aparece depois da sua contagem.',
  ROTULO_CONTADO: 'Dinheiro contado na gaveta',
  ROTULO_TROCO: 'Troco que já estava na gaveta antes das vendas (opcional)',
  CANCELAR: 'Cancelar',
  CONFERIR: 'Conferir',
  SOBRA: 'Sobra de caixa',
  FALTA: 'Falta de caixa',
  EXATO: 'Caixa batendo certinho',
  ESPERADO: 'Esperado em gaveta',
  CONTADO: 'Contado em gaveta',
  AVISO_CONFIRMACAO:
    'Ao confirmar o fechamento, o dia vai para o histórico e não poderá ser alterado. Um novo dia começa vazio.',
  RECONTAR: 'Recontar',
  CONFIRMAR: 'Confirmar fechamento',
  FALHA_CONFERIR: 'Não foi possível conferir o caixa. Tente de novo.',
  FALHA_FECHAR: 'Não foi possível fechar o caixa. Tente de novo.',
  ENCERRADO: 'Caixa encerrado. O novo dia já está em andamento.',
}

export const MENSAGENS_FECHAMENTO = {
  CONTADO_INVALIDO: 'Informe o valor contado na gaveta.',
  CASAS: 'Use no máximo duas casas decimais.',
  CONTADO_TETO: 'O valor contado deve ser de no máximo R$ 999.999,99.',
  TROCO_INVALIDO: 'Informe um valor válido ou deixe em branco.',
  TROCO_TETO: 'O troco que estava na gaveta deve ser de no máximo R$ 999.999,99.',
  CONFERENCIA_DESATUALIZADA:
    'Os lançamentos do dia mudaram depois da conferência. Confira o caixa de novo.',
}

/** Teto do valor contado e do troco, como texto decimal. */
export const TETO_FECHAMENTO = 999999.99
