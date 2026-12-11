/**
 * Textos fixos da página inicial e da tela de espera, copiados do protótipo
 * validado (contrato de tela da página inicial).
 */

export const PRAZO_CONFERENCIA_SESSAO_MS = 10000

export const TEXTO_CARREGANDO = 'Carregando'

export const TOPO = {
  navegacao: 'Seções da página',
  linkRecursos: 'O que você controla',
  linkCanais: 'Canais',
  entrar: 'Entrar',
}

export const APRESENTACAO = {
  tituloAntes: 'Seu caixa de delivery, ',
  tituloDestaque: 'simples',
  tituloDepois: ' como pedir uma marmita.',
  texto:
    'Vendas, saídas, troco e fechamento do dia em um só lugar, pensado para o balcão e para o celular.',
  entrar: 'Entrar',
}

/** Nome acessível da marca no topo, com o nome da marca. */
export const nomeAcessivelDaMarca = (nome) => `${nome}, início`

/** Chamada de acesso da apresentação, com o nome da marca. */
export const textoAcessoAoCaixa = (nome) => `Acesse o caixa do ${nome}`

export const TITULO_RECURSOS = 'O que você controla'

export const CATEGORIAS = [
  { chave: 'vendas', nome: 'Vendas' },
  { chave: 'saidas', nome: 'Saídas' },
  { chave: 'troco', nome: 'Troco' },
  { chave: 'fechamento', nome: 'Fechamento' },
  { chave: 'historico', nome: 'Histórico' },
  { chave: 'relatorios', nome: 'Relatórios' },
]

export const BENEFICIOS = [
  {
    cor: 'laranja',
    icone: 'vendas',
    titulo: 'Venda registrada em segundos',
    texto: 'Valor, canal e forma de pagamento. Pagou em dinheiro? O troco aparece na hora.',
  },
  {
    cor: 'dourado',
    icone: 'saidas',
    titulo: 'A gaveta sempre conta a verdade',
    texto: 'Motoboy, compra de última hora e sangria, tudo com a origem do dinheiro.',
  },
  {
    cor: 'vermelho',
    icone: 'fechamento',
    titulo: 'Fechamento sem susto',
    texto: 'Conte a gaveta no fim do dia e veja se deu sobra, falta ou se bateu certinho.',
  },
]

export const SECAO_CANAIS = {
  titulo: 'Todos os seus canais, um só caixa',
  texto: 'Acompanhe de onde vem cada pedido e como foi pago, sem planilha e sem caderno.',
}

export const CANAIS = ['WhatsApp/Balcão', 'Telefone', 'iFood', 'App Próprio', 'Rappi/Outros']

export const CHAMADA_FINAL = {
  titulo: 'Pronto para o movimento?',
  texto: 'Entre e comece a lançar as vendas do dia.',
  botao: 'Entrar no sistema',
}

export const ANCORAS_DE_SECAO = ['recursos', 'canais']
