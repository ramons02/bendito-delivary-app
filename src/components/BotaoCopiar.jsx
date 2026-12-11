import { useEffect, useRef, useState } from 'react'
import { TEMPO_DO_AVISO_DE_COPIA, TEXTOS_WHATSAPP as T } from '../constants/whatsapp.js'
import { copiarTexto } from '../utils/copiar.js'

/**
 * Botão que copia `texto` para a área de transferência. Com sucesso mostra
 * `Copiado`, com falha `Não foi possível copiar`, por dois segundos contados
 * do último toque, e volta ao `rotulo`. Quando `texto` muda, o rótulo volta
 * na hora, porque o texto novo ainda não foi copiado. O resultado também é
 * anunciado por uma região de aviso visualmente oculta, sem mover o foco.
 * Dentro de uma janela, a cópia alternativa acontece dentro dela.
 */
export default function BotaoCopiar({ texto, rotulo }) {
  // O resultado vale só para o texto que foi copiado.
  const [resultado, setResultado] = useState(null)
  const prazo = useRef(null)
  const montado = useRef(true)

  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
      clearTimeout(prazo.current)
    }
  }, [])

  // Texto novo: a contagem do texto anterior deixa de valer.
  useEffect(() => {
    clearTimeout(prazo.current)
  }, [texto])

  const copiar = async (evento) => {
    const janela = evento.currentTarget.closest('[role="dialog"]') ?? undefined
    const copiado = texto
    const ok = await copiarTexto(copiado, janela)
    if (!montado.current) return
    clearTimeout(prazo.current)
    setResultado({ ok, texto: copiado })
    prazo.current = setTimeout(() => {
      if (montado.current) setResultado(null)
    }, TEMPO_DO_AVISO_DE_COPIA)
  }

  const vigente = resultado && resultado.texto === texto ? resultado : null
  let aviso = ''
  if (vigente) aviso = vigente.ok ? T.COPIADO : T.NAO_FOI_POSSIVEL_COPIAR

  return (
    <>
      <button
        type="button"
        className="botao botao-mini botao-contorno nao-imprimir"
        onClick={copiar}
      >
        {aviso || rotulo}
      </button>
      <span className="visualmente-oculto nao-imprimir" role="status">
        {aviso}
      </span>
    </>
  )
}
