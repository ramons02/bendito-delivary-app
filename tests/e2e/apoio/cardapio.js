import { expect } from '@playwright/test'

/**
 * Cardápio na API simulada (HU-014), pelo contrato `api-cardapio.md`. A
 * esteira do app não sobe a API nem o banco, então as rotas de
 * `/api/v1/itens-cardapio` são respondidas aqui, com as mesmas regras e
 * mensagens do servidor: corpo primeiro (nome, depois preço), depois o
 * identificador e a existência do item, depois o nome repetido. Os itens
 * ficam no estado do teste, que sobrevive à recarga da página.
 */
const CAMINHO = '/api/v1/itens-cardapio'
const MAIOR_LONG = 9223372036854775807n

export const MENSAGENS = {
  NOME_OBRIGATORIO: 'Informe o nome do item.',
  NOME_LONGO: 'O nome do item deve ter no máximo 60 caracteres.',
  NOME_REPETIDO: 'Já existe um item com esse nome.',
  PRECO_INVALIDO: 'Informe um preço válido, em reais.',
  PRECO_CASAS_DECIMAIS: 'Use no máximo duas casas decimais.',
  PRECO_MAIOR_QUE_ZERO: 'Informe um preço maior que zero.',
  PRECO_ACIMA_DO_LIMITE: 'O preço deve ser de no máximo R$ 99.999,99.',
  INATIVOS_INVALIDO: 'Informe true ou false.',
  ITEM_NAO_ENCONTRADO: 'Item do cardápio não encontrado.',
}

/** Item no formato que a API devolve, com o preço em texto de duas casas. */
export function criarItem(extra = {}) {
  return { id: 1, nome: 'Marmita grande', preco: '28.00', ativo: true, ...extra }
}

export function criarEstadoCardapio(itens = []) {
  const copia = itens.map((item) => ({ ...item }))
  return {
    itens: copia,
    proximoId: copia.reduce((maior, item) => Math.max(maior, item.id), 0) + 1,
    pedidos: [],
  }
}

function json(corpo, status) {
  return { status, contentType: 'application/json', body: JSON.stringify(corpo) }
}

function recusaDeCampo(campo, mensagem) {
  return json(
    {
      message: `[${campo}] ${mensagem}`,
      severity: 'WARNING',
      timestamp: '2026-12-01T10:15:00',
      status: 400,
    },
    400
  )
}

function recusaApi(mensagem, status) {
  return json({ sucesso: false, mensagem, dados: null, erros: [mensagem] }, status)
}

function naoEncontrado() {
  return recusaApi(MENSAGENS.ITEM_NAO_ENCONTRADO, 404)
}

/** Identificador do caminho como a API confere: dígitos ASCII dentro do alcance de `Long`. */
function idDaRota(texto) {
  if (!/^[0-9]+$/.test(texto)) return null
  const valor = BigInt(texto)
  return valor <= MAIOR_LONG ? Number(valor) : null
}

function aparar(valor) {
  if (typeof valor !== 'string') return null
  const texto = valor.trim()
  return texto ? texto : null
}

/** Primeira recusa do corpo, na ordem do contrato, ou a entrada normalizada. */
function conferirCorpo(corpo) {
  const nome = aparar(corpo?.nome)
  const preco = aparar(corpo?.preco)
  if (!nome) return { recusa: recusaDeCampo('nome', MENSAGENS.NOME_OBRIGATORIO) }
  if ([...nome].length > 60) return { recusa: recusaDeCampo('nome', MENSAGENS.NOME_LONGO) }
  if (!preco || !/^-?[0-9]+(\.[0-9]*)?$/.test(preco)) {
    return { recusa: recusaDeCampo('preco', MENSAGENS.PRECO_INVALIDO) }
  }
  if ((preco.split('.')[1] ?? '').length > 2) {
    return { recusa: recusaDeCampo('preco', MENSAGENS.PRECO_CASAS_DECIMAIS) }
  }
  const numero = Number(preco)
  if (numero <= 0) return { recusa: recusaDeCampo('preco', MENSAGENS.PRECO_MAIOR_QUE_ZERO) }
  if (numero > 99999.99) {
    return { recusa: recusaDeCampo('preco', MENSAGENS.PRECO_ACIMA_DO_LIMITE) }
  }
  return { nome, preco: numero.toFixed(2) }
}

function nomeRepetido(estado, nome, idIgnorado) {
  const chave = nome.toLowerCase()
  return estado.itens.some((item) => item.id !== idIgnorado && item.nome.toLowerCase() === chave)
}

/**
 * Resposta da simulação para um pedido do cardápio. `pedido` traz o método, o
 * caminho, os parâmetros e o corpo. Rotas fora do contrato, como `DELETE` e a
 * antiga troca de situação, são recusadas sem efeito.
 */
export function cardapioSimulado(estado, { metodo, caminho, parametros, corpo }) {
  const cardapio = estado.cardapio
  const resto = caminho.slice(CAMINHO.length)

  if (resto === '' || resto === '/') {
    if (metodo === 'GET') {
      const inativos = parametros.get('inativos')
      if (inativos !== null && inativos !== 'true' && inativos !== 'false') {
        return recusaDeCampo('inativos', MENSAGENS.INATIVOS_INVALIDO)
      }
      const itens = [...cardapio.itens].sort((a, b) => a.id - b.id)
      return json(inativos === 'true' ? itens : itens.filter((item) => item.ativo), 200)
    }
    if (metodo === 'POST') {
      const entrada = conferirCorpo(corpo)
      if (entrada.recusa) return entrada.recusa
      if (nomeRepetido(cardapio, entrada.nome, null)) {
        return recusaDeCampo('nome', MENSAGENS.NOME_REPETIDO)
      }
      const item = { id: cardapio.proximoId, nome: entrada.nome, preco: entrada.preco, ativo: true }
      cardapio.proximoId += 1
      cardapio.itens.push(item)
      return json(item, 201)
    }
    return recusaApi('Método não permitido neste endereço.', 405)
  }

  const partes = /^\/([^/]+)(?:\/(inativar|reativar))?$/.exec(resto)
  if (!partes) return recusaApi('Recurso não encontrado.', 404)
  const [, idTexto, acao] = partes
  const id = idDaRota(decodeURIComponent(idTexto))
  const existente = () => cardapio.itens.find((item) => item.id === id)

  if (acao) {
    if (metodo !== 'PATCH') return recusaApi('Método não permitido neste endereço.', 405)
    const item = id === null ? null : existente()
    if (!item) return naoEncontrado()
    item.ativo = acao === 'reativar'
    return json(item, 200)
  }

  if (metodo === 'GET') {
    const item = id === null ? null : existente()
    return item ? json(item, 200) : naoEncontrado()
  }

  if (metodo === 'PUT') {
    const entrada = conferirCorpo(corpo)
    if (entrada.recusa) return entrada.recusa
    const item = id === null ? null : existente()
    if (!item) return naoEncontrado()
    if (nomeRepetido(cardapio, entrada.nome, item.id)) {
      return recusaDeCampo('nome', MENSAGENS.NOME_REPETIDO)
    }
    item.nome = entrada.nome
    item.preco = entrada.preco
    return json(item, 200)
  }

  return recusaApi('Método não permitido neste endereço.', 405)
}

function corpoDoPedido(requisicao) {
  try {
    return requisicao.postDataJSON() ?? {}
  } catch {
    return null
  }
}

/**
 * Atende a rota do cardápio: registra o pedido, deixa o teste responder antes
 * (`responderCardapio`) e, sem resposta dele, usa a simulação. Devolve `true`
 * quando a rota era do cardápio.
 */
export async function atenderCardapio(rota, estado, responderCardapio) {
  const requisicao = rota.request()
  const endereco = new URL(requisicao.url())
  const caminho = endereco.pathname
  if (caminho !== CAMINHO && !caminho.startsWith(`${CAMINHO}/`)) return false
  const metodo = requisicao.method()
  const corpo = metodo === 'POST' || metodo === 'PUT' ? corpoDoPedido(requisicao) : undefined
  const pedido = { metodo, caminho, parametros: endereco.searchParams, corpo }
  estado.cardapio.pedidos.push(pedido)
  if (responderCardapio) {
    const resposta = await responderCardapio({ pedido, estado, rota })
    // 'abortada' indica que o teste já derrubou o pedido, simulando a falha de rede.
    if (resposta === 'abortada') return true
    if (resposta) {
      await rota.fulfill(resposta)
      return true
    }
  }
  await rota.fulfill(cardapioSimulado(estado, pedido))
  return true
}

/** Pedidos do cardápio de um método. */
export function pedidosDoCardapio(estado, metodo) {
  return estado.cardapio.pedidos.filter((pedido) => !metodo || pedido.metodo === metodo)
}

/** Falha simulada do servidor, no formato `ApiResponse`. */
export function falhaDoServidor() {
  return recusaApi('Erro interno. Tente novamente em instantes.', 500)
}

/** Recusa simulada de item não encontrado, para os casos que a tela provoca por interceptação. */
export function itemNaoEncontrado() {
  return naoEncontrado()
}

/** Recusa simulada de campo, como o GlobalExceptionHandler devolve. */
export function recusaSimuladaDeCampo(campo, mensagem) {
  return recusaDeCampo(campo, mensagem)
}

/** Abre a aba Cardápio a partir da tela do dia e espera a lista ou a mensagem de vazio. */
export async function abrirCardapio(page) {
  await page.goto('/')
  await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
  await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Itens do cardápio' })).toBeVisible()
  await expect(page.getByText('Carregando o cardápio...')).toHaveCount(0)
}

/** Formulário do item novo. */
export function formularioNovo(page) {
  return page.getByRole('form', { name: 'Novo item do cardápio' })
}

export async function cadastrar(page, nome, preco) {
  const formulario = formularioNovo(page)
  await formulario.getByLabel('Nome do item').fill(nome)
  await formulario.getByLabel('Preço').fill(preco)
  await formulario.getByRole('button', { name: 'Adicionar ao cardápio' }).click()
}

/** Lista dos itens do cardápio. */
export function listaDoCardapio(page) {
  return page.getByRole('list', { name: 'Itens do cardápio' })
}

/** Linha de um item pelo nome exato. */
export function linhaDoItem(page, nome) {
  return listaDoCardapio(page)
    .getByRole('listitem')
    .filter({ has: page.getByText(nome, { exact: true }) })
}

/** Linha que está com a edição aberta. */
export function linhaEmEdicao(page) {
  return listaDoCardapio(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('button', { name: 'Salvar' }) })
}

/** Abre a edição do item pelo nome e devolve a linha em edição. */
export async function abrirEdicao(page, nome) {
  await linhaDoItem(page, nome).getByRole('button', { name: 'Editar' }).click()
  const edicao = linhaEmEdicao(page)
  await expect(edicao.getByLabel('Nome')).toHaveValue(nome)
  return edicao
}

/** Nomes da lista na ordem da tela. */
export async function nomesDaLista(page) {
  return listaDoCardapio(page).locator('li strong').allTextContents()
}

/** A página não rola na horizontal. */
export async function semRolagemHorizontal(page) {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(sobra).toBeLessThanOrEqual(0)
}
