/**
 * Textos fixos da aba Cardápio. As mensagens de campo são as mesmas da API,
 * sem o prefixo `[campo]` que o servidor acrescenta.
 */
export const MENSAGENS_CARDAPIO = {
  NOME_OBRIGATORIO: 'Informe o nome do item.',
  NOME_LONGO: 'O nome do item deve ter no máximo 60 caracteres.',
  NOME_REPETIDO: 'Já existe um item com esse nome.',
  PRECO_INVALIDO: 'Informe um preço válido, em reais.',
  PRECO_CASAS_DECIMAIS: 'Use no máximo duas casas decimais.',
  PRECO_MAIOR_QUE_ZERO: 'Informe um preço maior que zero.',
  PRECO_ACIMA_DO_LIMITE: 'O preço deve ser de no máximo R$ 99.999,99.',
  ITEM_NAO_ENCONTRADO: 'Item do cardápio não encontrado.',
}

export const TEXTOS_CARDAPIO = {
  NOVO_ITEM: 'Novo item do cardápio',
  NOME_DO_ITEM: 'Nome do item',
  EXEMPLO_NOME: 'Ex.: Marmita grande',
  PRECO: 'Preço',
  ADICIONAR: 'Adicionar ao cardápio',
  ITENS: 'Itens do cardápio',
  EDITAR: 'Editar',
  INATIVAR: 'Inativar',
  REATIVAR: 'Reativar',
  INATIVO: 'Inativo',
  NOME: 'Nome',
  CANCELAR: 'Cancelar',
  SALVAR: 'Salvar',
  VAZIO: 'O cardápio está vazio. Cadastre o primeiro item.',
  CARREGANDO: 'Carregando o cardápio...',
  FALHA_CARREGAR: 'Não foi possível carregar o cardápio.',
  TENTAR_DE_NOVO: 'Tentar de novo',
  FALHA_SALVAR: 'Não foi possível salvar o item. Tente de novo.',
  FALHA_SITUACAO: 'Não foi possível alterar a situação do item.',
}

/** Textos da seção `Cardápio para enviar`, ao fim da aba Cardápio. */
export const TEXTOS_CARDAPIO_PARA_ENVIAR = {
  TITULO: 'Cardápio para enviar',
  AJUDA:
    'Lista só os itens ativos, com preço, pronta para colar na conversa ou no status do WhatsApp.',
  ABRIR_NO_WHATSAPP: 'Abrir no WhatsApp',
  COPIAR: 'Copiar cardápio',
}

/** Campos do item que a API identifica pelo prefixo `[campo]`. */
export const CAMPOS_ITEM = ['nome', 'preco']

export const TAMANHO_MAXIMO_NOME = 60
export const PRECO_MAXIMO = 99999.99

/** Título do cardápio para enviar, com o nome da marca. */
export const cabecalhoCardapio = (nome) => `Cardápio do ${nome}`
