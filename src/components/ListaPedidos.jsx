import { useEffect, useRef, useState } from 'react'
import {
  BOTOES_LINHA,
  DIA_EM_ANDAMENTO,
  ORIGEM_WHATSAPP,
  TEXTOS_LISTA_PEDIDOS as T,
} from '../constants/listaPedidos.js'
import { formatarMoedaTexto } from '../utils/formato.js'
import { botoesDaLinha, textoLinhaPedido } from '../utils/listaPedidos.js'

/**
 * Seção `Pedidos de hoje` da aba Pedidos, com os pedidos do dia exibido na
 * ordem recebida do servidor. `lista` é nula enquanto a primeira lista do dia
 * não chegou. `falhou` indica que o último pedido de lista não deu certo: as
 * últimas linhas continuam e a mensagem de lista vazia nunca aparece no lugar
 * delas; `pedindo` deixa `Tentar de novo` indisponível durante o novo pedido.
 *
 * `Reimprimir` chama `onReimprimir` com o pedido e o botão tocado, para o foco
 * voltar a ele quando a janela do pedido fechar. `WhatsApp`, só no pedido não
 * cancelado, chama a mesma ação com a origem `whatsapp` como terceiro
 * argumento, para a janela abrir na seção das mensagens. `Cancelar pedido` abre na
 * própria linha `Confirmar cancelamento` e `Voltar`, uma linha por vez, com o
 * foco em `Voltar`; `Voltar` fecha sem enviar e devolve o foco. `onCancelar`
 * recebe o pedido e devolve `{ pedido }` no sucesso, `{ fechar }` quando a
 * confirmação deve fechar sem sucesso, ou nada para mantê-la aberta. Depois
 * de cada cancelamento confirmado o foco vai para `Reimprimir` da mesma linha
 * e `aoCancelarPedido` é chamada com o pedido cancelado. `aviso` é o aviso do
 * último cancelamento, e `onLimparAviso` é chamada ao tocar em
 * `Cancelar pedido` de qualquer linha.
 */
export default function ListaPedidos({
  lista,
  falhou,
  pedindo,
  onTentarDeNovo,
  onReimprimir,
  onCancelar,
  aoCancelarPedido,
  aviso,
  onLimparAviso,
}) {
  const itens = lista?.itens ?? []
  const estadoDia = lista?.estado
  const podeCancelar = estadoDia === DIA_EM_ANDAMENTO

  const [pendente, setPendente] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const enviandoAgora = useRef(false)
  const botoesCancelar = useRef(new Map())
  const botoesReimprimir = useRef(new Map())
  const botaoVoltar = useRef(null)
  // Foco a aplicar depois da próxima renderização: em Voltar ao abrir, em
  // Cancelar pedido ao desistir e em Reimprimir depois do cancelamento.
  const foco = useRef(null)

  useEffect(() => {
    const destino = foco.current
    if (!destino) return
    foco.current = null
    if (destino.tipo === 'voltar') botaoVoltar.current?.focus()
    if (destino.tipo === 'cancelar') botoesCancelar.current.get(destino.id)?.focus()
    if (destino.tipo === 'reimprimir') botoesReimprimir.current.get(destino.id)?.focus()
  })

  // Dia encerrado ou outro dia na tela: a confirmação aberta é fechada.
  useEffect(() => {
    if (!podeCancelar && !enviandoAgora.current) setPendente(null)
  }, [podeCancelar, lista?.diaId])

  const abrir = (id) => {
    if (enviandoAgora.current) return
    onLimparAviso?.()
    foco.current = { tipo: 'voltar' }
    setPendente(id)
  }

  const voltar = (id) => {
    if (enviandoAgora.current) return
    foco.current = { tipo: 'cancelar', id }
    setPendente(null)
  }

  const confirmar = async (pedido) => {
    if (enviandoAgora.current) return
    enviandoAgora.current = true
    setEnviando(true)
    let resultado
    try {
      resultado = await onCancelar(pedido)
    } finally {
      enviandoAgora.current = false
      setEnviando(false)
    }
    if (resultado?.pedido) {
      foco.current = { tipo: 'reimprimir', id: pedido.id }
      setPendente(null)
      aoCancelarPedido?.(resultado.pedido)
    } else if (resultado?.fechar) {
      setPendente(null)
    }
  }

  const guardar = (mapa, id) => (no) => {
    if (no) mapa.current.set(id, no)
    else mapa.current.delete(id)
  }

  const acoesDa = (pedido) => {
    const botoes = botoesDaLinha(pedido, estadoDia)
    const confirmando = pendente === pedido.id && botoes.includes(BOTOES_LINHA.CANCELAR)
    return (
      <div className="pedido-acoes">
        <button
          type="button"
          ref={guardar(botoesReimprimir, pedido.id)}
          className="botao botao-mini botao-contorno"
          onClick={(evento) => onReimprimir?.(pedido, evento.currentTarget)}
        >
          {T.REIMPRIMIR}
        </button>
        {botoes.includes(BOTOES_LINHA.WHATSAPP) && (
          <button
            type="button"
            className="botao botao-mini botao-contorno"
            onClick={(evento) => onReimprimir?.(pedido, evento.currentTarget, ORIGEM_WHATSAPP)}
          >
            {T.WHATSAPP}
          </button>
        )}
        {botoes.includes(BOTOES_LINHA.CANCELAR) &&
          (confirmando ? (
            <>
              <button
                type="button"
                className="botao botao-mini botao-perigo"
                onClick={() => confirmar(pedido)}
                disabled={enviando}
              >
                {T.CONFIRMAR_CANCELAMENTO}
              </button>
              <button
                type="button"
                ref={botaoVoltar}
                className="botao botao-mini botao-link"
                onClick={() => voltar(pedido.id)}
                disabled={enviando}
              >
                {T.VOLTAR}
              </button>
            </>
          ) : (
            <button
              type="button"
              ref={guardar(botoesCancelar, pedido.id)}
              className="botao botao-mini botao-contorno"
              onClick={() => abrir(pedido.id)}
              disabled={enviando}
            >
              {T.CANCELAR_PEDIDO}
            </button>
          ))}
      </div>
    )
  }

  return (
    <section className="cartao lista-pedidos-dia" aria-labelledby="titulo-pedidos-de-hoje">
      <h2 className="titulo-secao" id="titulo-pedidos-de-hoje">
        {T.TITULO}
      </h2>

      {aviso && (
        <p className="aviso-erro" role="alert">
          {aviso}
        </p>
      )}

      {falhou && (
        <div className="painel-falha">
          <p className="aviso-erro" role="alert">
            {T.FALHA_LISTA}
          </p>
          <button
            type="button"
            className="botao botao-contorno botao-mini"
            onClick={onTentarDeNovo}
            disabled={pedindo}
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
        <ul className="lista-pedidos" aria-label={T.TITULO}>
          {itens.map((pedido) => (
            <li
              key={pedido.id}
              className={`pedido-linha ${pedido.cancelado ? 'cancelado' : ''}`}
              data-id={pedido.id}
            >
              <div className="pedido-num">
                {T.PEDIDO} {pedido.numero}
              </div>
              <div className="pedido-corpo">
                <strong className="pedido-cliente">{pedido.cliente}</strong>
                <span className="texto-suave pedido-meta">{textoLinhaPedido(pedido)}</span>
              </div>
              <div className="pedido-valor">
                <span className="pedido-total">{formatarMoedaTexto(pedido.total)}</span>
                {pedido.cancelado && <span className="etiqueta estorno">{T.CANCELADO}</span>}
              </div>
              {acoesDa(pedido)}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
