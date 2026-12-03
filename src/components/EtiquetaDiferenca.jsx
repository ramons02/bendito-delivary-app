import {
  CLASSE_SEM_CONFERENCIA,
  SEM_CONFERENCIA,
  SITUACOES_DIFERENCA,
} from '../constants/historico.js'
import { formatarMoedaTexto } from '../utils/formato.js'

/**
 * Diferença do fechamento de um dia encerrado, pela situação que o servidor
 * classificou. O valor aparece sem o sinal, porque o texto já diz se é sobra
 * ou falta. Sem situação, o dia não teve conferência.
 */
export default function EtiquetaDiferenca({ diferenca, situacao }) {
  const dados = SITUACOES_DIFERENCA[situacao]
  if (!dados) {
    return <span className={`etiqueta ${CLASSE_SEM_CONFERENCIA}`}>{SEM_CONFERENCIA}</span>
  }
  const semSinal = String(diferenca ?? '').replace(/^-/, '')
  const texto = dados.prefixo ? `${dados.prefixo} ${formatarMoedaTexto(semSinal)}` : dados.rotulo
  return <span className={`etiqueta ${dados.classe}`}>{texto}</span>
}
