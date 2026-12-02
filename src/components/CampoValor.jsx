export default function CampoValor({
  id,
  rotulo,
  valor,
  onChange,
  erro,
  autoFocus,
  inputRef,
  desabilitado = false,
  placeholder = '0,00',
}) {
  return (
    <div className={`campo ${erro ? 'com-erro' : ''}`}>
      <label htmlFor={id}>{rotulo}</label>
      <div className="entrada-valor">
        <span aria-hidden="true">R$</span>
        <input
          id={id}
          ref={inputRef}
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          disabled={desabilitado}
          aria-invalid={Boolean(erro)}
          aria-describedby={erro ? `${id}-erro` : undefined}
        />
      </div>
      {erro && (
        <p className="erro" id={`${id}-erro`} role="alert">
          {erro}
        </p>
      )}
    </div>
  )
}
