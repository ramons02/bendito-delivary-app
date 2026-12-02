import { expect } from '@playwright/test'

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
 * `responderVenda` e `responderEncerramento` permitem simular recusas: recebem a
 * tentativa e o estado, e devolvem a resposta pronta quando querem interceptar.
 * Sem resposta devolvida, a simulação segue o caminho de sucesso.
 */
export async function prepararApi(
  page,
  { dia = criarDia(), encerrados = [], responderVenda, responderSaida, responderEncerramento } = {}
) {
  const estado = {
    dia,
    encerrados,
    tentativas: [],
    tentativasSaida: [],
    saidas: [],
    vendas: [],
    leiturasDoDia: 0,
    encerramentos: 0,
  }

  await page.route('**/api/v1/**', async (rota) => {
    const requisicao = rota.request()
    const metodo = requisicao.method()
    const caminho = new URL(requisicao.url()).pathname

    if (metodo === 'GET' && caminho === '/api/v1/dias/atual') {
      estado.leiturasDoDia += 1
      return rota.fulfill(json(estado.dia))
    }

    if (metodo === 'GET' && caminho === '/api/v1/dias/encerrados') {
      return rota.fulfill(json({ itens: estado.encerrados }))
    }

    if (metodo === 'POST' && caminho === '/api/v1/dias/atual/encerrar') {
      estado.encerramentos += 1
      const corpo = requisicao.postDataJSON() ?? {}

      if (responderEncerramento) {
        const resposta = await responderEncerramento({ corpo, estado, rota })
        if (resposta) return rota.fulfill(resposta)
      }

      const diaId = Number(corpo.diaId)
      if (!Number.isFinite(diaId)) {
        return rota.fulfill(
          json({ sucesso: false, mensagem: 'Informe o dia que está sendo encerrado.' }, 422)
        )
      }
      if (diaId !== Number(estado.dia.id)) {
        return rota.fulfill(
          json(
            {
              sucesso: false,
              mensagem:
                'Este dia já foi encerrado. A tela foi atualizada para o dia em andamento.',
            },
            422
          )
        )
      }
      if (Number(estado.dia.totalLancamentos) === 0) {
        return rota.fulfill(
          json(
            {
              sucesso: false,
              mensagem: 'Este dia não tem movimentações e não pode ser encerrado.',
            },
            422
          )
        )
      }

      const encerrado = {
        ...estado.dia,
        estado: 'ENCERRADO',
        encerradoEm: '2026-12-02T23:48:12-03:00',
      }
      const novo = criarDia({ id: Number(estado.dia.id) + 1, horaInicio: '23:48:12' })
      estado.dia = novo
      estado.encerrados = [encerrado, ...estado.encerrados]
      return rota.fulfill(json({ diaEncerrado: encerrado, diaEmAndamento: novo }))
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
      estado.vendas.push({
        id,
        ...tentativa,
        valorRecebido: recebimento.valorRecebido,
        troco: recebimento.troco,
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
            registradoEm: '2026-12-02T12:00:00-03:00',
            ...corpo,
            valorRecebido: recebimento.valorRecebido,
            troco: recebimento.troco,
            categoria: null,
            origemRecurso: null,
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

const subtrair = (a, b) => (Number(a) - Number(b)).toFixed(2)

function recusaDeCampo(campo, mensagem) {
  return json(
    { message: `[${campo}] ${mensagem}`, severity: 'WARNING', timestamp: '2026-12-02T12:00:00', status: 400 },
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
    registradoEm: '2026-12-02T12:05:00-03:00',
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

export async function abrirTelaDoDia(page) {
  await page.goto('/')
  await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
}
