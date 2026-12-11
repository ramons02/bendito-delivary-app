/**
 * Textos fixos da exportação em CSV e da impressão dos relatórios do caixa. Os
 * botões e o aviso de falha não escrevem nenhum texto fora daqui.
 */
export const TEXTOS_EXPORTACAO = {
  EXPORTAR_CSV: 'Exportar CSV',
  IMPRIMIR: 'Imprimir',
  FALHA: 'Não foi possível exportar o CSV.',
}

/**
 * Nome de reserva do arquivo da lista de dias encerrados, usado só quando a
 * resposta do servidor não traz o nome em `Content-Disposition`.
 */
export const NOME_CSV_LISTA = 'caixas-bendito-fogao.csv'

/**
 * Nome de reserva do arquivo do detalhe, `caixa-dd-mm-aaaa.csv`, montado por
 * troca de texto a partir da data de início `AAAA-MM-DD`, sem fuso do
 * dispositivo. Sem a data, o nome fica `caixa.csv`.
 */
export function nomeCsvDetalhe(dataInicio) {
  const encontrado = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dataInicio ?? ''))
  if (!encontrado) return 'caixa.csv'
  const [, ano, mes, dia] = encontrado
  return `caixa-${dia}-${mes}-${ano}.csv`
}

/** Modos da impressão, marcados no `body` em `data-imprimir`. */
export const MODOS_IMPRESSAO = {
  LISTA: 'lista',
  DETALHE: 'detalhe',
}
