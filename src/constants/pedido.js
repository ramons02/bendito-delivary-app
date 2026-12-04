/**
 * Textos fixos da aba Pedidos. As mensagens de campo são as mesmas da API,
 * sem o prefixo `[campo]` que o servidor acrescenta.
 */
export const MENSAGENS_PEDIDO = {
  CLIENTE_OBRIGATORIO: 'Informe o nome do cliente.',
  CLIENTE_LONGO: 'O nome do cliente deve ter no máximo 60 caracteres.',
  TELEFONE_INVALIDO: 'Informe o telefone com DDD, 10 ou 11 números.',
  ITENS_OBRIGATORIOS: 'Adicione ao menos um item ao pedido.',
  ITEM_INDISPONIVEL: 'Um item escolhido não está mais disponível no cardápio.',
  TOTAL_ACIMA_DO_LIMITE: 'O total do pedido deve ser de no máximo R$ 99.999,99.',
  CANAL_OBRIGATORIO: 'Escolha o canal de venda.',
  FORMA_PAGAMENTO_OBRIGATORIA: 'Escolha a forma de pagamento.',
  VALOR_RECEBIDO_OBRIGATORIO: 'Informe quanto o cliente entregou, em reais.',
  VALOR_RECEBIDO_INVALIDO: 'Informe um valor recebido válido, em reais.',
  VALOR_RECEBIDO_CASAS_DECIMAIS: 'Use no máximo duas casas decimais.',
  VALOR_RECEBIDO_ACIMA_DO_LIMITE: 'O valor recebido deve ser de no máximo R$ 99.999,99.',
  VALOR_RECEBIDO_MENOR: 'O valor recebido é menor que o total do pedido.',
  OBSERVACAO_LONGA: 'A observação deve ter no máximo 100 caracteres.',
  PRECO_ALTERADO: 'O preço de algum item mudou. Confira o total e registre de novo.',
  FALHA_ENVIO: 'Não foi possível registrar o pedido. Tente de novo.',
}

export const TEXTOS_PEDIDO = {
  ITENS_DO_CARDAPIO: 'Itens do cardápio',
  BUSCAR_ITEM: 'Buscar item',
  EXEMPLO_BUSCA: 'Digite parte do nome',
  CARREGANDO: 'Carregando os itens do cardápio.',
  FALHA_CARREGAR: 'Não foi possível carregar o cardápio.',
  TENTAR_DE_NOVO: 'Tentar de novo',
  SEM_ITENS_ATIVOS: 'Não há itens ativos. Cadastre itens na aba Cardápio.',
  BUSCA_SEM_RESULTADO: 'Nenhum item combina com a busca.',
  PEDIDO_ATUAL: 'Pedido atual',
  NOME_DO_CLIENTE: 'Nome do cliente',
  EXEMPLO_CLIENTE: 'Ex.: Maria',
  TELEFONE: 'Telefone com DDD (opcional)',
  EXEMPLO_TELEFONE: 'Ex.: (91) 98888-7777',
  ITENS: 'Itens',
  ITENS_VAZIO: 'Toque em um item do cardápio para adicionar.',
  REMOVER: 'Remover',
  TOTAL: 'Total do pedido',
  OBSERVACAO: 'Observação (opcional)',
  EXEMPLO_OBSERVACAO: 'Ex.: sem pimenta',
  LIMPAR: 'Limpar pedido',
  REGISTRAR: 'Registrar pedido',
}

/** Textos da janela do pedido e do cupom. */
export const TEXTOS_CUPOM = {
  MARCA: 'Bendito Fogão',
  SUBTITULO: 'Marmitaria delivery',
  CANCELADO: 'Pedido cancelado',
  CLIENTE: 'Cliente:',
  TOTAL: 'Total',
  CANAL: 'Canal',
  PAGAMENTO: 'Pagamento',
  RECEBIDO: 'Recebido',
  TROCO: 'Troco',
  OBSERVACAO: 'Observação:',
  LEMA: 'Feito no dia, feito com amor!',
  CARREGANDO: 'Carregando o pedido.',
  FALHA: 'Não foi possível carregar o pedido.',
  NAO_ENCONTRADO: 'Pedido não encontrado.',
  TENTAR_DE_NOVO: 'Tentar de novo',
  FECHAR: 'Fechar',
  IMPRIMIR: 'Imprimir',
}

/** Textos da comanda da cozinha e do seletor do modelo de impressão. */
export const TEXTOS_COMANDA = {
  COZINHA: 'Cozinha',
  CLIENTE: 'Cliente:',
  OBSERVACAO: 'Observação',
  MODELO: 'Modelo de impressão',
  ABA_CUPOM: 'Cupom',
  ABA_COMANDA: 'Comanda da cozinha',
  IMPRIMIR_AMBOS: 'Imprimir cupom e comanda',
}

/** Nome da janela e título do cupom, com o número do pedido no dia. */
export function textoNumeroPedido(numero) {
  return `Pedido ${numero}`
}

/** Modo da folha de impressão que leva ao papel só o modelo escolhido na janela. */
export const MODO_IMPRESSAO_PEDIDO = 'pedido'

/** Modo da folha de impressão que leva o cupom e, na folha seguinte, a comanda. */
export const MODO_IMPRESSAO_AMBOS = 'ambos'

export const QUANTIDADE_MAXIMA = 999
export const TAMANHO_MAXIMO_CLIENTE = 60
export const TAMANHO_MAXIMO_OBSERVACAO = 100
/** Teto do total do pedido, que é o valor da venda ligada, em centavos. */
export const TOTAL_MAXIMO_CENTAVOS = 9999999

/** Campos do formulário que a API identifica pelo prefixo `[campo]`. */
export const CAMPOS_PEDIDO = [
  'cliente',
  'telefone',
  'itens',
  'total',
  'canal',
  'formaPagamento',
  'valorRecebido',
  'observacao',
]
