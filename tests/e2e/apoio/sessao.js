import { expect } from '@playwright/test'

/**
 * Sessão do administrador na API simulada (HU-013). A esteira do app não sobe
 * a API nem o banco, então a sessão é simulada como as demais rotas: a
 * credencial de teste abaixo vale só nesta simulação e não é segredo de
 * nenhum ambiente. Por padrão a sessão já está ativa, e os testes das specs
 * 001 a 011 entram direto no sistema depois da tela de espera.
 */
export const USUARIO_TESTE = 'admin'
export const SENHA_TESTE = 'senha-de-teste'
export const SEGUNDOS_SESSAO = 28800

const COOKIE = 'bf_sessao'
const CODIGO_SIMULADO = 'Q2hhdmVEZVNlc3Nhb1NpbXVsYWRhUGFyYVRlc3Rlc0EwMQ'

function json(corpo, status) {
  return { status, contentType: 'application/json', body: JSON.stringify(corpo) }
}

function erroApi(mensagem, status) {
  return json({ sucesso: false, mensagem, dados: null, erros: [mensagem] }, status)
}

export const NAO_AUTENTICADO = 'Faça o login para continuar.'

/** Recusa das rotas protegidas sem sessão, como o filtro da API. */
export function recusaSemSessao() {
  return {
    ...erroApi(NAO_AUTENTICADO, 401),
    headers: { 'Cache-Control': 'no-store' },
  }
}

export function criarEstadoSessao({
  sessaoAtiva = true,
  segundosRestantes = SEGUNDOS_SESSAO,
} = {}) {
  return { ativa: sessaoAtiva, segundosRestantes, pedidos: [] }
}

function corpoDoPedido(requisicao) {
  try {
    return requisicao.postDataJSON() ?? {}
  } catch {
    return null
  }
}

/** Resposta da simulação para `POST`, `GET` e `DELETE` em `/api/v1/sessao`. */
export function sessaoSimulada(sessao, metodo, corpo) {
  if (metodo === 'GET') {
    if (!sessao.ativa) return recusaSemSessao()
    return json({ usuario: USUARIO_TESTE, segundosRestantes: sessao.segundosRestantes }, 200)
  }

  if (metodo === 'DELETE') {
    sessao.ativa = false
    return {
      status: 204,
      body: '',
      headers: {
        'Set-Cookie': `${COOKIE}=; Max-Age=0; Path=/api; HttpOnly; SameSite=Strict`,
      },
    }
  }

  if (metodo === 'POST') {
    if (corpo === null) return erroApi('Corpo da requisição inválido.', 400)
    const usuario = typeof corpo.usuario === 'string' ? corpo.usuario.trim() : ''
    const senha = typeof corpo.senha === 'string' ? corpo.senha : ''
    if (!usuario || !senha) {
      const campo = !usuario ? 'usuario' : 'senha'
      return json(
        { message: `[${campo}] Informe o usuário e a senha.`, severity: 'WARNING', status: 400 },
        400
      )
    }
    if (usuario.toLowerCase() !== USUARIO_TESTE || senha !== SENHA_TESTE) {
      return erroApi('Usuário ou senha incorretos.', 401)
    }
    sessao.ativa = true
    sessao.segundosRestantes = SEGUNDOS_SESSAO
    return {
      ...json({ usuario: USUARIO_TESTE, segundosRestantes: SEGUNDOS_SESSAO }, 200),
      headers: {
        'Set-Cookie': `${COOKIE}=${CODIGO_SIMULADO}; Max-Age=${SEGUNDOS_SESSAO}; Path=/api; HttpOnly; SameSite=Strict`,
        'Cache-Control': 'no-store',
      },
    }
  }

  return erroApi('Método não permitido neste endereço.', 405)
}

/**
 * Atende a rota de sessão: registra o pedido, deixa o teste responder antes
 * (`responderSessao`) e, sem resposta dele, usa a simulação. Devolve `true`
 * quando a rota era de sessão.
 */
export async function atenderSessao(rota, estado, responderSessao) {
  const requisicao = rota.request()
  const caminho = new URL(requisicao.url()).pathname
  if (caminho !== '/api/v1/sessao') return false
  const metodo = requisicao.method()
  const corpo = metodo === 'POST' ? corpoDoPedido(requisicao) : undefined
  const pedido = { metodo, corpo }
  estado.sessao.pedidos.push(pedido)
  if (responderSessao) {
    const resposta = await responderSessao({ pedido, estado, rota })
    // 'abortada' indica que o teste já derrubou o pedido ou o deixou sem resposta.
    if (resposta === 'abortada') return true
    if (resposta) {
      await rota.fulfill(resposta)
      return true
    }
  }
  await rota.fulfill(sessaoSimulada(estado.sessao, metodo, corpo))
  return true
}

/** Abre o login pela página inicial, preenche e entra. */
export async function entrarPeloLogin(page, { usuario = USUARIO_TESTE, senha = SENHA_TESTE } = {}) {
  await page.getByRole('banner').getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Acesso ao caixa' })).toBeVisible()
  await page.getByLabel('Usuário').fill(usuario)
  await page.getByLabel('Senha', { exact: true }).fill(senha)
  await page
    .getByRole('form', { name: 'Acesso ao caixa' })
    .getByRole('button', { name: 'Entrar' })
    .click()
}

/** Pedidos de sessão de um método. */
export function pedidosDeSessao(estado, metodo) {
  return estado.sessao.pedidos.filter((pedido) => !metodo || pedido.metodo === metodo)
}
