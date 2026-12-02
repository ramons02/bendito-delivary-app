import { requisitar } from './api.js'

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

/**
 * Registra uma venda no dia exibido. O horário, a origem e o identificador são
 * do servidor: a tela envia só os campos do formulário. O valor recebido vai só
 * na venda em dinheiro, e o troco nunca é enviado, porque o servidor o calcula.
 */
export function registrarVenda(diaId, dados) {
  const descricao = (dados.descricao ?? '').trim()
  return requisitar(`/api/v1/dias/${diaId}/lancamentos`, {
    metodo: 'POST',
    corpo: {
      tipo: 'VENDA',
      valor: valorParaApi(dados.valor),
      canal: dados.canal,
      formaPagamento: dados.formaPagamento,
      ...(dados.formaPagamento === 'DINHEIRO'
        ? { valorRecebido: valorParaApi(dados.valorRecebido) }
        : {}),
      ...(descricao ? { descricao } : {}),
    },
  })
}
