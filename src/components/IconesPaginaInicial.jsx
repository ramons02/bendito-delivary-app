const tracos = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: 'false',
}

const ICONES = {
  vendas: (
    <svg viewBox="0 0 24 24" {...tracos}>
      <path d="M6 7h12l-1 13H7L6 7z" />
      <path d="M9 7a3 3 0 0 1 6 0" />
    </svg>
  ),
  saidas: (
    <svg viewBox="0 0 24 24" {...tracos}>
      <path d="M7 17L17 7" />
      <path d="M8 7h9v9" />
    </svg>
  ),
  troco: (
    <svg viewBox="0 0 24 24" {...tracos}>
      <circle cx="12" cy="12" r="8" />
      <path d="M14.5 9.5c-.5-.8-1.4-1.2-2.5-1.2-1.4 0-2.4.7-2.4 1.8 0 2.5 5 1.2 5 3.7 0 1.1-1.1 1.9-2.6 1.9-1.1 0-2.1-.4-2.6-1.3M12 6.5v2M12 15.5v2" />
    </svg>
  ),
  fechamento: (
    <svg viewBox="0 0 24 24" {...tracos}>
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      <path d="M12 14v2" />
    </svg>
  ),
  historico: (
    <svg viewBox="0 0 24 24" {...tracos}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  ),
  relatorios: (
    <svg viewBox="0 0 24 24" {...tracos}>
      <path d="M7 3h7l4 4v14H7V3z" />
      <path d="M14 3v4h4M10 13h5M10 17h5" />
    </svg>
  ),
}

/** Ícone de traço da página inicial, o mesmo do protótipo, sempre decorativo. */
export default function IconePaginaInicial({ nome }) {
  return ICONES[nome] ?? null
}
