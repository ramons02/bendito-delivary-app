/**
 * Textos fixos da tela Configuração (Minha conta e Contas). As mensagens de
 * campo são as mesmas da API de contas, sem o prefixo `[campo]` que o servidor
 * acrescenta.
 */
export const MENSAGENS_CONTA = {
  USUARIO_OBRIGATORIO: 'Informe o usuário.',
  USUARIO_LONGO: 'O usuário pode ter no máximo 60 caracteres.',
  USUARIO_EM_USO: 'Este usuário já está em uso.',
  USUARIO_IGUAL_AO_ATUAL: 'Informe um usuário diferente do atual.',
  SENHA_OBRIGATORIA: 'Informe a senha.',
  SENHA_CURTA: 'A senha precisa ter ao menos 8 caracteres.',
  SENHA_LONGA: 'A senha é longa demais.',
  CONFIRMACAO_DIFERENTE: 'A confirmação precisa ser igual à senha.',
  SENHA_ATUAL_OBRIGATORIA: 'Informe a senha atual.',
  SENHA_ATUAL_INCORRETA: 'Senha atual incorreta.',
  SENHA_NOVA_IGUAL_A_ATUAL: 'A senha nova precisa ser diferente da atual.',
}

/** Limites das regras de campo das contas. */
export const LIMITES_CONTA = {
  USUARIO_MAXIMO: 60,
  SENHA_MINIMA: 8,
  SENHA_MAXIMA_BYTES: 72,
}

export const TEXTOS_CONFIGURACAO = {
  TITULO: 'Configuração',
  FALHA_SALVAR: 'Não foi possível salvar. Verifique a conexão e tente de novo.',
}

export const TEXTOS_MINHA_CONTA = {
  TITULO: 'Minha conta',
  USUARIO_ATUAL: 'Usuário atual:',
  TROCAR_USUARIO: 'Trocar usuário',
  USUARIO_NOVO: 'Usuário novo',
  SENHA_ATUAL: 'Senha atual',
  SALVAR_USUARIO: 'Salvar usuário',
  TROCAR_SENHA: 'Trocar senha',
  SENHA_NOVA: 'Senha nova',
  CONFIRMAR_SENHA_NOVA: 'Confirmar senha nova',
  SALVAR_SENHA: 'Salvar senha',
  USUARIO_ALTERADO: 'Usuário alterado. As outras sessões desta conta foram encerradas.',
  SENHA_ALTERADA: 'Senha alterada. As outras sessões desta conta foram encerradas.',
}

export const TEXTOS_CONTAS = {
  TITULO: 'Contas',
  CARREGANDO: 'Carregando as contas.',
  FALHA_CARREGAR: 'Não foi possível carregar as contas.',
  TENTAR_DE_NOVO: 'Tentar de novo',
  USUARIO: 'Usuário',
  SITUACAO: 'Situação',
  ULTIMO_ACESSO: 'Último acesso',
  ACOES: 'Ações',
  ATIVA: 'Ativa',
  DESATIVADA: 'Desativada',
  NUNCA_ENTROU: 'Nunca entrou',
  VOCE: 'Você',
  REDEFINIR_SENHA: 'Redefinir senha',
  DESATIVAR: 'Desativar',
  REATIVAR: 'Reativar',
  CANCELAR: 'Cancelar',
  NOVA_CONTA: 'Nova conta',
  SENHA_INICIAL: 'Senha inicial',
  CONFIRMAR_SENHA: 'Confirmar senha',
  CRIAR_CONTA: 'Criar conta',
  SENHA_NOVA: 'Senha nova',
  CONFIRMAR_SENHA_NOVA: 'Confirmar senha nova',
  SALVAR_SENHA: 'Salvar senha',
  CONTA_CRIADA: 'Conta criada.',
  SENHA_REDEFINIDA: 'Senha redefinida. As sessões abertas dessa conta foram encerradas.',
  CONTA_DESATIVADA: 'Conta desativada.',
  CONTA_REATIVADA: 'Conta reativada.',
}

/** Nomes acessíveis das ações de cada conta, completados pelo usuário. */
export const rotuloRedefinir = (usuario) => `Redefinir senha de ${usuario}`
export const rotuloDesativar = (usuario) => `Desativar ${usuario}`
export const rotuloReativar = (usuario) => `Reativar ${usuario}`

export const tituloRedefinir = (usuario) => `Redefinir a senha de ${usuario}`

export const perguntaDesativar = (usuario) =>
  `Desativar a conta ${usuario}? Ela sai do sistema na hora e não entra mais até ser reativada.`
