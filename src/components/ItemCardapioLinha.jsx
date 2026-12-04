import { TEXTOS_CARDAPIO } from '../constants/cardapio.js'
import { formatarMoedaTexto } from '../utils/formato.js'

/** Linha da lista do cardápio: nome, preço e, no item inativo, a etiqueta. */
export default function ItemCardapioLinha({ item }) {
  return (
    <li className={`item-cardapio ${item.ativo ? '' : 'inativo'}`}>
      <div className="item-info">
        <strong>{item.nome}</strong>
        <span>{formatarMoedaTexto(item.preco)}</span>
        {!item.ativo && <span className="etiqueta estorno">{TEXTOS_CARDAPIO.INATIVO}</span>}
      </div>
    </li>
  )
}
