// Publica a tela no Vercel, no projeto e com a configuração do ambiente pedido.
// Uso: node scripts/publicar-tela.js <homologacao|producao>
// A produção é publicada sozinha pelo fluxo publicar-producao.yml; este roteiro
// publica a homologação e serve de reserva manual da produção.
import { execFileSync, spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const AMBIENTES = {
  homologacao: { ramo: 'dev', projeto: 'bendito-fogao-homolog', configuracao: 'vercel.json' },
  producao: { ramo: 'main', projeto: 'bendito-fogao', configuracao: 'vercel.producao.json' },
}

export const MENSAGENS = {
  ambienteDesconhecido: 'Ambiente desconhecido: use homologacao ou producao.',
  producaoForaDaMain: 'A produção só é publicada da main.',
  homologacaoForaDaDev: 'A homologação só é publicada da dev.',
  arvoreSuja: 'Há mudanças não gravadas. Grave ou descarte antes de publicar.',
}

export function planoPublicacao({ ambiente, ramo, arvoreLimpa }) {
  if (!Object.hasOwn(AMBIENTES, ambiente)) {
    throw new Error(MENSAGENS.ambienteDesconhecido)
  }
  if (ambiente === 'producao' && ramo !== 'main') {
    throw new Error(MENSAGENS.producaoForaDaMain)
  }
  if (ambiente === 'homologacao' && ramo !== 'dev') {
    throw new Error(MENSAGENS.homologacaoForaDaDev)
  }
  if (!arvoreLimpa) {
    throw new Error(MENSAGENS.arvoreSuja)
  }
  const { projeto, configuracao } = AMBIENTES[ambiente]
  return { projeto, configuracao }
}

function git(...argumentos) {
  return execFileSync('git', argumentos, { encoding: 'utf8' }).trim()
}

function vercel(...argumentos) {
  const resultado = spawnSync('vercel', argumentos, { stdio: 'inherit' })
  if (resultado.error) {
    console.error(resultado.error.message)
    return 1
  }
  return resultado.status ?? 1
}

function executar(ambiente) {
  const ramo = git('rev-parse', '--abbrev-ref', 'HEAD')
  const arvoreLimpa = git('status', '--porcelain') === ''
  let plano
  try {
    plano = planoPublicacao({ ambiente, ramo, arvoreLimpa })
  } catch (erro) {
    console.error(erro.message)
    return 2
  }
  const commit = git('rev-parse', '--short', 'HEAD')

  const ligacao = vercel('link', '--yes', '--project', plano.projeto)
  if (ligacao !== 0) return ligacao

  const publicacao = vercel('deploy', '--prod', '--local-config', plano.configuracao)
  if (publicacao !== 0) return publicacao

  console.log(`Ambiente: ${ambiente}`)
  console.log(`Projeto: ${plano.projeto}`)
  console.log(`Commit: ${commit}`)
  return 0
}

function chamadoDireto() {
  if (!process.argv[1]) return false
  return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])
}

if (chamadoDireto()) {
  process.exitCode = executar(process.argv[2])
}
