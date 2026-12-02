/**
 * Categorias e origens do recurso da saída. O código é o que viaja para a API e
 * o nome é o que a tela mostra ao operador.
 */
export const CATEGORIAS_SAIDA = [
  { codigo: 'PAGAMENTO_MOTOBOY', nome: 'Pagamento de Motoboy' },
  { codigo: 'COMPRA_INSUMOS', nome: 'Compra de Insumos' },
  { codigo: 'COMPRA_EMERGENCIAL', nome: 'Compra Emergencial' },
  { codigo: 'OUTRAS_DESPESAS', nome: 'Outras Despesas' },
  { codigo: 'SANGRIA', nome: 'Sangria' },
]

export const ORIGENS_RECURSO = [
  { codigo: 'GAVETA', nome: 'Dinheiro da gaveta' },
  { codigo: 'CONTA_PIX', nome: 'Conta/PIX' },
]

export const CATEGORIA_SANGRIA = 'SANGRIA'
export const ORIGEM_GAVETA = 'GAVETA'

export const TEXTO_SANGRIA = 'Sangria sempre sai do dinheiro da gaveta.'

/**
 * Mensagens fixas do contrato da saída, sem o prefixo entre colchetes. As de
 * valor e de descrição são as mesmas da venda, exceto a do teto.
 */
export const MENSAGENS_SAIDA = {
  TIPO_INVALIDO: 'Informe o tipo do lançamento.',
  VALOR_INVALIDO: 'Informe um valor válido, em reais.',
  VALOR_MAIOR_QUE_ZERO: 'Informe um valor maior que zero.',
  VALOR_CASAS_DECIMAIS: 'Use no máximo duas casas decimais.',
  VALOR_ACIMA_DO_LIMITE: 'O valor da saída deve ser de no máximo R$ 99.999,99.',
  CANAL_SO_EM_VENDA: 'O canal de venda só vale para venda.',
  FORMA_PAGAMENTO_SO_EM_VENDA: 'A forma de pagamento só vale para venda.',
  VALOR_RECEBIDO_SO_EM_VENDA: 'O valor recebido só vale para venda.',
  CATEGORIA_OBRIGATORIA: 'Escolha a categoria da saída.',
  CATEGORIA_INVALIDA: 'Categoria da saída inválida.',
  CATEGORIA_SO_EM_SAIDA: 'A categoria só vale para saída.',
  ORIGEM_OBRIGATORIA: 'Escolha de onde saiu o dinheiro.',
  ORIGEM_INVALIDA: 'Origem do recurso inválida.',
  ORIGEM_SANGRIA_GAVETA: 'A sangria sempre sai do dinheiro da gaveta.',
  ORIGEM_SO_EM_SAIDA: 'A origem do recurso só vale para saída.',
  DESCRICAO_LONGA: 'A descrição deve ter no máximo 80 caracteres.',
}

export const FALHA_REGISTRO_SAIDA = 'Não foi possível registrar a saída. Tente de novo.'
