import { formatarData, formatarDataHora } from '../utils/formato.js'

/**
 * Topo do dia: selo, quantidade de lançamentos e fechamento do caixa. Os totais
 * vêm do painel de resumo, recebido como filho, e o aviso de dia anterior não
 * bloqueia o registro.
 */
export default function ResumoDia({ dia, onFechar, mensagem, children }) {
  const iniciadoAntes = Boolean(dia.iniciadoEmDataAnterior)
  const vazio = Number(dia.totalLancamentos ?? 0) === 0
  const encerrado = dia.estado === 'ENCERRADO'
  const quantidade = Number(dia.totalLancamentos ?? 0)

  return (
    <section className="painel" aria-label="Resumo do dia">
      <div className="painel-topo cartao">
        <div>
          <div className="selo-aberto">{iniciadoAntes ? 'Dia em andamento' : 'Vendas de hoje'}</div>
          <p className="texto-suave">
            {quantidade === 1 ? '1 lançamento no dia' : `${quantidade} lançamentos no dia`}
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

      {children}

      {encerrado && (
        <div className="aviso-atencao" role="alert">
          Este dia está encerrado e não aceita lançamentos.
          {dia.encerradoEm ? ` Encerrado em ${formatarDataHora(dia.encerradoEm)}.` : ''}
        </div>
      )}
    </section>
  )
}
