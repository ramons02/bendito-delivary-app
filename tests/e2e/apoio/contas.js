import { expect } from '@playwright/test'
import {
  LOGIN_BLOQUEADO,
  MAX_TENTATIVAS,
  SEGUNDOS_BLOQUEIO,
  SENHA_TESTE,
  USUARIO_TESTE,
} from './sessao.js'

/**
 * Contas do administrador na API simulada, pelo contrato `api-contas.md`. A
 * esteira do app não sobe a API nem o banco, então as rotas de
 * `/api/v1/contas` e `/api/v1/minha-conta` são respondidas aqui, com as
 * mesmas regras, a mesma ordem e as mesmas mensagens do servidor. A conta da
 * sessão é a de `USUARIO_TESTE` (id 1), com a senha de teste da simulação da
 * sessão, que não é segredo de nenhum ambiente. A senha atual errada em Minha
 * conta usa a contagem de tentativas e o bloqueio do estado da sessão
 * (`apoio/sessao.js`), como o servidor faz com o login.
 */
const CONTAS = '/api/v1/contas'
const MINHA_CONTA = '/api/v1/minha-conta'
const MAIOR_LONG = 9223372036854775807n
const LIMITE_CONTAS = 50

export const MENSAGENS_CONTA = {
  USUARIO_OBRIGATORIO: 'Informe o usuário.',
  USUARIO_LONGO: 'O usuário pode ter no máximo 60 caracteres.',
  USUARIO_EM_USO: 'Este usuário já está em uso.',
  USUARIO_IGUAL_AO_ATUAL: 'Informe um usuário diferente do atual.',
  SENHA_OBRIGATORIA: 'Informe a senha.',
  SENHA_CURTA: 'A senha precisa ter ao menos 8 caracteres.',
  SENHA_LONGA: 'A senha é longa demais.',
  CONFIRMACAO_DIFERENTE: 'A confirmação precisa ser igual à senha.',
  SENHA_ATUAL_OBRIGATORIA: 'Informe a senha atual.',
  SENHA_ATUAL_INCORRETA: 'Senha atual incorreta.',
  SENHA_NOVA_IGUAL_A_ATUAL: 'A senha nova precisa ser diferente da atual.',
  CORPO_INVALIDO: 'Não foi possível ler o pedido.',
  DESATIVAR_PROPRIA: 'Você não pode desativar a sua própria conta.',
  REDEFINIR_PROPRIA: 'Para trocar a sua senha, use Minha conta.',
  LIMITE_DE_CONTAS: 'O limite de 50 contas foi atingido.',
  CONTA_NAO_ENCONTRADA: 'Conta não encontrada.',
}

/** Conta como a simulação guarda, com a senha como digitada (só nesta simulação). */
export function criarConta(extra = {}) {
  return {
    id: 2,
    usuario: 'caixa',
    senha: 'senha-do-caixa',
    ativa: true,
    ultimoAcesso: null,
    ...extra,
  }
}

/**
 * Estado das contas: a conta da sessão primeiro, mais as contas semeadas pelo
 * teste. Cada pedido fica em `pedidos`, e cada encerramento de sessões de uma
 * conta, em `sessoesEncerradas`.
 */
export function criarEstadoContas(extras = []) {
  const contas = [
    {
      id: 1,
      usuario: USUARIO_TESTE,
      senha: SENHA_TESTE,
      ativa: true,
      ultimoAcesso: '2026-12-04T09:12:00-03:00',
    },
    ...extras.map((conta) => ({ ...conta })),
  ]
  return {
    contas,
    idPropria: 1,
    proximoId: contas.reduce((maior, conta) => Math.max(maior, conta.id), 0) + 1,
    pedidos: [],
    sessoesEncerradas: [],
  }
}

function json(corpo, status) {
  return { status, contentType: 'application/json', body: JSON.stringify(corpo) }
}

function recusaDeCampo(campo, mensagem) {
  return json({ message: `[${campo}] ${mensagem}`, severity: 'WARNING', status: 400 }, 400)
}

function recusaDeRegra(mensagem) {
  return json({ message: mensagem, severity: 'WARNING', status: 422 }, 422)
}

function recusaApi(mensagem, status) {
  return json({ sucesso: false, mensagem, dados: null, erros: [mensagem] }, status)
}

const naoEncontrada = () => recusaApi(MENSAGENS_CONTA.CONTA_NAO_ENCONTRADA, 404)

function recusaBloqueio(segundos) {
  return {
    ...recusaApi(LOGIN_BLOQUEADO, 429),
    headers: { 'Retry-After': String(segundos), 'Cache-Control': 'no-store' },
  }
}

function idDaRota(texto) {
  if (!/^[0-9]+$/.test(texto)) return null
  const valor = BigInt(texto)
  return valor <= MAIOR_LONG ? Number(valor) : null
}

const texto = (valor) => (typeof valor === 'string' ? valor : '')
const bytes = (valor) => new TextEncoder().encode(valor).length

function erroUsuario(usuario) {
  const aparado = texto(usuario).trim()
  if (!aparado) return MENSAGENS_CONTA.USUARIO_OBRIGATORIO
  if ([...aparado].length > 60) return MENSAGENS_CONTA.USUARIO_LONGO
  return null
}

function erroSenha(senha) {
  const valor = texto(senha)
  if (!valor) return MENSAGENS_CONTA.SENHA_OBRIGATORIA
  if ([...valor].length < 8) return MENSAGENS_CONTA.SENHA_CURTA
  if (bytes(valor) > 72) return MENSAGENS_CONTA.SENHA_LONGA
  return null
}

/** Primeira recusa de campo, na ordem da lista `[campo, mensagem ou nulo]`. */
function primeiraRecusa(regras) {
  const encontrada = regras.find(([, mensagem]) => mensagem)
  return encontrada ? recusaDeCampo(encontrada[0], encontrada[1]) : null
}

const normalizar = (usuario) => texto(usuario).trim().toLowerCase()

function paraDto(estado, conta) {
  return {
    id: conta.id,
    usuario: conta.usuario,
    ativa: conta.ativa,
    ultimoAcesso: conta.ultimoAcesso,
    propria: conta.id === estado.idPropria,
  }
}

function usuarioEmUso(estado, usuario, idIgnorado) {
  return estado.contas.some((conta) => conta.id !== idIgnorado && conta.usuario === usuario)
}

/**
 * Bloqueio e senha atual, como o servidor: durante o bloqueio nada é
 * conferido; a senha errada conta a tentativa e a quinta bloqueia; a certa
 * zera a contagem. Devolve a recusa pronta ou `null`.
 */
function conferirSenhaAtual(sessao, conta, senhaAtual) {
  if (sessao.bloqueadoAte > sessao.relogio) {
    return recusaBloqueio(Math.max(1, Math.ceil((sessao.bloqueadoAte - sessao.relogio) / 1000)))
  }
  if (senhaAtual !== conta.senha) {
    const falhas = sessao.falhasSeguidas + 1
    if (falhas >= MAX_TENTATIVAS) {
      sessao.falhasSeguidas = 0
      sessao.bloqueadoAte = sessao.relogio + SEGUNDOS_BLOQUEIO * 1000
      return recusaBloqueio(SEGUNDOS_BLOQUEIO)
    }
    sessao.falhasSeguidas = falhas
    return recusaDeCampo('senhaAtual', MENSAGENS_CONTA.SENHA_ATUAL_INCORRETA)
  }
  sessao.falhasSeguidas = 0
  return null
}

function minhaContaSimulada(estado, { metodo, resto, corpo }) {
  const contas = estado.contas
  const propria = contas.contas.find((conta) => conta.id === contas.idPropria)
  if (metodo !== 'PUT' || (resto !== '/senha' && resto !== '/usuario')) {
    return recusaApi('Método não permitido neste endereço.', 405)
  }
  if (corpo === null) return json({ message: MENSAGENS_CONTA.CORPO_INVALIDO, status: 400 }, 400)

  if (resto === '/senha') {
    const recusa = primeiraRecusa([
      ['senhaAtual', texto(corpo.senhaAtual) ? null : MENSAGENS_CONTA.SENHA_ATUAL_OBRIGATORIA],
      ['senhaNova', erroSenha(corpo.senhaNova)],
      [
        'confirmacao',
        texto(corpo.senhaNova) !== texto(corpo.confirmacao)
          ? MENSAGENS_CONTA.CONFIRMACAO_DIFERENTE
          : null,
      ],
    ])
    if (recusa) return recusa
    const senha = conferirSenhaAtual(estado.sessao, propria, corpo.senhaAtual)
    if (senha) return senha
    if (corpo.senhaNova === corpo.senhaAtual) {
      return recusaDeCampo('senhaNova', MENSAGENS_CONTA.SENHA_NOVA_IGUAL_A_ATUAL)
    }
    propria.senha = corpo.senhaNova
    contas.sessoesEncerradas.push({ conta: propria.id, outras: true })
    return { status: 204, body: '' }
  }

  const recusa = primeiraRecusa([
    ['usuario', erroUsuario(corpo.usuario)],
    ['senhaAtual', texto(corpo.senhaAtual) ? null : MENSAGENS_CONTA.SENHA_ATUAL_OBRIGATORIA],
  ])
  if (recusa) return recusa
  const senha = conferirSenhaAtual(estado.sessao, propria, corpo.senhaAtual)
  if (senha) return senha
  const novo = normalizar(corpo.usuario)
  if (novo === propria.usuario) {
    return recusaDeCampo('usuario', MENSAGENS_CONTA.USUARIO_IGUAL_AO_ATUAL)
  }
  if (usuarioEmUso(contas, novo, propria.id)) {
    return recusaDeCampo('usuario', MENSAGENS_CONTA.USUARIO_EM_USO)
  }
  propria.usuario = novo
  contas.sessoesEncerradas.push({ conta: propria.id, outras: true })
  return json({ usuario: novo }, 200)
}

/** Resposta da simulação para um pedido de contas ou de Minha conta. */
export function contasSimuladas(estado, { metodo, caminho, corpo }) {
  const contas = estado.contas
  if (caminho.startsWith(MINHA_CONTA)) {
    return minhaContaSimulada(estado, { metodo, resto: caminho.slice(MINHA_CONTA.length), corpo })
  }

  const resto = caminho.slice(CONTAS.length)
  if (resto === '' || resto === '/') {
    if (metodo === 'GET') {
      const lista = [...contas.contas]
        .sort((a, b) => a.usuario.localeCompare(b.usuario, 'pt-BR') || a.id - b.id)
        .map((conta) => paraDto(contas, conta))
      return json(lista, 200)
    }
    if (metodo === 'POST') {
      if (corpo === null) return json({ message: MENSAGENS_CONTA.CORPO_INVALIDO, status: 400 }, 400)
      const recusa = primeiraRecusa([
        ['usuario', erroUsuario(corpo.usuario)],
        ['senha', erroSenha(corpo.senha)],
        [
          'confirmacao',
          texto(corpo.senha) !== texto(corpo.confirmacao)
            ? MENSAGENS_CONTA.CONFIRMACAO_DIFERENTE
            : null,
        ],
      ])
      if (recusa) return recusa
      const usuario = normalizar(corpo.usuario)
      if (usuarioEmUso(contas, usuario, null)) {
        return recusaDeCampo('usuario', MENSAGENS_CONTA.USUARIO_EM_USO)
      }
      if (contas.contas.length >= LIMITE_CONTAS) {
        return recusaDeRegra(MENSAGENS_CONTA.LIMITE_DE_CONTAS)
      }
      const conta = {
        id: contas.proximoId,
        usuario,
        senha: corpo.senha,
        ativa: true,
        ultimoAcesso: null,
      }
      contas.proximoId += 1
      contas.contas.push(conta)
      return json(paraDto(contas, conta), 201)
    }
    return recusaApi('Método não permitido neste endereço.', 405)
  }

  const partes = /^\/([^/]+)\/(senha|desativacao|reativacao)$/.exec(resto)
  if (!partes) return recusaApi('Recurso não encontrado.', 404)
  const [, idTexto, acao] = partes
  const esperado = acao === 'senha' ? 'PUT' : 'POST'
  if (metodo !== esperado) return recusaApi('Método não permitido neste endereço.', 405)
  const id = idDaRota(decodeURIComponent(idTexto))
  if (id === null) return naoEncontrada()

  if (acao === 'senha') {
    if (corpo === null) return json({ message: MENSAGENS_CONTA.CORPO_INVALIDO, status: 400 }, 400)
    const recusa = primeiraRecusa([
      ['senha', erroSenha(corpo.senha)],
      [
        'confirmacao',
        texto(corpo.senha) !== texto(corpo.confirmacao)
          ? MENSAGENS_CONTA.CONFIRMACAO_DIFERENTE
          : null,
      ],
    ])
    if (recusa) return recusa
  }

  const conta = contas.contas.find((item) => item.id === id)
  if (!conta) return naoEncontrada()

  if (acao === 'senha') {
    if (conta.id === contas.idPropria) return recusaDeRegra(MENSAGENS_CONTA.REDEFINIR_PROPRIA)
    conta.senha = corpo.senha
    contas.sessoesEncerradas.push({ conta: conta.id, outras: false })
    return { status: 204, body: '' }
  }
  if (acao === 'desativacao') {
    if (conta.id === contas.idPropria) return recusaDeRegra(MENSAGENS_CONTA.DESATIVAR_PROPRIA)
    if (conta.ativa) {
      conta.ativa = false
      contas.sessoesEncerradas.push({ conta: conta.id, outras: false })
    }
    return json(paraDto(contas, conta), 200)
  }
  conta.ativa = true
  return json(paraDto(contas, conta), 200)
}

function corpoDoPedido(requisicao) {
  try {
    return requisicao.postDataJSON() ?? {}
  } catch {
    return null
  }
}

/**
 * Atende as rotas de contas: registra o pedido, deixa o teste responder antes
 * (`responderContas`, que devolve a resposta pronta ou `'abortada'`) e, sem
 * resposta dele, usa a simulação. Devolve `true` quando a rota era de contas.
 */
export async function atenderContas(rota, estado, responderContas) {
  const requisicao = rota.request()
  const caminho = new URL(requisicao.url()).pathname
  if (!caminho.startsWith(CONTAS) && !caminho.startsWith(MINHA_CONTA)) return false
  const metodo = requisicao.method()
  const corpo = metodo === 'GET' ? undefined : corpoDoPedido(requisicao)
  const pedido = { metodo, caminho, corpo }
  estado.contas.pedidos.push(pedido)
  if (responderContas) {
    const resposta = await responderContas({ pedido, estado, rota })
    if (resposta === 'abortada') return true
    if (resposta) {
      await rota.fulfill(resposta)
      return true
    }
  }
  await rota.fulfill(contasSimuladas(estado, pedido))
  return true
}

/** Pedidos de contas feitos pela tela, com o método e o caminho. */
export function pedidosDeContas(estado, metodo) {
  return estado.contas.pedidos.filter((pedido) => !metodo || pedido.metodo === metodo)
}

/** Abre a tela Configuração pelo topo do sistema. */
export async function abrirConfiguracao(page) {
  await page.goto('/')
  await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Seções' })
    .getByRole('button', { name: 'Configuração' })
    .click()
  await expect(page.getByRole('heading', { level: 2, name: 'Configuração' })).toBeVisible()
}
