import { expect, test } from '@playwright/test'
import { abrirTelaDoDia, confirmarVenda, criarDia, prepararApi, preencherVenda } from '../apoio.js'

/**
 * Dia em andamento sem abertura de caixa: a tela abre direto no dia, com o
 * formulário de venda disponível e os totais zerados.
 */
export function testesDiaSemAbertura() {
  test('abre direto no dia em andamento, sem etapa de abertura de caixa', async ({ page }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)

    await expect(page.getByRole('button', { name: /abrir/i })).toHaveCount(0)
    await expect(page.getByLabel('Valor da venda')).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Registrar venda' })).toBeEnabled()
    await expect(page.getByText('0 lançamentos no dia')).toBeVisible()
    await expect(page.getByText('Não há lançamentos para fechar.')).toBeVisible()
  })
}

/**
 * Persistência: o lançamento fica no servidor, então continua no dia depois de
 * recarregar a página e de abrir a tela de novo em outra aba.
 */
export function testesDiaPersistencia() {
  test('a venda registrada continua no dia depois de recarregar e de reabrir', async ({
    page,
    context,
  }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await preencherVenda(page, { valor: '32,50' })
    await confirmarVenda(page)
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()

    await page.reload()
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()
    await expect(page.getByText('R$ 32,50').first()).toBeVisible()

    await page.close()
    const outra = await context.newPage()
    await prepararApi(outra, { dia: estado.dia, vendas: estado.vendas, saidas: estado.saidas })
    await abrirTelaDoDia(outra)
    await expect(outra.getByText('1 lançamento no dia')).toBeVisible()
    await expect(outra.getByText('R$ 32,50').first()).toBeVisible()
  })
}

function testeTopoHoje() {
  test('dia iniciado hoje mostra o título e o horário real de início', async ({ page }) => {
    await prepararApi(page, { dia: criarDia({ horaInicio: '08:15:42' }) })
    await abrirTelaDoDia(page)

    await expect(page.getByText('Vendas de hoje')).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 08:15')).toBeVisible()
  })
}

function testeTopoDataAnterior() {
  test('dia iniciado em data anterior mostra a data real no título', async ({ page }) => {
    await prepararApi(page, {
      dia: criarDia({
        dataInicio: '2026-12-01',
        horaInicio: '18:02:00',
        iniciadoEmDataAnterior: true,
      }),
    })
    await abrirTelaDoDia(page)

    await expect(page.getByText('Dia em andamento', { exact: true })).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 01/12/2026 18:02')).toBeVisible()
  })
}

export function testesTopoHoje() {
  testeTopoHoje()
}

export function testesTopoDataAnterior() {
  testeTopoDataAnterior()
}

export function testesTopoDosDoisCasos() {
  testeTopoHoje()
  testeTopoDataAnterior()
}

/**
 * Aviso de dia iniciado em data anterior: pede para fechar o caixa, mas não
 * bloqueia o registro de venda.
 */
export function testesAvisoDiaAnterior() {
  test('avisa que o dia começou antes e ainda aceita venda', async ({ page }) => {
    const estado = await prepararApi(page, {
      dia: criarDia({ dataInicio: '2026-12-01', iniciadoEmDataAnterior: true }),
    })
    await abrirTelaDoDia(page)

    await expect(
      page.getByText(
        'Este dia começou em 01/12/2026 e ainda não foi fechado. Feche o caixa do dia para começar um novo.'
      )
    ).toBeVisible()

    await preencherVenda(page, { valor: '15,00' })
    await confirmarVenda(page)
    await expect(page.getByText('1 lançamento no dia')).toBeVisible()
    expect(estado.vendas).toHaveLength(1)
  })
}
