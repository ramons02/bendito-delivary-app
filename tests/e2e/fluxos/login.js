import { expect, test } from '@playwright/test'
import { abrirTelaDoDia, prepararApi } from '../apoio.js'
import {
  esperarLogin,
  esperarPaginaInicial,
  esperarVendasDoDia,
  registrarPedidos,
} from '../apoio/paginaInicial.js'
import { SENHA_TESTE, USUARIO_TESTE, pedidosDeSessao } from '../apoio/sessao.js'

/**
 * Login do administrador (HU-013), com a sessão da API simulada começando
 * fechada. A esteira do app não sobe a API: a credencial é a de teste da
 * simulação, e as regras do servidor são provadas nos testes de API.
 */

const INCORRETOS = 'Usuário ou senha incorretos.'
const CAMPOS = 'Informe o usuário e a senha.'

const campoUsuario = (page) => page.getByLabel('Usuário', { exact: true })
const campoSenha = (page) => page.getByLabel('Senha', { exact: true })
const formulario = (page) => page.getByRole('form', { name: 'Acesso ao caixa' })
const botaoEntrar = (page) => formulario(page).getByRole('button', { name: 'Entrar' })

async function abrirLogin(page, opcoes = {}) {
  const estado = await prepararApi(page, { sessaoAtiva: false, ...opcoes })
  await page.goto('/')
  await esperarPaginaInicial(page)
  await page.getByRole('banner').getByRole('button', { name: 'Entrar' }).click()
  await esperarLogin(page)
  return estado
}

async function tentar(page, usuario, senha) {
  await campoUsuario(page).fill(usuario)
  await campoSenha(page).fill(senha)
  await botaoEntrar(page).click()
}

function json(corpo, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(corpo) }
}

export function testesLogin() {
  test.describe('Login do administrador', () => {
    test('cenário 1: entra com a credencial correta e não guarda a sessão no navegador', async ({
      page,
    }) => {
      const estado = await prepararApi(page, { sessaoAtiva: false })
      await page.goto('/')
      await esperarPaginaInicial(page)
      const inicio = Date.now()
      await page.getByRole('banner').getByRole('button', { name: 'Entrar' }).click()

      await esperarLogin(page)
      await expect(campoUsuario(page)).toBeFocused()
      await expect(campoSenha(page)).toHaveAttribute('type', 'password')
      await expect(botaoEntrar(page)).toBeEnabled()
      await expect(page.getByRole('button', { name: 'Voltar para o início' })).toBeVisible()

      await tentar(page, USUARIO_TESTE, SENHA_TESTE)
      await esperarVendasDoDia(page)
      expect(Date.now() - inicio).toBeLessThan(15000)

      expect(pedidosDeSessao(estado, 'POST')).toEqual([
        { metodo: 'POST', corpo: { usuario: USUARIO_TESTE, senha: SENHA_TESTE } },
      ])
      expect(await page.evaluate(() => document.cookie)).not.toContain('bf_sessao')
      const armazenado = await page.evaluate(() => [
        ...Object.keys(localStorage),
        ...Object.keys(sessionStorage),
      ])
      expect(armazenado.filter((chave) => /sess|token|bf_/i.test(chave))).toEqual([])
      await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible()
    })

    test('cenário 2: a credencial errada tem a mesma mensagem para usuário e senha', async ({
      page,
    }) => {
      await abrirLogin(page)

      await tentar(page, USUARIO_TESTE, 'senha-errada')
      await expect(page.getByRole('alert')).toHaveText(INCORRETOS)

      await tentar(page, 'outro', SENHA_TESTE)
      await expect(page.getByRole('alert')).toHaveText(INCORRETOS)

      await expect(page.getByRole('form', { name: 'Registrar venda' })).toHaveCount(0)
      await expect(botaoEntrar(page)).toBeEnabled()
    })

    test('cenário 3: campos em branco são recusados sem pedido à API', async ({ page }) => {
      const estado = await abrirLogin(page)

      await botaoEntrar(page).click()
      await expect(page.getByRole('alert')).toHaveText(CAMPOS)

      await campoUsuario(page).fill(USUARIO_TESTE)
      await botaoEntrar(page).click()
      await expect(page.getByRole('alert')).toHaveText(CAMPOS)

      await campoUsuario(page).fill('   ')
      await campoSenha(page).fill(SENHA_TESTE)
      await botaoEntrar(page).click()
      await expect(page.getByRole('alert')).toHaveText(CAMPOS)

      expect(pedidosDeSessao(estado, 'POST')).toHaveLength(0)
    })

    test('cenário 4: mostra e oculta a senha sem apagar o que foi digitado', async ({ page }) => {
      await abrirLogin(page)
      await campoSenha(page).fill('minha-senha')

      const mostrar = page.getByRole('button', { name: 'Mostrar senha' })
      await expect(mostrar).toHaveAttribute('aria-pressed', 'false')
      await mostrar.click()

      const ocultar = page.getByRole('button', { name: 'Ocultar senha' })
      await expect(ocultar).toHaveAttribute('aria-pressed', 'true')
      await expect(campoSenha(page)).toHaveAttribute('type', 'text')
      await expect(campoSenha(page)).toHaveValue('minha-senha')

      await ocultar.click()
      await expect(campoSenha(page)).toHaveAttribute('type', 'password')
      await expect(campoSenha(page)).toHaveValue('minha-senha')
    })

    test('cenário 5: Voltar para o início não envia nada à API', async ({ page }) => {
      const pedidos = registrarPedidos(page)
      await abrirLogin(page)

      await page.getByRole('button', { name: 'Voltar para o início' }).click()

      await esperarPaginaInicial(page)
      expect(pedidos).toEqual(['GET /api/v1/sessao'])
    })

    test('cenário 6: reabrir com sessão vai direto às vendas do dia, também em outra aba', async ({
      page,
      context,
    }) => {
      const estado = await abrirLogin(page)
      await tentar(page, USUARIO_TESTE, SENHA_TESTE)
      await esperarVendasDoDia(page)

      await page.reload()
      await esperarVendasDoDia(page)
      await expect(page.getByRole('heading', { name: 'Acesso ao caixa' })).toHaveCount(0)

      const outraAba = await context.newPage()
      await prepararApi(outraAba, { sessaoAtiva: estado.sessao.ativa })
      await outraAba.goto('/')
      await esperarVendasDoDia(outraAba)
      await expect(outraAba.getByText('Seu caixa de delivery')).toHaveCount(0)
    })

    test('cenário 7: Sair leva à página inicial e nada do caixa volta sem novo login', async ({
      page,
    }) => {
      const estado = await abrirLogin(page)
      await tentar(page, USUARIO_TESTE, SENHA_TESTE)
      await esperarVendasDoDia(page)

      await page.getByRole('button', { name: 'Sair' }).click()
      await esperarPaginaInicial(page)
      expect(pedidosDeSessao(estado, 'DELETE')).toHaveLength(1)

      await page.goBack()
      await page.goForward()
      await esperarPaginaInicial(page)
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toHaveCount(0)

      await page.goto('/')
      await esperarPaginaInicial(page)
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toHaveCount(0)
    })

    test('cenário 8: falhas de rede nunca entram nem fingem que saíram', async ({ page }) => {
      let derrubar = { GET: true, POST: true, DELETE: false }
      const estado = await prepararApi(page, {
        sessaoAtiva: false,
        responderSessao: async ({ pedido, rota }) => {
          if (!derrubar[pedido.metodo]) return undefined
          await rota.abort('failed')
          return 'abortada'
        },
      })

      await page.goto('/')
      await esperarPaginaInicial(page)
      await page.getByRole('banner').getByRole('button', { name: 'Entrar' }).click()
      await tentar(page, USUARIO_TESTE, SENHA_TESTE)
      await expect(page.getByRole('alert')).toHaveText(
        'Não foi possível entrar. Verifique a conexão e tente de novo.'
      )
      await expect(botaoEntrar(page)).toBeEnabled()

      derrubar = { GET: false, POST: false, DELETE: true }
      await botaoEntrar(page).click()
      await esperarVendasDoDia(page)

      await page.getByRole('button', { name: 'Sair' }).click()
      await expect(
        page.getByRole('alert').filter({ hasText: 'Não foi possível sair.' })
      ).toHaveText('Não foi possível sair. Tente de novo.')
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sair' })).toBeEnabled()

      derrubar = { GET: false, POST: false, DELETE: false }
      await page.getByRole('button', { name: 'Sair' }).click()
      await esperarPaginaInicial(page)
      expect(estado.sessao.ativa).toBe(false)
    })

    test('cenário 8: clique duplo em Entrar envia um único pedido', async ({ page }) => {
      let liberar
      const liberada = new Promise((resolver) => (liberar = resolver))
      const estado = await abrirLogin(page, {
        responderSessao: async ({ pedido }) => {
          if (pedido.metodo !== 'POST') return undefined
          await liberada
          return undefined
        },
      })
      await campoUsuario(page).fill(USUARIO_TESTE)
      await campoSenha(page).fill(SENHA_TESTE)

      await botaoEntrar(page).dblclick()
      await expect(botaoEntrar(page)).toBeDisabled()

      liberar()
      await esperarVendasDoDia(page)
      expect(pedidosDeSessao(estado, 'POST')).toHaveLength(1)
    })

    test('cenário 9: o usuário ignora espaços e maiúsculas, a senha não', async ({ page }) => {
      await abrirLogin(page)

      const trocada = SENHA_TESTE.charAt(0).toUpperCase() + SENHA_TESTE.slice(1)
      await tentar(page, USUARIO_TESTE, trocada)
      await expect(page.getByRole('alert')).toHaveText(INCORRETOS)

      await tentar(page, '  ADMIN ', SENHA_TESTE)
      await esperarVendasDoDia(page)
    })

    test('cenário 10: sair em um aparelho mantém o outro no sistema', async ({ browser }) => {
      const computador = await browser.newContext()
      const celular = await browser.newContext()
      const paginaComputador = await computador.newPage()
      const paginaCelular = await celular.newPage()
      const estadoComputador = await abrirLogin(paginaComputador)
      await abrirLogin(paginaCelular)
      await tentar(paginaComputador, USUARIO_TESTE, SENHA_TESTE)
      await tentar(paginaCelular, USUARIO_TESTE, SENHA_TESTE)
      await esperarVendasDoDia(paginaComputador)
      await esperarVendasDoDia(paginaCelular)

      await paginaCelular.getByRole('button', { name: 'Sair' }).click()
      await esperarPaginaInicial(paginaCelular)

      await expect(paginaComputador.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await abrirTelaDoDia(paginaComputador)
      expect(pedidosDeSessao(estadoComputador, 'DELETE')).toHaveLength(0)
      await computador.close()
      await celular.close()
    })

    test('a sessão confirmada com o corpo do contrato abre as vendas do dia', async ({ page }) => {
      await prepararApi(page, {
        responderSessao: ({ pedido }) =>
          pedido.metodo === 'GET'
            ? json({ usuario: USUARIO_TESTE, segundosRestantes: 28800 })
            : undefined,
      })
      await page.goto('/')
      await esperarVendasDoDia(page)
    })
  })
}
