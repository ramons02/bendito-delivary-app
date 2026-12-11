import { useEffect, useRef, useState } from 'react'
import { STATUS_RECUSA_DETALHE, TEXTOS_DETALHE, VALORES_DETALHE } from '../constants/detalhe.js'
import { MODOS_IMPRESSAO, TEXTOS_EXPORTACAO } from '../constants/exportacao.js'
import { horaDoRegistro, nomeFormaPagamento } from '../constants/movimentacoes.js'
import { obterDetalhe } from '../services/detalheDiaService.js'
import { baixarCsvDetalhe } from '../services/exportacaoService.js'
import { formatarData, formatarHora, formatarMoedaTexto } from '../utils/formato.js'
import { imprimir } from '../utils/impressao.js'
import BotaoExportarCsv from './BotaoExportarCsv.jsx'
import EtiquetaDiferenca from './EtiquetaDiferenca.jsx'
import ListaMovimentos from './ListaMovimentos.jsx'
import TabelaItensVendidos from './TabelaItensVendidos.jsx'

const FOCAVEIS =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Valor da lista, só formatado; o nulo do fechamento é `Não registrado`. */
function textoDoValor(valor) {
  if (valor === null || valor === undefined) return TEXTOS_DETALHE.NAO_REGISTRADO
  return formatarMoedaTexto(valor)
}

/** Linha de apoio do pedido: `hh:mm · 1 item · <forma>`, com a quantidade recebida. */
function textoDoPedido(pedido) {
  const quantidade = Number(pedido.quantidadeItens) || 0
  const itens = `${quantidade} ${quantidade === 1 ? TEXTOS_DETALHE.ITEM : TEXTOS_DETALHE.ITENS}`
  return [
    horaDoRegistro(pedido.registradoEm),
    itens,
    nomeFormaPagamento(pedido.formaPagamento),
  ].join(' · ')
}

/**
 * Janela de detalhe de um dia encerrado, somente leitura, aberta por cima do
 * histórico. Pede o detalhe ao abrir e só aplica a resposta do último pedido
 * do dia aberto: ao fechar, ou ao trocar de dia, a resposta em andamento deixa
 * de valer. Enquanto carrega, não mostra valores nem zeros. Na falha de rede
 * ou do servidor, avisa sem mover o foco e oferece tentar de novo; nas
 * recusas, mostra a mensagem recebida só com a volta ao histórico.
 *
 * As movimentações usam a listagem do dia em modo somente leitura, sem
 * função de estorno: o dia encerrado nunca oferece Estornar.
 *
 * Quando o dia teve pedidos, antes das movimentações vêm `Itens vendidos`,
 * com a tabela da relação e o total pronto do servidor, e `Pedidos do dia`,
 * na ordem recebida, com o cancelado marcado e sem nenhum botão. Sem pedidos,
 * as duas seções não aparecem.
 *
 * O foco vai para o título ao abrir e fica dentro da janela; `Voltar ao
 * histórico` e a tecla Esc chamam `onFechar`, e quem abriu devolve o foco.
 * Os valores chegam prontos do servidor e a tela só os formata.
 *
 * Com o detalhe carregado, `Exportar CSV` baixa o arquivo do dia exibido,
 * montado pelo servidor, e `Imprimir` abre a impressão só do detalhe. Na
 * carga, na falha e nas recusas, os dois não aparecem.
 */
export default function DetalheFechamento({ diaId, onFechar }) {
  const [resposta, setResposta] = useState(null)
  const [tentativa, setTentativa] = useState(0)
  const [tentando, setTentando] = useState(false)
  const ultimoPedido = useRef(0)
  const janela = useRef(null)
  const titulo = useRef(null)
  const fechar = useRef(onFechar)

  useEffect(() => {
    fechar.current = onFechar
  })

  useEffect(() => {
    titulo.current?.focus()
  }, [])

  useEffect(() => {
    const numero = ultimoPedido.current + 1
    ultimoPedido.current = numero
    let ativo = true
    const vigente = () => ativo && ultimoPedido.current === numero

    obterDetalhe(diaId)
      .then((detalhe) => {
        if (!vigente()) return
        setResposta({ diaId, fase: 'pronto', detalhe })
      })
      .catch((falha) => {
        if (!vigente()) return
        if (STATUS_RECUSA_DETALHE.includes(falha?.status)) {
          setResposta({ diaId, fase: 'recusa', mensagem: falha.message })
        } else {
          setResposta({ diaId, fase: 'falha' })
        }
      })
      .finally(() => {
        if (vigente()) setTentando(false)
      })

    // Ao fechar a janela ou trocar de dia, a resposta deste pedido deixa de valer.
    return () => {
      ativo = false
    }
  }, [diaId, tentativa])

  useEffect(() => {
    const aoTeclar = (evento) => {
      if (evento.key === 'Escape') {
        evento.preventDefault()
        fechar.current?.()
        return
      }
      if (evento.key !== 'Tab' || !janela.current) return
      const focaveis = [...janela.current.querySelectorAll(FOCAVEIS)]
      if (focaveis.length === 0) {
        evento.preventDefault()
        titulo.current?.focus()
        return
      }
      const primeiro = focaveis[0]
      const ultimo = focaveis[focaveis.length - 1]
      const atual = document.activeElement
      const dentro = focaveis.includes(atual)
      if (evento.shiftKey && (atual === primeiro || !dentro)) {
        evento.preventDefault()
        ultimo.focus()
      } else if (!evento.shiftKey && (atual === ultimo || !dentro)) {
        evento.preventDefault()
        primeiro.focus()
      }
    }
    document.addEventListener('keydown', aoTeclar)
    return () => document.removeEventListener('keydown', aoTeclar)
  }, [])

  const tentarDeNovo = () => {
    setTentando(true)
    setTentativa((valor) => valor + 1)
  }

  // A resposta guardada só vale para o dia pedido; outro dia começa carregando.
  const atual = resposta?.diaId === diaId ? resposta : { fase: 'carregando' }
  const detalhe = atual.fase === 'pronto' ? atual.detalhe : null
  const fechamento = detalhe?.fechamento ?? {}

  return (
    <div className="modal-fundo">
      <div
        ref={janela}
        className="modal modal-largo detalhe-caixa"
        role="dialog"
        aria-modal="true"
        aria-label={TEXTOS_DETALHE.TITULO_JANELA}
      >
        <div className="modal-topo">
          <div>
            <h2 className="titulo-script" ref={titulo} tabIndex={-1}>
              {detalhe
                ? `${TEXTOS_DETALHE.VENDAS_DE} ${formatarData(detalhe.dataInicio)}`
                : TEXTOS_DETALHE.TITULO_JANELA}
            </h2>
            {detalhe && (
              <p className="texto-suave">
                {`${TEXTOS_DETALHE.DIA_INICIADO_AS} ${formatarHora(detalhe.horaInicio)} ${
                  TEXTOS_DETALHE.E_FECHADO_AS
                } ${horaDoRegistro(detalhe.encerradoEm)}`}
              </p>
            )}
          </div>
          {detalhe && (
            <EtiquetaDiferenca diferenca={fechamento.diferenca} situacao={fechamento.situacao} />
          )}
        </div>

        {atual.fase === 'carregando' && (
          <p className="texto-suave" role="status">
            {TEXTOS_DETALHE.CARREGANDO}
          </p>
        )}

        {atual.fase === 'falha' && (
          <p className="aviso-erro" role="alert">
            {TEXTOS_DETALHE.FALHA}
          </p>
        )}

        {atual.fase === 'recusa' && (
          <p className="aviso-erro" role="alert">
            {atual.mensagem}
          </p>
        )}

        {detalhe && (
          <dl className="lista-def grade-def">
            {VALORES_DETALHE.map(({ rotulo, bloco, campo }) => (
              <div key={rotulo}>
                <dt>{rotulo}</dt>
                <dd>{textoDoValor(detalhe[bloco]?.[campo])}</dd>
              </div>
            ))}
          </dl>
        )}

        {detalhe?.pedidos?.length > 0 && (
          <section className="detalhe-secao" aria-labelledby="titulo-detalhe-itens-vendidos">
            <h3 className="titulo-secao" id="titulo-detalhe-itens-vendidos">
              {TEXTOS_DETALHE.ITENS_VENDIDOS}
            </h3>
            <TabelaItensVendidos itens={detalhe.itensVendidos} total={detalhe.itensVendidosTotal} />
          </section>
        )}

        {detalhe?.pedidos?.length > 0 && (
          <section className="detalhe-secao" aria-labelledby="titulo-detalhe-pedidos">
            <h3 className="titulo-secao" id="titulo-detalhe-pedidos">
              {TEXTOS_DETALHE.PEDIDOS_DO_DIA}
            </h3>
            <ul
              className="lista-pedidos pedidos-detalhe"
              aria-label={TEXTOS_DETALHE.PEDIDOS_DO_DIA}
            >
              {detalhe.pedidos.map((pedido) => (
                <li
                  key={pedido.id}
                  className={`pedido-linha ${pedido.cancelado ? 'cancelado' : ''}`}
                  data-id={pedido.id}
                >
                  <div className="pedido-num">
                    {TEXTOS_DETALHE.PEDIDO} {pedido.numero}
                  </div>
                  <div className="pedido-corpo">
                    <strong className="pedido-cliente">{pedido.cliente}</strong>
                    <span className="texto-suave pedido-meta">{textoDoPedido(pedido)}</span>
                  </div>
                  <div className="pedido-valor">
                    <span className="pedido-total">{formatarMoedaTexto(pedido.total)}</span>
                    {pedido.cancelado && (
                      <span className="etiqueta estorno">{TEXTOS_DETALHE.CANCELADO}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {detalhe && (
          <ListaMovimentos lista={{ estado: detalhe.estado, itens: detalhe.movimentacoes ?? [] }} />
        )}

        <div className="acoes nao-imprimir">
          <button type="button" className="botao botao-contorno" onClick={() => onFechar?.()}>
            {TEXTOS_DETALHE.VOLTAR}
          </button>
          {detalhe && (
            <BotaoExportarCsv
              aoExportar={() =>
                baixarCsvDetalhe(detalhe.diaId ?? diaId, { dataInicio: detalhe.dataInicio })
              }
            />
          )}
          {detalhe && (
            <button
              type="button"
              className="botao botao-principal"
              onClick={() => imprimir(MODOS_IMPRESSAO.DETALHE)}
            >
              {TEXTOS_EXPORTACAO.IMPRIMIR}
            </button>
          )}
          {atual.fase === 'falha' && (
            <button
              type="button"
              className="botao botao-principal"
              onClick={tentarDeNovo}
              disabled={tentando}
            >
              {TEXTOS_DETALHE.TENTAR_DE_NOVO}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
