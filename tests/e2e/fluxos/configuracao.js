import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import { MENSAGENS_CONTA, abrirConfiguracao, criarConta, pedidosDeContas } from '../apoio/contas.js'
import {
  conferirRedacao,
  esperarPaginaInicial,
  semRolagemHorizontal,
} from '../apoio/paginaInicial.js'
import { SENHA_TESTE } from '../apoio/sessao.js'

const SENHA_ALTERADA = 'Senha alterada. As outras sessões desta conta foram encerradas.'
const USUARIO_ALTERADO = 'Usuário alterado. As outras sessões desta conta foram encerradas.'
const FALHA = 'Não foi possível salvar. Verifique a conexão e tente de novo.'

const bloqueio = (segundos) =>
  `Muitas tentativas erradas. O login está bloqueado por ${segundos === 1 ? '1 segundo' : `${segundos} segundos`}.`

const secao = (page, nome) => page.getByRole('region', { name: nome })
const formSenha = (page) => page.getByRole('form', { name: 'Trocar senha' })
const formUsuario = (page) => page.getByRole('form', { name: 'Trocar usuário' })
const formNova = (page) => page.getByRole('form', { name: 'Nova conta' })
const linha = (page, usuario) => page.locator(`tr[data-usuario="${usuario}"]`)
const aviso = (page, nome) => secao(page, nome).getByRole('status')

async function trocarSenha(page, atual, nova, confirmacao = nova) {
  const form = formSenha(page)
  await form.getByLabel('Senha atual').fill(atual)
  await form.getByLabel('Senha nova', { exact: true }).fill(nova)
  await form.getByLabel('Confirmar senha nova').fill(confirmacao)
  await form.getByRole('button', { name: 'Salvar senha' }).click()
}

async function trocarUsuario(page, novo, atual) {
  const form = formUsuario(page)
  await form.getByLabel('Usuário novo').fill(novo)
  await form.getByLabel('Senha atual').fill(atual)
  await form.getByRole('button', { name: 'Salvar usuário' }).click()
}

async function criarPelaTela(page, usuario, senha, confirmacao = senha) {
  const form = formNova(page)
  await form.getByLabel('Usuário', { exact: true }).fill(usuario)
  await form.getByLabel('Senha inicial').fill(senha)
  await form.getByLabel('Confirmar senha').fill(confirmacao)
  await form.getByRole('button', { name: 'Criar conta' }).click()
}

/**
 * Configuração, seção Minha conta (cenários 3 a 6 do guia rápido), com a API
 * simulada. Em largura de celular, cada teste também confere que a página não
 * rola na horizontal. O encerramento das outras sessões é provado nos testes
 * de API; aqui a simulação registra o pedido do encerramento.
 */
export function testesConfiguracaoMinhaConta({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('Configuração: Minha conta', () => {
    test('cenário 3: abre a configuração pelo topo, com as seções e o botão marcado', async ({
      page,
    }) => {
      await prepararApi(page)
      await abrirConfiguracao(page)

      const abas = page.getByRole('navigation', { name: 'Seções' }).getByRole('button')
      await expect(abas).toHaveText([
        'Vendas do dia',
        'Pedidos',
        'Cardápio',
        'Histórico',
        'Configuração',
        'Sair',
      ])
      const botao = page.getByRole('button', { name: 'Configuração', exact: true })
      await expect(botao).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('heading', { level: 2, name: 'Configuração' })).toBeFocused()
      await expect(page.getByRole('heading', { level: 3 })).toHaveText([
        'Minha conta',
        'Contas',
        'Identidade da marca',
      ])
      await expect(secao(page, 'Minha conta')).toContainText('Usuário atual: admin')
      await expect(linha(page, 'admin')).toBeVisible()
      await conferirRedacao(page)
      await conferirLargura(page)

      await page.getByRole('button', { name: 'Vendas do dia' }).click()
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await expect(botao).not.toHaveAttribute('aria-current', 'page')
    })

    test('cenário 4: troca a própria senha e continua no sistema; recusas por campo', async ({
      page,
    }) => {
      const estado = await prepararApi(page)
      await abrirConfiguracao(page)

      await trocarSenha(page, SENHA_TESTE, 'curta1')
      await expect(
        formSenha(page).getByLabel('Senha nova', { exact: true })
      ).toHaveAccessibleDescription(MENSAGENS_CONTA.SENHA_CURTA)
      await expect(formSenha(page).getByLabel('Senha nova', { exact: true })).toBeFocused()

      await trocarSenha(page, SENHA_TESTE, 'senha-nova-123', 'senha-nova-124')
      await expect(formSenha(page).getByLabel('Confirmar senha nova')).toHaveAccessibleDescription(
        MENSAGENS_CONTA.CONFIRMACAO_DIFERENTE
      )
      expect(pedidosDeContas(estado, 'PUT')).toHaveLength(0)

      await trocarSenha(page, SENHA_TESTE, SENHA_TESTE)
      await expect(
        formSenha(page).getByText(MENSAGENS_CONTA.SENHA_NOVA_IGUAL_A_ATUAL)
      ).toBeVisible()
      await expect(formSenha(page).getByLabel('Senha nova', { exact: true })).toBeFocused()

      await trocarSenha(page, SENHA_TESTE, 'senha-nova-123')
      await expect(aviso(page, 'Minha conta')).toHaveText(SENHA_ALTERADA)
      await expect(aviso(page, 'Minha conta')).toBeFocused()
      await expect(formSenha(page).getByLabel('Senha atual')).toHaveValue('')
      await expect(formSenha(page).getByLabel('Senha nova', { exact: true })).toHaveValue('')
      expect(estado.contas.contas[0].senha).toBe('senha-nova-123')
      expect(estado.contas.sessoesEncerradas).toEqual([{ conta: 1, outras: true }])
      await expect(page.getByRole('heading', { level: 2, name: 'Configuração' })).toBeVisible()
      await conferirLargura(page)

      // O aviso some ao editar qualquer campo da seção.
      await formUsuario(page).getByLabel('Usuário novo').fill('a')
      await expect(aviso(page, 'Minha conta')).toHaveCount(0)
    })

    test('cenário 5: senha atual errada conta tentativa e a quinta bloqueia; o resto segue', async ({
      page,
    }) => {
      const estado = await prepararApi(page)
      await abrirConfiguracao(page)

      for (let i = 1; i <= 4; i += 1) {
        await trocarSenha(page, 'senha-errada', 'senha-nova-123')
        await expect(formSenha(page).getByText(MENSAGENS_CONTA.SENHA_ATUAL_INCORRETA)).toBeVisible()
        await expect.poll(() => estado.sessao.falhasSeguidas).toBe(i)
      }
      await expect(page.getByRole('heading', { level: 2, name: 'Configuração' })).toBeVisible()

      await trocarSenha(page, 'senha-errada', 'senha-nova-123')
      await expect(formSenha(page).getByRole('alert')).toHaveText(bloqueio(30))
      await expect(formSenha(page).getByRole('button', { name: 'Salvar senha' })).toBeEnabled()

      // Durante o bloqueio, a senha certa recebe o tempo que falta, sem contagem na tela.
      estado.sessao.relogio += 12_000
      await trocarSenha(page, SENHA_TESTE, 'senha-nova-123')
      await expect(formSenha(page).getByRole('alert')).toHaveText(bloqueio(18))
      expect(estado.contas.contas[0].senha).toBe(SENHA_TESTE)

      // O resto da configuração funciona.
      await criarPelaTela(page, 'bia', 'senha-da-bia')
      await expect(aviso(page, 'Contas')).toHaveText('Conta criada.')
      await conferirLargura(page)
    })

    test('cenário 6: troca o próprio usuário, com usuário em uso e igual ao atual recusados', async ({
      page,
    }) => {
      const estado = await prepararApi(page, { contas: [criarConta()] })
      await abrirConfiguracao(page)

      await trocarUsuario(page, 'caixa', SENHA_TESTE)
      await expect(formUsuario(page).getByLabel('Usuário novo')).toHaveAccessibleDescription(
        MENSAGENS_CONTA.USUARIO_EM_USO
      )

      await trocarUsuario(page, 'ADMIN', SENHA_TESTE)
      await expect(formUsuario(page).getByLabel('Usuário novo')).toHaveAccessibleDescription(
        MENSAGENS_CONTA.USUARIO_IGUAL_AO_ATUAL
      )

      await trocarUsuario(page, '  Admin.Novo ', SENHA_TESTE)
      await expect(aviso(page, 'Minha conta')).toHaveText(USUARIO_ALTERADO)
      await expect(secao(page, 'Minha conta')).toContainText('Usuário atual: admin.novo')
      expect(estado.contas.contas[0].usuario).toBe('admin.novo')
      await expect(formUsuario(page).getByLabel('Usuário novo')).toHaveValue('')
      await conferirLargura(page)
    })

    test('falha de rede mantém o digitado e mostra a falha no formulário', async ({ page }) => {
      await prepararApi(page, {
        responderContas: async ({ pedido, rota }) => {
          if (pedido.caminho !== '/api/v1/minha-conta/usuario') return undefined
          await rota.abort('failed')
          return 'abortada'
        },
      })
      await abrirConfiguracao(page)
      await trocarUsuario(page, 'novo', SENHA_TESTE)
      await expect(formUsuario(page).getByRole('alert')).toHaveText(FALHA)
      await expect(formUsuario(page).getByLabel('Usuário novo')).toHaveValue('novo')
    })
  })
}

/**
 * Configuração, seção Contas (cenários 7 a 9 do guia rápido), com a API
 * simulada. A entrada com a conta criada e a saída imediata da conta
 * desativada, em outro aparelho, são provadas nos testes de API; aqui a
 * simulação registra o encerramento das sessões, e um `401` numa ação leva à
 * página inicial.
 */
export function testesConfiguracaoContas({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('Configuração: Contas', () => {
    test('cenário 7: cria a conta, que aparece Ativa e Nunca entrou; repetida é recusada', async ({
      page,
    }) => {
      const estado = await prepararApi(page)
      await abrirConfiguracao(page)

      await expect(linha(page, 'admin')).toBeVisible()
      const leiturasAntes = pedidosDeContas(estado, 'GET').length
      await criarPelaTela(page, 'ana', 'senha-da-ana-1')
      await expect(aviso(page, 'Contas')).toHaveText('Conta criada.')
      await expect(aviso(page, 'Contas')).toBeFocused()
      await expect(linha(page, 'ana')).toContainText('Ativa')
      await expect(linha(page, 'ana')).toContainText('Nunca entrou')
      await expect(formNova(page).getByLabel('Usuário', { exact: true })).toHaveValue('')
      await expect.poll(() => pedidosDeContas(estado, 'GET').length).toBe(leiturasAntes + 1)

      await criarPelaTela(page, 'ANA ', 'senha-da-ana-1')
      await expect(
        formNova(page).getByLabel('Usuário', { exact: true })
      ).toHaveAccessibleDescription(MENSAGENS_CONTA.USUARIO_EM_USO)
      await expect(formNova(page).getByLabel('Usuário', { exact: true })).toBeFocused()
      expect(estado.contas.contas).toHaveLength(2)
      await conferirLargura(page)
    })

    test('cenário 8: desativa com confirmação; a conta logada tem Você e nenhuma ação', async ({
      page,
    }) => {
      const estado = await prepararApi(page, { contas: [criarConta({ usuario: 'ana' })] })
      await abrirConfiguracao(page)

      await expect(linha(page, 'admin')).toContainText('Você')
      await expect(linha(page, 'admin')).toContainText('04/12/2026 às 09:12')
      await expect(linha(page, 'admin').getByRole('button')).toHaveCount(0)

      const desativar = page.getByRole('button', { name: 'Desativar ana' })
      await desativar.click()
      const pergunta = page.getByText(
        'Desativar a conta ana? Ela sai do sistema na hora e não entra mais até ser reativada.'
      )
      await expect(pergunta).toBeVisible()
      const confirmacao = page.locator('.config-confirmacao')
      await expect(confirmacao.getByRole('button', { name: 'Cancelar' })).toBeFocused()
      await confirmacao.getByRole('button', { name: 'Cancelar' }).click()
      await expect(pergunta).toHaveCount(0)
      await expect(desativar).toBeFocused()

      await desativar.click()
      await confirmacao.getByRole('button', { name: 'Desativar' }).click()
      await expect(aviso(page, 'Contas')).toHaveText('Conta desativada.')
      await expect(linha(page, 'ana')).toContainText('Desativada')
      await expect(page.getByRole('button', { name: 'Reativar ana' })).toBeVisible()
      expect(estado.contas.sessoesEncerradas).toEqual([{ conta: 2, outras: false }])
      await conferirLargura(page)
    })

    test('cenário 9: redefine a senha e reativa a conta', async ({ page }) => {
      const estado = await prepararApi(page, {
        contas: [criarConta({ usuario: 'ana', ativa: false })],
      })
      await abrirConfiguracao(page)

      await page.getByRole('button', { name: 'Redefinir senha de ana' }).click()
      const form = page.getByRole('form', { name: 'Redefinir a senha de ana' })
      await expect(form.getByLabel('Senha nova', { exact: true })).toBeFocused()
      await form.getByLabel('Senha nova', { exact: true }).fill('senha-nova-ana')
      await form.getByLabel('Confirmar senha nova').fill('senha-nova-ana')
      await form.getByRole('button', { name: 'Salvar senha' }).click()
      await expect(aviso(page, 'Contas')).toHaveText(
        'Senha redefinida. As sessões abertas dessa conta foram encerradas.'
      )
      await expect(form).toHaveCount(0)
      expect(estado.contas.contas[1].senha).toBe('senha-nova-ana')

      await page.getByRole('button', { name: 'Reativar ana' }).click()
      await expect(aviso(page, 'Contas')).toHaveText('Conta reativada.')
      await expect(linha(page, 'ana')).toContainText('Ativa')
      await expect(page.getByRole('button', { name: 'Desativar ana' })).toBeVisible()
      expect(estado.contas.contas[1].ativa).toBe(true)
      await conferirLargura(page)
    })

    test('a conta que sumiu (404) aparece acima da tabela e a lista é relida', async ({ page }) => {
      const estado = await prepararApi(page, { contas: [criarConta({ usuario: 'ana' })] })
      await abrirConfiguracao(page)
      estado.contas.contas.splice(1, 1)

      await page.getByRole('button', { name: 'Desativar ana' }).click()
      await page.locator('.config-confirmacao').getByRole('button', { name: 'Desativar' }).click()
      await expect(secao(page, 'Contas').getByRole('alert')).toHaveText(
        MENSAGENS_CONTA.CONTA_NAO_ENCONTRADA
      )
      await expect(linha(page, 'ana')).toHaveCount(0)
    })

    test('a falha da leitura mostra Tentar de novo, que lê outra vez', async ({ page }) => {
      let falhar = true
      await prepararApi(page, {
        responderContas: async ({ pedido, rota }) => {
          // Todas as leituras falham até o toque em Tentar de novo.
          if (pedido.metodo !== 'GET' || !falhar) return undefined
          await rota.abort('failed')
          return 'abortada'
        },
      })
      await abrirConfiguracao(page)
      await expect(secao(page, 'Contas').getByRole('alert')).toHaveText(
        'Não foi possível carregar as contas.'
      )
      await expect(linha(page, 'admin')).toHaveCount(0)
      falhar = false
      await page.getByRole('button', { name: 'Tentar de novo' }).click()
      await expect(linha(page, 'admin')).toBeVisible()
      await expect(secao(page, 'Contas').getByRole('alert')).toHaveCount(0)
    })

    test('um 401 numa ação de conta leva à página inicial', async ({ page }) => {
      await prepararApi(page, {
        contas: [criarConta({ usuario: 'ana' })],
        responderContas: async ({ pedido, estado }) => {
          if (!pedido.caminho.endsWith('/desativacao')) return undefined
          estado.sessao.ativa = false
          return {
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({ sucesso: false, mensagem: 'Faça o login para continuar.' }),
          }
        },
      })
      await abrirConfiguracao(page)
      await page.getByRole('button', { name: 'Desativar ana' }).click()
      await page.locator('.config-confirmacao').getByRole('button', { name: 'Desativar' }).click()
      await esperarPaginaInicial(page)
    })

    if (celular) {
      test('em largura de celular, cada conta vira um cartão com os rótulos', async ({ page }) => {
        await prepararApi(page, { contas: [criarConta({ usuario: 'ana' })] })
        await abrirConfiguracao(page)
        const estilo = await linha(page, 'ana').evaluate((tr) => {
          const celula = tr.querySelector('td')
          return {
            linha: getComputedStyle(tr).display,
            rotulo: getComputedStyle(celula, '::before').content,
          }
        })
        expect(estilo.linha).toBe('block')
        expect(estilo.rotulo).toBe('"Usuário"')
        await semRolagemHorizontal(page)
      })
    }
  })
}
