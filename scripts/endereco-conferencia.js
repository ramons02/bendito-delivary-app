// Monta o endereço de conferência da API da produção (CONFERIR_API) a partir do
// destino do repasse em vercel.producao.json, a única fonte desse endereço no app.
// Uso: node scripts/endereco-conferencia.js
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const FIM_REPASSE = '/api/:path*'
const FIM_CONFERENCIA = '/api/v1/marca'

export function enderecoConferencia(configuracao) {
  const regras = configuracao?.rewrites
  if (!Array.isArray(regras) || regras.length !== 1) {
    throw new Error('A configuração precisa ter uma única regra de repasse.')
  }
  const destino = regras[0].destination
  if (
    typeof destino !== 'string' ||
    !destino.startsWith('https://') ||
    !destino.endsWith(FIM_REPASSE) ||
    destino.length <= 'https://'.length + FIM_REPASSE.length
  ) {
    throw new Error('O destino do repasse precisa começar por https:// e terminar em /api/:path*.')
  }
  return destino.slice(0, -FIM_REPASSE.length) + FIM_CONFERENCIA
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])
}

if (chamadoDireto()) {
  try {
    const arquivo = new URL('../vercel.producao.json', import.meta.url)
    const configuracao = JSON.parse(readFileSync(arquivo, 'utf8'))
    console.log(enderecoConferencia(configuracao))
  } catch (erro) {
    console.error(erro.message)
    process.exitCode = 1
  }
}
