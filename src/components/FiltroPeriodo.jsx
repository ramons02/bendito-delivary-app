import { useId } from 'react'
import { TEXTOS_HISTORICO } from '../constants/historico.js'
import { esteMes, ultimos7Dias } from '../utils/periodo.js'

/**
 * Filtro do histórico pela data de início do dia. Os campos de data só mudam
 * com a data completa, em `AAAA-MM-DD`, e cada mudança avisa a página com as
 * duas datas. `Limpar filtro` aparece só quando alguma data está preenchida.
 * Os atalhos partem de `hoje`, a data do restaurante devolvida pelo servidor;
 * sem ela, `Últimos 7 dias` e `Este mês` ficam desabilitados, e `Tudo` e os
 * campos continuam disponíveis. `children`, quando informado, entra no fim do
 * cartão, como as ações sobre o período exibido.
 */
export default function FiltroPeriodo({ dataInicial, dataFinal, hoje, onMudar, children }) {
  const id = useId()
  const idDe = `${id}-de`
  const idAte = `${id}-ate`
  const temData = Boolean(dataInicial || dataFinal)

  return (
    <div
      className="cartao historico-topo nao-imprimir"
      role="group"
      aria-label={TEXTOS_HISTORICO.FILTRO}
    >
      <div className="filtros">
        <div className="campo">
          <label htmlFor={idDe}>{TEXTOS_HISTORICO.DE}</label>
          <input
            id={idDe}
            className="texto"
            type="date"
            value={dataInicial}
            onChange={(evento) => onMudar({ dataInicial: evento.target.value, dataFinal })}
          />
        </div>
        <div className="campo">
          <label htmlFor={idAte}>{TEXTOS_HISTORICO.ATE}</label>
          <input
            id={idAte}
            className="texto"
            type="date"
            value={dataFinal}
            onChange={(evento) => onMudar({ dataInicial, dataFinal: evento.target.value })}
          />
        </div>
        {temData && (
          <button
            type="button"
            className="botao botao-link"
            onClick={() => onMudar({ dataInicial: '', dataFinal: '' })}
          >
            {TEXTOS_HISTORICO.LIMPAR_FILTRO}
          </button>
        )}
      </div>
      <div className="atalhos atalhos-periodo" role="group" aria-label={TEXTOS_HISTORICO.ATALHOS}>
        <button
          type="button"
          className="atalho"
          disabled={!hoje}
          onClick={() => onMudar(ultimos7Dias(hoje))}
        >
          {TEXTOS_HISTORICO.ULTIMOS_7_DIAS}
        </button>
        <button
          type="button"
          className="atalho"
          disabled={!hoje}
          onClick={() => onMudar(esteMes(hoje))}
        >
          {TEXTOS_HISTORICO.ESTE_MES}
        </button>
        <button
          type="button"
          className="atalho"
          onClick={() => onMudar({ dataInicial: '', dataFinal: '' })}
        >
          {TEXTOS_HISTORICO.TUDO}
        </button>
      </div>
      {children}
    </div>
  )
}
