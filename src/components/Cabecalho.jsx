export default function Cabecalho({ aba, onAba }) {
  return (
    <header className="cabecalho">
      <div className="cabecalho-marca">
        <img className="cabecalho-logo" src="/logo.jpeg" alt="Bendito Fogão Marmitaria Delivery" />
        <div>
          <div className="marca-nome">Bendito Fogão</div>
          <div className="marca-sub">Controle de caixa</div>
        </div>
      </div>
      <nav className="abas" aria-label="Seções">
        <button
          type="button"
          className={`aba ${aba === 'caixa' ? 'ativa' : ''}`}
          aria-current={aba === 'caixa' ? 'page' : undefined}
          onClick={() => onAba('caixa')}
        >
          Vendas do dia
        </button>
        <button
          type="button"
          className={`aba ${aba === 'historico' ? 'ativa' : ''}`}
          aria-current={aba === 'historico' ? 'page' : undefined}
          onClick={() => onAba('historico')}
        >
          Histórico
        </button>
      </nav>
    </header>
  )
}
