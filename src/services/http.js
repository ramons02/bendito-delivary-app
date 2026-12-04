/**
 * Cliente HTTP único da tela. Todo pedido leva o cookie da sessão
 * (`credentials: 'include'`) e sai do endereço base de `VITE_API_URL`. A tela
 * nunca lê o cookie. Um `401` de qualquer caminho fora de `/api/v1/sessao`
 * avisa a `App` que a sessão foi perdida; o serviço chamador recebe a
 * resposta e trata o status.
 */

const CAMINHO_SESSAO = '/api/v1/sessao'

let avisoSessaoPerdida = null

function enderecoBase() {
  return (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
}

export function caminhoApi(caminho) {
  return `${enderecoBase()}${caminho}`
}

/**
 * Registra a função chamada a cada `401` fora das rotas de sessão. Devolve a
 * função que desliga o aviso.
 */
export function registrarAvisoSessaoPerdida(funcao) {
  avisoSessaoPerdida = funcao
  return () => {
    if (avisoSessaoPerdida === funcao) avisoSessaoPerdida = null
  }
}

function ehCaminhoDeSessao(caminho) {
  const semConsulta = String(caminho).split('?')[0]
  return semConsulta === CAMINHO_SESSAO
}

/**
 * Faz o pedido e devolve a resposta. A falha de rede rejeita como o `fetch`.
 * `corpo`, quando presente, vai em JSON.
 */
export async function requisicao(caminho, { metodo = 'GET', corpo, aceitar } = {}) {
  const temCorpo = corpo !== undefined
  const resposta = await fetch(caminhoApi(caminho), {
    method: metodo,
    credentials: 'include',
    headers: {
      Accept: aceitar ?? 'application/json',
      ...(temCorpo ? { 'Content-Type': 'application/json' } : {}),
    },
    body: temCorpo ? JSON.stringify(corpo) : undefined,
  })
  if (resposta.status === 401 && !ehCaminhoDeSessao(caminho) && avisoSessaoPerdida) {
    avisoSessaoPerdida()
  }
  return resposta
}
