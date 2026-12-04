import { useEffect, useRef, useState } from 'react'
import {
  DESTAQUES_LOGIN,
  MENSAGENS_SESSAO,
  TEXTOS_LOGIN,
  notaLogin,
  textoBloqueio,
} from '../constants/sessao.js'
import { useMarca } from '../contexts/MarcaContexto.jsx'
import { entrar } from '../services/sessaoService.js'
import { textoAlternativoLogo, urlLogo } from '../utils/marca.js'
import '../styles/login.css'

const icone = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: 'false',
}

const IconeUsuario = () => (
  <svg {...icone}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
)

const IconeCadeado = () => (
  <svg {...icone}>
    <rect x="5" y="10" width="14" height="10" rx="2" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </svg>
)

const IconeSeta = () => (
  <svg {...icone}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
)

const OlhoAberto = () => (
  <svg {...icone}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

const OlhoFechado = () => (
  <svg {...icone}>
    <path d="M17.9 17.9A10.1 10.1 0 0 1 12 19c-6.4 0-10-7-10-7a17.6 17.6 0 0 1 4.1-4.9M9.9 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a17.7 17.7 0 0 1-2.2 3.2" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    <path d="M2 2l20 20" />
  </svg>
)

/**
 * Tela de login do administrador, no visual do protótipo. A credencial é
 * conferida só no servidor; a tela recusa campo em branco sem enviar nada e
 * mostra uma única mensagem por vez, com papel `alert`. Durante o envio,
 * `Entrar` fica indisponível e novos toques são ignorados.
 *
 * No bloqueio do login, a contagem começa pelos segundos informados pelo
 * servidor e diminui de um em um segundo, sem usar o relógio do aparelho.
 * Até chegar a zero, `Entrar` fica indisponível e editar os campos não apaga
 * a mensagem do bloqueio. A logo, o lema e o nome da nota vêm da marca em uso.
 */
export default function LoginPage({ aoEntrar, aoVoltar }) {
  const { marca } = useMarca()
  const [usuario, setUsuario] = useState('')
  const [senha, setSenha] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [erro, setErro] = useState('')
  const [bloqueio, setBloqueio] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const emAndamento = useRef(false)
  // Cada resposta de bloqueio abre uma nova rodada, que reinicia o temporizador.
  const [rodadaBloqueio, setRodadaBloqueio] = useState(0)
  const bloqueado = bloqueio !== null

  useEffect(() => {
    if (!bloqueado) return undefined
    const temporizador = setInterval(() => {
      setBloqueio((atual) => (atual === null || atual <= 1 ? null : atual - 1))
    }, 1000)
    return () => clearInterval(temporizador)
  }, [bloqueado, rodadaBloqueio])

  const editar = (definir) => (evento) => {
    definir(evento.target.value)
    setErro('')
  }

  const enviar = async (evento) => {
    evento.preventDefault()
    if (emAndamento.current || bloqueado) return
    if (!usuario.trim() || !senha) {
      setErro(MENSAGENS_SESSAO.camposObrigatorios)
      return
    }
    emAndamento.current = true
    setEnviando(true)
    setErro('')
    try {
      const resultado = await entrar(usuario, senha)
      if (resultado?.bloqueado) {
        setBloqueio(resultado.bloqueado)
        setRodadaBloqueio((rodada) => rodada + 1)
      } else if (resultado?.recusado === 'credencial') {
        setBloqueio(null)
        setErro(MENSAGENS_SESSAO.credenciaisInvalidas)
      } else if (resultado?.recusado === 'campos') {
        setBloqueio(null)
        setErro(MENSAGENS_SESSAO.camposObrigatorios)
      } else {
        aoEntrar(resultado)
        return
      }
    } catch {
      setErro(MENSAGENS_SESSAO.falhaEntrar)
    }
    emAndamento.current = false
    setEnviando(false)
  }

  const mensagem = bloqueado ? textoBloqueio(bloqueio) : erro

  return (
    <div className="login">
      <aside className="login-lado">
        <img className="login-logo" src={urlLogo(marca)} alt={textoAlternativoLogo(marca)} />
        <p className="login-lema">{marca.lema}</p>
        <p className="login-frase">{TEXTOS_LOGIN.frase}</p>
        <ul className="login-destaques">
          {DESTAQUES_LOGIN.map((destaque) => (
            <li key={destaque}>{destaque}</li>
          ))}
        </ul>
      </aside>

      <section className="login-painel">
        <button type="button" className="login-voltar" onClick={aoVoltar}>
          <IconeSeta />
          {TEXTOS_LOGIN.voltar}
        </button>

        <form className="login-form" onSubmit={enviar} noValidate aria-labelledby="login-titulo">
          <p className="login-etiqueta">{TEXTOS_LOGIN.etiqueta}</p>
          <h1 id="login-titulo" className="login-titulo">
            {TEXTOS_LOGIN.titulo}
          </h1>
          <p className="login-sub">{TEXTOS_LOGIN.subtitulo}</p>

          <div className={`campo ${erro ? 'com-erro' : ''}`}>
            <label htmlFor="login-usuario">{TEXTOS_LOGIN.usuario}</label>
            <div className="campo-icone">
              <span className="campo-icone-lado">
                <IconeUsuario />
              </span>
              <input
                id="login-usuario"
                className="texto"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                // O foco inicial fica no usuário, como no protótipo.
                autoFocus
                placeholder={TEXTOS_LOGIN.usuarioDica}
                value={usuario}
                onChange={editar(setUsuario)}
              />
            </div>
          </div>

          <div className={`campo ${erro ? 'com-erro' : ''}`}>
            <label htmlFor="login-senha">{TEXTOS_LOGIN.senha}</label>
            <div className="campo-icone">
              <span className="campo-icone-lado">
                <IconeCadeado />
              </span>
              <input
                id="login-senha"
                className="texto"
                type={mostrar ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder={TEXTOS_LOGIN.senhaDica}
                value={senha}
                onChange={editar(setSenha)}
              />
              <button
                type="button"
                className="olho"
                aria-label={mostrar ? TEXTOS_LOGIN.ocultarSenha : TEXTOS_LOGIN.mostrarSenha}
                aria-pressed={mostrar}
                onClick={() => setMostrar((atual) => !atual)}
              >
                {mostrar ? <OlhoFechado /> : <OlhoAberto />}
              </button>
            </div>
          </div>

          {mensagem && (
            <p className="login-erro" role="alert">
              {mensagem}
            </p>
          )}

          <button
            type="submit"
            className="botao botao-principal botao-grande"
            disabled={enviando || bloqueado}
            aria-disabled={enviando || bloqueado}
          >
            {TEXTOS_LOGIN.entrar}
          </button>
          <p className="login-nota">{notaLogin(marca.nome)}</p>
        </form>
      </section>
    </div>
  )
}
