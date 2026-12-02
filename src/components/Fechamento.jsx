import { formatarMoeda } from '../utils/formato.js'

export default function Fechamento({ dia, onCancelar, onConfirmar, enviando, erro }) {
  return (
    <div className="modal-fundo">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="fechamento-titulo">
        <h2 className="titulo-secao" id="fechamento-titulo">
          Encerrar o caixa do dia
        </h2>
        <p className="texto-suave">
          O dia será encerrado e um novo dia em andamento será criado. Confira os valores antes de
          continuar.
        </p>

        <dl className="lista-def">
          <div>
            <dt>Total de entradas</dt>
            <dd>{formatarMoeda(dia.totalEntradas)}</dd>
          </div>
          <div>
            <dt>Despesas</dt>
            <dd>{formatarMoeda(dia.totalDespesas)}</dd>
          </div>
          <div>
            <dt>Sangrias</dt>
            <dd>{formatarMoeda(dia.totalSangrias)}</dd>
          </div>
          <div>
            <dt>Resultado do dia</dt>
            <dd>{formatarMoeda(dia.resultado)}</dd>
          </div>
        </dl>

        {erro && (
          <p className="aviso-erro" role="alert">
            {erro}
          </p>
        )}

        <div className="acoes">
          <button
            type="button"
            className="botao botao-contorno"
            onClick={onCancelar}
            disabled={enviando}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="botao botao-perigo"
            onClick={onConfirmar}
            disabled={enviando}
          >
            {enviando ? 'Encerrando...' : 'Encerrar o caixa'}
          </button>
        </div>
      </div>
    </div>
  )
}
