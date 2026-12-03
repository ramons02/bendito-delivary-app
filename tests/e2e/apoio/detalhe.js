import { expect } from '@playwright/test'
import { criarDia } from '../apoio.js'
import { diaEncerrado, linhasDoHistorico } from './historico.js'

/**
 * Lançamentos do dia do exemplo da HU-006, no formato que a simulação guarda:
 * vendas de R$ 100,00 em dinheiro, R$ 50,00 em PIX, R$ 30,00 no crédito,
 * R$ 20,00 no débito, R$ 10,00 em voucher e R$ 40,00 pagos no app; saídas de
 * R$ 30,00 do motoboy pela gaveta, R$ 20,00 de insumos pela conta e R$ 15,00 de
 * sangria. Dinheiro em gaveta R$ 55,00, entradas R$ 250,00, resultado R$ 200,00.
 */
export function lancamentosDoExemplo(diaId, data, base = diaId * 100) {
  const hora = (h) => `${data}T${h}:00-03:00`
  const venda = (indice, valor, formaPagamento, registro, extra = {}) => ({
    id: base + indice,
    diaId,
    tipo: 'VENDA',
    valor,
    canal: 'WHATSAPP_BALCAO',
    formaPagamento,
    valorRecebido: null,
    troco: null,
    registradoEm: hora(registro),
    ...extra,
  })
  const saida = (indice, valor, categoria, origemRecurso, registro) => ({
    id: base + indice,
    diaId,
    tipo: 'SAIDA',
    valor,
    categoria,
    origemRecurso,
    registradoEm: hora(registro),
  })
  return {
    vendas: [
      venda(1, '100.00', 'DINHEIRO', '09:00', { valorRecebido: '100.00', troco: '0.00' }),
      venda(2, '50.00', 'PIX', '10:00'),
      venda(3, '30.00', 'CARTAO_CREDITO', '11:00'),
      venda(4, '20.00', 'CARTAO_DEBITO', '12:00'),
      venda(5, '10.00', 'VOUCHER_VR', '13:00'),
      venda(6, '40.00', 'PAGO_ONLINE_APP', '14:00'),
    ],
    saidas: [
      saida(7, '30.00', 'PAGAMENTO_MOTOBOY', 'GAVETA', '15:00'),
      saida(8, '20.00', 'COMPRA_INSUMOS', 'CONTA_PIX', '16:00'),
      saida(9, '15.00', 'SANGRIA', 'GAVETA', '17:00'),
    ],
  }
}

/** Dia encerrado com os totais do exemplo e os valores do fechamento informados. */
function diaDoExemplo(id, dataInicio, horaInicio, encerradoEm, fechamento) {
  return diaEncerrado({
    id,
    dataInicio,
    horaInicio,
    encerradoEm,
    totalLancamentos: 9,
    totalEntradas: '250.00',
    totalDespesas: '50.00',
    totalSangrias: '15.00',
    resultado: '200.00',
    diferenca: fechamento?.diferenca ?? null,
    situacao: fechamento?.situacao ?? null,
    ...(fechamento ?? {}),
  })
}

/**
 * Massa do guia rápido da HU-010: o dia 17 com sobra (cenário 1), o 16 com
 * falta e o 15 exato (cenário 2) e o 14 sem conferência, encerrado depois da
 * meia-noite (cenário 3), todos com os lançamentos do exemplo.
 */
export const DIAS_DO_DETALHE = [
  diaDoExemplo(17, '2026-12-01', '08:15:00', '2026-12-01T22:40:12-03:00', {
    trocoInicial: '50.00',
    valorEsperado: '105.00',
    valorContado: '110.00',
    diferenca: '5.00',
    situacao: 'SOBRA',
  }),
  diaDoExemplo(16, '2026-11-30', '08:00:00', '2026-11-30T21:30:00-03:00', {
    trocoInicial: '50.00',
    valorEsperado: '105.00',
    valorContado: '100.00',
    diferenca: '-5.00',
    situacao: 'FALTA',
  }),
  diaDoExemplo(15, '2026-11-29', '08:00:00', '2026-11-29T21:00:00-03:00', {
    trocoInicial: '0.00',
    valorEsperado: '55.00',
    valorContado: '55.00',
    diferenca: '0.00',
    situacao: 'EXATO',
  }),
  diaDoExemplo(14, '2026-11-27', '19:40:00', '2026-11-28T00:30:00-03:00', null),
]

/** Opções de `prepararApi` com a massa do detalhe e um dia em andamento. */
export function massaDoDetalhe(extra = {}) {
  const lancamentos = DIAS_DO_DETALHE.map((dia) => lancamentosDoExemplo(dia.id, dia.dataInicio))
  return {
    dia: criarDia({ id: 18 }),
    encerrados: [...DIAS_DO_DETALHE, ...(extra.encerrados ?? [])],
    vendas: lancamentos.flatMap((item) => item.vendas),
    saidas: lancamentos.flatMap((item) => item.saidas),
    ...extra.opcoes,
  }
}

/** Dias encerrados sem lançamentos, de 01/10/2026 em diante, para a lista rolar. */
export function diasSemLancamentos(quantidade) {
  return Array.from({ length: quantidade }, (_, i) => {
    const data = `2026-10-${String(i + 1).padStart(2, '0')}`
    return diaEncerrado({
      id: 100 + i,
      dataInicio: data,
      horaInicio: '08:00:00',
      encerradoEm: `${data}T22:00:00-03:00`,
      totalLancamentos: 0,
      trocoInicial: '0.00',
      valorEsperado: '0.00',
      valorContado: '0.00',
      diferenca: '0.00',
      situacao: 'EXATO',
    })
  })
}

/** Janela do detalhe aberta na tela. */
export function janelaDoDetalhe(page) {
  return page.getByRole('dialog', { name: 'Detalhe do caixa' })
}

/** Botão Ver detalhes da linha do histórico com a data informada. */
export function verDetalhesDa(page, data) {
  return linhasDoHistorico(page)
    .filter({ has: page.getByRole('cell', { name: data, exact: true }) })
    .getByRole('button', { name: 'Ver detalhes' })
}

/** Abre o detalhe da linha com a data informada e devolve a janela. */
export async function abrirDetalheDa(page, data) {
  await verDetalhesDa(page, data).click()
  const janela = janelaDoDetalhe(page)
  await expect(janela).toBeVisible()
  return janela
}

/** Pares de rótulo e valor da janela, na ordem da tela, com o NBSP normalizado. */
export async function valoresDoDetalhe(janela) {
  return janela
    .locator('dl > div')
    .evaluateAll((blocos) =>
      blocos.map((bloco) => [
        bloco.querySelector('dt').textContent,
        bloco.querySelector('dd').textContent.replace(/ /g, ' '),
      ])
    )
}

/** Valores da tela do cenário 1 do guia rápido, na ordem do FR-001. */
export function valoresDoCenario1({
  troco = 'R$ 50,00',
  esperado = 'R$ 105,00',
  contado = 'R$ 110,00',
} = {}) {
  return [
    ['Troco que estava na gaveta', troco],
    ['Vendas em dinheiro', 'R$ 100,00'],
    ['Recebimentos digitais', 'R$ 150,00'],
    ['Total de entradas', 'R$ 250,00'],
    ['Despesas', 'R$ 50,00'],
    ['Sangrias', 'R$ 15,00'],
    ['Resultado do dia', 'R$ 200,00'],
    ['Esperado em gaveta', esperado],
    ['Contado em gaveta', contado],
  ]
}

/** A página não rola na horizontal. */
export async function semRolagemHorizontal(page) {
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(sobra).toBeLessThanOrEqual(0)
}

/** A janela cabe na largura da tela. */
export async function janelaCabeNaTela(page, janela) {
  const largura = page.viewportSize().width
  const caixa = await janela.boundingBox()
  expect(caixa.x).toBeGreaterThanOrEqual(0)
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura)
}
