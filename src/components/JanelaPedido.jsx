import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MODO_IMPRESSAO_PEDIDO, TEXTOS_CUPOM, textoNumeroPedido } from '../constants/pedido.js'
import { buscarPedido } from '../services/pedidoService.js'
import { imprimir } from '../utils/impressao.js'
import CupomPedido from './CupomPedido.jsx'

const FOCAVEIS =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Janela do pedido com o cupom, `Fechar` e `Imprimir`. Abre de dois jeitos:
 * com o `pedido` da resposta do registro, já pronta e sem pedir nada à API; ou
 * com `diaId`, `pedidoId` e `numero`, na reimpressão, quando lê o pedido no
 * servidor e mostra a carga, a falha com `Tentar de novo` ou o não encontrado.
 * Cada leitura leva uma numeração crescente e só a resposta da mais recente
 * vale; depois de fechar, nenhuma resposta é aplicada.
 *
 * O foco vai para `Imprimir` ou, sem ele, para `Fechar`; quando `Imprimir`
 * aparece com o foco ainda em `Fechar`, o foco passa para ele. O Tab circula
 * só dentro da janela, Esc fecha como `Fechar`, tocar fora não fecha, e ao
 * fechar o foco volta para `origem`. `Imprimir` usa o modo `pedido` da folha
 * de impressão, que leva só o cupom ao papel, e não chama a API.
 *
 * A janela é desenhada direto no `body`, fora da tela que a abriu, para a
 * impressão do modo `pedido` esconder todo o resto com uma regra só.
 */
export default function JanelaPedido({
  pedido: pedidoDoRegistro,
  diaId,
  pedidoId,
  numero,
  onFechar,
  origem,
}) {
  const leitura = !pedidoDoRegistro
  const [resposta, setResposta] = useState({ fase: 'carregando' })
  const [tentativa, setTentativa] = useState(0)
  const [tentando, setTentando] = useState(false)
  const ultimaLeitura = useRef(0)
  const janela = useRef(null)
  const botaoFechar = useRef(null)
  const botaoImprimir = useRef(null)
  const fechar = useRef(onFechar)
  const volta = useRef(origem)

  useEffect(() => {
    fechar.current = onFechar
    volta.current = origem
  })

  const atual = leitura ? resposta : { fase: 'pronto', pedido: pedidoDoRegistro }
  const pronto = atual.fase === 'pronto'

  useEffect(() => {
    const alvo = botaoImprimir.current ?? botaoFechar.current
    alvo?.focus()
    return () => {
      const elemento = volta.current
      if (elemento?.isConnected) elemento.focus()
    }
  }, [])

  useEffect(() => {
    if (pronto && document.activeElement === botaoFechar.current) botaoImprimir.current?.focus()
  }, [pronto])

  useEffect(() => {
    if (!leitura) return undefined
    const numeroDaLeitura = ultimaLeitura.current + 1
    ultimaLeitura.current = numeroDaLeitura
    let ativa = true
    const vigente = () => ativa && ultimaLeitura.current === numeroDaLeitura

    buscarPedido(diaId, pedidoId)
      .then((lido) => {
        if (vigente()) setResposta({ fase: 'pronto', pedido: lido })
      })
      .catch((falha) => {
        if (!vigente()) return
        setResposta({ fase: falha?.status === 404 ? 'naoEncontrado' : 'falha' })
      })
      .finally(() => {
        if (vigente()) setTentando(false)
      })

    // Ao fechar, ou numa leitura nova, a resposta desta leitura deixa de valer.
    return () => {
      ativa = false
    }
  }, [leitura, diaId, pedidoId, tentativa])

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
        return
      }
      const primeiro = focaveis[0]
      const ultimo = focaveis[focaveis.length - 1]
      const ativo = document.activeElement
      const dentro = focaveis.includes(ativo)
      if (evento.shiftKey && (ativo === primeiro || !dentro)) {
        evento.preventDefault()
        ultimo.focus()
      } else if (!evento.shiftKey && (ativo === ultimo || !dentro)) {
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

  const numeroMostrado = atual.pedido?.numero ?? numero

  return createPortal(
    <div className="modal-fundo cupom-fundo">
      <div
        ref={janela}
        className="modal modal-cupom"
        role="dialog"
        aria-modal="true"
        aria-label={textoNumeroPedido(numeroMostrado)}
      >
        {atual.fase === 'carregando' && (
          <p className="texto-suave" role="status">
            {TEXTOS_CUPOM.CARREGANDO}
          </p>
        )}

        {atual.fase === 'falha' && (
          <p className="aviso-erro" role="alert">
            {TEXTOS_CUPOM.FALHA}
          </p>
        )}

        {atual.fase === 'naoEncontrado' && (
          <p className="aviso-erro" role="alert">
            {TEXTOS_CUPOM.NAO_ENCONTRADO}
          </p>
        )}

        {pronto && <CupomPedido pedido={atual.pedido} />}

        <div className="acoes">
          <button
            type="button"
            ref={botaoFechar}
            className="botao botao-contorno nao-imprimir"
            onClick={() => onFechar?.()}
          >
            {TEXTOS_CUPOM.FECHAR}
          </button>
          {atual.fase === 'falha' && (
            <button
              type="button"
              className="botao botao-contorno nao-imprimir"
              onClick={tentarDeNovo}
              disabled={tentando}
            >
              {TEXTOS_CUPOM.TENTAR_DE_NOVO}
            </button>
          )}
          {pronto && (
            <button
              type="button"
              ref={botaoImprimir}
              className="botao botao-principal nao-imprimir"
              onClick={() => imprimir(MODO_IMPRESSAO_PEDIDO)}
            >
              {TEXTOS_CUPOM.IMPRIMIR}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
