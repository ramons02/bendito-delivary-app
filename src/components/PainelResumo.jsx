import { NOME_FORMA_DIGITAL, TEXTOS_PAINEL } from '../constants/painel.js'
import { decimalPositivo, formatarInicio, formatarMoedaTexto } from '../utils/formato.js'

/**
 * Painel de totais do dia exibido. Os valores vêm prontos do servidor e a tela
 * só os formata. Enquanto o primeiro resumo não chega, mostra o carregamento e
 * nenhum zero. Na falha, avisa e mantém os últimos valores, sem trocá-los por
 * zeros. Os destaques de valor negativo usam os indicadores do servidor, em
 * texto e em cor, e não bloqueiam lançamento.
 */
export default function PainelResumo({ resumo, falhou = false, tentando = false, onTentarDeNovo }) {
  const aviso = falhou && (
    <div className="painel-falha">
      <p className="aviso-erro" role="alert">
        {TEXTOS_PAINEL.FALHA_ATUALIZACAO}
      </p>
      <button
        type="button"
        className="botao botao-contorno"
        onClick={onTentarDeNovo}
        disabled={tentando}
      >
        {TEXTOS_PAINEL.TENTAR_DE_NOVO}
      </button>
    </div>
  )

  if (!resumo) {
    return (
      <section className="painel-resumo" aria-label="Totais do dia">
        {aviso || (
          <p className="texto-suave" role="status">
            {TEXTOS_PAINEL.CARREGANDO}
          </p>
        )}
      </section>
    )
  }

  const gavetaNegativa = resumo.dinheiroEmGavetaNegativo === true
  const resultadoNegativo = resumo.resultadoNegativo === true
  const formas = (resumo.porFormaPagamento ?? []).filter((item) => decimalPositivo(item.total))

  return (
    <section className="painel-resumo" aria-label="Totais do dia">
      {resumo.estado === 'EM_ANDAMENTO' && (
        <p className="texto-suave painel-inicio">
          {TEXTOS_PAINEL.INICIO} {formatarInicio(resumo.dataInicio, resumo.horaInicio)}
        </p>
      )}

      {aviso}

      <div className="grade-kpi">
        <div className={`kpi kpi-destaque ${gavetaNegativa ? 'kpi-negativo' : ''}`}>
          <span className="kpi-rotulo">Dinheiro em gaveta</span>
          <strong className="kpi-valor">{formatarMoedaTexto(resumo.dinheiroEmGaveta)}</strong>
          {gavetaNegativa && <span className="kpi-aviso">{TEXTOS_PAINEL.GAVETA_NEGATIVA}</span>}
          <span className="kpi-nota">
            Vendas em dinheiro {formatarMoedaTexto(resumo.vendasEmDinheiro)} menos saídas da gaveta,
            com sangrias, {formatarMoedaTexto(resumo.saidasDaGaveta)}
          </span>
        </div>

        <div className="kpi">
          <span className="kpi-rotulo">Recebimentos digitais</span>
          <strong className="kpi-valor">{formatarMoedaTexto(resumo.recebimentosDigitais)}</strong>
          <ul className="kpi-lista" aria-label="Recebimentos por forma de pagamento">
            {formas.map((item) => (
              <li key={item.formaPagamento}>
                <span>{NOME_FORMA_DIGITAL[item.formaPagamento] ?? item.formaPagamento}</span>
                <span>{formatarMoedaTexto(item.total)}</span>
              </li>
            ))}
            {formas.length === 0 && <li className="vazio">{TEXTOS_PAINEL.NADA_RECEBIDO}</li>}
          </ul>
        </div>

        <div className="kpi">
          <span className="kpi-rotulo">Total de entradas</span>
          <strong className="kpi-valor positivo">{formatarMoedaTexto(resumo.totalEntradas)}</strong>
        </div>

        <div className="kpi">
          <span className="kpi-rotulo">Despesas</span>
          <strong className="kpi-valor negativo">{formatarMoedaTexto(resumo.despesas)}</strong>
          <span className="kpi-nota">{TEXTOS_PAINEL.NOTA_DESPESAS}</span>
        </div>

        <div className="kpi">
          <span className="kpi-rotulo">Sangrias</span>
          <strong className="kpi-valor">{formatarMoedaTexto(resumo.sangrias)}</strong>
          <span className="kpi-nota">{TEXTOS_PAINEL.NOTA_SANGRIAS}</span>
        </div>

        <div className={`kpi ${resultadoNegativo ? 'kpi-alerta' : ''}`}>
          <span className="kpi-rotulo">Resultado do dia</span>
          <strong className={`kpi-valor ${resultadoNegativo ? 'negativo' : 'positivo'}`}>
            {formatarMoedaTexto(resumo.resultado)}
          </strong>
          {resultadoNegativo && (
            <span className="kpi-aviso">{TEXTOS_PAINEL.RESULTADO_NEGATIVO}</span>
          )}
          <span className="kpi-nota">{TEXTOS_PAINEL.NOTA_RESULTADO}</span>
        </div>
      </div>
    </section>
  )
}
