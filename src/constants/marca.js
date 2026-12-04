/**
 * Identidade da marca (contrato da marca): o padrão, as seis cores com os dois
 * tons de cada uma, as mensagens das recusas do servidor, sem o prefixo
 * `[campo]`, e os textos da seção `Identidade da marca` da configuração.
 */

/** Identidade padrão, usada até a leitura terminar e na falha da leitura. */
export const MARCA_PADRAO = Object.freeze({
  nome: 'Bendito Fogão',
  lema: 'Feito no dia, feito com amor!',
  whatsapp1: '62994007655',
  whatsapp2: '62993239352',
  instagram: 'benditofogaocaseiro2026',
  cor: 'LARANJA',
  logoVersao: null,
})

/** Seis cores, cada uma com o tom principal e o tom escuro. A primeira é a padrão. */
export const CORES = Object.freeze([
  { codigo: 'LARANJA', nome: 'Laranja chama', principal: '#f58a1f', escuro: '#d86c0c' },
  { codigo: 'TOMATE', nome: 'Vermelho tomate', principal: '#f47a5f', escuro: '#df4a30' },
  { codigo: 'MOSTARDA', nome: 'Amarelo mostarda', principal: '#f2b232', escuro: '#a17717' },
  { codigo: 'ERVA', nome: 'Verde erva', principal: '#5cc066', escuro: '#22922e' },
  { codigo: 'CEU', nome: 'Azul céu', principal: '#5aaee6', escuro: '#1d84cd' },
  { codigo: 'GOIABA', nome: 'Rosa goiaba', principal: '#f2839f', escuro: '#e0466c' },
])

/** Logo padrão, servida pela própria tela. */
export const LOGO_PADRAO = '/logo.jpeg'

/** Rota da logo própria; o parâmetro `v` só troca o endereço a cada logo nova. */
export const ROTA_LOGO = '/api/v1/marca/logo'

/** Limites das regras de campo da identidade. */
export const LIMITES_MARCA = {
  NOME_MAXIMO: 40,
  LEMA_MAXIMO: 80,
  LOGO_MAXIMA_BYTES: 1048576,
}

export const MENSAGENS_MARCA = {
  NOME_OBRIGATORIO: 'Informe o nome da marca.',
  NOME_LONGO: 'O nome da marca pode ter no máximo 40 caracteres.',
  LEMA_OBRIGATORIO: 'Informe o lema.',
  LEMA_LONGO: 'O lema pode ter no máximo 80 caracteres.',
  WHATSAPP_INVALIDO: 'Informe o WhatsApp com DDD, 10 ou 11 números.',
  INSTAGRAM_INVALIDO: 'Use só letras, números, ponto e sublinhado, até 30 caracteres.',
  COR_INVALIDA: 'Escolha uma cor da lista.',
  LOGO_TIPO_INVALIDO: 'Envie uma imagem PNG, JPEG ou WebP.',
  LOGO_GRANDE: 'A imagem pode ter no máximo 1 MB.',
}

export const TEXTOS_IDENTIDADE = {
  TITULO: 'Identidade da marca',
  LOGO: 'Logo',
  LOGO_ATUAL: 'Logo atual',
  PREVIA: 'Prévia da nova logo',
  ESCOLHER_IMAGEM: 'Escolher imagem',
  NOME: 'Nome da marca',
  LEMA: 'Lema',
  WHATSAPP1: 'WhatsApp 1 (opcional)',
  WHATSAPP2: 'WhatsApp 2 (opcional)',
  INSTAGRAM: 'Instagram (opcional)',
  COR: 'Cor principal',
  SALVAR: 'Salvar identidade',
  RESTAURAR_PADRAO: 'Restaurar padrão',
  PERGUNTA_RESTAURAR:
    'Restaurar a identidade padrão? A logo, o nome, o lema, os contatos e a cor voltam aos originais.',
  RESTAURAR: 'Restaurar',
  CANCELAR: 'Cancelar',
  SALVA: 'Identidade salva.',
  RESTAURADA: 'Identidade padrão restaurada.',
}

/** Tipos de imagem aceitos na escolha do arquivo. */
export const TIPOS_DE_IMAGEM = 'image/png,image/jpeg,image/webp'
