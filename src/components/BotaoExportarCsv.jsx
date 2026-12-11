import { useEffect, useRef, useState } from 'react'
import { TEXTOS_EXPORTACAO } from '../constants/exportacao.js'

/**
 * Botão `Exportar CSV`. `aoExportar` devolve a promessa do download; enquanto
 * ela está em andamento, o botão fica desabilitado, com `aria-busy`, e ignora
 * novos toques, inclusive o segundo toque de um clique duplo. Na falha, mostra
 * o aviso com `role="alert"`, sem mover o foco, e volta a ficar habilitado. O
 * aviso some no próximo pedido. `indisponivel` desabilita o botão quando não
 * há o que exportar.
 *
 * Se o foco estava no botão e o navegador o tirou ao desabilitá-lo, ele volta
 * ao mesmo botão no fim do pedido, para o teclado não perder o lugar.
 */
export default function BotaoExportarCsv({ indisponivel = false, aoExportar }) {
  const [emAndamento, setEmAndamento] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const trava = useRef(false)
  const montado = useRef(false)
  const botao = useRef(null)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  const exportar = async () => {
    if (trava.current || indisponivel) return
    trava.current = true
    const tinhaFoco = document.activeElement === botao.current
    setFalhou(false)
    setEmAndamento(true)
    try {
      await aoExportar?.()
    } catch {
      if (montado.current) setFalhou(true)
    } finally {
      trava.current = false
      if (montado.current) {
        setEmAndamento(false)
        const semFoco = !document.activeElement || document.activeElement === document.body
        if (tinhaFoco && semFoco) {
          // O botão só volta a aceitar foco depois de redesenhado habilitado.
          setTimeout(() => botao.current?.focus({ preventScroll: true }), 0)
        }
      }
    }
  }

  return (
    <>
      <button
        ref={botao}
        type="button"
        className="botao botao-contorno"
        disabled={indisponivel || emAndamento}
        aria-busy={emAndamento ? 'true' : undefined}
        onClick={exportar}
      >
        {TEXTOS_EXPORTACAO.EXPORTAR_CSV}
      </button>
      {falhou && (
        <p className="aviso-erro aviso-exportacao" role="alert">
          {TEXTOS_EXPORTACAO.FALHA}
        </p>
      )}
    </>
  )
}
