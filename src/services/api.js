const ENDERECO_API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

/**
 * Erro devolvido pela API. O campo é reconhecido pelo prefixo `[campo]` que o
 * GlobalExceptionHandler acrescenta à mensagem dos erros de validação. As
 * recusas de dia usam o formato ApiResponse, com a mensagem em `mensagem`.
 */
export class ErroApi extends Error {
  constructor(status, corpo) {
    const mensagem =
      corpo?.mensagem ?? corpo?.message ?? 'Não foi possível concluir a operação.'
    super(mensagem)
    this.name = 'ErroApi'
    this.status = status
    this.corpo = corpo
    const encontrado = /^\[([^\]]+)\]\s*(.*)$/.exec(mensagem)
    this.campo = encontrado ? encontrado[1] : null
    this.mensagemCampo = encontrado ? encontrado[2] : mensagem
  }
}

export function caminhoApi(caminho) {
  return `${ENDERECO_API}${caminho}`
}

export async function requisitar(caminho, { metodo = 'GET', corpo } = {}) {
  const temCorpo = corpo !== undefined
  let resposta
  try {
    resposta = await fetch(caminhoApi(caminho), {
      method: metodo,
      headers: {
        Accept: 'application/json',
        ...(temCorpo ? { 'Content-Type': 'application/json' } : {}),
      },
      body: temCorpo ? JSON.stringify(corpo) : undefined,
    })
  } catch {
    throw new ErroApi(0, {
      mensagem:
        'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.',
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
    throw new ErroApi(resposta.status, dados)
  }
  return dados
}
