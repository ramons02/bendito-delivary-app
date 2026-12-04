import { TEXTOS_COMANDA, TEXTOS_CUPOM, textoNumeroPedido } from '../constants/pedido.js'
import { montarComanda } from '../utils/comanda.js'

/**
 * Comanda da cozinha, só desenhada a partir de `montarComanda`: `Cozinha`, o
 * número do pedido em destaque, `Pedido cancelado` só no cancelado, a data e
 * a hora com o canal, o cliente, cada item com a quantidade em destaque e o
 * nome, e o quadro `Observação` só quando o pedido tem. Sem valores, forma de
 * pagamento, telefone, marca nem lema. Textos longos quebram dentro dela.
 */
export default function ComandaPedido({ pedido }) {
  const comanda = montarComanda(pedido)
  return (
    <article className="comanda">
      <header className="comanda-topo">
        <span>{TEXTOS_COMANDA.COZINHA}</span>
        <strong className="comanda-numero">{textoNumeroPedido(comanda.numero)}</strong>
      </header>
      {comanda.cancelado && <p className="cupom-cancelado">{TEXTOS_CUPOM.CANCELADO}</p>}
      <div className="comanda-meta">
        <span>{comanda.dataHora}</span>
        <span>{comanda.canal}</span>
      </div>
      <p className="comanda-cliente">
        {TEXTOS_COMANDA.CLIENTE} <strong>{comanda.cliente}</strong>
      </p>
      <ul className="comanda-itens">
        {comanda.itens.map((item, indice) => (
          <li key={`${indice}-${item.nome}`}>
            <span className="comanda-qtd">{item.quantidade}</span>
            <span className="comanda-nome">{item.nome}</span>
          </li>
        ))}
      </ul>
      {comanda.observacao !== null && (
        <div className="comanda-obs">
          <span>{TEXTOS_COMANDA.OBSERVACAO}</span>
          <strong>{comanda.observacao}</strong>
        </div>
      )}
    </article>
  )
}
