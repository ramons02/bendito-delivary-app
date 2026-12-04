import { useEffect, useId, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import {
  MODO_IMPRESSAO_AMBOS,
  MODO_IMPRESSAO_PEDIDO,
  TEXTOS_COMANDA,
  TEXTOS_CUPOM,
  textoNumeroPedido,
} from '../constants/pedido.js'
import { buscarPedido } from '../services/pedidoService.js'
import { imprimir } from '../utils/impressao.js'
import AvisoWhatsApp from './AvisoWhatsApp.jsx'
import ComandaPedido from './ComandaPedido.jsx'
import CupomPedido from './CupomPedido.jsx'

const FOCAVEIS =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]'

/** Modelos de impressão do seletor, na ordem das abas. */
const MODELOS = ['cupom', 'comanda']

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
 * fechar o foco volta para `origem`.
 *
 * Com o pedido pronto, o seletor `Modelo de impressão` escolhe entre `Cupom`
 * e `Comanda da cozinha` (sempre `Cupom` ao abrir), no padrão de abas: só a
 * escolhida é parada do Tab, e as setas, Home e End trocam a aba, o foco e o
 * modelo. A área do modelo desenha só o escolhido. `Imprimir` usa o modo
 * `pedido` da folha de impressão, que leva ao papel o modelo mostrado;
 * `Imprimir cupom e comanda` desenha os dois na área, nesta ordem, chama o
 * modo `ambos` e volta ao modelo escolhido no `afterprint`. Nada disso chama
 * a API.
 *
 * Com o pedido pronto e não cancelado, a seção `WhatsApp` fica depois da
 * área do modelo e antes dos botões, fora do papel. A janela não relê o
 * pedido por causa dela: o cancelado vale como lido ao abrir. Com
 * `focoInicial` `whatsapp` (aberta pelo `WhatsApp` da lista), o foco vai para
 * a mensagem escolhida da seção quando o pedido aparece; no pedido cancelado,
 * sem a seção, vai para `Imprimir`, e enquanto carrega fica em `Fechar`.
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
  focoInicial = 'padrao',
}) {
  const leitura = !pedidoDoRegistro
  const [resposta, setResposta] = useState({ fase: 'carregando' })
  const [tentativa, setTentativa] = useState(0)
  const [tentando, setTentando] = useState(false)
  const ultimaLeitura = useRef(0)
  const janela = useRef(null)
  const botaoFechar = useRef(null)
  const botaoImprimir = useRef(null)
  const abas = useRef({})
  const fimDaImpressaoConjunta = useRef(null)
  const [modelo, setModelo] = useState('cupom')
  const [imprimindoAmbos, setImprimindoAmbos] = useState(false)
  const idBase = useId()
  const idDaAba = (nome) => `${idBase}-aba-${nome}`
  const idDaArea = `${idBase}-modelo`
  const fechar = useRef(onFechar)
  const volta = useRef(origem)

  useEffect(() => {
    fechar.current = onFechar
    volta.current = origem
  })

  const atual = leitura ? resposta : { fase: 'pronto', pedido: pedidoDoRegistro }
  const pronto = atual.fase === 'pronto'
  const comWhatsApp = pronto && !atual.pedido?.cancelado
  const focoNoWhatsApp = useRef(focoInicial === 'whatsapp')

  /** Opção escolhida da seção `WhatsApp`, quando a janela deve abrir nela. */
  const opcaoDoWhatsApp = () =>
    focoNoWhatsApp.current ? janela.current?.querySelector('.whats input:checked') : null

  useEffect(() => {
    const alvo = opcaoDoWhatsApp() ?? botaoImprimir.current ?? botaoFechar.current
    alvo?.focus()
    return () => {
      const elemento = volta.current
      if (elemento?.isConnected) elemento.focus()
    }
  }, [])

  useEffect(() => {
    if (!pronto || document.activeElement !== botaoFechar.current) return
    const alvo = opcaoDoWhatsApp() ?? botaoImprimir.current
    alvo?.focus()
  }, [pronto])

  // Ao fechar no meio da impressão conjunta, a escuta do fim dela sai junto.
  useEffect(
    () => () => {
      if (fimDaImpressaoConjunta.current) {
        window.removeEventListener('afterprint', fimDaImpressaoConjunta.current)
      }
    },
    []
  )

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
      const focaveis = [...janela.current.querySelectorAll(FOCAVEIS)].filter(
        (elemento) => elemento.getAttribute('tabindex') !== '-1'
      )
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

  const escolherModelo = (nome) => {
    setModelo(nome)
    abas.current[nome]?.focus()
  }

  const teclarNoSeletor = (evento) => {
    const posicao = MODELOS.indexOf(modelo)
    const destinos = {
      ArrowRight: MODELOS[(posicao + 1) % MODELOS.length],
      ArrowLeft: MODELOS[(posicao - 1 + MODELOS.length) % MODELOS.length],
      Home: MODELOS[0],
      End: MODELOS[MODELOS.length - 1],
    }
    const destino = destinos[evento.key]
    if (!destino) return
    evento.preventDefault()
    escolherModelo(destino)
  }

  const imprimirAmbos = () => {
    if (fimDaImpressaoConjunta.current) {
      window.removeEventListener('afterprint', fimDaImpressaoConjunta.current)
    }
    // Os dois modelos precisam estar desenhados antes de a impressão abrir.
    flushSync(() => setImprimindoAmbos(true))
    const aoTerminar = () => {
      window.removeEventListener('afterprint', aoTerminar)
      if (fimDaImpressaoConjunta.current === aoTerminar) fimDaImpressaoConjunta.current = null
      setImprimindoAmbos(false)
    }
    fimDaImpressaoConjunta.current = aoTerminar
    window.addEventListener('afterprint', aoTerminar)
    imprimir(MODO_IMPRESSAO_AMBOS)
  }

  const numeroMostrado = atual.pedido?.numero ?? numero
  const rotulosDasAbas = { cupom: TEXTOS_COMANDA.ABA_CUPOM, comanda: TEXTOS_COMANDA.ABA_COMANDA }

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

        {pronto && (
          <>
            <div
              className="seletor seletor-cupom nao-imprimir"
              role="tablist"
              aria-label={TEXTOS_COMANDA.MODELO}
              onKeyDown={teclarNoSeletor}
            >
              {MODELOS.map((nome) => {
                const escolhido = modelo === nome
                return (
                  <button
                    key={nome}
                    type="button"
                    role="tab"
                    id={idDaAba(nome)}
                    ref={(elemento) => {
                      abas.current[nome] = elemento
                    }}
                    aria-selected={escolhido}
                    aria-controls={idDaArea}
                    tabIndex={escolhido ? 0 : -1}
                    className={`seletor-item ${escolhido ? 'ativo venda' : ''}`}
                    onClick={() => escolherModelo(nome)}
                  >
                    {rotulosDasAbas[nome]}
                  </button>
                )
              })}
            </div>
            <div role="tabpanel" id={idDaArea} aria-labelledby={idDaAba(modelo)}>
              {(imprimindoAmbos || modelo === 'cupom') && <CupomPedido pedido={atual.pedido} />}
              {(imprimindoAmbos || modelo === 'comanda') && <ComandaPedido pedido={atual.pedido} />}
            </div>
            {comWhatsApp && <AvisoWhatsApp pedido={atual.pedido} />}
          </>
        )}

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
              className="botao botao-contorno nao-imprimir"
              onClick={imprimirAmbos}
            >
              {TEXTOS_COMANDA.IMPRIMIR_AMBOS}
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
