import { expect } from '@playwright/test'
import { abrirTelaDoDia, criarDia } from '../apoio.js'

/** Dia encerrado no formato que a simulação guarda. */
export function diaEncerrado(extra = {}) {
  return criarDia({ estado: 'ENCERRADO', ...extra })
}

/**
 * Massa padrão do guia rápido da HU-009: dia 14 exato, dia 15 sem conferência e
 * encerrado depois da meia-noite, com resultado negativo, dia 16 com falta e
 * dia 17 com sobra, os dois como no exemplo do contrato.
 */
export const MASSA_PADRAO = [
  diaEncerrado({
    id: 14,
    dataInicio: '2026-11-20',
    horaInicio: '08:00:00',
    encerradoEm: '2026-11-20T21:00:00-03:00',
    totalLancamentos: 2,
    totalEntradas: '30.00',
    totalDespesas: '0.00',
    totalSangrias: '0.00',
    resultado: '30.00',
    diferenca: '0.00',
    situacao: 'EXATO',
  }),
  diaEncerrado({
    id: 15,
    dataInicio: '2026-11-28',
    horaInicio: '19:40:00',
    encerradoEm: '2026-11-29T00:30:00-03:00',
    totalLancamentos: 4,
    totalEntradas: '70.00',
    totalDespesas: '120.00',
    totalSangrias: '0.00',
    resultado: '-50.00',
    diferenca: null,
    situacao: null,
  }),
  diaEncerrado({
    id: 16,
    dataInicio: '2026-11-29',
    horaInicio: '08:02:00',
    encerradoEm: '2026-11-29T22:10:05-03:00',
    totalLancamentos: 9,
    totalEntradas: '610.00',
    totalDespesas: '95.50',
    totalSangrias: '0.00',
    resultado: '514.50',
    diferenca: '-3.00',
    situacao: 'FALTA',
  }),
  diaEncerrado({
    id: 17,
    dataInicio: '2026-11-30',
    horaInicio: '08:15:00',
    encerradoEm: '2026-11-30T23:48:12-03:00',
    totalLancamentos: 12,
    totalEntradas: '842.50',
    totalDespesas: '120.00',
    totalSangrias: '50.00',
    resultado: '722.50',
    diferenca: '5.00',
    situacao: 'SOBRA',
  }),
]

/** Abre a aba de histórico a partir da tela do dia. */
export async function abrirHistorico(page) {
  await abrirTelaDoDia(page)
  await page.getByRole('button', { name: 'Histórico' }).click()
}

/** Abre o histórico e espera a lista ou a mensagem de vazio chegar. */
export async function abrirHistoricoCarregado(page) {
  await abrirHistorico(page)
  await expect(page.getByText('Carregando o histórico.')).toHaveCount(0)
}

/** Cartão dos totais, pelo título que estiver na tela. */
export function cartaoTotais(page) {
  return page.getByRole('region', { name: /^Totais/ })
}

/** Linhas de dados da tabela do histórico, sem o cabeçalho. */
export function linhasDoHistorico(page) {
  return page.getByRole('table').locator('tbody tr')
}

/** Confere os cinco totais na ordem da tela, com o NBSP normalizado. */
export async function conferirTotais(page, titulo, valores) {
  const cartao = page.getByRole('region', { name: titulo })
  await expect(cartao).toBeVisible()
  const lidos = await cartao
    .locator('dl > div')
    .evaluateAll((blocos) =>
      blocos.map((bloco) => [
        bloco.querySelector('dt').textContent,
        bloco.querySelector('dd').textContent.replace(/ /g, ' '),
      ])
    )
  expect(lidos).toEqual(valores)
}

/** Textos das células de dados de uma linha, sem a do Ver detalhes, com o NBSP normalizado. */
export async function celulasDaLinha(linha) {
  return linha
    .locator('td:not(.acao)')
    .evaluateAll((celulas) => celulas.map((c) => c.textContent.replace(/ /g, ' ')))
}

/** Promessa liberada pelo teste, para segurar uma resposta simulada. */
export function portao() {
  let liberar
  const aberto = new Promise((resolver) => {
    liberar = resolver
  })
  return { aberto, liberar }
}
