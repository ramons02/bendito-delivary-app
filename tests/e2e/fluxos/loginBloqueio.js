import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import { esperarLogin, esperarPaginaInicial, esperarVendasDoDia } from '../apoio/paginaInicial.js'
import { SENHA_TESTE, USUARIO_TESTE, avancarRelogio, pedidosDeSessao } from '../apoio/sessao.js'

/**
 * Bloqueio do login depois de 5 tentativas erradas (HU-013, cenários 17 a
 * 20). A esteira do app não sobe a API: o 429 e o `Retry-After` vêm da API
 * simulada, que conta as tentativas como o servidor, e a contagem da tela
 * anda pelo relógio do Playwright. O bloqueio simulado vale só para o teste
 * que o provocou, então estes testes rodam em paralelo com os demais. A
 * contagem global no servidor e as tentativas simultâneas são provadas nos
 * testes de API.
 */

const INCORRETOS = 'Usuário ou senha incorretos.'
const INICIO = new Date('2026-12-04T12:00:00-03:00')

const bloqueio = (segundos) =>
  `Muitas tentativas erradas. O login está bloqueado por ${segundos === 1 ? '1 segundo' : `${segundos} segundos`}.`

const campoUsuario = (page) => page.getByLabel('Usuário', { exact: true })
const campoSenha = (page) => page.getByLabel('Senha', { exact: true })
const formulario = (page) => page.getByRole('form', { name: 'Acesso ao caixa' })
const botaoEntrar = (page) => formulario(page).getByRole('button', { name: 'Entrar' })
const alerta = (page) => formulario(page).getByRole('alert')

/** Vai da página inicial ao login. */
async function irAoLogin(page) {
  await esperarPaginaInicial(page)
  await page.getByRole('banner').getByRole('button', { name: 'Entrar' }).click()
  await esperarLogin(page)
}

/**
 * Abre o login sem sessão e para o relógio do navegador, que daí em diante só
 * anda por `avancarRelogio`, inclusive depois de recarregar a página.
 */
async function abrirLogin(page) {
  await page.clock.install({ time: INICIO })
  const estado = await prepararApi(page, { sessaoAtiva: false })
  await page.goto('/')
  await irAoLogin(page)
  await page.clock.pauseAt(new Date(INICIO.getTime() + 60_000))
  return estado
}

async function tentar(page, senha = 'senha-errada', usuario = USUARIO_TESTE) {
  await campoUsuario(page).fill(usuario)
  await campoSenha(page).fill(senha)
  await botaoEntrar(page).click()
}

/** Erra `vezes` seguidas, conferindo a recusa e o botão disponível a cada uma. */
async function errar(page, estado, vezes) {
  for (let i = 0; i < vezes; i += 1) {
    const antes = pedidosDeSessao(estado, 'POST').length
    await tentar(page)
    await expect.poll(() => pedidosDeSessao(estado, 'POST').length).toBe(antes + 1)
    await expect(alerta(page)).toHaveText(INCORRETOS)
    await expect(botaoEntrar(page)).toBeEnabled()
  }
}

export function testesLoginBloqueio() {
  test.describe('Bloqueio do login', () => {
    test('cenários 17, 18 e 19: a quinta tentativa bloqueia por 30 segundos com contagem', async ({
      page,
    }) => {
      const estado = await abrirLogin(page)

      // Cenário 17: quatro erros não bloqueiam.
      await errar(page, estado, 4)
      expect(estado.sessao.falhasSeguidas).toBe(4)

      // Cenário 18: a quinta bloqueia, anunciada a leitor de tela, com Entrar indisponível.
      await tentar(page)
      await expect(alerta(page)).toHaveText(bloqueio(30))
      await expect(botaoEntrar(page)).toBeDisabled()
      expect(estado.sessao.falhasSeguidas).toBe(0)

      await avancarRelogio(page, estado, 1)
      await expect(alerta(page)).toHaveText(bloqueio(29))
      await avancarRelogio(page, estado, 9)
      await expect(alerta(page)).toHaveText(bloqueio(20))

      // Editar os campos não apaga a mensagem do bloqueio.
      await campoSenha(page).fill('outra')
      await expect(alerta(page)).toHaveText(bloqueio(20))

      // Recarregar não mostra o bloqueio até a próxima tentativa, que traz o
      // tempo que falta, sem reiniciar os 30 segundos, nem com a senha correta.
      const bloqueadoAte = estado.sessao.bloqueadoAte
      await page.reload()
      await irAoLogin(page)
      await expect(alerta(page)).toHaveCount(0)
      await expect(botaoEntrar(page)).toBeEnabled()

      await tentar(page, SENHA_TESTE)
      await expect(alerta(page)).toHaveText(bloqueio(20))
      await expect(botaoEntrar(page)).toBeDisabled()
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toHaveCount(0)
      expect(estado.sessao.ativa).toBe(false)
      expect(estado.sessao.falhasSeguidas).toBe(0)
      expect(estado.sessao.bloqueadoAte).toBe(bloqueadoAte)
      expect(pedidosDeSessao(estado, 'POST')).toHaveLength(6)

      await avancarRelogio(page, estado, 18)
      await expect(alerta(page)).toHaveText(bloqueio(2))
      await avancarRelogio(page, estado, 1)
      await expect(alerta(page)).toHaveText(bloqueio(1))

      // Cenário 19: no fim da contagem a mensagem some e o botão volta.
      await avancarRelogio(page, estado, 1)
      await expect(alerta(page)).toHaveCount(0)
      await expect(botaoEntrar(page)).toBeEnabled()

      await errar(page, estado, 1)
      expect(estado.sessao.falhasSeguidas).toBe(1)
    })

    test('cenário 20: o acerto zera a contagem de tentativas', async ({ page }) => {
      const estado = await abrirLogin(page)

      await errar(page, estado, 3)
      await tentar(page, SENHA_TESTE)
      await esperarVendasDoDia(page)
      expect(estado.sessao.falhasSeguidas).toBe(0)

      await page.getByRole('button', { name: 'Sair' }).click()
      await esperarPaginaInicial(page)
      await page.getByRole('banner').getByRole('button', { name: 'Entrar' }).click()
      await esperarLogin(page)

      await errar(page, estado, 4)
      await tentar(page)
      await expect(alerta(page)).toHaveText(bloqueio(30))
      await expect(botaoEntrar(page)).toBeDisabled()
    })
  })
}
