/**
 * Canais e formas de pagamento da venda. O código é o que viaja para a API e o
 * nome é o que a tela mostra ao operador.
 */
export const CANAIS_VENDA = [
  { codigo: 'WHATSAPP_BALCAO', nome: 'WhatsApp/Balcão' },
  { codigo: 'TELEFONE', nome: 'Telefone' },
  { codigo: 'IFOOD', nome: 'iFood' },
  { codigo: 'APP_PROPRIO', nome: 'App Próprio' },
  { codigo: 'RAPPI_OUTROS', nome: 'Rappi/Outros' },
]

export const FORMAS_PAGAMENTO = [
  { codigo: 'DINHEIRO', nome: 'Dinheiro' },
  { codigo: 'PIX', nome: 'PIX' },
  { codigo: 'CARTAO_CREDITO', nome: 'Cartão de Crédito' },
  { codigo: 'CARTAO_DEBITO', nome: 'Cartão de Débito' },
  { codigo: 'VOUCHER_VR', nome: 'Voucher/VR' },
  { codigo: 'PAGO_ONLINE_APP', nome: 'Pago Online no App' },
]

export const MENSAGENS_VENDA = {
  TIPO_INVALIDO: 'Informe o tipo do lançamento.',
  VALOR_INVALIDO: 'Informe um valor válido, em reais.',
  VALOR_MAIOR_QUE_ZERO: 'Informe um valor maior que zero.',
  VALOR_ACIMA_DO_LIMITE: 'O valor da venda deve ser de no máximo R$ 99.999,99.',
  VALOR_CASAS_DECIMAIS: 'Use no máximo duas casas decimais.',
  CANAL_OBRIGATORIO: 'Escolha o canal de venda.',
  CANAL_INVALIDO: 'Canal de venda inválido.',
  FORMA_PAGAMENTO_OBRIGATORIA: 'Escolha a forma de pagamento.',
  FORMA_PAGAMENTO_INVALIDA: 'Forma de pagamento inválida.',
  DESCRICAO_LONGA: 'A descrição deve ter no máximo 80 caracteres.',
  VALOR_RECEBIDO_OBRIGATORIO: 'Informe quanto o cliente entregou, em reais.',
  VALOR_RECEBIDO_SO_DINHEIRO: 'O valor recebido só vale para pagamento em dinheiro.',
  VALOR_RECEBIDO_INVALIDO: 'Informe um valor recebido válido, em reais.',
  VALOR_RECEBIDO_CASAS_DECIMAIS: 'Use no máximo duas casas decimais.',
  VALOR_RECEBIDO_ACIMA_DO_LIMITE: 'O valor recebido deve ser de no máximo R$ 99.999,99.',
  VALOR_RECEBIDO_MENOR: 'O valor recebido é menor que o valor da venda.',
}

/**
 * Forma de pagamento que usa valor recebido e troco. Nas demais, os dois ficam
 * de fora da venda.
 */
export const FORMA_DINHEIRO = 'DINHEIRO'

/** Notas dos atalhos do valor recebido, em reais. */
export const NOTAS_TROCO = [10, 20, 50, 100, 200]

export const TEXTOS_TROCO = {
  ORIENTACAO: 'Informe o valor da venda e o valor recebido para ver o troco.',
  SEM_TROCO: 'Sem troco para devolver.',
  TROCO_A_DEVOLVER: 'Troco a devolver',
  VALOR_EXATO: 'Valor exato',
}

export const MENSAGENS_DIA = {
  DIA_NAO_ENCONTRADO: 'Dia não encontrado.',
  DIA_ENCERRADO:
    'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.',
  DIA_JA_ENCERRADO:
    'Este dia já foi encerrado. A tela foi atualizada para o dia em andamento.',
  DIA_SEM_MOVIMENTACOES: 'Este dia não tem movimentações e não pode ser encerrado.',
  SEM_DIA_EM_ANDAMENTO: 'Não há dia em andamento para encerrar.',
}

export const TAMANHO_MAXIMO_DESCRICAO = 80
export const VALOR_MAXIMO_VENDA = 99999.99
