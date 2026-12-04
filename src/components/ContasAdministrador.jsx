import { useCallback, useEffect, useRef, useState } from 'react'
import {
  TEXTOS_CONFIGURACAO,
  TEXTOS_CONTAS,
  perguntaDesativar,
  rotuloDesativar,
  rotuloReativar,
  rotuloRedefinir,
  tituloRedefinir,
} from '../constants/configuracao.js'
import { criar, desativar, listar, reativar, redefinirSenha } from '../services/contaService.js'
import { primeiroRecusado, useFocoPendente } from '../utils/focoPendente.js'
import { formatarDataHoraRestaurante } from '../utils/formato.js'
import { validarNovaConta, validarRedefinicao } from '../utils/validacaoConta.js'
import { AlertaConfiguracao, AvisoSucesso, CampoConfiguracao } from './CamposConfiguracao.jsx'

const VAZIO_NOVA = { usuario: '', senha: '', confirmacao: '' }
const VAZIO_REDEFINIR = { senha: '', confirmacao: '' }

const IDS_NOVA = {
  usuario: 'contas-usuario',
  senha: 'contas-senha',
  confirmacao: 'contas-confirmacao',
}
const IDS_REDEFINIR = {
  senha: 'contas-redefinir-senha',
  confirmacao: 'contas-redefinir-confirmacao',
}
const ID_CANCELAR_DESATIVAR = 'contas-desativar-cancelar'

const seletorAcao = (tipo, id) => `[data-acao="${tipo}-${id}"]`

/** Recusa de regra (`422`) ou conta não encontrada (`404`): vai acima da tabela e a lista é relida. */
const ehRecusaDaLista = (erro) => erro?.status === 422 || erro?.status === 404

/**
 * Seção Contas: lista todas as contas ao abrir, com a conta da sessão marcada
 * `Você` e sem ações, cria contas, redefine a senha, desativa com confirmação
 * e reativa direto. Só um formulário de redefinição ou confirmação fica aberto
 * por vez. Uma ação por vez: o toque duplo é ignorado e o botão fica
 * indisponível durante o envio.
 */
export default function ContasAdministrador() {
  const [contas, setContas] = useState([])
  const [leitura, setLeitura] = useState('carregando')
  const [aviso, setAviso] = useState('')
  const [alertaLista, setAlertaLista] = useState('')
  const [aberto, setAberto] = useState(null)
  const [enviando, setEnviando] = useState('')
  const ocupado = useRef(false)

  const [formNova, setFormNova] = useState(VAZIO_NOVA)
  const [errosNova, setErrosNova] = useState({})
  const [alertaNova, setAlertaNova] = useState('')
  const [formRedefinir, setFormRedefinir] = useState(VAZIO_REDEFINIR)
  const [errosRedefinir, setErrosRedefinir] = useState({})
  const [alertaAberto, setAlertaAberto] = useState('')

  const focar = useFocoPendente()
  const ultimaLeitura = useRef(0)

  const ler = useCallback(async ({ mostrarCarregando = false } = {}) => {
    const numero = ultimaLeitura.current + 1
    ultimaLeitura.current = numero
    if (mostrarCarregando) setLeitura('carregando')
    try {
      const lista = await listar()
      if (ultimaLeitura.current !== numero) return
      setContas(lista)
      setLeitura('pronta')
    } catch (erro) {
      if (ultimaLeitura.current !== numero || erro?.status === 401) return
      setLeitura('falha')
    }
  }, [])

  useEffect(() => {
    ler()
  }, [ler])

  const alvo = aberto ? contas.find((conta) => conta.id === aberto.id) : null

  const limparMensagens = () => {
    setAviso('')
    setAlertaLista('')
    setAlertaAberto('')
  }

  const abrir = (tipo, conta) => {
    limparMensagens()
    setFormRedefinir(VAZIO_REDEFINIR)
    setErrosRedefinir({})
    setAberto({ tipo, id: conta.id })
    focar(tipo === 'redefinir' ? IDS_REDEFINIR.senha : ID_CANCELAR_DESATIVAR)
  }

  const cancelar = () => {
    if (!aberto) return
    const anterior = aberto
    setAberto(null)
    setAlertaAberto('')
    focar(seletorAcao(anterior.tipo, anterior.id))
  }

  /**
   * Executa uma ação da seção: marca o botão como indisponível, chama a API e
   * trata o resultado. As recusas `422` e `404` vão acima da tabela, fecham o
   * formulário aberto e releem a lista; a falha de rede vai para `aoFalhar`.
   */
  async function executar(chave, { chamar, aoConcluir, aoRecusarCampo, aoFalhar }) {
    if (ocupado.current) return
    ocupado.current = true
    setEnviando(chave)
    try {
      const resultado = await chamar()
      setEnviando('')
      aoConcluir(resultado)
    } catch (erro) {
      setEnviando('')
      if (erro?.status === 401) return
      if (ehRecusaDaLista(erro)) {
        setAberto(null)
        setAlertaLista(erro.message)
        ler()
      } else if (erro?.status === 400 && aoRecusarCampo?.(erro)) {
        // recusa de campo já mostrada no formulário
      } else {
        aoFalhar()
      }
    } finally {
      ocupado.current = false
    }
  }

  const editarNova = (campo) => (valor) => {
    setFormNova((atuais) => ({ ...atuais, [campo]: valor }))
    setErrosNova((atuais) => (atuais[campo] ? { ...atuais, [campo]: '' } : atuais))
    setAviso('')
  }

  const editarRedefinir = (campo) => (valor) => {
    setFormRedefinir((atuais) => ({ ...atuais, [campo]: valor }))
    setErrosRedefinir((atuais) => (atuais[campo] ? { ...atuais, [campo]: '' } : atuais))
    setAviso('')
  }

  const criarConta = (evento) => {
    evento.preventDefault()
    if (ocupado.current) return
    limparMensagens()
    setAlertaNova('')
    setAberto(null)
    const erros = validarNovaConta(formNova)
    setErrosNova(erros)
    const primeiro = primeiroRecusado(erros, IDS_NOVA)
    if (primeiro) {
      focar(primeiro)
      return
    }
    executar('criar', {
      chamar: () => criar(formNova),
      aoConcluir: () => {
        setFormNova(VAZIO_NOVA)
        setErrosNova({})
        setAviso(TEXTOS_CONTAS.CONTA_CRIADA)
        ler()
      },
      aoRecusarCampo: (erro) => {
        if (!IDS_NOVA[erro.campo]) return false
        setErrosNova({ [erro.campo]: erro.mensagemCampo })
        focar(IDS_NOVA[erro.campo])
        return true
      },
      aoFalhar: () => setAlertaNova(TEXTOS_CONFIGURACAO.FALHA_SALVAR),
    })
  }

  const salvarRedefinicao = (evento) => {
    evento.preventDefault()
    if (ocupado.current || !alvo) return
    setAlertaAberto('')
    setAviso('')
    const erros = validarRedefinicao(formRedefinir)
    setErrosRedefinir(erros)
    const primeiro = primeiroRecusado(erros, IDS_REDEFINIR)
    if (primeiro) {
      focar(primeiro)
      return
    }
    executar('redefinir', {
      chamar: () => redefinirSenha(alvo.id, formRedefinir),
      aoConcluir: () => {
        setAberto(null)
        setFormRedefinir(VAZIO_REDEFINIR)
        setAviso(TEXTOS_CONTAS.SENHA_REDEFINIDA)
      },
      aoRecusarCampo: (erro) => {
        if (!IDS_REDEFINIR[erro.campo]) return false
        setErrosRedefinir({ [erro.campo]: erro.mensagemCampo })
        focar(IDS_REDEFINIR[erro.campo])
        return true
      },
      aoFalhar: () => setAlertaAberto(TEXTOS_CONFIGURACAO.FALHA_SALVAR),
    })
  }

  const confirmarDesativacao = () => {
    if (ocupado.current || !alvo) return
    setAlertaAberto('')
    executar('desativar', {
      chamar: () => desativar(alvo.id),
      aoConcluir: () => {
        setAberto(null)
        setAviso(TEXTOS_CONTAS.CONTA_DESATIVADA)
        ler()
      },
      aoFalhar: () => setAlertaAberto(TEXTOS_CONFIGURACAO.FALHA_SALVAR),
    })
  }

  const reativarConta = (conta) => {
    if (ocupado.current) return
    limparMensagens()
    setAberto(null)
    executar(`reativar-${conta.id}`, {
      chamar: () => reativar(conta.id),
      aoConcluir: () => {
        setAviso(TEXTOS_CONTAS.CONTA_REATIVADA)
        ler()
      },
      aoFalhar: () => setAlertaLista(TEXTOS_CONFIGURACAO.FALHA_SALVAR),
    })
  }

  return (
    <section className="cartao config-secao" aria-labelledby="config-contas">
      <h3 id="config-contas">{TEXTOS_CONTAS.TITULO}</h3>
      <AvisoSucesso texto={aviso} />
      <AlertaConfiguracao texto={alertaLista} />

      {leitura === 'carregando' && (
        <p className="texto-suave" role="status">
          {TEXTOS_CONTAS.CARREGANDO}
        </p>
      )}

      {leitura === 'falha' && (
        <div className="config-falha">
          <p className="aviso-erro" role="alert">
            {TEXTOS_CONTAS.FALHA_CARREGAR}
          </p>
          <button
            type="button"
            className="botao botao-contorno botao-mini"
            onClick={() => ler({ mostrarCarregando: true })}
          >
            {TEXTOS_CONTAS.TENTAR_DE_NOVO}
          </button>
        </div>
      )}

      {leitura === 'pronta' && (
        <div className="config-contas tabela-rolagem">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">{TEXTOS_CONTAS.USUARIO}</th>
                <th scope="col">{TEXTOS_CONTAS.SITUACAO}</th>
                <th scope="col">{TEXTOS_CONTAS.ULTIMO_ACESSO}</th>
                <th scope="col">{TEXTOS_CONTAS.ACOES}</th>
              </tr>
            </thead>
            <tbody>
              {contas.map((conta) => (
                <tr key={conta.id} data-usuario={conta.usuario}>
                  <td data-rotulo={TEXTOS_CONTAS.USUARIO}>
                    <span>
                      {conta.usuario}
                      {conta.propria && <span className="config-voce">{TEXTOS_CONTAS.VOCE}</span>}
                    </span>
                  </td>
                  <td data-rotulo={TEXTOS_CONTAS.SITUACAO}>
                    {conta.ativa ? TEXTOS_CONTAS.ATIVA : TEXTOS_CONTAS.DESATIVADA}
                  </td>
                  <td data-rotulo={TEXTOS_CONTAS.ULTIMO_ACESSO}>
                    {conta.ultimoAcesso
                      ? formatarDataHoraRestaurante(conta.ultimoAcesso)
                      : TEXTOS_CONTAS.NUNCA_ENTROU}
                  </td>
                  <td data-rotulo={TEXTOS_CONTAS.ACOES}>
                    {!conta.propria && (
                      <span className="config-acoes">
                        <button
                          type="button"
                          className="botao botao-mini botao-contorno"
                          data-acao={`redefinir-${conta.id}`}
                          aria-label={rotuloRedefinir(conta.usuario)}
                          onClick={() => abrir('redefinir', conta)}
                        >
                          {TEXTOS_CONTAS.REDEFINIR_SENHA}
                        </button>
                        {conta.ativa ? (
                          <button
                            type="button"
                            className="botao botao-mini botao-contorno"
                            data-acao={`desativar-${conta.id}`}
                            aria-label={rotuloDesativar(conta.usuario)}
                            onClick={() => abrir('desativar', conta)}
                          >
                            {TEXTOS_CONTAS.DESATIVAR}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="botao botao-mini botao-contorno"
                            data-acao={`reativar-${conta.id}`}
                            aria-label={rotuloReativar(conta.usuario)}
                            disabled={enviando === `reativar-${conta.id}`}
                            onClick={() => reativarConta(conta)}
                          >
                            {TEXTOS_CONTAS.REATIVAR}
                          </button>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {alvo && aberto.tipo === 'redefinir' && (
        <form
          className="config-form"
          aria-labelledby="config-redefinir"
          onSubmit={salvarRedefinicao}
          noValidate
        >
          <h4 id="config-redefinir">{tituloRedefinir(alvo.usuario)}</h4>
          <CampoConfiguracao
            id={IDS_REDEFINIR.senha}
            rotulo={TEXTOS_CONTAS.SENHA_NOVA}
            tipo="password"
            autoComplete="new-password"
            erro={errosRedefinir.senha}
            valor={formRedefinir.senha}
            onValor={editarRedefinir('senha')}
          />
          <CampoConfiguracao
            id={IDS_REDEFINIR.confirmacao}
            rotulo={TEXTOS_CONTAS.CONFIRMAR_SENHA_NOVA}
            tipo="password"
            autoComplete="new-password"
            erro={errosRedefinir.confirmacao}
            valor={formRedefinir.confirmacao}
            onValor={editarRedefinir('confirmacao')}
          />
          <AlertaConfiguracao texto={alertaAberto} />
          <div className="config-acoes">
            <button type="button" className="botao botao-contorno" onClick={cancelar}>
              {TEXTOS_CONTAS.CANCELAR}
            </button>
            <button
              type="submit"
              className="botao botao-principal"
              disabled={enviando === 'redefinir'}
            >
              {TEXTOS_CONTAS.SALVAR_SENHA}
            </button>
          </div>
        </form>
      )}

      {alvo && aberto.tipo === 'desativar' && (
        <div className="config-confirmacao">
          <p>{perguntaDesativar(alvo.usuario)}</p>
          <AlertaConfiguracao texto={alertaAberto} />
          <div className="config-acoes">
            <button
              type="button"
              id={ID_CANCELAR_DESATIVAR}
              className="botao botao-contorno"
              onClick={cancelar}
            >
              {TEXTOS_CONTAS.CANCELAR}
            </button>
            <button
              type="button"
              className="botao botao-perigo"
              disabled={enviando === 'desativar'}
              onClick={confirmarDesativacao}
            >
              {TEXTOS_CONTAS.DESATIVAR}
            </button>
          </div>
        </div>
      )}

      <form
        className="config-form"
        aria-labelledby="config-nova-conta"
        onSubmit={criarConta}
        noValidate
      >
        <h4 id="config-nova-conta">{TEXTOS_CONTAS.NOVA_CONTA}</h4>
        <CampoConfiguracao
          id={IDS_NOVA.usuario}
          rotulo={TEXTOS_CONTAS.USUARIO}
          autoComplete="off"
          erro={errosNova.usuario}
          valor={formNova.usuario}
          onValor={editarNova('usuario')}
        />
        <CampoConfiguracao
          id={IDS_NOVA.senha}
          rotulo={TEXTOS_CONTAS.SENHA_INICIAL}
          tipo="password"
          autoComplete="new-password"
          erro={errosNova.senha}
          valor={formNova.senha}
          onValor={editarNova('senha')}
        />
        <CampoConfiguracao
          id={IDS_NOVA.confirmacao}
          rotulo={TEXTOS_CONTAS.CONFIRMAR_SENHA}
          tipo="password"
          autoComplete="new-password"
          erro={errosNova.confirmacao}
          valor={formNova.confirmacao}
          onValor={editarNova('confirmacao')}
        />
        <AlertaConfiguracao texto={alertaNova} />
        <button type="submit" className="botao botao-principal" disabled={enviando === 'criar'}>
          {TEXTOS_CONTAS.CRIAR_CONTA}
        </button>
      </form>
    </section>
  )
}
