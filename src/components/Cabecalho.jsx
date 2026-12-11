import { TEXTOS_CONFIGURACAO } from '../constants/configuracao.js'
import { TEXTO_SAIR } from '../constants/sessao.js'
import { useMarca } from '../contexts/MarcaContexto.jsx'
import { textoAlternativoLogo, urlLogo } from '../utils/marca.js'

/**
 * Cabeçalho do sistema, com as abas, a `Configuração` e o `Sair`, indisponível enquanto a saída
 * está em andamento. A logo e o nome vêm da marca em uso.
 */
export default function Cabecalho({ aba, onAba, onSair, saindo = false }) {
  const { marca } = useMarca()
  return (
    <header className="cabecalho">
      <div className="cabecalho-marca">
        <img className="cabecalho-logo" src={urlLogo(marca)} alt={textoAlternativoLogo(marca)} />
        <div>
          <div className="marca-nome">{marca.nome}</div>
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
          className={`aba ${aba === 'pedidos' ? 'ativa' : ''}`}
          aria-current={aba === 'pedidos' ? 'page' : undefined}
          onClick={() => onAba('pedidos')}
        >
          Pedidos
        </button>
        <button
          type="button"
          className={`aba ${aba === 'cardapio' ? 'ativa' : ''}`}
          aria-current={aba === 'cardapio' ? 'page' : undefined}
          onClick={() => onAba('cardapio')}
        >
          Cardápio
        </button>
        <button
          type="button"
          className={`aba ${aba === 'historico' ? 'ativa' : ''}`}
          aria-current={aba === 'historico' ? 'page' : undefined}
          onClick={() => onAba('historico')}
        >
          Histórico
        </button>
        <button
          type="button"
          className={`aba ${aba === 'configuracao' ? 'ativa' : ''}`}
          aria-current={aba === 'configuracao' ? 'page' : undefined}
          onClick={() => {
            if (aba !== 'configuracao') onAba('configuracao')
          }}
        >
          {TEXTOS_CONFIGURACAO.TITULO}
        </button>
        <span className="usuario">Administrador</span>
        <button
          type="button"
          className="botao botao-contorno botao-mini"
          onClick={onSair}
          disabled={saindo}
        >
          {TEXTO_SAIR}
        </button>
      </nav>
    </header>
  )
}
