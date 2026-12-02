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
