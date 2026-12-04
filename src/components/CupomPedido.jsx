import { TEXTOS_CUPOM, textoNumeroPedido } from '../constants/pedido.js'
import { dataHoraCupom, linhasDoCupom, mostraTroco, nomeCanal, nomeForma } from '../utils/cupom.js'
import { formatarMoedaTexto } from '../utils/formato.js'

/**
 * Cupom do pedido, só desenhado: os textos vêm de `utils/cupom.js` e o nome e
 * o preço de cada item são os gravados no pedido. Não mostra o telefone. A
 * faixa `Pedido cancelado` aparece só no pedido cancelado, e `Recebido` e
 * `Troco` só no pagamento em dinheiro.
 */
export default function CupomPedido({ pedido }) {
  const emDinheiro = mostraTroco(pedido)
  return (
    <article className="cupom">
      <header className="cupom-topo">
        <strong className="cupom-marca">{TEXTOS_CUPOM.MARCA}</strong>
        <span>{TEXTOS_CUPOM.SUBTITULO}</span>
      </header>
      <div className="cupom-linha-forte">
        <span>{textoNumeroPedido(pedido.numero)}</span>
        <span>{dataHoraCupom(pedido.registradoEm)}</span>
      </div>
      {pedido.cancelado && <p className="cupom-cancelado">{TEXTOS_CUPOM.CANCELADO}</p>}
      <p className="cupom-cliente">
        {TEXTOS_CUPOM.CLIENTE} <strong>{pedido.cliente}</strong>
      </p>
      <ul className="cupom-itens">
        {linhasDoCupom(pedido).map((linha) => (
          <li key={linha.chave}>
            <span className="cupom-item-nome">{linha.descricao}</span>
            <span className="cupom-item-subtotal">{linha.subtotal}</span>
            <span className="cupom-item-unit">{linha.unitario}</span>
          </li>
        ))}
      </ul>
      <div className="cupom-total">
        <span>{TEXTOS_CUPOM.TOTAL}</span>
        <strong>{formatarMoedaTexto(pedido.total)}</strong>
      </div>
      <dl className="cupom-dados">
        <div>
          <dt>{TEXTOS_CUPOM.CANAL}</dt>
          <dd>{nomeCanal(pedido.canal)}</dd>
        </div>
        <div>
          <dt>{TEXTOS_CUPOM.PAGAMENTO}</dt>
          <dd>{nomeForma(pedido.formaPagamento)}</dd>
        </div>
        {emDinheiro && (
          <>
            <div>
              <dt>{TEXTOS_CUPOM.RECEBIDO}</dt>
              <dd>{formatarMoedaTexto(pedido.valorRecebido)}</dd>
            </div>
            <div>
              <dt>{TEXTOS_CUPOM.TROCO}</dt>
              <dd>{formatarMoedaTexto(pedido.troco)}</dd>
            </div>
          </>
        )}
      </dl>
      {pedido.observacao && (
        <p className="cupom-obs">
          {TEXTOS_CUPOM.OBSERVACAO} <strong>{pedido.observacao}</strong>
        </p>
      )}
      <footer className="cupom-rodape">{TEXTOS_CUPOM.LEMA}</footer>
    </article>
  )
}
