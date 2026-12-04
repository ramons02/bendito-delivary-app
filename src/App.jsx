import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Cabecalho from './components/Cabecalho.jsx'
import TelaEspera from './components/TelaEspera.jsx'
import { MARCA_PADRAO } from './constants/marca.js'
import { MarcaContexto } from './contexts/MarcaContexto.jsx'
import { MENSAGENS_SESSAO } from './constants/sessao.js'
import CardapioPage from './pages/CardapioPage.jsx'
import ConfiguracaoPage from './pages/ConfiguracaoPage.jsx'
import DiaPage from './pages/DiaPage.jsx'
import HistoricoPage from './pages/HistoricoPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import PaginaInicialPage from './pages/PaginaInicialPage.jsx'
import PedidosPage from './pages/PedidosPage.jsx'
import { registrarAvisoSessaoPerdida } from './services/http.js'
import { ler as lerMarca } from './services/marcaService.js'
import { confirmar, sair as sairDoServidor } from './services/sessaoService.js'
import { aplicarCor, lerMarcaComPrazo } from './utils/marca.js'
import { conferirSessaoComPrazo, decidirTelaDeEntrada } from './utils/telaDeEntrada.js'
import './styles/login.css'

// Maior espera aceita pelo setTimeout; a sessão dura bem menos que isso.
const MAIOR_ESPERA_MS = 2 ** 31 - 1

/**
 * Escolhe a tela pelo estado `tela`: `confirmando` (tela de espera, enquanto a
 * sessão é conferida), `inicio` (página inicial), `login` e `sistema`. Nenhum
 * dado do caixa é pedido fora de `sistema`. Em `sistema`, um `401` de qualquer
 * pedido do caixa, o fim do tempo da sessão e a página restaurada da memória
 * sem sessão levam à página inicial, descartando os dados do caixa.
 *
 * A identidade da marca é lida junto com a confirmação da sessão, com o mesmo
 * prazo, e a tela de espera só sai quando as duas terminam; na falha ou no
 * prazo vencido vale o padrão. A identidade é fornecida pelo `MarcaContexto`,
 * e a cor e o título da aba acompanham cada mudança dela.
 */
export default function App() {
  const [tela, setTela] = useState('confirmando')
  const [abrirNaAncora, setAbrirNaAncora] = useState(false)
  const [sessao, setSessao] = useState(null)
  const [aba, setAba] = useState('caixa')
  const [saindo, setSaindo] = useState(false)
  const [falhaSair, setFalhaSair] = useState('')
  const [marca, setMarca] = useState(MARCA_PADRAO)
  const telaAtual = useRef('confirmando')
  const conferiuAoAbrir = useRef(false)

  const mudarTela = useCallback((nova) => {
    telaAtual.current = nova
    setTela(nova)
  }, [])

  const irParaInicio = useCallback(() => {
    setSessao(null)
    setAbrirNaAncora(false)
    setSaindo(false)
    setFalhaSair('')
    mudarTela('inicio')
  }, [mudarTela])

  const abrirSistema = useCallback(
    (novaSessao) => {
      setSessao(novaSessao)
      setAba('caixa')
      setSaindo(false)
      setFalhaSair('')
      mudarTela('sistema')
    },
    [mudarTela]
  )

  // Primeira decisão, uma única vez: a resposta só vale enquanto a tela ainda espera.
  useEffect(() => {
    if (conferiuAoAbrir.current) return
    conferiuAoAbrir.current = true
    Promise.all([conferirSessaoComPrazo(confirmar), lerMarcaComPrazo(lerMarca)]).then(
      ([resultado, lida]) => {
        setMarca(lida)
        if (telaAtual.current !== 'confirmando') return
        if (decidirTelaDeEntrada(resultado) === 'sistema') {
          abrirSistema(resultado)
        } else {
          setAbrirNaAncora(true)
          mudarTela('inicio')
        }
      }
    )
  }, [abrirSistema, mudarTela])

  // A cor de ação e o título da aba seguem a identidade em uso.
  useEffect(() => {
    aplicarCor(marca.cor)
    document.title = `${marca.nome} Caixa`
  }, [marca])

  const contextoMarca = useMemo(() => ({ marca, aoMudarMarca: setMarca }), [marca])

  // Sessão perdida: qualquer 401 do caixa leva à página inicial.
  useEffect(() => {
    if (tela !== 'sistema') return undefined
    return registrarAvisoSessaoPerdida(() => {
      if (telaAtual.current === 'sistema') irParaInicio()
    })
  }, [tela, irParaInicio])

  // Fim do tempo da sessão informado pelo servidor, sem depender do relógio do aparelho.
  // Depende só dos segundos, para a troca do usuário em Minha conta não reiniciar o prazo.
  const segundosDaSessao = sessao ? sessao.segundosRestantes : null
  useEffect(() => {
    if (tela !== 'sistema' || segundosDaSessao === null) return undefined
    const espera = Math.min(Math.max(0, segundosDaSessao) * 1000, MAIOR_ESPERA_MS)
    const relogio = setTimeout(() => {
      if (telaAtual.current === 'sistema') irParaInicio()
    }, espera)
    return () => clearTimeout(relogio)
  }, [tela, segundosDaSessao, irParaInicio])

  // Página restaurada da memória do navegador: confirma a sessão de novo antes de mostrar o caixa.
  useEffect(() => {
    if (tela !== 'sistema') return undefined
    const aoMostrar = (evento) => {
      if (!evento.persisted || telaAtual.current !== 'sistema') return
      mudarTela('confirmando')
      conferirSessaoComPrazo(confirmar).then((resultado) => {
        if (telaAtual.current !== 'confirmando') return
        if (decidirTelaDeEntrada(resultado) === 'sistema') {
          abrirSistema(resultado)
        } else {
          irParaInicio()
        }
      })
    }
    window.addEventListener('pageshow', aoMostrar)
    return () => window.removeEventListener('pageshow', aoMostrar)
  }, [tela, abrirSistema, irParaInicio, mudarTela])

  const irParaLogin = useCallback(() => {
    if (telaAtual.current === 'inicio') mudarTela('login')
  }, [mudarTela])

  const voltarAoInicio = useCallback(() => {
    if (telaAtual.current !== 'login') return
    setAbrirNaAncora(false)
    mudarTela('inicio')
  }, [mudarTela])

  // Troca do próprio usuário em Minha conta: a sessão passa a ter o usuário novo.
  const aoTrocarUsuario = useCallback((usuario) => {
    setSessao((atual) => (atual ? { ...atual, usuario } : atual))
  }, [])

  const sair = async () => {
    if (saindo) return
    setSaindo(true)
    setFalhaSair('')
    try {
      await sairDoServidor()
      if (telaAtual.current === 'sistema') irParaInicio()
    } catch {
      setFalhaSair(MENSAGENS_SESSAO.falhaSair)
      setSaindo(false)
    }
  }

  return <MarcaContexto.Provider value={contextoMarca}>{conteudo()}</MarcaContexto.Provider>

  function conteudo() {
    if (tela === 'confirmando') return <TelaEspera />
    if (tela === 'inicio') {
      return <PaginaInicialPage aoEntrar={irParaLogin} abrirNaAncora={abrirNaAncora} />
    }
    if (tela === 'login') return <LoginPage aoEntrar={abrirSistema} aoVoltar={voltarAoInicio} />
    return (
      <div className="app">
        <Cabecalho aba={aba} onAba={setAba} onSair={sair} saindo={saindo} />
        {falhaSair && (
          <p className="sair-falha" role="alert">
            {falhaSair}
          </p>
        )}
        <main className="app-main">
          {aba === 'caixa' && <DiaPage />}
          {aba === 'pedidos' && <PedidosPage />}
          {aba === 'cardapio' && <CardapioPage />}
          {aba === 'historico' && <HistoricoPage />}
          {aba === 'configuracao' && (
            <ConfiguracaoPage usuario={sessao?.usuario} aoTrocarUsuario={aoTrocarUsuario} />
          )}
        </main>
      </div>
    )
  }
}
