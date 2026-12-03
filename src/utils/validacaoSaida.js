import { CATEGORIA_SANGRIA, MENSAGENS_SAIDA } from '../constants/saida.js'
import { MENSAGENS_VENDA, TAMANHO_MAXIMO_DESCRICAO } from '../constants/venda.js'
import { analisarValor } from './validacaoVenda.js'

// Validação da saída feita na tela antes do envio, separada do FormSaida para o
// arquivo do componente exportar só o componente.

/**
 * Confere os campos da saída antes do envio e devolve a mensagem de cada campo
 * com problema, para a tela mostrar todos de uma vez. O valor segue a regra da
 * venda, com a mensagem própria do teto da saída.
 */
export function validarSaida({ valor, categoria, origemRecurso, descricao }) {
  const erros = {}
  const analise = analisarValor(valor)
  if (analise.erro) {
    erros.valor =
      analise.erro === MENSAGENS_VENDA.VALOR_ACIMA_DO_LIMITE
        ? MENSAGENS_SAIDA.VALOR_ACIMA_DO_LIMITE
        : analise.erro
  }
  if (!categoria) erros.categoria = MENSAGENS_SAIDA.CATEGORIA_OBRIGATORIA
  if (categoria !== CATEGORIA_SANGRIA && !origemRecurso) {
    erros.origemRecurso = MENSAGENS_SAIDA.ORIGEM_OBRIGATORIA
  }
  if ((descricao ?? '').trim().length > TAMANHO_MAXIMO_DESCRICAO) {
    erros.descricao = MENSAGENS_SAIDA.DESCRICAO_LONGA
  }
  return erros
}
