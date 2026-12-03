import { vi } from 'vitest'

/** Conferência devolvida pelo servidor, com os valores como texto decimal. */
export function conferencia(extra = {}) {
  return {
    diaId: 17,
    trocoInicial: '20.00',
    valorEsperado: '75.00',
    valorContado: '80.00',
    diferenca: '5.00',
    situacao: 'SOBRA',
    ...extra,
  }
}

/** Promessa que só se resolve quando o teste mandar, para ver o estado durante o pedido. */
export function adiada() {
  let resolver
  let rejeitar
  const promessa = new Promise((ok, erro) => {
    resolver = ok
    rejeitar = erro
  })
  return { promessa, resolver, rejeitar }
}

/** Normaliza o espaço não separável que o formato de moeda pode trazer. */
export function semNbsp(texto) {
  return String(texto ?? '').replace(/ /g, ' ')
}

export const props = () => ({
  diaId: 17,
  onCancelar: vi.fn(),
  onEncerrado: vi.fn(),
  onDiaTrocado: vi.fn(),
})
