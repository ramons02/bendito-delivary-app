import { TEXTOS_FECHAMENTO } from '../constants/fechamento.js'

/**
 * Botão de fechamento do caixa, junto do painel. Fica indisponível, com o aviso
 * ligado por aria-describedby, enquanto o dia exibido não tem movimentação.
 */
export default function BotaoFecharCaixa({
  temLancamentos = false,
  desabilitado = false,
  onFechar,
  botaoRef,
}) {
  const semLancamentos = !temLancamentos
  return (
    <div className="painel-acao">
      <button
        type="button"
        ref={botaoRef}
        className="botao botao-perigo"
        onClick={onFechar}
        disabled={semLancamentos || desabilitado}
        aria-describedby={semLancamentos ? 'fechar-caixa-dica' : undefined}
      >
        {TEXTOS_FECHAMENTO.BOTAO}
      </button>
      {semLancamentos && (
        <span className="painel-dica" id="fechar-caixa-dica">
          {TEXTOS_FECHAMENTO.SEM_LANCAMENTOS}
        </span>
      )}
    </div>
  )
}
