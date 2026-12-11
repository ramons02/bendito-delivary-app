import { TEXTOS_CUPOM, textoNumeroPedido } from '../constants/pedido.js'
import { useMarca } from '../contexts/MarcaContexto.jsx'
import { dataHoraCupom, linhasDoCupom, mostraTroco, nomeCanal, nomeForma } from '../utils/cupom.js'
import { formatarMoedaTexto } from '../utils/formato.js'
import { contatosWhatsApp } from '../utils/marca.js'

/**
 * Cupom do pedido, só desenhado: os textos vêm de `utils/cupom.js` e o nome e
 * o preço de cada item são os gravados no pedido. Não mostra o telefone. A
 * faixa `Pedido cancelado` aparece só no pedido cancelado, e `Recebido` e
 * `Troco` só no pagamento em dinheiro. O nome, as linhas dos WhatsApp, logo
 * acima do lema, e o lema vêm da marca em uso; o Instagram não entra.
 */
export default function CupomPedido({ pedido }) {
  const { marca } = useMarca()
  const whatsapps = contatosWhatsApp(marca)
  const emDinheiro = mostraTroco(pedido)
  return (
    <article className="cupom">
      <header className="cupom-topo">
        <strong className="cupom-marca">{marca.nome}</strong>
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
      {whatsapps.length > 0 && (
        <ul className="cupom-contatos">
          {whatsapps.map((linha) => (
            <li key={linha}>{linha}</li>
          ))}
        </ul>
      )}
      <footer className="cupom-rodape">{marca.lema}</footer>
    </article>
  )
}
