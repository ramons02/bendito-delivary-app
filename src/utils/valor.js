/**
 * Converte o valor digitado no padrão brasileiro para o texto decimal que a API
 * espera. Com vírgula, o ponto é separador de milhar: `1.234,50` vira `1234.50`.
 * Sem vírgula, o texto segue como foi digitado, para que a API recuse o formato
 * que não for válido.
 */
export function valorParaApi(valor) {
  let texto = String(valor ?? '').trim()
  if (!texto) return ''
  if (texto.includes(',')) {
    texto = texto.replace(/\./g, '').replace(',', '.')
  }
  return texto
}
