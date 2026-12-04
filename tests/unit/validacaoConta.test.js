import { describe, expect, it } from 'vitest'
import {
  validarNovaConta,
  validarRedefinicao,
  validarTrocaSenha,
  validarTrocaUsuario,
} from '../../src/utils/validacaoConta.js'

const OBRIGATORIO = 'Informe o usuário.'
const LONGO = 'O usuário pode ter no máximo 60 caracteres.'
const SENHA_VAZIA = 'Informe a senha.'
const CURTA = 'A senha precisa ter ao menos 8 caracteres.'
const LONGA = 'A senha é longa demais.'
const DIFERENTE = 'A confirmação precisa ser igual à senha.'
const ATUAL_VAZIA = 'Informe a senha atual.'

const SENHA_OK = 'senha-ok-1'

describe('validarNovaConta', () => {
  it('aceita usuário, senha e confirmação válidos', () => {
    expect(validarNovaConta({ usuario: 'ana', senha: SENHA_OK, confirmacao: SENHA_OK })).toEqual({})
  })

  it('recusa os três campos de uma vez, na ordem do formulário', () => {
    const erros = validarNovaConta({ usuario: '', senha: '', confirmacao: 'x' })
    expect(erros).toEqual({ usuario: OBRIGATORIO, senha: SENHA_VAZIA, confirmacao: DIFERENTE })
    expect(Object.keys(erros)).toEqual(['usuario', 'senha', 'confirmacao'])
  })

  it('usuário só com espaços vale como vazio', () => {
    expect(validarNovaConta({ usuario: '   ', senha: SENHA_OK, confirmacao: SENHA_OK })).toEqual({
      usuario: OBRIGATORIO,
    })
  })

  it('usuário com 60 pontos de código depois de aparar passa; com 61 é recusado', () => {
    const sessenta = 'ã'.repeat(60)
    expect(
      validarNovaConta({ usuario: `  ${sessenta}  `, senha: SENHA_OK, confirmacao: SENHA_OK })
    ).toEqual({})
    expect(
      validarNovaConta({ usuario: `${sessenta}a`, senha: SENHA_OK, confirmacao: SENHA_OK })
    ).toEqual({ usuario: LONGO })
  })

  it('conta emoji como um ponto de código no usuário', () => {
    const sessenta = '\u{1F600}'.repeat(60)
    expect(validarNovaConta({ usuario: sessenta, senha: SENHA_OK, confirmacao: SENHA_OK })).toEqual(
      {}
    )
  })

  it('senha com 7 pontos de código é curta; com 8 passa', () => {
    expect(validarNovaConta({ usuario: 'a', senha: '1234567', confirmacao: '1234567' })).toEqual({
      senha: CURTA,
    })
    expect(validarNovaConta({ usuario: 'a', senha: '12345678', confirmacao: '12345678' })).toEqual(
      {}
    )
  })

  it('senha com 72 bytes em UTF-8 passa; com 73 é longa', () => {
    const setentaEDois = 'ç'.repeat(36)
    const setentaETres = `${setentaEDois}a`
    expect(
      validarNovaConta({ usuario: 'a', senha: setentaEDois, confirmacao: setentaEDois })
    ).toEqual({})
    expect(
      validarNovaConta({ usuario: 'a', senha: setentaETres, confirmacao: setentaETres })
    ).toEqual({ senha: LONGA })
  })

  it('a regra do mínimo vem antes da do máximo', () => {
    const curtaPesada = '\u{1F600}'.repeat(7)
    expect(
      validarNovaConta({ usuario: 'a', senha: curtaPesada, confirmacao: curtaPesada })
    ).toEqual({ senha: CURTA })
  })

  it('não apara a senha: espaços contam e a confirmação precisa ser igual com eles', () => {
    expect(validarNovaConta({ usuario: 'a', senha: '  123456', confirmacao: '  123456' })).toEqual(
      {}
    )
    expect(
      validarNovaConta({ usuario: 'a', senha: ' senha-1234', confirmacao: 'senha-1234' })
    ).toEqual({ confirmacao: DIFERENTE })
  })

  it('senha só de espaços não é vazia', () => {
    expect(validarNovaConta({ usuario: 'a', senha: '        ', confirmacao: '        ' })).toEqual(
      {}
    )
  })

  it('campos ausentes valem como vazios', () => {
    expect(validarNovaConta({})).toEqual({ usuario: OBRIGATORIO, senha: SENHA_VAZIA })
  })
})

describe('validarRedefinicao', () => {
  it('aceita senha e confirmação iguais', () => {
    expect(validarRedefinicao({ senha: SENHA_OK, confirmacao: SENHA_OK })).toEqual({})
  })

  it('recusa senha vazia, curta, longa e confirmação diferente', () => {
    expect(validarRedefinicao({ senha: '', confirmacao: '' })).toEqual({ senha: SENHA_VAZIA })
    expect(validarRedefinicao({ senha: 'curta1', confirmacao: 'curta1' })).toEqual({ senha: CURTA })
    expect(validarRedefinicao({ senha: 'a'.repeat(73), confirmacao: 'a'.repeat(73) })).toEqual({
      senha: LONGA,
    })
    expect(validarRedefinicao({ senha: SENHA_OK, confirmacao: 'outra-senha' })).toEqual({
      confirmacao: DIFERENTE,
    })
  })
})

describe('validarTrocaSenha', () => {
  it('aceita os três campos válidos, sem conferir se a nova é igual à atual (só o servidor sabe)', () => {
    expect(
      validarTrocaSenha({ senhaAtual: SENHA_OK, senhaNova: SENHA_OK, confirmacao: SENHA_OK })
    ).toEqual({})
  })

  it('recusa senha atual vazia, senha nova e confirmação, na ordem', () => {
    const erros = validarTrocaSenha({ senhaAtual: '', senhaNova: 'curta1', confirmacao: 'x' })
    expect(erros).toEqual({ senhaAtual: ATUAL_VAZIA, senhaNova: CURTA, confirmacao: DIFERENTE })
    expect(Object.keys(erros)).toEqual(['senhaAtual', 'senhaNova', 'confirmacao'])
  })

  it('senha atual com qualquer caractere não é recusada na tela', () => {
    expect(
      validarTrocaSenha({ senhaAtual: ' ', senhaNova: SENHA_OK, confirmacao: SENHA_OK })
    ).toEqual({})
  })
})

describe('validarTrocaUsuario', () => {
  it('aceita usuário e senha atual, sem conferir usuário igual ao atual (só o servidor sabe)', () => {
    expect(validarTrocaUsuario({ usuario: 'ADMIN', senhaAtual: 'x' })).toEqual({})
  })

  it('recusa usuário vazio, longo e senha atual vazia', () => {
    expect(validarTrocaUsuario({ usuario: ' ', senhaAtual: '' })).toEqual({
      usuario: OBRIGATORIO,
      senhaAtual: ATUAL_VAZIA,
    })
    expect(validarTrocaUsuario({ usuario: 'a'.repeat(61), senhaAtual: 'x' })).toEqual({
      usuario: LONGO,
    })
  })
})
