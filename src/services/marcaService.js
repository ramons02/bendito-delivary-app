import { requisitar } from './api.js'

const MARCA = '/api/v1/marca'

/**
 * Identidade da marca, pelo contrato da marca. A leitura é aberta sem sessão;
 * salvar e restaurar exigem sessão. A falha chega como ErroApi, com o status,
 * o campo do prefixo e a mensagem (zero de status na falha de rede).
 */

/** Lê a identidade gravada. */
export function ler() {
  return requisitar(MARCA)
}

/**
 * Salva a identidade e devolve a gravada. Os campos vão como digitados; a
 * imagem em Base64 vai em `logo` só quando uma nova foi escolhida.
 */
export function salvar({ nome, lema, whatsapp1, whatsapp2, instagram, cor }, logo) {
  const corpo = { nome, lema, whatsapp1, whatsapp2, instagram, cor }
  if (logo) corpo.logo = logo
  return requisitar(MARCA, { metodo: 'PUT', corpo })
}

/** Volta a identidade ao padrão e devolve o padrão gravado. */
export function restaurar() {
  return requisitar(`${MARCA}/restauracao`, { metodo: 'POST' })
}

export const marcaService = { ler, salvar, restaurar }
