import { useEffect, useRef, useState } from 'react'
import {
  MENSAGENS_FECHAMENTO,
  TETO_FECHAMENTO,
  TEXTOS_FECHAMENTO,
} from '../constants/fechamento.js'
import { MENSAGENS_DIA } from '../constants/venda.js'
import { valorParaApi } from '../utils/valor.js'
import { conferirCaixa, encerrarDia } from '../services/diaService.js'
import { formatarMoedaTexto } from '../utils/formato.js'
import CampoValor from './CampoValor.jsx'

const FORMATO = /^-?\d+(\.\d*)?$/

/** Recusas de dia: a janela fecha e a tela vai ao dia atual (HU-002). */
const RECUSAS_DE_DIA = [
  MENSAGENS_DIA.DIA_JA_ENCERRADO,
  MENSAGENS_DIA.DIA_ENCERRADO,
  MENSAGENS_DIA.DIA_NAO_ENCONTRADO,
  MENSAGENS_DIA.SEM_DIA_EM_ANDAMENTO,
  MENSAGENS_DIA.DIA_SEM_MOVIMENTACOES,
]

/**
 * Mesma ordem do servidor: formato, casas, não negativo, teto. Devolve a
 * mensagem do primeiro problema ou vazio.
 */
function validarValor(texto, { obrigatorio, invalido, teto }) {
  const valor = valorParaApi(texto)
  if (!valor) return obrigatorio ? invalido : ''
  if (!FORMATO.test(valor)) return invalido
  const decimais = valor.split('.')[1] ?? ''
  if (decimais.length > 2) return MENSAGENS_FECHAMENTO.CASAS
  if (valor.startsWith('-')) return invalido
  if (Number(valor) > TETO_FECHAMENTO) return teto
  return ''
}

function absoluto(texto) {
  return String(texto ?? '').replace(/^-/, '')
}

/**
 * Janela de fechamento do caixa com conferência cega. A contagem não mostra o
 * esperado; o resultado mostra o que o servidor calculou, e a confirmação envia
 * os valores da última conferência aceita.
 */
export default function FechamentoCaixa({ diaId, onCancelar, onEncerrado, onDiaTrocado }) {
  const [etapa, setEtapa] = useState('contagem')
  const [contado, setContado] = useState('')
  const [troco, setTroco] = useState('')
  const [erroContado, setErroContado] = useState('')
  const [erroTroco, setErroTroco] = useState('')
  const [aviso, setAviso] = useState('')
  const [conferencia, setConferencia] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const campoContado = useRef(null)
  // Evita um segundo pedido no clique duplo, antes de o estado desabilitar o botão.
  const emPedido = useRef(false)

  useEffect(() => {
    if (etapa === 'contagem') campoContado.current?.focus()
  }, [etapa])

  const voltarAContagem = (mensagem) => {
    setConferencia(null)
    setEtapa('contagem')
    setAviso(mensagem)
  }

  const tratarRecusa = (falha, mensagemFalha) => {
    const status = falha?.status
    const texto = falha?.message
    if (status === 400 && falha.campo === 'valorContado') {
      voltarAContagem('')
      setErroContado(falha.mensagemCampo)
      return
    }
    if (status === 400 && falha.campo === 'trocoInicial') {
      voltarAContagem('')
      setErroTroco(falha.mensagemCampo)
      return
    }
    if (status === 400 && falha.campo === 'valorEsperado') {
      voltarAContagem(falha.mensagemCampo)
      return
    }
    if (status === 422 && texto === MENSAGENS_FECHAMENTO.CONFERENCIA_DESATUALIZADA) {
      voltarAContagem(texto)
      return
    }
    if ((status === 404 || status === 422 || status === 400) && RECUSAS_DE_DIA.includes(texto)) {
      onDiaTrocado?.(texto)
      return
    }
    setAviso(mensagemFalha)
  }

  const conferir = async (evento) => {
    evento.preventDefault()
    if (emPedido.current) return
    const problemaContado = validarValor(contado, {
      obrigatorio: true,
      invalido: MENSAGENS_FECHAMENTO.CONTADO_INVALIDO,
      teto: MENSAGENS_FECHAMENTO.CONTADO_TETO,
    })
    const problemaTroco = validarValor(troco, {
      obrigatorio: false,
      invalido: MENSAGENS_FECHAMENTO.TROCO_INVALIDO,
      teto: MENSAGENS_FECHAMENTO.TROCO_TETO,
    })
    setErroContado(problemaContado)
    setErroTroco(problemaTroco)
    if (problemaContado || problemaTroco) return

    emPedido.current = true
    setEnviando(true)
    setAviso('')
    try {
      const resposta = await conferirCaixa(diaId, { valorContado: contado, trocoInicial: troco })
      setConferencia(resposta)
      setEtapa('resultado')
    } catch (falha) {
      tratarRecusa(falha, TEXTOS_FECHAMENTO.FALHA_CONFERIR)
    } finally {
      emPedido.current = false
      setEnviando(false)
    }
  }

  const confirmar = async () => {
    if (emPedido.current || !conferencia) return
    emPedido.current = true
    setEnviando(true)
    setAviso('')
    try {
      const resposta = await encerrarDia(diaId, {
        valorContado: conferencia.valorContado,
        trocoInicial: conferencia.trocoInicial,
        valorEsperado: conferencia.valorEsperado,
      })
      onEncerrado?.(resposta)
    } catch (falha) {
      tratarRecusa(falha, TEXTOS_FECHAMENTO.FALHA_FECHAR)
    } finally {
      emPedido.current = false
      setEnviando(false)
    }
  }

  const recontar = () => {
    setAviso('')
    setConferencia(null)
    setEtapa('contagem')
  }

  const situacao = conferencia?.situacao

  return (
    <div className="modal-fundo">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="fechar-caixa-titulo">
        <h2 className="titulo-script" id="fechar-caixa-titulo">
          {TEXTOS_FECHAMENTO.TITULO}
        </h2>

        {etapa === 'contagem' && (
          <form onSubmit={conferir} noValidate className="form">
            <p className="texto-suave">{TEXTOS_FECHAMENTO.INSTRUCAO}</p>
            <CampoValor
              id="valor-contado"
              rotulo={TEXTOS_FECHAMENTO.ROTULO_CONTADO}
              valor={contado}
              onChange={(texto) => {
                setContado(texto)
                setErroContado('')
              }}
              erro={erroContado}
              inputRef={campoContado}
            />
            <CampoValor
              id="valor-troco"
              rotulo={TEXTOS_FECHAMENTO.ROTULO_TROCO}
              valor={troco}
              onChange={(texto) => {
                setTroco(texto)
                setErroTroco('')
              }}
              erro={erroTroco}
            />
            {aviso && (
              <p className="aviso-erro" role="alert">
                {aviso}
              </p>
            )}
            <div className="acoes">
              <button type="button" className="botao botao-contorno" onClick={onCancelar}>
                {TEXTOS_FECHAMENTO.CANCELAR}
              </button>
              <button type="submit" className="botao botao-principal" disabled={enviando}>
                {TEXTOS_FECHAMENTO.CONFERIR}
              </button>
            </div>
          </form>
        )}

        {etapa === 'resultado' && conferencia && (
          <div className="form">
            <div className={`resultado ${String(situacao).toLowerCase()}`}>
              <span className="resultado-rotulo">
                {situacao === 'EXATO' && TEXTOS_FECHAMENTO.EXATO}
                {situacao === 'SOBRA' && TEXTOS_FECHAMENTO.SOBRA}
                {situacao === 'FALTA' && TEXTOS_FECHAMENTO.FALTA}
              </span>
              {situacao !== 'EXATO' && (
                <strong className="resultado-valor">
                  {formatarMoedaTexto(absoluto(conferencia.diferenca))}
                </strong>
              )}
            </div>
            <dl className="lista-def">
              <div>
                <dt>{TEXTOS_FECHAMENTO.ESPERADO}</dt>
                <dd>{formatarMoedaTexto(conferencia.valorEsperado)}</dd>
              </div>
              <div>
                <dt>{TEXTOS_FECHAMENTO.CONTADO}</dt>
                <dd>{formatarMoedaTexto(conferencia.valorContado)}</dd>
              </div>
            </dl>
            <p className="texto-suave">{TEXTOS_FECHAMENTO.AVISO_CONFIRMACAO}</p>
            {aviso && (
              <p className="aviso-erro" role="alert">
                {aviso}
              </p>
            )}
            <div className="acoes">
              <button
                type="button"
                className="botao botao-contorno"
                onClick={recontar}
                disabled={enviando}
              >
                {TEXTOS_FECHAMENTO.RECONTAR}
              </button>
              <button
                type="button"
                className="botao botao-contorno"
                onClick={onCancelar}
                disabled={enviando}
              >
                {TEXTOS_FECHAMENTO.CANCELAR}
              </button>
              <button
                type="button"
                className="botao botao-perigo"
                onClick={confirmar}
                disabled={enviando}
              >
                {TEXTOS_FECHAMENTO.CONFIRMAR}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
