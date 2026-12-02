/**
 * Formas de pagamento digitais do painel, na ordem em que o servidor as devolve.
 * O código é o da API e o nome é o que a tela mostra, igual ao da venda.
 */
export const FORMAS_DIGITAIS = [
  { codigo: 'PIX', nome: 'PIX' },
  { codigo: 'CARTAO_CREDITO', nome: 'Cartão de Crédito' },
  { codigo: 'CARTAO_DEBITO', nome: 'Cartão de Débito' },
  { codigo: 'VOUCHER_VR', nome: 'Voucher/VR' },
  { codigo: 'PAGO_ONLINE_APP', nome: 'Pago Online no App' },
]

export const ORDEM_FORMAS_DIGITAIS = FORMAS_DIGITAIS.map((forma) => forma.codigo)

export const NOME_FORMA_DIGITAL = Object.fromEntries(
  FORMAS_DIGITAIS.map((forma) => [forma.codigo, forma.nome])
)

export const TEXTOS_PAINEL = {
  GAVETA_NEGATIVA: 'Atenção: o dinheiro em gaveta ficou negativo. Confira os lançamentos.',
  RESULTADO_NEGATIVO: 'Atenção: o resultado do dia está negativo.',
  FALHA_ATUALIZACAO: 'Não foi possível atualizar os totais.',
  TENTAR_DE_NOVO: 'Tentar de novo',
  CARREGANDO: 'Carregando os totais do dia.',
  NADA_RECEBIDO: 'Nada recebido ainda',
  INICIO: 'Dia em andamento desde',
  NOTA_RESULTADO: 'Entradas menos despesas',
  NOTA_DESPESAS: 'Motoboy, insumos e outros gastos',
  NOTA_SANGRIAS: 'Retirada de dinheiro, não entra no resultado',
}
