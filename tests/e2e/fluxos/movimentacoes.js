import { expect, test } from '@playwright/test'
import {
  abrirNovaSaida,
  abrirTelaDoDia,
  confirmarSaida,
  confirmarVenda,
  criarDia,
  prepararApi,
  preencherSaida,
  preencherVenda,
} from '../apoio.js'

const MENSAGEM_DIA_ENCERRADO =
  'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.'
const VAZIA = 'Ainda não houve lançamentos neste dia.'
const FALHA = 'Não foi possível atualizar as movimentações.'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/ /g, ' ').replace(/\s+/g, ' ').trim()

function secao(page) {
  return page.getByRole('region', { name: 'Movimentações do dia' })
}

function linhas(page) {
  return secao(page).getByRole('listitem')
}

async function textoDaLinha(page, indice) {
  return normalizar(await linhas(page).nth(indice).innerText())
}

/** Dia do cenário 2 do guia rápido, gravado em ordem de registro. */
function lancamentosDoCenario2(diaId = 17) {
  return {
    vendas: [
      {
        id: 4800,
        diaId,
        valor: '32.50',
        canal: 'WHATSAPP_BALCAO',
        formaPagamento: 'DINHEIRO',
        valorRecebido: '50.00',
        troco: '17.50',
        descricao: 'Marmita grande',
        registradoEm: '2026-12-02T11:02:09-03:00',
      },
      {
        id: 4801,
        diaId,
        valor: '20.00',
        canal: 'WHATSAPP_BALCAO',
        formaPagamento: 'DINHEIRO',
        valorRecebido: '20.00',
        troco: '0.00',
        registradoEm: '2026-12-02T11:20:00-03:00',
      },
      {
        id: 4802,
        diaId,
        valor: '40.00',
        canal: 'IFOOD',
        formaPagamento: 'PIX',
        registradoEm: '2026-12-02T11:40:02-03:00',
      },
    ],
    saidas: [
      {
        id: 9800,
        diaId,
        valor: '30.00',
        categoria: 'PAGAMENTO_MOTOBOY',
        origemRecurso: 'GAVETA',
        registradoEm: '2026-12-02T12:10:44-03:00',
      },
      {
        id: 9801,
        diaId,
        valor: '15.00',
        categoria: 'SANGRIA',
        origemRecurso: 'GAVETA',
        registradoEm: '2026-12-02T12:30:00-03:00',
      },
    ],
  }
}

/**
 * Listagem do dia: da mais recente para a mais antiga, com vendas e saídas
 * distinguíveis, os nomes mostrados, o horário do registro e o recebido e o
 * troco só na venda em dinheiro com troco.
 */
export function testesMovimentacoes() {
  test('mostra as movimentações do dia na ordem e com os campos de cada linha', async ({
    page,
  }) => {
    const { vendas, saidas } = lancamentosDoCenario2()
    await prepararApi(page, { dia: criarDia({ totalLancamentos: 5 }), vendas, saidas })
    await abrirTelaDoDia(page)

    await expect(secao(page).getByRole('heading', { name: 'Movimentações do dia' })).toBeVisible()
    await expect(linhas(page)).toHaveCount(5)

    const sangria = await textoDaLinha(page, 0)
    expect(sangria).toContain('12:30')
    expect(sangria).toContain('Saída')
    expect(sangria).toContain('Sangria · Dinheiro da gaveta')
    expect(sangria).toContain('Saiu R$ 15,00')

    const motoboy = await textoDaLinha(page, 1)
    expect(motoboy).toContain('12:10')
    expect(motoboy).toContain('Pagamento de Motoboy · Dinheiro da gaveta')
    expect(motoboy).toContain('Saiu R$ 30,00')

    const pix = await textoDaLinha(page, 2)
    expect(pix).toContain('11:40')
    expect(pix).toContain('Venda')
    expect(pix).toContain('iFood · PIX')
    expect(pix).toContain('R$ 40,00')

    const exato = await textoDaLinha(page, 3)
    expect(exato).toContain('WhatsApp/Balcão · Dinheiro')
    expect(exato).toContain('R$ 20,00')
    expect(exato).not.toContain('Recebido')

    const comTroco = await textoDaLinha(page, 4)
    expect(comTroco).toContain('11:02')
    expect(comTroco).toContain('Marmita grande')
    expect(comTroco).toContain('R$ 32,50')
    expect(comTroco).toContain('Recebido R$ 50,00, troco R$ 17,50')
  })

  test('a venda e a saída registradas aparecem no topo sem recarregar a página', async ({
    page,
  }) => {
    const estado = await prepararApi(page)
    await abrirTelaDoDia(page)
    await expect(secao(page).getByText(VAZIA)).toBeVisible()

    await preencherVenda(page, { valor: '27,90', descricao: 'Marmita média' })
    await confirmarVenda(page)
    await expect(linhas(page)).toHaveCount(1)
    expect(await textoDaLinha(page, 0)).toContain('Marmita média')

    await abrirNovaSaida(page)
    await preencherSaida(page, { valor: '60,00' })
    await confirmarSaida(page)
    await expect(linhas(page)).toHaveCount(2)
    expect(await textoDaLinha(page, 0)).toContain('Saiu R$ 60,00')
    expect(await textoDaLinha(page, 1)).toContain('R$ 27,90')
    expect(estado.pedidosListagem).toEqual(['17', '17', '17'])
  })

  test('a movimentação estornada continua na lista, marcada, com a data e a hora do estorno', async ({
    page,
  }) => {
    const { vendas, saidas } = lancamentosDoCenario2()
    vendas[2].estornadoEm = '2026-12-02T12:41:17-03:00'
    await prepararApi(page, { dia: criarDia({ totalLancamentos: 5 }), vendas, saidas })
    await abrirTelaDoDia(page)

    const estornada = linhas(page).nth(2)
    await expect(estornada).toContainText('Estornada')
    await expect(estornada).toContainText('Estornada em 02/12/2026 às 12:41')
    await expect(estornada).toHaveClass(/estornada/)
    await expect(estornada.getByRole('button', { name: 'Estornar' })).toHaveCount(0)
  })

  test('o dia sem movimentações mostra a mensagem própria', async ({ page }) => {
    await prepararApi(page)
    await abrirTelaDoDia(page)

    await expect(secao(page).getByText(VAZIA)).toBeVisible()
    await expect(linhas(page)).toHaveCount(0)
  })

  test('na falha da listagem mantém as linhas e tentar de novo busca outra vez', async ({
    page,
  }) => {
    let falhar = false
    const { vendas, saidas } = lancamentosDoCenario2()
    await prepararApi(page, {
      dia: criarDia({ totalLancamentos: 5 }),
      vendas,
      saidas,
      responderListagem: () =>
        falhar ? { status: 500, contentType: 'application/json', body: '{}' } : undefined,
    })
    await abrirTelaDoDia(page)
    await expect(linhas(page)).toHaveCount(5)

    falhar = true
    await preencherVenda(page, { valor: '10,00' })
    await confirmarVenda(page)

    await expect(secao(page).getByRole('alert')).toHaveText(FALHA)
    await expect(linhas(page)).toHaveCount(5)
    await expect(secao(page).getByText(VAZIA)).toHaveCount(0)

    falhar = false
    await secao(page).getByRole('button', { name: 'Tentar de novo' }).click()
    await expect(linhas(page)).toHaveCount(6)
    await expect(secao(page).getByRole('alert')).toHaveCount(0)
  })

  test('aba aberta antes do fechamento passa para o dia novo e lista o dia novo', async ({
    page,
  }) => {
    const { vendas, saidas } = lancamentosDoCenario2()
    const estado = await prepararApi(page, {
      dia: criarDia({ totalLancamentos: 5 }),
      vendas,
      saidas,
      responderVenda: ({ tentativa, estado: atual }) => {
        if (tentativa.diaId !== Number(atual.dia.id)) {
          return {
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({ sucesso: false, mensagem: MENSAGEM_DIA_ENCERRADO }),
          }
        }
        return undefined
      },
    })
    await abrirTelaDoDia(page)
    await expect(linhas(page)).toHaveCount(5)
    const leiturasAntes = estado.leiturasDoDia

    // O caixa é encerrado em outra aba: o servidor já tem o dia 18 em andamento.
    estado.dia = criarDia({ id: 18, horaInicio: '23:48:12' })

    await preencherVenda(page, { valor: '19,90' })
    await confirmarVenda(page)

    await expect(page.getByText(MENSAGEM_DIA_ENCERRADO)).toBeVisible()
    await expect(page.getByText('Dia em andamento desde 02/12/2026 23:48')).toBeVisible()
    await expect(secao(page).getByText(VAZIA)).toBeVisible()
    await expect(linhas(page)).toHaveCount(0)
    expect(estado.leiturasDoDia - leiturasAntes).toBe(1)
    expect(estado.pedidosListagem.at(-1)).toBe('18')
  })
}
