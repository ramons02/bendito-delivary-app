import { TEXTOS_ITENS_VENDIDOS as T } from '../constants/itensVendidos.js'
import { formatarMoedaTexto } from '../utils/formato.js'

/**
 * Tabela da relação de itens vendidos, como o servidor a devolve: `itens` na
 * ordem recebida e `total` pronto, com `quantidade` e `valor`. A tela não
 * soma nem reordena nada, só formata o texto decimal recebido. Com a lista
 * vazia, mostra `Ainda não há itens vendidos.` no lugar da tabela. Usada na
 * aba Pedidos e no detalhe do dia encerrado.
 */
export default function TabelaItensVendidos({ itens, total }) {
  const linhas = itens ?? []
  if (linhas.length === 0) return <p className="vazio-bloco">{T.VAZIA}</p>
  return (
    <div className="tabela-rolagem">
      <table className="tabela tabela-itens">
        <thead>
          <tr>
            <th scope="col">{T.ITEM}</th>
            <th scope="col" className="num">
              {T.QUANTIDADE}
            </th>
            <th scope="col" className="num">
              {T.VALOR}
            </th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((item) => (
            <tr key={item.nome}>
              <td>{item.nome}</td>
              <td className="num">{item.quantidade}</td>
              <td className="num">{formatarMoedaTexto(item.valor)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{T.TOTAL_DE_ITENS}</th>
            <th className="num">{total?.quantidade ?? 0}</th>
            <th className="num">{formatarMoedaTexto(total?.valor ?? '0.00')}</th>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
