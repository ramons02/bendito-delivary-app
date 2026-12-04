import { TEXTOS_PEDIDO } from '../constants/pedido.js'
import { formatarMoedaTexto } from '../utils/formato.js'
import { filtrarItens } from '../utils/pedido.js'

/**
 * Itens ativos do cardápio para montar o pedido, cada um como um botão grande
 * com o nome e o preço, e a busca por parte do nome. A busca só filtra a lista
 * de escolha: o pedido montado não muda. O carregamento e a falha da leitura
 * aparecem aqui, com `Tentar de novo` indisponível enquanto pede.
 */
export default function CardapioPedido({
  situacao = 'pronto',
  pedindo = false,
  itens = [],
  busca = '',
  onBusca,
  onEscolher,
  onTentarDeNovo,
}) {
  const filtrados = filtrarItens(itens, busca)

  return (
    <section className="cartao" aria-labelledby="pedido-cardapio-titulo">
      <h2 className="titulo-secao" id="pedido-cardapio-titulo">
        {TEXTOS_PEDIDO.ITENS_DO_CARDAPIO}
      </h2>
      <div className="campo">
        <label htmlFor="busca-item">{TEXTOS_PEDIDO.BUSCAR_ITEM}</label>
        <input
          id="busca-item"
          className="texto"
          type="search"
          autoComplete="off"
          placeholder={TEXTOS_PEDIDO.EXEMPLO_BUSCA}
          value={busca}
          onChange={(evento) => onBusca?.(evento.target.value)}
        />
      </div>

      {situacao === 'carregando' && (
        <p className="texto-suave pedido-carga" role="status">
          {TEXTOS_PEDIDO.CARREGANDO}
        </p>
      )}
      {situacao === 'falha' && (
        <div className="cardapio-falha pedido-carga">
          <p className="aviso-erro" role="alert">
            {TEXTOS_PEDIDO.FALHA_CARREGAR}
          </p>
          <button
            type="button"
            className="botao botao-contorno botao-mini"
            onClick={onTentarDeNovo}
            disabled={pedindo}
          >
            {TEXTOS_PEDIDO.TENTAR_DE_NOVO}
          </button>
        </div>
      )}
      {situacao === 'pronto' && itens.length === 0 && (
        <p className="vazio-bloco pedido-carga">{TEXTOS_PEDIDO.SEM_ITENS_ATIVOS}</p>
      )}
      {situacao === 'pronto' && itens.length > 0 && filtrados.length === 0 && (
        <p className="vazio-bloco pedido-carga">{TEXTOS_PEDIDO.BUSCA_SEM_RESULTADO}</p>
      )}
      {situacao === 'pronto' && filtrados.length > 0 && (
        <ul className="grade-itens" aria-labelledby="pedido-cardapio-titulo">
          {filtrados.map((item) => (
            <li key={item.id}>
              <button type="button" className="botao-item" onClick={() => onEscolher?.(item)}>
                <span className="botao-item-nome">{item.nome}</span>
                <span className="botao-item-preco">{formatarMoedaTexto(item.preco)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
