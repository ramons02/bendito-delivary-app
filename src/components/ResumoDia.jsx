import { formatarData, formatarDataHora, formatarHora, formatarMoeda } from '../utils/formato.js'

/**
 * Topo do dia e painel de totais. A data e a hora exibidas são as que o servidor
 * gravou no início do dia, e o aviso de dia anterior não bloqueia o registro.
 */
export default function ResumoDia({ dia, onFechar, mensagem }) {
  const iniciadoAntes = Boolean(dia.iniciadoEmDataAnterior)
  const vazio = Number(dia.totalLancamentos ?? 0) === 0
  const encerrado = dia.estado === 'ENCERRADO'
  const resultado = Number(dia.resultado ?? 0)

  return (
    <section className="painel" aria-label="Resumo do dia">
      <div className="painel-topo cartao">
        <div>
          <div className="selo-aberto">{iniciadoAntes ? 'Dia em andamento' : 'Vendas de hoje'}</div>
          <p className="texto-suave">
            Dia em andamento desde {formatarData(dia.dataInicio)} às {formatarHora(dia.horaInicio)}
          </p>
        </div>
        <div className="painel-acao">
          <button
            type="button"
            className="botao botao-perigo"
            onClick={onFechar}
            disabled={vazio || encerrado}
          >
            Fechar o caixa do dia
          </button>
          {vazio && <span className="painel-dica">Não há lançamentos para fechar.</span>}
        </div>
      </div>

      {iniciadoAntes && (
        <div className="aviso-atencao" role="alert">
          Este dia começou em {formatarData(dia.dataInicio)} e ainda não foi fechado. Feche o caixa do dia
          para começar um novo.
        </div>
      )}

      {mensagem && (
        <p className="aviso-ok" role="status">
          {mensagem}
        </p>
      )}

      <div className="grade-kpi">
        <div className="kpi kpi-destaque">
          <span className="kpi-rotulo">Total de entradas</span>
          <strong className="kpi-valor">{formatarMoeda(dia.totalEntradas)}</strong>
          <span className="kpi-nota">
            {Number(dia.totalLancamentos ?? 0) === 1
              ? '1 lançamento no dia'
              : `${Number(dia.totalLancamentos ?? 0)} lançamentos no dia`}
          </span>
        </div>
        <div className="kpi">
          <span className="kpi-rotulo">Despesas</span>
          <strong className="kpi-valor negativo">{formatarMoeda(dia.totalDespesas)}</strong>
          <span className="kpi-nota">Motoboy, insumos e outros gastos</span>
        </div>
        <div className="kpi">
          <span className="kpi-rotulo">Sangrias</span>
          <strong className="kpi-valor">{formatarMoeda(dia.totalSangrias)}</strong>
          <span className="kpi-nota">Retirada de dinheiro, não entra no resultado</span>
        </div>
        <div className={`kpi ${resultado < 0 ? 'kpi-alerta' : ''}`}>
          <span className="kpi-rotulo">Resultado do dia</span>
          <strong className={`kpi-valor ${resultado < 0 ? 'negativo' : 'positivo'}`}>
            {formatarMoeda(dia.resultado)}
          </strong>
          {resultado < 0 && (
            <span className="kpi-aviso">Atenção: o resultado do dia está negativo.</span>
          )}
          <span className="kpi-nota">Entradas menos despesas</span>
        </div>
      </div>

      {encerrado && (
        <div className="aviso-atencao" role="alert">
          Este dia está encerrado e não aceita lançamentos.
          {dia.encerradoEm ? ` Encerrado em ${formatarDataHora(dia.encerradoEm)}.` : ''}
        </div>
      )}
    </section>
  )
}
