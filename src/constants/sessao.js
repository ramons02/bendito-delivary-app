/** Textos fixos da tela de login e da saída do sistema. */

export const TEXTOS_LOGIN = {
  titulo: 'Acesso ao caixa',
  etiqueta: 'Área restrita',
  subtitulo: 'Entre com o usuário do administrador para lançar e conferir o dia.',
  usuario: 'Usuário',
  usuarioDica: 'Digite seu usuário',
  senha: 'Senha',
  senhaDica: 'Digite sua senha',
  entrar: 'Entrar',
  voltar: 'Voltar para o início',
  mostrarSenha: 'Mostrar senha',
  ocultarSenha: 'Ocultar senha',
  nota: 'Acesso exclusivo do administrador do Bendito Fogão.',
  logoAlt: 'Bendito Fogão Marmitaria Delivery',
  lema: 'Feito no dia, feito com amor!',
  frase: 'O caixa da marmitaria, simples como a cozinha precisa.',
}

export const DESTAQUES_LOGIN = [
  'Vendas do dia com troco na hora',
  'Saídas e gaveta sempre em dia',
  'Fechamento e histórico guardados',
]

export const TEXTO_SAIR = 'Sair'

export const MENSAGENS_SESSAO = {
  camposObrigatorios: 'Informe o usuário e a senha.',
  credenciaisInvalidas: 'Usuário ou senha incorretos.',
  falhaEntrar: 'Não foi possível entrar. Verifique a conexão e tente de novo.',
  falhaSair: 'Não foi possível sair. Tente de novo.',
}

/** Mensagem do bloqueio do login, com `1 segundo` no singular. */
export function textoBloqueio(n) {
  const segundos = n === 1 ? '1 segundo' : `${n} segundos`
  return `Muitas tentativas erradas. O login está bloqueado por ${segundos}.`
}
