import { expect } from '@playwright/test'
import { abrirTelaDoDia, criarDia, prepararApi } from '../apoio.js'
import { CATEGORIAS_SAIDA, ORIGENS_RECURSO } from '../../../src/constants/saida.js'
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../../../src/constants/venda.js'

/**
 * Adaptador das verificações do protótipo (Art. XI, T004 da spec 001). O
 * protótipo semeia o localStorage com vendas e saídas pelo nome visível
 * ("Dinheiro", "Conta/PIX"); aqui os mesmos dados viram lançamentos no formato
 * da simulação de `prepararApi`, sem duplicar a API simulada.
 */

const DIA_ID = 17
const ESTORNO_SEMEADO = '2026-12-02T11:30:00-03:00'

export const brl = (n) =>
  `${n < 0 ? '-' : ''}R$ ${Math.abs(n).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

const codigo = (lista, nome) => {
  const item = lista.find((opcao) => opcao.nome === nome)
  if (!item) throw new Error(`Nome sem código no app: ${nome}`)
  return item.codigo
}

let sequencia = 0

/** Venda como no protótipo: valor, forma de pagamento pelo nome e extras. */
export function venda(valor, pagamento, { canal = 'WhatsApp/Balcão', estornada = false } = {}) {
  sequencia += 1
  return {
    tipo: 'VENDA',
    id: 4700 + sequencia,
    diaId: DIA_ID,
    valor: Number(valor).toFixed(2),
    canal: codigo(CANAIS_VENDA, canal),
    formaPagamento: codigo(FORMAS_PAGAMENTO, pagamento),
    valorRecebido: null,
    troco: null,
    estornadoEm: estornada ? ESTORNO_SEMEADO : null,
  }
}

/** Saída como no protótipo: valor, categoria e origem pelos nomes visíveis. */
export function saida(valor, categoria, origem = 'Dinheiro da gaveta', { estornada = false } = {}) {
  sequencia += 1
  return {
    tipo: 'SAIDA',
    id: 9700 + sequencia,
    diaId: DIA_ID,
    valor: Number(valor).toFixed(2),
    categoria: codigo(CATEGORIAS_SAIDA, categoria),
    origemRecurso: codigo(ORIGENS_RECURSO, origem),
    estornadoEm: estornada ? ESTORNO_SEMEADO : null,
  }
}

const centavos = (texto) => Math.round(Number(texto) * 100)
const texto = (valor) => (valor / 100).toFixed(2)

/**
 * Prepara a API simulada com os lançamentos do protótipo e abre a tela do dia.
 * Os totais do registro do dia são coerentes com os lançamentos válidos, como a
 * API os manteria. Devolve o estado da simulação.
 */
export async function abrirSistema(page, { movs = [], dia = {} } = {}) {
  const validos = movs.filter((item) => !item.estornadoEm)
  const soma = (lista) => lista.reduce((total, item) => total + centavos(item.valor), 0)
  const entradas = soma(validos.filter((item) => item.tipo === 'VENDA'))
  const saidasValidas = validos.filter((item) => item.tipo === 'SAIDA')
  const sangrias = soma(saidasValidas.filter((item) => item.categoria === 'SANGRIA'))
  const despesas = soma(saidasValidas.filter((item) => item.categoria !== 'SANGRIA'))
  const estado = await prepararApi(page, {
    dia: criarDia({
      totalLancamentos: movs.length,
      totalEntradas: texto(entradas),
      totalDespesas: texto(despesas),
      totalSangrias: texto(sangrias),
      resultado: texto(entradas - despesas),
      ...dia,
    }),
    vendas: movs.filter((item) => item.tipo === 'VENDA'),
    saidas: movs.filter((item) => item.tipo === 'SAIDA'),
  })
  await abrirTelaDoDia(page)
  return estado
}

export const kpi = (page, rotulo) =>
  page.locator('.kpi', {
    has: page.locator('.kpi-rotulo', { hasText: new RegExp(`^${rotulo}$`) }),
  })

export const valorKpi = (page, rotulo) => kpi(page, rotulo).locator('.kpi-valor')

export const form = (page) => page.locator('section.lancar form')

export async function lancarVenda(page, { valor, canal, pagamento, recebido, descricao }) {
  const formulario = form(page)
  await formulario.getByLabel('Valor da venda').fill(valor)
  if (canal) await formulario.getByRole('radio', { name: canal, exact: true }).click()
  if (pagamento) await formulario.getByRole('radio', { name: pagamento, exact: true }).click()
  if (recebido !== undefined) {
    await formulario.getByLabel('Valor recebido do cliente').fill(recebido)
  }
  if (descricao) await formulario.getByLabel('Pedido ou observação (opcional)').fill(descricao)
  await formulario.getByRole('button', { name: 'Registrar venda' }).click()
  await expect(page.getByText('Venda registrada.')).toBeVisible()
}

export async function lancarSaida(page, { valor, categoria, origem, descricao }) {
  await page.getByRole('tab', { name: 'Nova saída' }).click()
  const formulario = form(page)
  await formulario.getByLabel('Valor da saída').fill(valor)
  if (categoria) await formulario.getByRole('radio', { name: categoria, exact: true }).click()
  if (origem) await formulario.getByRole('radio', { name: origem, exact: true }).click()
  if (descricao) await formulario.getByLabel('Descrição (opcional)').fill(descricao)
  await formulario.getByRole('button', { name: 'Registrar saída' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saída registrada.' })).toBeVisible()
}
