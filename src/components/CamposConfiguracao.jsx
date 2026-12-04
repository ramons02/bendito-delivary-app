import { useEffect, useRef } from 'react'

/**
 * Campo de texto da configuração, com a recusa abaixo dele ligada por
 * `aria-describedby` e marcada por `aria-invalid`.
 */
export function CampoConfiguracao({ id, rotulo, erro, valor, onValor, tipo = 'text', ...resto }) {
  return (
    <div className={`campo ${erro ? 'com-erro' : ''}`}>
      <label htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        className="texto"
        type={tipo}
        value={valor}
        onChange={(evento) => onValor(evento.target.value)}
        aria-invalid={erro ? 'true' : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        {...resto}
      />
      {erro && (
        <p className="erro" id={`${id}-erro`}>
          {erro}
        </p>
      )}
    </div>
  )
}

/** Aviso de sucesso, anunciado a leitor de tela e com o foco ao aparecer. */
export function AvisoSucesso({ texto }) {
  const ref = useRef(null)
  useEffect(() => {
    if (texto) ref.current?.focus()
  }, [texto])
  if (!texto) return null
  return (
    <p className="aviso-ok config-aviso" role="status" tabIndex={-1} ref={ref}>
      {texto}
    </p>
  )
}

/** Alerta de um formulário: bloqueio, falha de rede ou recusa da lista. */
export function AlertaConfiguracao({ texto }) {
  if (!texto) return null
  return (
    <p className="aviso-erro config-alerta" role="alert">
      {texto}
    </p>
  )
}
