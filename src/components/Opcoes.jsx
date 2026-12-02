export default function Opcoes({
  rotulo,
  opcoes,
  valor,
  onChange,
  erro,
  desabilitado = false,
  travadas = [],
}) {
  return (
    <div className={`campo ${erro ? 'com-erro' : ''}`}>
      <span className="rotulo">{rotulo}</span>
      <div className="opcoes" role="radiogroup" aria-label={rotulo}>
        {opcoes.map((opcao) => (
          <button
            key={opcao.codigo}
            type="button"
            role="radio"
            aria-checked={valor === opcao.codigo}
            disabled={desabilitado || travadas.includes(opcao.codigo)}
            className={`opcao ${valor === opcao.codigo ? 'marcada' : ''}`}
            onClick={() => onChange(opcao.codigo)}
          >
            {opcao.nome}
          </button>
        ))}
      </div>
      {erro && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}
    </div>
  )
}
