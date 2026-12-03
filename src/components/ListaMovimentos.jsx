import { useEffect, useRef, useState } from 'react'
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

function Linha({ item, refLinha, acao }) {
  const venda = item.tipo === 'VENDA'
  const estornada = Boolean(item.estornado)
  const detalhe = venda
    ? `${nomeCanal(item.canal)} · ${nomeFormaPagamento(item.formaPagamento)}`
    : `${nomeCategoria(item.categoria)} · ${nomeOrigemRecurso(item.origemRecurso)}`
  const comTroco = venda && item.formaPagamento === FORMA_DINHEIRO && decimalPositivo(item.troco)

  return (
    <li
      ref={refLinha}
      tabIndex={-1}
      className={`mov ${venda ? 'venda' : 'saida'} ${estornada ? 'estornada' : ''}`}
      data-id={item.id}
    >
      <div className="mov-hora">{horaDoRegistro(item.registradoEm)}</div>
      <div className="mov-corpo">
        <div className="mov-titulo">
          <span className={`etiqueta ${venda ? 'venda' : 'saida'}`}>
            {venda ? T.VENDA : T.SAIDA}
          </span>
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
        {acao}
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
 *
 * Com `onEstornar`, as linhas não estornadas do dia em andamento oferecem o
 * estorno, com confirmação na própria linha e uma linha por vez. `onEstornar`
 * recebe o lançamento e devolve `{ sucesso }` ou `{ fechar }`, para a lista
 * saber se fecha a confirmação; `avisoEstorno` é o aviso do último estorno.
 * Cada mudança de `sinalFecharConfirmacao` fecha a confirmação aberta, sem
 * estornar, como quando a janela de fechamento do caixa é aberta.
 */
export default function ListaMovimentos({
  lista,
  falhou,
  tentando,
  onTentarDeNovo,
  onEstornar,
  avisoEstorno,
  sinalFecharConfirmacao = 0,
}) {
  const itens = lista?.itens ?? []
  const podeEstornar = Boolean(onEstornar) && lista?.estado === 'EM_ANDAMENTO'

  const [pendente, setPendente] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const enviandoAgora = useRef(false)
  const botoesEstornar = useRef(new Map())
  const linhas = useRef(new Map())
  const botaoCancelar = useRef(null)
  // Foco a aplicar depois da próxima renderização: no Cancelar ao abrir, no
  // Estornar ao cancelar e na linha depois do estorno.
  const foco = useRef(null)

  useEffect(() => {
    const destino = foco.current
    if (!destino) return
    foco.current = null
    if (destino.tipo === 'cancelar') botaoCancelar.current?.focus()
    if (destino.tipo === 'estornar') botoesEstornar.current.get(destino.id)?.focus()
    if (destino.tipo === 'linha') linhas.current.get(destino.id)?.focus()
  })

  useEffect(() => {
    if (sinalFecharConfirmacao === 0 || enviandoAgora.current) return
    setPendente(null)
  }, [sinalFecharConfirmacao])

  const abrir = (id) => {
    if (enviandoAgora.current) return
    foco.current = { tipo: 'cancelar' }
    setPendente(id)
  }

  const cancelar = (id) => {
    if (enviandoAgora.current) return
    foco.current = { tipo: 'estornar', id }
    setPendente(null)
  }

  const confirmar = async (item) => {
    if (enviandoAgora.current) return
    enviandoAgora.current = true
    setEnviando(true)
    let resultado
    try {
      resultado = await onEstornar(item)
    } finally {
      enviandoAgora.current = false
      setEnviando(false)
    }
    if (resultado?.sucesso) {
      foco.current = { tipo: 'linha', id: item.id }
      setPendente(null)
    } else if (resultado?.fechar) {
      setPendente(null)
    }
  }

  const acaoDa = (item) => {
    if (!podeEstornar || item.estornado) return null
    if (pendente === item.id) {
      return (
        <div className="confirma">
          <button
            type="button"
            className="botao botao-mini botao-perigo"
            onClick={() => confirmar(item)}
            disabled={enviando}
          >
            {T.CONFIRMAR_ESTORNO}
          </button>
          <button
            type="button"
            ref={botaoCancelar}
            className="botao botao-mini botao-link"
            onClick={() => cancelar(item.id)}
            disabled={enviando}
          >
            {T.CANCELAR}
          </button>
        </div>
      )
    }
    return (
      <button
        type="button"
        ref={(no) => {
          if (no) botoesEstornar.current.set(item.id, no)
          else botoesEstornar.current.delete(item.id)
        }}
        className="botao botao-mini botao-contorno"
        onClick={() => abrir(item.id)}
        disabled={enviando}
      >
        {T.ESTORNAR}
      </button>
    )
  }

  return (
    <section className="cartao movimentacoes" aria-labelledby="titulo-movimentacoes">
      <h2 className="titulo-secao" id="titulo-movimentacoes">
        {T.TITULO}
      </h2>

      {avisoEstorno && (
        <p className="aviso-erro" role="alert">
          {avisoEstorno}
        </p>
      )}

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
            <Linha
              key={item.id}
              item={item}
              acao={acaoDa(item)}
              refLinha={(no) => {
                if (no) linhas.current.set(item.id, no)
                else linhas.current.delete(item.id)
              }}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
