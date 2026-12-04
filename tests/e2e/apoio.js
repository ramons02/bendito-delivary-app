import { expect } from '@playwright/test'
import { exportacaoDetalheSimulada, exportacaoListaSimulada } from './apoio/exportacao.js'
import { atenderCardapio, criarEstadoCardapio } from './apoio/cardapio.js'
import { atenderContas, criarEstadoContas } from './apoio/contas.js'
import { atenderMarca, criarEstadoMarca } from './apoio/marca.js'
import {
  atenderCancelamento,
  atenderItensVendidos,
  atenderLeituraPedido,
  atenderPedido,
  pedidosDoDetalhe,
  relacaoItensVendidos,
} from './apoio/pedido.js'
import { atenderSessao, criarEstadoSessao, recusaSemSessao } from './apoio/sessao.js'

/**
 * Dia no formato que a API devolve. Os totais viajam como texto com duas casas,
 * e a tela os formata para o padrão brasileiro.
 */
export function criarDia(extra = {}) {
  return {
    id: 17,
    ativo: true,
    dataInicio: '2026-12-02',
    horaInicio: '08:15:00',
    estado: 'EM_ANDAMENTO',
    encerradoEm: null,
    iniciadoEmDataAnterior: false,
    totalLancamentos: 0,
    totalEntradas: '0.00',
    totalDespesas: '0.00',
    totalSangrias: '0.00',
    resultado: '0.00',
    ...extra,
  }
}

function json(corpo, status = 200) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify(corpo),
  }
}

const somar = (a, b) => (Number(a) + Number(b)).toFixed(2)

const centavos = (texto) => Math.round(Number(texto) * 100)
const deCentavos = (valor) => (valor / 100).toFixed(2)

function erroDeCampo(campo, mensagem) {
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

/**
 * Valor recebido e troco como a API calcula: só na venda em dinheiro, com o troco
 * igual ao recebido menos o valor. Devolve a recusa pronta quando o corpo não
 * respeita a regra do valor recebido.
 */
function recebimentoEmDinheiro(corpo) {
  const recebido = String(corpo.valorRecebido ?? '').trim()
  if (corpo.formaPagamento !== 'DINHEIRO') {
    if (recebido) {
      return {
        recusa: erroDeCampo(
          'valorRecebido',
          'O valor recebido só vale para pagamento em dinheiro.'
        ),
      }
    }
    return { valorRecebido: null, troco: null }
  }
  if (!recebido) {
    return {
      recusa: erroDeCampo('valorRecebido', 'Informe quanto o cliente entregou, em reais.'),
    }
  }
  if (centavos(recebido) < centavos(corpo.valor)) {
    return {
      recusa: erroDeCampo('valorRecebido', 'O valor recebido é menor que o valor da venda.'),
    }
  }
  return {
    valorRecebido: deCentavos(centavos(recebido)),
    troco: deCentavos(centavos(recebido) - centavos(corpo.valor)),
  }
}

/**
 * Substitui a API por respostas controladas. A tela usa caminhos relativos, então
 * os testes de tela não precisam de banco nem do back-end ligado.
 *
 * `responderVenda`, `responderSaida`, `responderEncerramento`, `responderConferencia` e `responderResumo`
 * permitem simular recusas e atrasos: recebem a tentativa e o estado, e devolvem
 * a resposta pronta quando querem interceptar. Sem resposta devolvida, a
 * simulação segue o caminho de sucesso.
 *
 * `vendas` e `saidas` semeiam lançamentos já gravados, no formato que a
 * simulação guarda, para o resumo do dia e a listagem partirem deles.
 * `responderListagem` e `responderEstorno` simulam recusas e atrasos da
 * listagem das movimentações e do estorno. `responderHistorico` faz o mesmo
 * com o histórico de dias encerrados, e `hoje` é a data do restaurante que o
 * servidor simulado devolve nele. `instanteDoEstorno` é a data e a
 * hora que o servidor simulado grava no estorno. `responderDetalhe` simula
 * recusas e atrasos do detalhe de um dia encerrado. `responderExportacao`
 * simula falhas e atrasos das duas exportações em CSV, cada pedido registrado
 * em `pedidosExportacao` com a rota, o filtro da lista ou o dia do detalhe.
 * `sessaoAtiva` (padrão verdadeiro) diz se a sessão do administrador já está
 * aberta; sem ela, toda rota do caixa responde `401`, como a API desde a
 * HU-013. `segundosRestantes` é o tempo da sessão devolvido pela simulação, e
 * `responderSessao` simula recusas, falhas e atrasos das rotas de sessão.
 * `itensCardapio` semeia os itens do cardápio (HU-014), no formato que a API
 * devolve, e `responderCardapio` simula recusas, falhas e atrasos das rotas
 * do cardápio, cada pedido registrado em `estado.cardapio.pedidos`.
 * O registro de pedido (HU-015) é simulado pelo contrato dele, com a venda
 * ligada gravada em `vendas`; cada tentativa fica em `tentativasPedido`, os
 * pedidos gravados em `pedidos`, e `responderPedido` simula recusas, falhas e
 * atrasos da rota. A leitura de um pedido (HU-016) é simulada pelo contrato
 * dela, com o cancelado lido da venda ligada; cada leitura fica em
 * `leiturasPedido`, e `responderLeituraPedido` simula falhas e atrasos.
 * A lista dos pedidos do dia e o cancelamento (HU-017) são simulados pelo
 * contrato deles: o cancelamento estorna a venda ligada com o
 * `instanteDoEstorno`, o que tira o pedido do resumo e marca a venda como
 * estornada na listagem; cada lista fica em `listasPedidos` e cada
 * cancelamento em `cancelamentos`, e `responderListaPedidos` e
 * `responderCancelamento` simulam recusas, falhas e atrasos.
 * A relação de itens vendidos (HU-018) é simulada pelo contrato dela, a partir
 * dos pedidos gravados e do estorno da venda ligada; cada leitura fica em
 * `leiturasItensVendidos`, e `responderItensVendidos` simula falhas e atrasos.
 * O detalhe do dia encerrado traz a mesma relação e os pedidos do dia.
 * As contas do administrador e Minha conta (configuração do sistema) são
 * simuladas pelo contrato de contas, com a conta da sessão e as contas de
 * `contas`; cada pedido fica em `estado.contas.pedidos`, e `responderContas`
 * simula recusas, falhas e atrasos. A senha atual errada conta na mesma
 * contagem de tentativas da sessão.
 * A identidade da marca é simulada pelo contrato da marca, antes da
 * conferência da sessão, porque a leitura e a logo respondem sem sessão:
 * `marca` semeia a identidade gravada (o padrão sem ela), cada pedido fica em
 * `estado.marca.pedidos`, e `responderMarca` simula recusas, falhas e atrasos.
 */
export async function prepararApi(
  page,
  {
    dia = criarDia(),
    encerrados = [],
    vendas = [],
    saidas = [],
    responderVenda,
    responderSaida,
    responderEncerramento,
    responderConferencia,
    responderResumo,
    responderListagem,
    responderEstorno,
    responderHistorico,
    responderDetalhe,
    responderExportacao,
    instanteDoEstorno = '2026-12-02T12:41:17-03:00',
    hoje = '2026-12-01',
    sessaoAtiva = true,
    segundosRestantes,
    responderSessao,
    itensCardapio = [],
    responderCardapio,
    responderPedido,
    responderLeituraPedido,
    responderListaPedidos,
    responderCancelamento,
    responderItensVendidos,
    contas = [],
    responderContas,
    marca,
    responderMarca,
  } = {}
) {
  const estado = {
    sessao: criarEstadoSessao({ sessaoAtiva, segundosRestantes }),
    cardapio: criarEstadoCardapio(itensCardapio),
    contas: criarEstadoContas(contas),
    marca: criarEstadoMarca(marca),
    dia,
    encerrados,
    tentativas: [],
    tentativasSaida: [],
    saidas: [...saidas],
    vendas: [...vendas],
    leiturasDoDia: 0,
    encerramentos: 0,
    conferencias: [],
    pedidosResumo: [],
    pedidosListagem: [],
    estornos: [],
    instanteDoEstorno,
    pedidosHistorico: [],
    pedidosDetalhe: [],
    pedidosExportacao: [],
    hoje,
    pedidos: [],
    tentativasPedido: [],
    leiturasPedido: [],
    listasPedidos: [],
    cancelamentos: [],
    leiturasItensVendidos: [],
    // Relógio da simulação: cada lançamento registrado recebe o minuto seguinte.
    registros: 0,
  }

  await page.route('**/api/v1/**', async (rota) => {
    const requisicao = rota.request()
    const metodo = requisicao.method()
    const caminho = new URL(requisicao.url()).pathname

    // A identidade da marca é lida sem sessão; salvar e restaurar conferem a sessão na simulação.
    if (await atenderMarca(rota, estado, responderMarca)) return undefined

    // HU-013: a sessão é conferida antes de tudo, e sem ela toda rota do caixa responde 401.
    if (await atenderSessao(rota, estado, responderSessao)) return undefined
    if (!estado.sessao.ativa) return rota.fulfill(recusaSemSessao())

    if (await atenderContas(rota, estado, responderContas)) return undefined

    if (await atenderCardapio(rota, estado, responderCardapio)) return undefined
    if (
      await atenderPedido(
        rota,
        estado,
        responderPedido,
        () => proximoRegistro(estado),
        responderListaPedidos
      )
    ) {
      return undefined
    }
    if (await atenderCancelamento(rota, estado, responderCancelamento)) return undefined
    if (await atenderLeituraPedido(rota, estado, responderLeituraPedido)) return undefined
    if (await atenderItensVendidos(rota, estado, responderItensVendidos)) return undefined

    if (metodo === 'GET' && caminho === '/api/v1/dias/atual') {
      estado.leiturasDoDia += 1
      return rota.fulfill(json(estado.dia))
    }

    const exportacao =
      caminho === '/api/v1/dias/encerrados/exportacao'
        ? { rota: 'lista' }
        : /^\/api\/v1\/dias\/([^/]+)\/exportacao$/.exec(caminho)
    if (exportacao) {
      if (metodo !== 'GET') {
        // As rotas são somente leitura: o servidor recusa qualquer escrita, sem efeito.
        return rota.fulfill({
          ...recusaApi('Método não permitido neste endereço.', 405),
          headers: { Allow: 'GET' },
        })
      }
      const parametros = new URL(requisicao.url()).searchParams
      const pedido =
        exportacao.rota === 'lista'
          ? {
              rota: 'lista',
              filtro: {
                dataInicial: parametros.get('dataInicial'),
                dataFinal: parametros.get('dataFinal'),
              },
            }
          : { rota: 'detalhe', diaId: decodeURIComponent(exportacao[1]) }
      estado.pedidosExportacao.push(pedido)
      if (responderExportacao) {
        const resposta = await responderExportacao({ pedido, estado, rota })
        // 'abortada' indica que o teste já derrubou o pedido, simulando a falha de rede.
        if (resposta === 'abortada') return undefined
        if (resposta) return rota.fulfill(resposta)
      }
      return rota.fulfill(
        pedido.rota === 'lista'
          ? exportacaoListaSimulada(estado, pedido.filtro)
          : exportacaoDetalheSimulada(estado, pedido.diaId)
      )
    }

    if (metodo === 'GET' && caminho === '/api/v1/dias/encerrados') {
      const parametros = new URL(requisicao.url()).searchParams
      const filtro = {
        dataInicial: parametros.get('dataInicial'),
        dataFinal: parametros.get('dataFinal'),
      }
      estado.pedidosHistorico.push(filtro)
      if (responderHistorico) {
        const resposta = await responderHistorico({ filtro, estado, rota })
        // 'abortada' indica que o teste já derrubou o pedido, simulando a falha de rede.
        if (resposta === 'abortada') return undefined
        if (resposta) return rota.fulfill(resposta)
      }
      return rota.fulfill(historicoSimulado(estado, filtro))
    }

    if (metodo === 'POST' && caminho === '/api/v1/dias/atual/conferir') {
      const corpo = requisicao.postDataJSON() ?? {}
      estado.conferencias.push(corpo)
      if (responderConferencia) {
        const resposta = await responderConferencia({ corpo, estado, rota })
        if (resposta === 'abortada') return undefined
        if (resposta) return rota.fulfill(resposta)
      }
      return rota.fulfill(fechamentoSimulado(estado, corpo, { encerrar: false }))
    }

    if (metodo === 'POST' && caminho === '/api/v1/dias/atual/encerrar') {
      estado.encerramentos += 1
      const corpo = requisicao.postDataJSON() ?? {}

      if (responderEncerramento) {
        const resposta = await responderEncerramento({ corpo, estado, rota })
        if (resposta === 'abortada') return undefined
        if (resposta) return rota.fulfill(resposta)
      }
      return rota.fulfill(fechamentoSimulado(estado, corpo, { encerrar: true }))
    }

    const pedidoResumo = /^\/api\/v1\/dias\/([^/]+)\/resumo$/.exec(caminho)
    if (metodo === 'GET' && pedidoResumo) {
      const diaId = pedidoResumo[1]
      estado.pedidosResumo.push(diaId)
      if (responderResumo) {
        const resposta = await responderResumo({ diaId, estado, rota })
        if (resposta) return rota.fulfill(resposta)
      }
      return rota.fulfill(resumoSimulado(estado, diaId))
    }

    const pedidoDetalhe = /^\/api\/v1\/dias\/([^/]+)\/detalhe$/.exec(caminho)
    if (pedidoDetalhe) {
      if (metodo !== 'GET') {
        // A rota é somente leitura: o servidor recusa qualquer escrita com 405, sem efeito.
        return rota.fulfill({
          ...recusaApi('Método não permitido neste endereço.', 405),
          headers: { Allow: 'GET' },
        })
      }
      const diaId = decodeURIComponent(pedidoDetalhe[1])
      estado.pedidosDetalhe.push(diaId)
      if (responderDetalhe) {
        const resposta = await responderDetalhe({ diaId, estado, rota })
        // 'abortada' indica que o teste já derrubou o pedido, simulando a falha de rede.
        if (resposta === 'abortada') return undefined
        if (resposta) return rota.fulfill(resposta)
      }
      return rota.fulfill(detalheSimulado(estado, diaId))
    }

    const pedidoListagem = /^\/api\/v1\/dias\/([^/]+)\/lancamentos$/.exec(caminho)
    if (metodo === 'GET' && pedidoListagem) {
      const diaId = pedidoListagem[1]
      estado.pedidosListagem.push(diaId)
      if (responderListagem) {
        const resposta = await responderListagem({ diaId, estado, rota })
        if (resposta) return rota.fulfill(resposta)
      }
      return rota.fulfill(listagemSimulada(estado, diaId))
    }

    const pedidoEstorno = /^\/api\/v1\/dias\/([^/]+)\/lancamentos\/([^/]+)\/estorno$/.exec(caminho)
    if (metodo === 'POST' && pedidoEstorno) {
      const [, diaId, lancamentoId] = pedidoEstorno
      estado.estornos.push({ diaId, lancamentoId })
      if (responderEstorno) {
        const resposta = await responderEstorno({ diaId, lancamentoId, estado, rota })
        // 'abortada' indica que o teste já derrubou o pedido, simulando a falha de rede.
        if (resposta === 'abortada') return undefined
        if (resposta) return rota.fulfill(resposta)
      }
      return rota.fulfill(estornoSimulado(estado, diaId, lancamentoId))
    }

    const venda = /^\/api\/v1\/dias\/(\d+)\/lancamentos$/.exec(caminho)
    if (metodo === 'POST' && venda) {
      const diaId = Number(venda[1])
      const corpo = requisicao.postDataJSON() ?? {}
      const tentativa = { diaId, ...corpo }

      if (corpo.tipo === 'SAIDA') {
        estado.tentativasSaida.push(tentativa)
        if (responderSaida) {
          const resposta = await responderSaida({ tentativa, estado, rota })
          if (resposta) return rota.fulfill(resposta)
        }
        return rota.fulfill(registrarSaidaSimulada(estado, tentativa))
      }

      estado.tentativas.push(tentativa)

      if (responderVenda) {
        const resposta = await responderVenda({ tentativa, estado, rota })
        if (resposta) return rota.fulfill(resposta)
      }

      const recebimento = recebimentoEmDinheiro(corpo)
      if (recebimento.recusa) return rota.fulfill(recebimento.recusa)

      const id = 4800 + estado.vendas.length
      const registradoEm = proximoRegistro(estado)
      estado.vendas.push({
        id,
        ...tentativa,
        tipo: 'VENDA',
        valorRecebido: recebimento.valorRecebido,
        troco: recebimento.troco,
        registradoEm,
      })
      estado.dia = {
        ...estado.dia,
        totalLancamentos: Number(estado.dia.totalLancamentos) + 1,
        totalEntradas: somar(estado.dia.totalEntradas, corpo.valor),
        resultado: somar(estado.dia.resultado, corpo.valor),
      }
      return rota.fulfill(
        json(
          {
            id,
            diaId,
            tipo: 'VENDA',
            origem: 'MANUAL',
            registradoEm,
            ...corpo,
            valorRecebido: recebimento.valorRecebido,
            troco: recebimento.troco,
            categoria: null,
            origemRecurso: null,
            estornado: false,
            estornadoEm: null,
          },
          201
        )
      )
    }

    return rota.fulfill(
      json({ sucesso: false, mensagem: `Rota não simulada: ${metodo} ${caminho}` }, 500)
    )
  })

  return estado
}

const MAIOR_LONG = 9223372036854775807n

/** Identificador do caminho como a API confere: dígitos ASCII dentro do alcance de `Long`. */
function idDaRota(texto) {
  if (!/^[0-9]+$/.test(String(texto))) return null
  const valor = BigInt(texto)
  return valor <= MAIOR_LONG ? Number(valor) : null
}

/** Resposta de recusa no formato `ApiResponse` do GlobalExceptionHandler. */
function recusaApi(mensagem, status) {
  return json({ sucesso: false, mensagem, dados: null, erros: [mensagem] }, status)
}

/**
 * Detalhe de um dia encerrado como a API devolve (HU-010), na ordem do
 * contrato: formato do identificador e existência do dia (404), dia encerrado
 * (422). O resumo e as movimentações são os mesmos das rotas do resumo e da
 * listagem, e os valores do fechamento são os gravados no encerramento, todos
 * nulos no dia sem conferência. Os itens vendidos são a mesma relação da rota
 * da HU-018 e os pedidos são os do dia, com o cancelado lido da venda ligada;
 * sem pedidos, as listas vêm vazias.
 */
export function detalheSimulado(estado, diaIdTexto) {
  const diaId = idDaRota(diaIdTexto)
  const registro = [estado.dia, ...estado.encerrados].find((item) => Number(item.id) === diaId)
  if (diaId === null || !registro) return recusaApi('Dia não encontrado.', 404)
  if (registro.estado !== 'ENCERRADO') {
    return recusaApi('Este dia ainda não foi encerrado.', 422)
  }
  const resumo = JSON.parse(resumoSimulado(estado, diaId).body)
  const { itens } = JSON.parse(listagemSimulada(estado, diaId).body)
  const relacao = relacaoItensVendidos(estado, diaId)
  const conferido = registro.valorContado !== undefined && registro.valorContado !== null
  return json({
    diaId,
    estado: registro.estado,
    dataInicio: registro.dataInicio,
    horaInicio: registro.horaInicio,
    encerradoEm: registro.encerradoEm,
    resumo,
    fechamento: {
      trocoInicial: conferido ? registro.trocoInicial : null,
      valorEsperado: conferido ? registro.valorEsperado : null,
      valorContado: conferido ? registro.valorContado : null,
      diferenca: conferido ? registro.diferenca : null,
      situacao: conferido ? registro.situacao : null,
    },
    movimentacoes: itens,
    itensVendidos: relacao.itens,
    itensVendidosTotal: relacao.total,
    pedidos: pedidosDoDetalhe(estado, diaId),
  })
}

const MENSAGENS_HISTORICO_SIMULADO = {
  dataInicial: 'Informe a data inicial no formato AAAA-MM-DD.',
  dataFinal: 'Informe a data final no formato AAAA-MM-DD.',
}

/** Data `AAAA-MM-DD` em dígitos ASCII e existente no calendário, como a API confere. */
function dataValida(texto) {
  const encontrado = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto)
  if (!encontrado) return false
  const [, ano, mes, dia] = encontrado.map(Number)
  const data = new Date(Date.UTC(ano, mes - 1, dia))
  return (
    data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia
  )
}

/**
 * Histórico de dias encerrados como a API devolve (HU-009): filtro pela data de
 * início com as duas pontas incluídas, cada uma só quando informada, data
 * vazia como não informada, a inicial conferida antes da final, ordem pelo
 * encerramento mais recente e maior identificador, totais somados dos itens,
 * `historicoVazio` independente do filtro e `hoje` do restaurante.
 */
export function historicoSimulado(estado, { dataInicial, dataFinal } = {}) {
  for (const [campo, valor] of [
    ['dataInicial', dataInicial],
    ['dataFinal', dataFinal],
  ]) {
    if (valor && !dataValida(valor)) {
      return recusaDeCampo(campo, MENSAGENS_HISTORICO_SIMULADO[campo])
    }
  }
  const itens = estado.encerrados
    .filter(
      (dia) =>
        (!dataInicial || dia.dataInicio >= dataInicial) &&
        (!dataFinal || dia.dataInicio <= dataFinal)
    )
    .map((dia) => ({
      id: dia.id,
      dataInicio: dia.dataInicio,
      horaInicio: dia.horaInicio,
      encerradoEm: dia.encerradoEm,
      totalLancamentos: Number(dia.totalLancamentos ?? 0),
      totalEntradas: dia.totalEntradas,
      totalDespesas: dia.totalDespesas,
      totalSangrias: dia.totalSangrias,
      resultado: dia.resultado,
      diferenca: dia.diferenca ?? null,
      situacao: dia.situacao ?? null,
    }))
    .sort(
      (a, b) => new Date(b.encerradoEm) - new Date(a.encerradoEm) || Number(b.id) - Number(a.id)
    )
  const somarCampo = (campo) =>
    deCentavos(itens.reduce((total, item) => total + centavos(item[campo]), 0))
  return json({
    hoje: estado.hoje,
    historicoVazio: estado.encerrados.length === 0,
    totais: {
      quantidadeDias: itens.length,
      totalEntradas: somarCampo('totalEntradas'),
      totalDespesas: somarCampo('totalDespesas'),
      totalSangrias: somarCampo('totalSangrias'),
      resultado: somarCampo('resultado'),
    },
    itens,
  })
}

const MENSAGENS_FECHAMENTO_SIMULADO = {
  DIA_ID: 'Informe o dia que está sendo encerrado.',
  CONTADO_INVALIDO: 'Informe o valor contado na gaveta.',
  CASAS: 'Use no máximo duas casas decimais.',
  CONTADO_TETO: 'O valor contado deve ser de no máximo R$ 999.999,99.',
  TROCO_INVALIDO: 'Informe um valor válido ou deixe em branco.',
  TROCO_TETO: 'O troco que estava na gaveta deve ser de no máximo R$ 999.999,99.',
  ESPERADO_INVALIDO: 'Confira o caixa antes de confirmar o fechamento.',
  DESATUALIZADA: 'Os lançamentos do dia mudaram depois da conferência. Confira o caixa de novo.',
  DIA_JA_ENCERRADO: 'Este dia já foi encerrado. A tela foi atualizada para o dia em andamento.',
  SEM_MOVIMENTACOES: 'Este dia não tem movimentações e não pode ser encerrado.',
}

const FORMATO_VALOR = /^-?\d+(\.\d*)?$/

/** Valor da conferência em centavos, ou a recusa de campo na ordem do servidor. */
function valorDoFechamento(texto, campo, { obrigatorio, invalido, teto, negativo = false }) {
  const valor = String(texto ?? '').trim()
  if (!valor) return obrigatorio ? { recusa: recusaDeCampo(campo, invalido) } : { centavos: 0 }
  if (!FORMATO_VALOR.test(valor)) return { recusa: recusaDeCampo(campo, invalido) }
  if ((valor.split('.')[1] ?? '').length > 2) {
    return { recusa: recusaDeCampo(campo, teto ? MENSAGENS_FECHAMENTO_SIMULADO.CASAS : invalido) }
  }
  const centavosValor = centavos(valor)
  if (!negativo && centavosValor < 0) return { recusa: recusaDeCampo(campo, invalido) }
  if (teto && centavosValor > 99999999) return { recusa: recusaDeCampo(campo, teto) }
  return { centavos: centavosValor }
}

/** Dinheiro em gaveta do dia em centavos, como o resumo da API: vendas em dinheiro menos saídas da gaveta. */
function dinheiroEmGavetaSimulado(estado, diaId) {
  const vendas = estado.vendas.filter((item) => Number(item.diaId) === diaId && !item.estornadoEm)
  const saidas = estado.saidas.filter((item) => Number(item.diaId) === diaId && !item.estornadoEm)
  return (
    somarCentavos(vendas.filter((item) => item.formaPagamento === 'DINHEIRO')) -
    somarCentavos(saidas.filter((item) => item.origemRecurso === 'GAVETA'))
  )
}

function temMovimentacaoSimulada(estado, diaId) {
  return (
    Number(estado.dia.totalLancamentos) > 0 ||
    estado.vendas.some((item) => Number(item.diaId) === diaId) ||
    estado.saidas.some((item) => Number(item.diaId) === diaId)
  )
}

/**
 * Conferência e encerramento com a mesma ordem de verificações da API (HU-008):
 * diaId, contado, troco, esperado (só no encerramento), existência do dia, dia
 * em andamento, dia com movimentações e, só no encerramento, a conferência
 * atualizada. A conferência não grava nada.
 */
export function fechamentoSimulado(estado, corpo, { encerrar }) {
  const M = MENSAGENS_FECHAMENTO_SIMULADO
  const diaIdTexto = String(corpo.diaId ?? '').trim()
  if (!diaIdTexto) return recusaDeCampo('diaId', M.DIA_ID)

  const contado = valorDoFechamento(corpo.valorContado, 'valorContado', {
    obrigatorio: true,
    invalido: M.CONTADO_INVALIDO,
    teto: M.CONTADO_TETO,
  })
  if (contado.recusa) return contado.recusa
  const troco = valorDoFechamento(corpo.trocoInicial, 'trocoInicial', {
    obrigatorio: false,
    invalido: M.TROCO_INVALIDO,
    teto: M.TROCO_TETO,
  })
  if (troco.recusa) return troco.recusa
  let esperadoEnviado = null
  if (encerrar) {
    const esperado = valorDoFechamento(corpo.valorEsperado, 'valorEsperado', {
      obrigatorio: true,
      invalido: M.ESPERADO_INVALIDO,
      negativo: true,
    })
    if (esperado.recusa) return esperado.recusa
    esperadoEnviado = esperado.centavos
  }

  const diaId = /^\d+$/.test(diaIdTexto) ? Number(diaIdTexto) : NaN
  const existe = [estado.dia, ...estado.encerrados].some((item) => Number(item.id) === diaId)
  if (!existe) return json({ sucesso: false, mensagem: 'Dia não encontrado.' }, 404)
  if (diaId !== Number(estado.dia.id))
    return json({ sucesso: false, mensagem: M.DIA_JA_ENCERRADO }, 422)
  if (!temMovimentacaoSimulada(estado, diaId)) {
    return json({ sucesso: false, mensagem: M.SEM_MOVIMENTACOES }, 422)
  }

  const esperado = dinheiroEmGavetaSimulado(estado, diaId) + troco.centavos
  const diferenca = contado.centavos - esperado
  const situacao = diferenca > 0 ? 'SOBRA' : diferenca < 0 ? 'FALTA' : 'EXATO'
  const valores = {
    trocoInicial: deCentavos(troco.centavos),
    valorEsperado: deCentavos(esperado),
    valorContado: deCentavos(contado.centavos),
    diferenca: deCentavos(diferenca),
    situacao,
  }
  if (!encerrar) return json({ diaId, ...valores })

  if (esperadoEnviado !== esperado) return json({ sucesso: false, mensagem: M.DESATUALIZADA }, 422)
  const encerrado = {
    ...estado.dia,
    estado: 'ENCERRADO',
    encerradoEm: '2026-12-02T23:48:12-03:00',
    ...valores,
  }
  const novo = criarDia({ id: Number(estado.dia.id) + 1, horaInicio: '23:48:12' })
  estado.dia = novo
  estado.encerrados = [encerrado, ...estado.encerrados]
  return json({ diaEncerrado: encerrado, diaEmAndamento: novo })
}

/** Data e hora do próximo registro: 12:00, 12:01, e assim por diante. */
function proximoRegistro(estado) {
  const minuto = String(estado.registros).padStart(2, '0')
  estado.registros += 1
  return `2026-12-02T12:${minuto}:00-03:00`
}

const REGISTRO_SEMEADO = '2026-12-02T11:00:00-03:00'

/** Lançamento no formato completo da listagem da API. */
function itemDaListagem(item, tipo) {
  const venda = tipo === 'VENDA'
  return {
    id: item.id,
    diaId: Number(item.diaId),
    tipo,
    valor: Number(item.valor).toFixed(2),
    canal: venda ? (item.canal ?? null) : null,
    formaPagamento: venda ? (item.formaPagamento ?? null) : null,
    valorRecebido: venda ? (item.valorRecebido ?? null) : null,
    troco: venda ? (item.troco ?? null) : null,
    categoria: venda ? null : (item.categoria ?? null),
    origemRecurso: venda ? null : (item.origemRecurso ?? null),
    descricao: item.descricao ?? null,
    origem: item.origem ?? 'MANUAL',
    registradoEm: item.registradoEm ?? REGISTRO_SEMEADO,
    estornado: Boolean(item.estornadoEm),
    estornadoEm: item.estornadoEm ?? null,
  }
}

/**
 * Movimentações do dia como a API lista: todas, inclusive as estornadas, da
 * mais recente para a mais antiga e, no mesmo instante, pelo identificador
 * maior. Dia que não é o atual nem um encerrado responde 404.
 */
export function listagemSimulada(estado, diaIdTexto) {
  const diaId = /^\d+$/.test(String(diaIdTexto)) ? Number(diaIdTexto) : NaN
  const registro = [estado.dia, ...estado.encerrados].find((item) => Number(item.id) === diaId)
  if (!registro) {
    return json({ sucesso: false, mensagem: 'Dia não encontrado.' }, 404)
  }
  const itens = [
    ...estado.vendas
      .filter((item) => Number(item.diaId) === diaId)
      .map((item) => itemDaListagem(item, 'VENDA')),
    ...estado.saidas
      .filter((item) => Number(item.diaId) === diaId)
      .map((item) => itemDaListagem(item, 'SAIDA')),
  ].sort((a, b) => b.registradoEm.localeCompare(a.registradoEm) || b.id - a.id)
  return json({ diaId, estado: registro.estado, itens })
}

/**
 * Estorno como a API faz, na ordem do contrato: dia existente, dia em
 * andamento, movimentação do dia e ainda não estornada. Grava só a data e a
 * hora do estorno.
 */
export function estornoSimulado(estado, diaIdTexto, lancamentoIdTexto) {
  const diaId = /^\d+$/.test(String(diaIdTexto)) ? Number(diaIdTexto) : NaN
  const registro = [estado.dia, ...estado.encerrados].find((item) => Number(item.id) === diaId)
  if (!registro) {
    return json({ sucesso: false, mensagem: 'Dia não encontrado.' }, 404)
  }
  if (diaId !== Number(estado.dia.id) || estado.dia.estado !== 'EM_ANDAMENTO') {
    return json(
      {
        sucesso: false,
        mensagem:
          'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.',
      },
      422
    )
  }
  const lancamentoId = /^\d+$/.test(String(lancamentoIdTexto)) ? Number(lancamentoIdTexto) : NaN
  const daVenda = estado.vendas.find(
    (item) => item.id === lancamentoId && Number(item.diaId) === diaId
  )
  const daSaida = estado.saidas.find(
    (item) => item.id === lancamentoId && Number(item.diaId) === diaId
  )
  const item = daVenda ?? daSaida
  if (!item) {
    return json({ sucesso: false, mensagem: 'Movimentação não encontrada.' }, 404)
  }
  if (item.estornadoEm) {
    return json({ sucesso: false, mensagem: 'Esta movimentação já foi estornada.' }, 422)
  }
  item.estornadoEm = estado.instanteDoEstorno
  estado.dia = totaisSemEstornado(estado.dia, item, Boolean(daVenda))
  return json(itemDaListagem(item, daVenda ? 'VENDA' : 'SAIDA'))
}

/**
 * Totais do dia sem a movimentação estornada, como a API soma: a venda sai das
 * entradas e do resultado, a sangria das sangrias e a despesa das despesas e do
 * resultado. A contagem de lançamentos não muda, porque o estornado continua
 * na listagem. O dia encerrado leva esses totais para o histórico.
 */
function totaisSemEstornado(dia, item, venda) {
  if (venda) {
    return {
      ...dia,
      totalEntradas: subtrair(dia.totalEntradas, item.valor),
      resultado: subtrair(dia.resultado, item.valor),
    }
  }
  if (item.categoria === 'SANGRIA') {
    return { ...dia, totalSangrias: subtrair(dia.totalSangrias, item.valor) }
  }
  return {
    ...dia,
    totalDespesas: subtrair(dia.totalDespesas, item.valor),
    resultado: somar(dia.resultado, item.valor),
  }
}

const subtrair = (a, b) => (Number(a) - Number(b)).toFixed(2)

const FORMAS_DIGITAIS = ['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'VOUCHER_VR', 'PAGO_ONLINE_APP']

const somarCentavos = (lista) => lista.reduce((total, item) => total + centavos(item.valor), 0)

/**
 * Resumo do dia calculado dos lançamentos gravados na simulação, com as regras
 * do Artigo VIII: o dinheiro em gaveta é o das vendas em dinheiro menos as
 * saídas da gaveta, sangria inclusive; os recebimentos digitais são separados
 * por forma; as despesas não incluem a sangria; o resultado é entradas menos
 * despesas. O valor recebido, o troco e os estornados nunca entram em nenhum
 * total. Dia que não é o atual nem um encerrado responde 404, como a API.
 */
export function resumoSimulado(estado, diaIdTexto) {
  const diaId = /^\d+$/.test(String(diaIdTexto)) ? Number(diaIdTexto) : NaN
  const registro = [estado.dia, ...estado.encerrados].find((item) => Number(item.id) === diaId)
  if (!registro) {
    return json({ sucesso: false, mensagem: 'Dia não encontrado.' }, 404)
  }
  // As movimentações estornadas não entram em nenhum total.
  const vendas = estado.vendas.filter((item) => Number(item.diaId) === diaId && !item.estornadoEm)
  const saidas = estado.saidas.filter((item) => Number(item.diaId) === diaId && !item.estornadoEm)

  const vendasEmDinheiro = somarCentavos(
    vendas.filter((item) => item.formaPagamento === 'DINHEIRO')
  )
  const saidasDaGaveta = somarCentavos(saidas.filter((item) => item.origemRecurso === 'GAVETA'))
  const porFormaPagamento = FORMAS_DIGITAIS.map((forma) => ({
    formaPagamento: forma,
    total: somarCentavos(vendas.filter((item) => item.formaPagamento === forma)),
  }))
  const recebimentosDigitais = porFormaPagamento.reduce((total, item) => total + item.total, 0)
  const totalEntradas = vendasEmDinheiro + recebimentosDigitais
  const despesas = somarCentavos(saidas.filter((item) => item.categoria !== 'SANGRIA'))
  const sangrias = somarCentavos(saidas.filter((item) => item.categoria === 'SANGRIA'))
  const dinheiroEmGaveta = vendasEmDinheiro - saidasDaGaveta
  const resultado = totalEntradas - despesas

  return json({
    diaId,
    estado: registro.estado,
    dataInicio: registro.dataInicio,
    horaInicio: registro.horaInicio,
    vendasEmDinheiro: deCentavos(vendasEmDinheiro),
    saidasDaGaveta: deCentavos(saidasDaGaveta),
    dinheiroEmGaveta: deCentavos(dinheiroEmGaveta),
    recebimentosDigitais: deCentavos(recebimentosDigitais),
    porFormaPagamento: porFormaPagamento.map((item) => ({
      formaPagamento: item.formaPagamento,
      total: deCentavos(item.total),
    })),
    totalEntradas: deCentavos(totalEntradas),
    despesas: deCentavos(despesas),
    sangrias: deCentavos(sangrias),
    resultado: deCentavos(resultado),
    dinheiroEmGavetaNegativo: dinheiroEmGaveta < 0,
    resultadoNegativo: resultado < 0,
  })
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

/**
 * Saída simulada com as regras do contrato: categoria obrigatória, origem
 * obrigatória fora da sangria, sangria sempre da gaveta. A sangria não é despesa
 * e não entra no resultado, conforme o Artigo VIII.
 */
function registrarSaidaSimulada(estado, tentativa) {
  const { diaId, categoria } = tentativa
  const origemInformada = (tentativa.origemRecurso ?? '').trim()
  if (!categoria) return recusaDeCampo('categoria', 'Escolha a categoria da saída.')
  const sangria = categoria === 'SANGRIA'
  if (sangria && origemInformada && origemInformada !== 'GAVETA') {
    return recusaDeCampo('origemRecurso', 'A sangria sempre sai do dinheiro da gaveta.')
  }
  if (!sangria && !origemInformada) {
    return recusaDeCampo('origemRecurso', 'Escolha de onde saiu o dinheiro.')
  }
  const origemRecurso = sangria ? 'GAVETA' : origemInformada

  const id = 9800 + estado.saidas.length
  const saida = {
    id,
    diaId,
    tipo: 'SAIDA',
    valor: Number(tentativa.valor).toFixed(2),
    canal: null,
    formaPagamento: null,
    valorRecebido: null,
    troco: null,
    categoria,
    origemRecurso,
    descricao: tentativa.descricao ?? null,
    origem: 'MANUAL',
    registradoEm: proximoRegistro(estado),
    estornado: false,
    estornadoEm: null,
  }
  estado.saidas.push(saida)
  estado.dia = {
    ...estado.dia,
    totalLancamentos: Number(estado.dia.totalLancamentos) + 1,
    totalDespesas: sangria
      ? estado.dia.totalDespesas
      : somar(estado.dia.totalDespesas, tentativa.valor),
    totalSangrias: sangria
      ? somar(estado.dia.totalSangrias, tentativa.valor)
      : estado.dia.totalSangrias,
    resultado: sangria ? estado.dia.resultado : subtrair(estado.dia.resultado, tentativa.valor),
  }
  return json(saida, 201)
}

export async function abrirNovaSaida(page) {
  await page.getByRole('tab', { name: 'Nova saída' }).click()
  await expect(page.getByRole('form', { name: 'Registrar saída' })).toBeVisible()
}

export async function preencherSaida(
  page,
  { valor = '60,00', categoria = 'Pagamento de Motoboy', origem = 'Conta/PIX', descricao } = {}
) {
  if (valor) await page.getByLabel('Valor da saída').fill(valor)
  if (categoria) await page.getByRole('radio', { name: categoria, exact: true }).click()
  if (origem) await page.getByRole('radio', { name: origem, exact: true }).click()
  if (descricao) await page.getByLabel('Descrição (opcional)').fill(descricao)
}

export async function confirmarSaida(page) {
  await page.getByRole('button', { name: 'Registrar saída' }).click()
}

export async function preencherVenda(
  page,
  { valor = '32,50', canal = 'iFood', formaPagamento = 'PIX', valorRecebido, descricao } = {}
) {
  if (valor) await page.getByLabel('Valor da venda').fill(valor)
  if (canal) await page.getByRole('radio', { name: canal, exact: true }).click()
  if (formaPagamento) {
    await page.getByRole('radio', { name: formaPagamento, exact: true }).click()
  }
  if (valorRecebido) {
    await page.getByLabel('Valor recebido do cliente').fill(valorRecebido)
  }
  if (descricao) {
    await page.getByLabel('Pedido ou observação (opcional)').fill(descricao)
  }
}

export async function confirmarVenda(page) {
  await page.getByRole('button', { name: 'Registrar venda' }).click()
}

/**
 * Abre a tela do dia e espera o primeiro resumo e a primeira listagem
 * responderem, para que a troca do dia no servidor feita depois pelo teste não
 * alcance os pedidos da abertura.
 */
export async function abrirTelaDoDia(page) {
  await page.goto('/')
  await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
  await expect(page.getByText('Carregando os totais do dia.')).toHaveCount(0)
  await expect(page.getByText('Carregando as movimentações do dia.')).toHaveCount(0)
}
