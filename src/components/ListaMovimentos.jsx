import {
  TEXTOS_MOVIMENTACOES as T,
  horaDoRegistro,
  nomeCanal,
  nomeCategoria,
  nomeFormaPagamento,
  nomeOrigemRecurso,
  textoEstornadaEm,
  textoRecebidoETroco,
} from '../constants/movimentacoes.js'
import { FORMA_DINHEIRO } from '../constants/venda.js'
import { decimalPositivo, formatarMoedaTexto } from '../utils/formato.js'

function Linha({ item }) {
  const venda = item.tipo === 'VENDA'
  const estornada = Boolean(item.estornado)
  const detalhe = venda
    ? `${nomeCanal(item.canal)} · ${nomeFormaPagamento(item.formaPagamento)}`
    : `${nomeCategoria(item.categoria)} · ${nomeOrigemRecurso(item.origemRecurso)}`
  const comTroco =
    venda && item.formaPagamento === FORMA_DINHEIRO && decimalPositivo(item.troco)

  return (
    <li
      className={`mov ${venda ? 'venda' : 'saida'} ${estornada ? 'estornada' : ''}`}
      data-id={item.id}
    >
      <div className="mov-hora">{horaDoRegistro(item.registradoEm)}</div>
      <div className="mov-corpo">
        <div className="mov-titulo">
          <span className={`etiqueta ${venda ? 'venda' : 'saida'}`}>{venda ? T.VENDA : T.SAIDA}</span>
          {estornada && <span className="etiqueta estorno">{T.ESTORNADA}</span>}
        </div>
        <div className="mov-detalhe">{detalhe}</div>
        {item.descricao && <div className="mov-desc">{item.descricao}</div>}
        {estornada && item.estornadoEm && (
          <div className="mov-desc">{textoEstornadaEm(item.estornadoEm)}</div>
        )}
        {comTroco && (
          <div className="mov-desc">{textoRecebidoETroco(item.valorRecebido, item.troco)}</div>
        )}
      </div>
      <div className="mov-lado">
        <div className="mov-valor">
          {venda ? '' : `${T.SAIU} `}
          {formatarMoedaTexto(item.valor)}
        </div>
      </div>
    </li>
  )
}

/**
 * Movimentações do dia exibido, da mais recente para a mais antiga, na ordem
 * recebida do servidor. `lista` é nula enquanto a primeira listagem do dia não
 * chegou. `falhou` indica que o último pedido não deu certo: as últimas linhas
 * continuam visíveis e a mensagem de dia sem lançamentos nunca aparece no lugar
 * delas.
 */
export default function ListaMovimentos({ lista, falhou, tentando, onTentarDeNovo }) {
  const itens = lista?.itens ?? []

  return (
    <section className="cartao movimentacoes" aria-labelledby="titulo-movimentacoes">
      <h2 className="titulo-secao" id="titulo-movimentacoes">
        {T.TITULO}
      </h2>

      {falhou && (
        <div className="painel-falha">
          <p className="aviso-erro" role="alert">
            {T.FALHA_LISTAGEM}
          </p>
          <button
            type="button"
            className="botao botao-contorno botao-mini"
            onClick={onTentarDeNovo}
            disabled={tentando}
          >
            {T.TENTAR_DE_NOVO}
          </button>
        </div>
      )}

      {!lista && !falhou && (
        <p className="texto-suave" role="status">
          {T.CARREGANDO}
        </p>
      )}

      {lista && itens.length === 0 && !falhou && <p className="vazio-bloco">{T.VAZIA}</p>}

      {itens.length > 0 && (
        <ul className="movs">
          {itens.map((item) => (
            <Linha key={item.id} item={item} />
          ))}
        </ul>
      )}
    </section>
  )
}
