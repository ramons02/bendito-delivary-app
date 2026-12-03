import { useId } from 'react'
import { ROTULOS_TOTAIS } from '../constants/historico.js'
import { formatarMoedaTexto } from '../utils/formato.js'

/**
 * Totais do período filtrado, somados pelo servidor a partir dos mesmos dias
 * da lista. A tela só formata o texto decimal recebido.
 */
export default function TotaisPeriodo({ titulo, totais }) {
  const idTitulo = useId()
  const resultadoNegativo = String(totais?.resultado ?? '')
    .trim()
    .startsWith('-')

  return (
    <section className="cartao resumo-periodo" aria-labelledby={idTitulo}>
      <h2 className="titulo-secao" id={idTitulo}>
        {titulo}
      </h2>
      <dl className="resumo-grade">
        <div>
          <dt>{ROTULOS_TOTAIS.DIAS}</dt>
          <dd>{Number(totais?.quantidadeDias ?? 0)}</dd>
        </div>
        <div>
          <dt>{ROTULOS_TOTAIS.ENTRADAS}</dt>
          <dd className="positivo">{formatarMoedaTexto(totais?.totalEntradas)}</dd>
        </div>
        <div>
          <dt>{ROTULOS_TOTAIS.DESPESAS}</dt>
          <dd className="negativo">{formatarMoedaTexto(totais?.totalDespesas)}</dd>
        </div>
        <div>
          <dt>{ROTULOS_TOTAIS.SANGRIAS}</dt>
          <dd>{formatarMoedaTexto(totais?.totalSangrias)}</dd>
        </div>
        <div>
          <dt>{ROTULOS_TOTAIS.RESULTADO}</dt>
          <dd className={resultadoNegativo ? 'negativo' : 'positivo'}>
            {formatarMoedaTexto(totais?.resultado)}
          </dd>
        </div>
      </dl>
    </section>
  )
}
