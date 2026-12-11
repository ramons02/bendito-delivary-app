import { useRef, useState } from 'react'
import { TEXTOS_CONFIGURACAO, TEXTOS_MINHA_CONTA } from '../constants/configuracao.js'
import { textoBloqueio } from '../constants/sessao.js'
import { trocarSenha, trocarUsuario } from '../services/contaService.js'
import { primeiroRecusado, useFocoPendente } from '../utils/focoPendente.js'
import { validarTrocaSenha, validarTrocaUsuario } from '../utils/validacaoConta.js'
import { AlertaConfiguracao, AvisoSucesso, CampoConfiguracao } from './CamposConfiguracao.jsx'

const VAZIO_USUARIO = { usuario: '', senhaAtual: '' }
const VAZIO_SENHA = { senhaAtual: '', senhaNova: '', confirmacao: '' }

const IDS_USUARIO = { usuario: 'mc-usuario-novo', senhaAtual: 'mc-usuario-senha-atual' }
const IDS_SENHA = {
  senhaAtual: 'mc-senha-atual',
  senhaNova: 'mc-senha-nova',
  confirmacao: 'mc-senha-confirmacao',
}

/**
 * Um formulário de Minha conta: valores, recusas por campo, alerta (bloqueio
 * ou falha de rede) e o envio em andamento, com o toque duplo ignorado.
 */
function useFormulario(vazio) {
  const [valores, setValores] = useState(vazio)
  const [erros, setErros] = useState({})
  const [alerta, setAlerta] = useState('')
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)
  return {
    valores,
    setValores,
    erros,
    setErros,
    alerta,
    setAlerta,
    enviando,
    setEnviando,
    enviandoRef,
  }
}

/**
 * Seção Minha conta: o usuário da sessão e os formulários Trocar usuário e
 * Trocar senha. Confere os campos antes de enviar, mostra as recusas do
 * servidor no campo do prefixo, o bloqueio do login com os segundos do
 * `Retry-After` e a falha de rede no próprio formulário, sem perder o que foi
 * digitado. No sucesso limpa os campos e leva o foco ao aviso.
 */
export default function MinhaConta({ usuario, aoTrocarUsuario }) {
  const formUsuario = useFormulario(VAZIO_USUARIO)
  const formSenha = useFormulario(VAZIO_SENHA)
  const [aviso, setAviso] = useState('')
  const focar = useFocoPendente()

  const editar = (form) => (campo) => (valor) => {
    form.setValores((atuais) => ({ ...atuais, [campo]: valor }))
    form.setErros((atuais) => (atuais[campo] ? { ...atuais, [campo]: '' } : atuais))
    setAviso('')
  }
  const editarUsuario = editar(formUsuario)
  const editarSenha = editar(formSenha)

  async function enviar(evento, { form, ids, validar, chamar, vazio, aoConcluir }) {
    evento.preventDefault()
    if (form.enviandoRef.current) return
    form.setAlerta('')
    setAviso('')
    const erros = validar(form.valores)
    form.setErros(erros)
    const primeiro = primeiroRecusado(erros, ids)
    if (primeiro) {
      focar(primeiro)
      return
    }

    form.enviandoRef.current = true
    form.setEnviando(true)
    try {
      const resultado = await chamar(form.valores)
      form.setEnviando(false)
      form.setValores(vazio)
      form.setErros({})
      setAviso(aoConcluir(resultado))
    } catch (erro) {
      form.setEnviando(false)
      if (erro?.status === 401) return
      if (erro?.status === 400 && erro.campo && ids[erro.campo]) {
        form.setErros({ [erro.campo]: erro.mensagemCampo })
        focar(ids[erro.campo])
      } else if (erro?.status === 429) {
        form.setErros({})
        form.setAlerta(textoBloqueio(erro.segundosBloqueio ?? 1))
      } else {
        form.setAlerta(TEXTOS_CONFIGURACAO.FALHA_SALVAR)
      }
    } finally {
      form.enviandoRef.current = false
    }
  }

  const salvarUsuario = (evento) =>
    enviar(evento, {
      form: formUsuario,
      ids: IDS_USUARIO,
      validar: validarTrocaUsuario,
      chamar: trocarUsuario,
      vazio: VAZIO_USUARIO,
      aoConcluir: (novo) => {
        if (novo) aoTrocarUsuario?.(novo)
        return TEXTOS_MINHA_CONTA.USUARIO_ALTERADO
      },
    })

  const salvarSenha = (evento) =>
    enviar(evento, {
      form: formSenha,
      ids: IDS_SENHA,
      validar: validarTrocaSenha,
      chamar: trocarSenha,
      vazio: VAZIO_SENHA,
      aoConcluir: () => TEXTOS_MINHA_CONTA.SENHA_ALTERADA,
    })

  return (
    <section className="cartao config-secao" aria-labelledby="config-minha-conta">
      <h3 id="config-minha-conta">{TEXTOS_MINHA_CONTA.TITULO}</h3>
      <p className="texto-suave config-usuario-atual">
        {TEXTOS_MINHA_CONTA.USUARIO_ATUAL} {usuario}
      </p>
      <AvisoSucesso texto={aviso} />
      <div className="config-forms">
        <form
          className="config-form"
          aria-labelledby="config-trocar-usuario"
          onSubmit={salvarUsuario}
          noValidate
        >
          <h4 id="config-trocar-usuario">{TEXTOS_MINHA_CONTA.TROCAR_USUARIO}</h4>
          <CampoConfiguracao
            id={IDS_USUARIO.usuario}
            rotulo={TEXTOS_MINHA_CONTA.USUARIO_NOVO}
            autoComplete="off"
            erro={formUsuario.erros.usuario}
            valor={formUsuario.valores.usuario}
            onValor={editarUsuario('usuario')}
          />
          <CampoConfiguracao
            id={IDS_USUARIO.senhaAtual}
            rotulo={TEXTOS_MINHA_CONTA.SENHA_ATUAL}
            tipo="password"
            autoComplete="current-password"
            erro={formUsuario.erros.senhaAtual}
            valor={formUsuario.valores.senhaAtual}
            onValor={editarUsuario('senhaAtual')}
          />
          <AlertaConfiguracao texto={formUsuario.alerta} />
          <button type="submit" className="botao botao-principal" disabled={formUsuario.enviando}>
            {TEXTOS_MINHA_CONTA.SALVAR_USUARIO}
          </button>
        </form>

        <form
          className="config-form"
          aria-labelledby="config-trocar-senha"
          onSubmit={salvarSenha}
          noValidate
        >
          <h4 id="config-trocar-senha">{TEXTOS_MINHA_CONTA.TROCAR_SENHA}</h4>
          <CampoConfiguracao
            id={IDS_SENHA.senhaAtual}
            rotulo={TEXTOS_MINHA_CONTA.SENHA_ATUAL}
            tipo="password"
            autoComplete="current-password"
            erro={formSenha.erros.senhaAtual}
            valor={formSenha.valores.senhaAtual}
            onValor={editarSenha('senhaAtual')}
          />
          <CampoConfiguracao
            id={IDS_SENHA.senhaNova}
            rotulo={TEXTOS_MINHA_CONTA.SENHA_NOVA}
            tipo="password"
            autoComplete="new-password"
            erro={formSenha.erros.senhaNova}
            valor={formSenha.valores.senhaNova}
            onValor={editarSenha('senhaNova')}
          />
          <CampoConfiguracao
            id={IDS_SENHA.confirmacao}
            rotulo={TEXTOS_MINHA_CONTA.CONFIRMAR_SENHA_NOVA}
            tipo="password"
            autoComplete="new-password"
            erro={formSenha.erros.confirmacao}
            valor={formSenha.valores.confirmacao}
            onValor={editarSenha('confirmacao')}
          />
          <AlertaConfiguracao texto={formSenha.alerta} />
          <button type="submit" className="botao botao-principal" disabled={formSenha.enviando}>
            {TEXTOS_MINHA_CONTA.SALVAR_SENHA}
          </button>
        </form>
      </div>
    </section>
  )
}
