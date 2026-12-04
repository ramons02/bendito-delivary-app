import { caminhoApi, requisicao } from './http.js'

export { caminhoApi }

/** Segundos do `Retry-After`, inteiros e no mínimo 1. */
function segundosDoRetryAfter(cabecalhos) {
  const valor = Number(cabecalhos?.get?.('Retry-After'))
  return Number.isFinite(valor) && valor > 0 ? Math.max(1, Math.ceil(valor)) : 1
}

/**
 * Erro devolvido pela API. O campo é reconhecido pelo prefixo `[campo]` que o
 * GlobalExceptionHandler acrescenta à mensagem dos erros de validação. As
 * recusas de dia usam o formato ApiResponse, com a mensagem em `mensagem`. No
 * `429`, `segundosBloqueio` traz os segundos do `Retry-After`, inteiros e no
 * mínimo 1; nos demais status, fica nulo.
 */
export class ErroApi extends Error {
  constructor(status, corpo, cabecalhos) {
    const mensagem = corpo?.mensagem ?? corpo?.message ?? 'Não foi possível concluir a operação.'
    super(mensagem)
    this.name = 'ErroApi'
    this.status = status
    this.corpo = corpo
    const encontrado = /^\[([^\]]+)\]\s*(.*)$/.exec(mensagem)
    this.campo = encontrado ? encontrado[1] : null
    this.mensagemCampo = encontrado ? encontrado[2] : mensagem
    this.segundosBloqueio = status === 429 ? segundosDoRetryAfter(cabecalhos) : null
  }
}

/**
 * Pedido em JSON pelo cliente único `http.js`, que leva o cookie da sessão.
 * Devolve o corpo lido; a falha chega como ErroApi, com o status preservado
 * (zero na falha de rede).
 */
export async function requisitar(caminho, { metodo = 'GET', corpo } = {}) {
  let resposta
  try {
    resposta = await requisicao(caminho, { metodo, corpo })
  } catch {
    throw new ErroApi(0, {
      mensagem: 'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.',
    })
  }

  const texto = await resposta.text()
  let dados = null
  if (texto) {
    try {
      dados = JSON.parse(texto)
    } catch {
      dados = null
    }
  }

  if (!resposta.ok) {
    throw new ErroApi(resposta.status, dados, resposta.headers)
  }
  return dados
}
