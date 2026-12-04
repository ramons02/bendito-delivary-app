import { NOME_CSV_LISTA, nomeCsvDetalhe } from '../constants/exportacao.js'
import { ErroApi, caminhoApi } from './api.js'

const MENSAGEM_SEM_SERVIDOR =
  'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.'

/**
 * Nome do arquivo em `Content-Disposition`: o `filename*` codificado tem
 * precedência sobre o `filename`, com ou sem aspas. Sem nome, devolve nulo.
 */
function nomeDoCabecalho(cabecalho) {
  const texto = String(cabecalho ?? '')
  const codificado = /filename\*\s*=\s*[^']*''([^;]+)/i.exec(texto)
  if (codificado) {
    try {
      return decodeURIComponent(codificado[1].trim())
    } catch {
      // Nome codificado inválido: segue para o nome simples.
    }
  }
  const simples = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(texto)
  const nome = (simples?.[1] ?? simples?.[2] ?? '').trim()
  return nome || null
}

/** Corpo da falha, em JSON quando der, para a mensagem e o status chegarem à tela. */
async function corpoDaFalha(resposta) {
  try {
    return JSON.parse(await resposta.text())
  } catch {
    return null
  }
}

/** Entrega o arquivo para download por um endereço temporário, liberado logo depois. */
function entregar(blob, nome) {
  const endereco = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = endereco
  link.download = nome
  link.hidden = true
  document.body.appendChild(link)
  try {
    link.click()
  } finally {
    link.remove()
    URL.revokeObjectURL(endereco)
  }
}

/**
 * Pede o arquivo, confere o status e só então o baixa. Em falha de rede,
 * `4xx` ou `5xx`, rejeita com `ErroApi` e o status (zero na rede), sem baixar
 * nada.
 */
async function baixar(caminho, nomeDeReserva) {
  let resposta
  let blob
  try {
    resposta = await fetch(caminhoApi(caminho), {
      method: 'GET',
      headers: { Accept: 'text/csv, application/json' },
    })
  } catch {
    throw new ErroApi(0, { mensagem: MENSAGEM_SEM_SERVIDOR })
  }

  if (!resposta.ok) {
    throw new ErroApi(resposta.status, await corpoDaFalha(resposta))
  }

  try {
    blob = await resposta.blob()
  } catch {
    throw new ErroApi(0, { mensagem: MENSAGEM_SEM_SERVIDOR })
  }

  const nome = nomeDoCabecalho(resposta.headers?.get('Content-Disposition')) ?? nomeDeReserva
  entregar(blob, nome)
}

/**
 * Baixa o CSV da lista de dias encerrados do período. Só as datas preenchidas
 * viram parâmetros; sem nenhuma, o arquivo traz todo o histórico.
 */
export function baixarCsvLista({ dataInicial, dataFinal } = {}) {
  const parametros = new URLSearchParams()
  if (dataInicial) parametros.set('dataInicial', dataInicial)
  if (dataFinal) parametros.set('dataFinal', dataFinal)
  const consulta = parametros.toString()
  return baixar(
    `/api/v1/dias/encerrados/exportacao${consulta ? `?${consulta}` : ''}`,
    NOME_CSV_LISTA
  )
}

/**
 * Baixa o CSV do detalhe de um dia encerrado. A `dataInicio`, opcional, só
 * monta o nome de reserva quando a resposta não traz o nome do arquivo.
 */
export function baixarCsvDetalhe(diaId, { dataInicio } = {}) {
  return baixar(
    `/api/v1/dias/${encodeURIComponent(String(diaId))}/exportacao`,
    nomeCsvDetalhe(dataInicio)
  )
}
