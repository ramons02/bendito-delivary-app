import { expect, test } from '@playwright/test'
import { confirmarVenda, criarDia, prepararApi, preencherVenda } from '../apoio.js'
import { esperarPaginaInicial, esperarVendasDoDia } from '../apoio/paginaInicial.js'
import {
  SENHA_TESTE,
  USUARIO_TESTE,
  entrarPeloLogin,
  pedidosDeSessao,
  recusaSemSessao,
} from '../apoio/sessao.js'

/**
 * Proteção da sessão na tela (HU-013): página restaurada da memória, sessão
 * vencida durante o uso e vencimento com a tela parada. A API é a simulada;
 * a recusa real sem gravação e o dia preservado são provados nos testes de
 * API.
 */

const VENDA_GRAVADA = {
  id: 4800,
  diaId: 17,
  valor: '50.00',
  canal: 'IFOOD',
  formaPagamento: 'PIX',
  registradoEm: '2026-12-02T11:00:00-03:00',
}

async function entrar(page, opcoes = {}) {
  const estado = await prepararApi(page, { sessaoAtiva: false, ...opcoes })
  await page.goto('/')
  await esperarPaginaInicial(page)
  await entrarPeloLogin(page)
  await esperarVendasDoDia(page)
  return estado
}

function mostrarDaMemoria(page) {
  return page.evaluate(() => {
    const evento = new Event('pageshow')
    Object.defineProperty(evento, 'persisted', { value: true })
    window.dispatchEvent(evento)
  })
}

export function testesSessaoProtecao() {
  test.describe('Proteção da sessão na tela', () => {
    test('cenário 7: depois de Sair, o botão voltar não mostra o caixa', async ({ page }) => {
      await entrar(page)

      await page.getByRole('button', { name: 'Sair' }).click()
      await esperarPaginaInicial(page)

      await page.goBack()
      await page.goForward()
      await esperarPaginaInicial(page)
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toHaveCount(0)
      expect(await page.locator('body').innerText()).not.toContain('R$')

      await page.goto('/')
      await esperarPaginaInicial(page)
    })

    test('cenário 7: a página restaurada da memória confere a sessão e vai ao início', async ({
      page,
    }) => {
      const estado = await entrar(page)
      // A sessão foi encerrada por fora (outra aba ou vencimento no servidor).
      estado.sessao.ativa = false

      await mostrarDaMemoria(page)

      await esperarPaginaInicial(page)
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toHaveCount(0)
      expect(pedidosDeSessao(estado, 'GET')).toHaveLength(2)
    })

    test('cenário 7: com sessão, a página restaurada volta às vendas do dia', async ({ page }) => {
      const estado = await entrar(page)

      await mostrarDaMemoria(page)

      await esperarVendasDoDia(page)
      expect(pedidosDeSessao(estado, 'GET')).toHaveLength(2)
    })

    test('cenário 12: o 401 no lançamento leva ao início, descarta a tela e preserva o dia', async ({
      page,
    }) => {
      const estado = await entrar(page, {
        dia: criarDia({ totalLancamentos: 1, totalEntradas: '50.00', resultado: '50.00' }),
        vendas: [VENDA_GRAVADA],
        responderVenda: ({ estado: simulacao }) => {
          // A sessão venceu no servidor: a venda não é gravada.
          simulacao.sessao.ativa = false
          return recusaSemSessao()
        },
      })
      await expect(page.getByText('R$ 50,00').first()).toBeVisible()

      await preencherVenda(page, { valor: '12,00' })
      await confirmarVenda(page)

      await esperarPaginaInicial(page)
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toHaveCount(0)
      expect(await page.locator('body').innerText()).not.toContain('R$')
      expect(estado.vendas).toHaveLength(1)

      await entrarPeloLogin(page, { usuario: USUARIO_TESTE, senha: SENHA_TESTE })
      await esperarVendasDoDia(page)
      expect(estado.dia.id).toBe(17)
      await expect(page.getByText('R$ 50,00').first()).toBeVisible()
    })

    test('cenário 13: vai ao início no fim da sessão, sem sair antes com o relógio mudado', async ({
      page,
    }) => {
      await page.clock.install()
      await entrar(page)

      await page.clock.setSystemTime(Date.now() + 24 * 60 * 60 * 1000)
      await page.clock.fastForward('07:59:00')
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()

      await page.clock.setSystemTime(Date.now() - 48 * 60 * 60 * 1000)
      await page.clock.fastForward('01:00')

      await esperarPaginaInicial(page)
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toHaveCount(0)
    })
  })
}
