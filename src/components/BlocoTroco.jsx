import { NOTAS_TROCO, TEXTOS_TROCO } from '../constants/venda.js'
import { formatarMoeda } from '../utils/formato.js'
import { calcularTroco, centavosParaCampo, paraCentavos } from '../utils/troco.js'
import CampoValor from './CampoValor.jsx'

/**
 * Calculadora de troco da venda em dinheiro: valor recebido do cliente, atalhos
 * de valor exato e de notas, e o troco a devolver em destaque. O resultado é só
 * uma prévia; o troco gravado é o que o servidor calcula.
 */
export default function BlocoTroco({
  id,
  valorVenda,
  recebido,
  onRecebido,
  erro,
  desabilitado = false,
}) {
  const centavosVenda = paraCentavos(valorVenda)
  const vendaValida = centavosVenda !== null && centavosVenda > 0
  const resultado = calcularTroco(valorVenda, recebido)

  return (
    <div className="troco">
      <CampoValor
        id={id}
        rotulo="Valor recebido do cliente"
        valor={recebido}
        onChange={onRecebido}
        erro={erro}
        desabilitado={desabilitado}
      />

      <div className="atalhos" role="group" aria-label="Atalhos do valor recebido">
        {vendaValida && (
          <button
            type="button"
            className="atalho"
            disabled={desabilitado}
            onClick={() => onRecebido(centavosParaCampo(centavosVenda))}
          >
            {TEXTOS_TROCO.VALOR_EXATO}
          </button>
        )}
        {NOTAS_TROCO.map((nota) => (
          <button
            key={nota}
            type="button"
            className="atalho"
            disabled={desabilitado}
            onClick={() => onRecebido(centavosParaCampo(nota * 100))}
          >
            {formatarMoeda(nota)}
          </button>
        ))}
      </div>

      <div
        className={`troco-resultado ${resultado.situacao === 'falta' ? 'insuficiente' : ''}`}
        role="status"
        aria-live="polite"
      >
        {resultado.situacao === 'sem-calculo' && <span>{TEXTOS_TROCO.ORIENTACAO}</span>}
        {resultado.situacao === 'falta' && (
          <span>Faltam {formatarMoeda(resultado.centavos / 100)} para cobrir a venda.</span>
        )}
        {resultado.situacao === 'sem-troco' && <span>{TEXTOS_TROCO.SEM_TROCO}</span>}
        {resultado.situacao === 'troco' && (
          <>
            <span>{TEXTOS_TROCO.TROCO_A_DEVOLVER}</span>
            <strong>{formatarMoeda(resultado.centavos / 100)}</strong>
          </>
        )}
      </div>
    </div>
  )
}
