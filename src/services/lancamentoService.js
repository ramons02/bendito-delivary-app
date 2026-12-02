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

/**
 * Registra uma saída no dia exibido. A tela envia o código da categoria e o da
 * origem do recurso, e o servidor define o horário, a origem do lançamento e o
 * identificador. Na sangria a origem é sempre a gaveta.
 */
export function registrarSaida(diaId, dados) {
  const descricao = (dados.descricao ?? '').trim()
  const origemRecurso = dados.categoria === 'SANGRIA' ? 'GAVETA' : dados.origemRecurso
  return requisitar(`/api/v1/dias/${diaId}/lancamentos`, {
    metodo: 'POST',
    corpo: {
      tipo: 'SAIDA',
      valor: valorParaApi(dados.valor),
      categoria: dados.categoria,
      ...(origemRecurso ? { origemRecurso } : {}),
      ...(descricao ? { descricao } : {}),
    },
  })
}

/**
 * Movimentações do dia, da mais recente para a mais antiga, junto do estado do
 * dia lido no mesmo instante. Devolve `{ diaId, estado, itens }`. A falha chega
 * como ErroApi, com o status preservado para a tela decidir entre recarregar o
 * dia (404) e avisar que a listagem não foi atualizada.
 */
export async function listar(diaId) {
  const dados = await requisitar(
    `/api/v1/dias/${encodeURIComponent(String(diaId))}/lancamentos`
  )
  return {
    diaId: dados?.diaId ?? null,
    estado: dados?.estado ?? null,
    itens: Array.isArray(dados?.itens) ? dados.itens : [],
  }
}

/**
 * Estorna uma movimentação do dia exibido. Não envia corpo: o servidor grava a
 * data e a hora do estorno e devolve o lançamento estornado. A falha chega como
 * ErroApi, com o status e a mensagem preservados para a tela distinguir o dia
 * encerrado, o dia ou a movimentação não encontrados e a já estornada.
 */
export function estornar(diaId, lancamentoId) {
  const dia = encodeURIComponent(String(diaId))
  const lancamento = encodeURIComponent(String(lancamentoId))
  return requisitar(`/api/v1/dias/${dia}/lancamentos/${lancamento}/estorno`, { metodo: 'POST' })
}
