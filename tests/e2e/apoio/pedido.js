import { expect } from '@playwright/test'

/**
 * Registro de pedido na API simulada (HU-015), pelo contrato
 * `api-registrar-pedido.md`. A esteira do app não sobe a API, então a rota
 * `POST /api/v1/dias/{diaId}/pedidos` é respondida aqui, na ordem de
 * verificações do servidor: campos do corpo, dia, itens no cardápio, total
 * recalculado, e só então o número do pedido e a venda ligada. A venda entra
 * em `estado.vendas` com a origem `PEDIDO` e a descrição `Pedido N, <cliente>`,
 * e por isso aparece no resumo e na listagem das movimentações da simulação.
 */
const MAIOR_LONG = 9223372036854775807n
const TETO_CENTAVOS = 9999999

const CANAIS = ['WHATSAPP_BALCAO', 'TELEFONE', 'IFOOD', 'APP_PROPRIO', 'RAPPI_OUTROS']
const FORMAS = [
  'DINHEIRO',
  'PIX',
  'CARTAO_CREDITO',
  'CARTAO_DEBITO',
  'VOUCHER_VR',
  'PAGO_ONLINE_APP',
]

export const MENSAGENS_PEDIDO = {
  CLIENTE_OBRIGATORIO: 'Informe o nome do cliente.',
  CLIENTE_LONGO: 'O nome do cliente deve ter no máximo 60 caracteres.',
  TELEFONE_INVALIDO: 'Informe o telefone com DDD, 10 ou 11 números.',
  ITENS_OBRIGATORIOS: 'Adicione ao menos um item ao pedido.',
  ITEM_INVALIDO: 'Item do cardápio inválido.',
  QUANTIDADE_INVALIDA: 'A quantidade de cada item deve ser um número inteiro de 1 a 999.',
  ITEM_REPETIDO: 'O mesmo item aparece mais de uma vez no pedido.',
  ITEM_INDISPONIVEL: 'Um item escolhido não está mais disponível no cardápio.',
  TOTAL_INVALIDO: 'Informe o total do pedido.',
  TOTAL_ACIMA_DO_LIMITE: 'O total do pedido deve ser de no máximo R$ 99.999,99.',
  CANAL_OBRIGATORIO: 'Escolha o canal de venda.',
  CANAL_INVALIDO: 'Canal de venda inválido.',
  FORMA_OBRIGATORIA: 'Escolha a forma de pagamento.',
  FORMA_INVALIDA: 'Forma de pagamento inválida.',
  RECEBIDO_OBRIGATORIO: 'Informe quanto o cliente entregou, em reais.',
  RECEBIDO_SO_DINHEIRO: 'O valor recebido só vale para pagamento em dinheiro.',
  RECEBIDO_INVALIDO: 'Informe um valor recebido válido, em reais.',
  RECEBIDO_CASAS: 'Use no máximo duas casas decimais.',
  RECEBIDO_TETO: 'O valor recebido deve ser de no máximo R$ 99.999,99.',
  RECEBIDO_MENOR: 'O valor recebido é menor que o total do pedido.',
  OBSERVACAO_LONGA: 'A observação deve ter no máximo 100 caracteres.',
  PRECO_ALTERADO: 'O preço de algum item mudou. Confira o total e registre de novo.',
  DIA_NAO_ENCONTRADO: 'Dia não encontrado.',
  PEDIDO_NAO_ENCONTRADO: 'Pedido não encontrado.',
  DIA_ENCERRADO:
    'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.',
  PEDIDO_JA_CANCELADO: 'Este pedido já foi cancelado.',
  FALHA_ENVIO: 'Não foi possível registrar o pedido. Tente de novo.',
}

const M = MENSAGENS_PEDIDO

function json(corpo, status) {
  return { status, contentType: 'application/json', body: JSON.stringify(corpo) }
}

function recusaDeCampo(campo, mensagem) {
  return json(
    {
      message: `[${campo}] ${mensagem}`,
      severity: 'WARNING',
      timestamp: '2026-12-02T12:00:00',
      status: 400,
    },
    400
  )
}

function recusaApi(mensagem, status) {
  return json({ sucesso: false, mensagem, dados: null, erros: [mensagem] }, status)
}

/** Recusa simulada de campo, como o GlobalExceptionHandler devolve. */
export function recusaDoPedido(campo, mensagem) {
  return recusaDeCampo(campo, mensagem)
}

/** Recusa simulada no formato `ApiResponse`, como as de dia e de preço alterado. */
export function recusaGeralDoPedido(mensagem, status) {
  return recusaApi(mensagem, status)
}

/** Identificador como a API confere: dígitos ASCII dentro do alcance de `Long`. */
function idValido(valor) {
  if (typeof valor !== 'number' && typeof valor !== 'string') return null
  const texto = String(valor).trim()
  if (!/^[0-9]+$/.test(texto)) return null
  const numero = BigInt(texto)
  return numero <= MAIOR_LONG ? Number(numero) : null
}

function quantidadeValida(valor) {
  if (typeof valor !== 'number' && typeof valor !== 'string') return null
  const texto = String(valor).trim()
  if (!/^[0-9]+$/.test(texto)) return null
  const numero = Number(texto)
  return numero >= 1 && numero <= 999 ? numero : null
}

function aparado(valor) {
  if (valor === null || valor === undefined) return ''
  return String(valor).trim()
}

/** Texto decimal em centavos, ou `null` no formato inválido; `casas` quando passa de duas. */
function decimal(texto) {
  if (!/^-?[0-9]+(\.[0-9]*)?$/.test(texto)) return { invalido: true }
  if ((texto.split('.')[1] ?? '').length > 2) return { casas: true }
  const [inteiros, casas = ''] = texto.replace('-', '').split('.')
  const centavos = Number(inteiros) * 100 + Number(casas.padEnd(2, '0'))
  return { centavos: texto.startsWith('-') ? -centavos : centavos }
}

const deCentavos = (valor) => (valor / 100).toFixed(2)
const centavosDoTexto = (texto) => decimal(String(texto)).centavos ?? 0

/** Primeira recusa do corpo, na ordem do contrato, ou a entrada normalizada. */
function conferirCorpo(corpo) {
  const cliente = aparado(corpo.cliente)
  if (!cliente) return { recusa: recusaDeCampo('cliente', M.CLIENTE_OBRIGATORIO) }
  if ([...cliente].length > 60) return { recusa: recusaDeCampo('cliente', M.CLIENTE_LONGO) }

  const telefone = aparado(corpo.telefone)
  if (telefone && !/^[0-9]{10,11}$/.test(telefone)) {
    return { recusa: recusaDeCampo('telefone', M.TELEFONE_INVALIDO) }
  }

  if (!Array.isArray(corpo.itens) || corpo.itens.length === 0) {
    return { recusa: recusaDeCampo('itens', M.ITENS_OBRIGATORIOS) }
  }
  const itens = []
  for (const elemento of corpo.itens) {
    const id = elemento ? idValido(elemento.itemCardapioId) : null
    if (id === null) return { recusa: recusaDeCampo('itens', M.ITEM_INVALIDO) }
    const quantidade = quantidadeValida(elemento.quantidade)
    if (quantidade === null) return { recusa: recusaDeCampo('itens', M.QUANTIDADE_INVALIDA) }
    itens.push({ itemCardapioId: id, quantidade })
  }
  if (new Set(itens.map((item) => item.itemCardapioId)).size !== itens.length) {
    return { recusa: recusaDeCampo('itens', M.ITEM_REPETIDO) }
  }

  const total = decimal(aparado(corpo.total))
  if (total.invalido || total.casas || total.centavos <= 0) {
    return { recusa: recusaDeCampo('total', M.TOTAL_INVALIDO) }
  }
  if (total.centavos > TETO_CENTAVOS) {
    return { recusa: recusaDeCampo('total', M.TOTAL_ACIMA_DO_LIMITE) }
  }

  const canal = aparado(corpo.canal)
  if (!canal) return { recusa: recusaDeCampo('canal', M.CANAL_OBRIGATORIO) }
  if (!CANAIS.includes(canal)) return { recusa: recusaDeCampo('canal', M.CANAL_INVALIDO) }
  const forma = aparado(corpo.formaPagamento)
  if (!forma) return { recusa: recusaDeCampo('formaPagamento', M.FORMA_OBRIGATORIA) }
  if (!FORMAS.includes(forma)) return { recusa: recusaDeCampo('formaPagamento', M.FORMA_INVALIDA) }

  const recebidoTexto = aparado(corpo.valorRecebido)
  let recebido = null
  if (forma !== 'DINHEIRO') {
    if (recebidoTexto) return { recusa: recusaDeCampo('valorRecebido', M.RECEBIDO_SO_DINHEIRO) }
  } else {
    if (!recebidoTexto) return { recusa: recusaDeCampo('valorRecebido', M.RECEBIDO_OBRIGATORIO) }
    const lido = decimal(recebidoTexto)
    if (lido.invalido) return { recusa: recusaDeCampo('valorRecebido', M.RECEBIDO_INVALIDO) }
    if (lido.casas) return { recusa: recusaDeCampo('valorRecebido', M.RECEBIDO_CASAS) }
    if (lido.centavos > TETO_CENTAVOS) {
      return { recusa: recusaDeCampo('valorRecebido', M.RECEBIDO_TETO) }
    }
    if (lido.centavos < total.centavos) {
      return { recusa: recusaDeCampo('valorRecebido', M.RECEBIDO_MENOR) }
    }
    recebido = lido.centavos
  }

  const observacao = aparado(corpo.observacao)
  if ([...observacao].length > 100) {
    return { recusa: recusaDeCampo('observacao', M.OBSERVACAO_LONGA) }
  }

  return {
    entrada: {
      cliente,
      telefone: telefone || null,
      observacao: observacao || null,
      canal,
      formaPagamento: forma,
      recebido,
      total: total.centavos,
      itens,
    },
  }
}

/**
 * Registra o pedido na simulação com as regras do contrato e devolve a
 * resposta pronta. `registrar` dá a data e a hora do registro, o mesmo relógio
 * das vendas e saídas da simulação.
 */
export function registrarPedidoSimulado(estado, diaIdTexto, corpo, registrar) {
  const conferido = conferirCorpo(corpo ?? {})
  if (conferido.recusa) return conferido.recusa
  const { entrada } = conferido

  const diaId = idValido(decodeURIComponent(diaIdTexto))
  const registro = [estado.dia, ...estado.encerrados].find((dia) => Number(dia.id) === diaId)
  if (diaId === null || !registro) return recusaApi(M.DIA_NAO_ENCONTRADO, 404)
  if (diaId !== Number(estado.dia.id) || estado.dia.estado !== 'EM_ANDAMENTO') {
    return recusaApi(M.DIA_ENCERRADO, 422)
  }

  const doCardapio = entrada.itens.map((item) =>
    estado.cardapio.itens.find((daLista) => daLista.id === item.itemCardapioId)
  )
  if (doCardapio.some((item) => !item || !item.ativo)) {
    return recusaDeCampo('itens', M.ITEM_INDISPONIVEL)
  }
  const itens = entrada.itens.map((item, indice) => {
    const precoUnitario = centavosDoTexto(doCardapio[indice].preco)
    return {
      itemCardapioId: item.itemCardapioId,
      nome: doCardapio[indice].nome,
      precoUnitario: deCentavos(precoUnitario),
      quantidade: item.quantidade,
      subtotal: deCentavos(precoUnitario * item.quantidade),
    }
  })
  const total = itens.reduce((soma, item) => soma + centavosDoTexto(item.subtotal), 0)
  if (total !== entrada.total) return recusaApi(M.PRECO_ALTERADO, 422)

  const numero =
    estado.pedidos
      .filter((pedido) => pedido.diaId === diaId)
      .reduce((maior, pedido) => Math.max(maior, pedido.numero), 0) + 1
  const registradoEm = registrar()
  const valorRecebido = entrada.recebido === null ? null : deCentavos(entrada.recebido)
  const troco = entrada.recebido === null ? null : deCentavos(entrada.recebido - total)
  const lancamentoId = 4800 + estado.vendas.length
  estado.vendas.push({
    id: lancamentoId,
    diaId,
    tipo: 'VENDA',
    valor: deCentavos(total),
    canal: entrada.canal,
    formaPagamento: entrada.formaPagamento,
    valorRecebido,
    troco,
    descricao: `Pedido ${numero}, ${entrada.cliente}`,
    origem: 'PEDIDO',
    registradoEm,
  })
  estado.dia = {
    ...estado.dia,
    totalLancamentos: Number(estado.dia.totalLancamentos) + 1,
    totalEntradas: deCentavos(centavosDoTexto(estado.dia.totalEntradas) + total),
    resultado: deCentavos(centavosDoTexto(estado.dia.resultado) + total),
  }
  const pedido = {
    id: 300 + estado.pedidos.length,
    diaId,
    numero,
    registradoEm,
    cliente: entrada.cliente,
    telefone: entrada.telefone,
    observacao: entrada.observacao,
    canal: entrada.canal,
    formaPagamento: entrada.formaPagamento,
    total: deCentavos(total),
    valorRecebido,
    troco,
    lancamentoId,
    cancelado: false,
    canceladoEm: null,
    itens,
  }
  estado.pedidos.push(pedido)
  return json(pedido, 201)
}

/**
 * Leitura de um pedido do dia (HU-016), pelo contrato `api-ler-pedido.md`:
 * dia com formato válido e existente, senão `Dia não encontrado.`; pedido com
 * formato válido e daquele dia, senão `Pedido não encontrado.`; e o cancelado
 * lido da venda ligada, estornada ou não. Vale também para dia encerrado.
 */
export function lerPedidoSimulado(estado, diaIdTexto, pedidoIdTexto) {
  const diaId = idValido(decodeURIComponent(diaIdTexto))
  const existe = [estado.dia, ...estado.encerrados].some((dia) => Number(dia.id) === diaId)
  if (diaId === null || !existe) return recusaApi(M.DIA_NAO_ENCONTRADO, 404)
  const pedidoId = idValido(decodeURIComponent(pedidoIdTexto))
  const pedido = estado.pedidos.find((item) => item.id === pedidoId && item.diaId === diaId)
  if (pedidoId === null || !pedido) return recusaApi(M.PEDIDO_NAO_ENCONTRADO, 404)
  return json(comSituacao(estado, pedido), 200)
}

/**
 * Atende a rota de um pedido do dia: só o `GET` existe, e os demais métodos
 * são recusados sem efeito. Cada leitura fica em `leiturasPedido`, e
 * `responderLeituraPedido` deixa o teste responder antes, para simular
 * falhas e atrasos. Devolve `true` quando a rota era a de um pedido.
 */
export async function atenderLeituraPedido(rota, estado, responderLeituraPedido) {
  const requisicao = rota.request()
  const caminho = new URL(requisicao.url()).pathname
  const encontrado = /^\/api\/v1\/dias\/([^/]+)\/pedidos\/([^/]+)$/.exec(caminho)
  if (!encontrado) return false
  if (requisicao.method() !== 'GET') {
    await rota.fulfill({
      ...recusaApi('Método não permitido neste endereço.', 405),
      headers: { Allow: 'GET' },
    })
    return true
  }
  const leitura = { diaId: encontrado[1], pedidoId: encontrado[2] }
  estado.leiturasPedido.push(leitura)
  if (responderLeituraPedido) {
    const resposta = await responderLeituraPedido({ leitura, estado, rota })
    if (resposta === 'abortada') return true
    if (resposta) {
      await rota.fulfill(resposta)
      return true
    }
  }
  await rota.fulfill(lerPedidoSimulado(estado, encontrado[1], encontrado[2]))
  return true
}

/** Pedido com a situação lida da venda ligada: cancelado se e só se ela está estornada. */
function comSituacao(estado, pedido) {
  const venda = estado.vendas.find((item) => item.id === pedido.lancamentoId)
  const estornadoEm = venda?.estornadoEm ?? null
  return { ...pedido, cancelado: Boolean(estornadoEm), canceladoEm: estornadoEm }
}

/**
 * Pedidos do dia (HU-017), pelo contrato `api-pedidos-do-dia-e-cancelamento.md`:
 * dia com formato válido e existente, senão `Dia não encontrado.`; todos os
 * pedidos do dia, cancelados inclusive, do mais recente para o mais antigo e,
 * no mesmo instante, pelo número maior. Vale também para dia encerrado.
 */
export function listaPedidosSimulada(estado, diaIdTexto) {
  const diaId = idValido(decodeURIComponent(diaIdTexto))
  const registro = [estado.dia, ...estado.encerrados].find((dia) => Number(dia.id) === diaId)
  if (diaId === null || !registro) return recusaApi(M.DIA_NAO_ENCONTRADO, 404)
  const itens = estado.pedidos
    .filter((pedido) => pedido.diaId === diaId)
    .map((pedido) => comSituacao(estado, pedido))
    .sort((a, b) => b.registradoEm.localeCompare(a.registradoEm) || b.numero - a.numero)
  return json({ diaId, estado: registro.estado, itens }, 200)
}

/**
 * Cancelamento do pedido (HU-017), na ordem do contrato: dia válido e
 * existente (`404`), dia em andamento (`422`), pedido do dia (`404`), venda
 * ainda não estornada (`422` `Este pedido já foi cancelado.`). O cancelamento
 * é o estorno da venda ligada: grava só o `estornadoEm` dela, com o mesmo
 * relógio do estorno da simulação, e por isso o pedido sai do resumo e a venda
 * aparece estornada na listagem das movimentações. Devolve o pedido cancelado.
 */
export function cancelamentoSimulado(estado, diaIdTexto, pedidoIdTexto) {
  const diaId = idValido(decodeURIComponent(diaIdTexto))
  const registro = [estado.dia, ...estado.encerrados].find((dia) => Number(dia.id) === diaId)
  if (diaId === null || !registro) return recusaApi(M.DIA_NAO_ENCONTRADO, 404)
  if (diaId !== Number(estado.dia.id) || estado.dia.estado !== 'EM_ANDAMENTO') {
    return recusaApi(M.DIA_ENCERRADO, 422)
  }
  const pedidoId = idValido(decodeURIComponent(pedidoIdTexto))
  const pedido = estado.pedidos.find((item) => item.id === pedidoId && item.diaId === diaId)
  if (pedidoId === null || !pedido) return recusaApi(M.PEDIDO_NAO_ENCONTRADO, 404)
  const venda = estado.vendas.find((item) => item.id === pedido.lancamentoId)
  if (!venda || venda.estornadoEm) return recusaApi(M.PEDIDO_JA_CANCELADO, 422)
  venda.estornadoEm = estado.instanteDoEstorno
  return json(comSituacao(estado, pedido), 200)
}

/**
 * Atende a rota dos pedidos do dia: `POST` registra (HU-015) e `GET` lista
 * (HU-017); os demais métodos são recusados sem efeito. Cada tentativa de
 * registro fica em `tentativasPedido` e cada lista em `listasPedidos`.
 * `responderPedido` responde antes o registro e `responderListaPedidos` a
 * lista, para simular recusas, falhas e atrasos; sem resposta deles, vale a
 * simulação. Devolve `true` quando a rota era a dos pedidos.
 */
export async function atenderPedido(rota, estado, responderPedido, registrar, responderLista) {
  const requisicao = rota.request()
  const caminho = new URL(requisicao.url()).pathname
  const encontrado = /^\/api\/v1\/dias\/([^/]+)\/pedidos$/.exec(caminho)
  if (!encontrado) return false
  const metodo = requisicao.method()
  if (metodo === 'GET') {
    const pedido = { diaId: encontrado[1] }
    estado.listasPedidos.push(pedido)
    if (responderLista) {
      const resposta = await responderLista({ pedido, estado, rota })
      if (resposta === 'abortada') return true
      if (resposta) {
        await rota.fulfill(resposta)
        return true
      }
    }
    await rota.fulfill(listaPedidosSimulada(estado, encontrado[1]))
    return true
  }
  if (metodo !== 'POST') {
    await rota.fulfill({
      ...recusaApi('Método não permitido neste endereço.', 405),
      headers: { Allow: 'GET, POST' },
    })
    return true
  }
  let corpo
  try {
    corpo = requisicao.postDataJSON() ?? {}
  } catch {
    corpo = {}
  }
  const tentativa = { diaId: encontrado[1], corpo }
  estado.tentativasPedido.push(tentativa)
  if (responderPedido) {
    const resposta = await responderPedido({ tentativa, estado, rota })
    // 'abortada' indica que o teste já derrubou o pedido, simulando a falha de rede.
    if (resposta === 'abortada') return true
    if (resposta) {
      await rota.fulfill(resposta)
      return true
    }
  }
  await rota.fulfill(registrarPedidoSimulado(estado, encontrado[1], corpo, registrar))
  return true
}

/**
 * Atende a rota do cancelamento de um pedido: só o `POST` existe, sem corpo,
 * e os demais métodos são recusados sem efeito. Cada tentativa fica em
 * `cancelamentos`, e `responderCancelamento` deixa o teste responder antes,
 * para simular recusas, falhas e atrasos. Devolve `true` quando a rota era a
 * do cancelamento.
 */
export async function atenderCancelamento(rota, estado, responderCancelamento) {
  const requisicao = rota.request()
  const caminho = new URL(requisicao.url()).pathname
  const encontrado = /^\/api\/v1\/dias\/([^/]+)\/pedidos\/([^/]+)\/cancelamento$/.exec(caminho)
  if (!encontrado) return false
  if (requisicao.method() !== 'POST') {
    await rota.fulfill({
      ...recusaApi('Método não permitido neste endereço.', 405),
      headers: { Allow: 'POST' },
    })
    return true
  }
  const tentativa = {
    diaId: encontrado[1],
    pedidoId: encontrado[2],
    corpo: requisicao.postData() ?? null,
  }
  estado.cancelamentos.push(tentativa)
  if (responderCancelamento) {
    const resposta = await responderCancelamento({ tentativa, estado, rota })
    if (resposta === 'abortada') return true
    if (resposta) {
      await rota.fulfill(resposta)
      return true
    }
  }
  await rota.fulfill(cancelamentoSimulado(estado, encontrado[1], encontrado[2]))
  return true
}

/** Comparação dos nomes sem diferenciar maiúsculas nem acentos, como o `Collator` da API. */
const COMPARAR_NOMES = new Intl.Collator('pt-BR', { sensitivity: 'base' }).compare

/**
 * Relação de itens vendidos do dia (HU-018), pelo contrato
 * `api-itens-vendidos.md`: soma por nome gravado a quantidade e o subtotal dos
 * itens dos pedidos do dia cuja venda ligada não está estornada; vendas sem
 * pedido ficam fora. Ordem pela quantidade decrescente, depois pelo nome sem
 * diferenciar maiúsculas nem acentos e, por fim, pelo código do texto. O
 * total é a soma das linhas. Devolve `{ itens, total }`, sem conferir o dia.
 */
export function relacaoItensVendidos(estado, diaId) {
  const porNome = new Map()
  for (const pedido of estado.pedidos) {
    if (pedido.diaId !== diaId || comSituacao(estado, pedido).cancelado) continue
    for (const item of pedido.itens) {
      const atual = porNome.get(item.nome) ?? { quantidade: 0, centavos: 0 }
      atual.quantidade += item.quantidade
      atual.centavos += centavosDoTexto(item.subtotal)
      porNome.set(item.nome, atual)
    }
  }
  const linhas = [...porNome.entries()].sort(
    ([nomeA, a], [nomeB, b]) =>
      b.quantidade - a.quantidade ||
      COMPARAR_NOMES(nomeA, nomeB) ||
      (nomeA < nomeB ? -1 : nomeA > nomeB ? 1 : 0)
  )
  const itens = linhas.map(([nome, linha]) => ({
    nome,
    quantidade: linha.quantidade,
    valor: deCentavos(linha.centavos),
  }))
  const quantidade = linhas.reduce((soma, [, linha]) => soma + linha.quantidade, 0)
  const centavos = linhas.reduce((soma, [, linha]) => soma + linha.centavos, 0)
  return { itens, total: { quantidade, valor: deCentavos(centavos) } }
}

/**
 * Rota da relação (HU-018): dia com formato válido e existente, senão
 * `Dia não encontrado.`; vale para o dia em andamento e para o encerrado.
 */
export function itensVendidosSimulados(estado, diaIdTexto) {
  const diaId = idValido(decodeURIComponent(diaIdTexto))
  const existe = [estado.dia, ...estado.encerrados].some((dia) => Number(dia.id) === diaId)
  if (diaId === null || !existe) return recusaApi(M.DIA_NAO_ENCONTRADO, 404)
  return json({ diaId, ...relacaoItensVendidos(estado, diaId) }, 200)
}

/**
 * Pedidos do dia no formato do detalhe do dia encerrado (HU-010): do mais
 * recente para o mais antigo e, no mesmo instante, pelo número maior, com a
 * quantidade de itens somada e o cancelado lido da venda ligada.
 */
export function pedidosDoDetalhe(estado, diaId) {
  return estado.pedidos
    .filter((pedido) => pedido.diaId === diaId)
    .map((pedido) => comSituacao(estado, pedido))
    .sort((a, b) => b.registradoEm.localeCompare(a.registradoEm) || b.numero - a.numero)
    .map((pedido) => ({
      id: pedido.id,
      numero: pedido.numero,
      registradoEm: pedido.registradoEm,
      cliente: pedido.cliente,
      quantidadeItens: pedido.itens.reduce((soma, item) => soma + item.quantidade, 0),
      formaPagamento: pedido.formaPagamento,
      total: pedido.total,
      cancelado: pedido.cancelado,
    }))
}

/**
 * Atende a rota da relação de itens vendidos: só o `GET` existe, e os demais
 * métodos são recusados sem efeito. Cada leitura fica em
 * `leiturasItensVendidos`, e `responderItensVendidos` deixa o teste responder
 * antes, para simular falhas e atrasos. Devolve `true` quando a rota era a da
 * relação.
 */
export async function atenderItensVendidos(rota, estado, responderItensVendidos) {
  const requisicao = rota.request()
  const caminho = new URL(requisicao.url()).pathname
  const encontrado = /^\/api\/v1\/dias\/([^/]+)\/itens-vendidos$/.exec(caminho)
  if (!encontrado) return false
  if (requisicao.method() !== 'GET') {
    await rota.fulfill({
      ...recusaApi('Método não permitido neste endereço.', 405),
      headers: { Allow: 'GET' },
    })
    return true
  }
  const leitura = { diaId: encontrado[1] }
  estado.leiturasItensVendidos.push(leitura)
  if (responderItensVendidos) {
    const resposta = await responderItensVendidos({ leitura, estado, rota })
    if (resposta === 'abortada') return true
    if (resposta) {
      await rota.fulfill(resposta)
      return true
    }
  }
  await rota.fulfill(itensVendidosSimulados(estado, encontrado[1]))
  return true
}

/** Cardápio do guia rápido da HU-015, com um item inativo. */
export function cardapioDoGuia() {
  return [
    { id: 1, nome: 'Marmita grande', preco: '28.00', ativo: true },
    { id: 2, nome: 'Marmita pequena', preco: '20.00', ativo: true },
    { id: 3, nome: 'Suco natural', preco: '8.00', ativo: true },
    { id: 4, nome: 'Refrigerante lata', preco: '6.00', ativo: true },
    { id: 5, nome: 'Feijão tropeiro', preco: '15.00', ativo: true },
    { id: 6, nome: 'Prato antigo', preco: '12.00', ativo: false },
  ]
}

/** Abre o sistema, vai à aba Pedidos e espera o fim da carga. */
export async function abrirPedidos(page) {
  await page.goto('/')
  await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
  await irParaPedidos(page)
}

/** Troca para a aba Pedidos já dentro do sistema e espera o fim da carga. */
export async function irParaPedidos(page) {
  await page.getByRole('button', { name: 'Pedidos', exact: true }).click()
  await expect(page.getByRole('form', { name: 'Pedido atual' })).toBeVisible()
  await expect(page.getByText('Carregando os itens do cardápio.')).toHaveCount(0)
}

/** Lista de escolha dos itens do cardápio na aba Pedidos. */
export function listaDeEscolha(page) {
  return page.getByRole('list', { name: 'Itens do cardápio' })
}

/** Nomes dos itens na lista de escolha, na ordem da tela. */
export function nomesDaEscolha(page) {
  return listaDeEscolha(page).locator('.botao-item-nome').allTextContents()
}

/** Toca no item da lista de escolha, quantas vezes for pedido. */
export async function escolherItem(page, nome, vezes = 1) {
  const botao = listaDeEscolha(page).getByRole('button', { name: new RegExp(`^${nome}`) })
  for (let vez = 0; vez < vezes; vez += 1) await botao.click()
}

/** Formulário do pedido atual. */
export function formularioPedido(page) {
  return page.getByRole('form', { name: 'Pedido atual' })
}

/** Linha do pedido pelo nome do item. */
export function linhaDoPedido(page, nome) {
  return formularioPedido(page)
    .getByRole('list', { name: 'Itens', exact: true })
    .getByRole('listitem')
    .filter({ has: page.getByText(nome, { exact: true }) })
}

/** Nomes das linhas do pedido atual. */
export function nomesDoPedido(page) {
  return formularioPedido(page).locator('.linha-pedido strong').allTextContents()
}

/** Valor mostrado no `Total do pedido`, com o espaço não separável normalizado. */
export async function totalDoPedido(page) {
  const texto = await page.locator('.total-pedido strong').textContent()
  return texto.replace(/ /g, ' ')
}

/** Preenche o cliente, o canal, a forma e, em dinheiro, o valor recebido. */
export async function preencherPedido(
  page,
  { cliente = 'Maria', telefone, observacao, canal = 'iFood', forma = 'PIX', recebido } = {}
) {
  const formulario = formularioPedido(page)
  if (cliente) await formulario.getByLabel('Nome do cliente').fill(cliente)
  if (telefone) await formulario.getByLabel('Telefone com DDD (opcional)').fill(telefone)
  if (canal) await formulario.getByRole('radio', { name: canal, exact: true }).click()
  if (forma) await formulario.getByRole('radio', { name: forma, exact: true }).click()
  if (recebido) await formulario.getByLabel('Valor recebido do cliente').fill(recebido)
  if (observacao) await formulario.getByLabel('Observação (opcional)').fill(observacao)
}

export async function registrarPedidoNaTela(page) {
  await formularioPedido(page).getByRole('button', { name: 'Registrar pedido' }).click()
}

/** Janela do pedido pelo nome `Pedido N`. */
export function janelaDoPedido(page, numero) {
  return page.getByRole('dialog', { name: `Pedido ${numero}` })
}

/** Confere a janela `Pedido N` aberta pelo registro e a fecha por `Fechar`. */
export async function fecharJanelaDoPedido(page, numero) {
  const janela = janelaDoPedido(page, numero)
  await expect(janela).toBeVisible()
  await janela.getByRole('button', { name: 'Fechar' }).click()
  await expect(janela).toHaveCount(0)
}
