import { useEffect, useRef } from 'react'
import IconePaginaInicial from '../components/IconesPaginaInicial.jsx'
import {
  ANCORAS_DE_SECAO,
  APRESENTACAO,
  BENEFICIOS,
  CANAIS,
  CATEGORIAS,
  CHAMADA_FINAL,
  SECAO_CANAIS,
  TITULO_RECURSOS,
  TOPO,
  nomeAcessivelDaMarca,
  textoAcessoAoCaixa,
} from '../constants/paginaInicial.js'
import { useMarca } from '../contexts/MarcaContexto.jsx'
import { contatosDaMarca, textoAlternativoLogo, urlLogo } from '../utils/marca.js'
import '../styles/paginaInicial.css'

/** Seção da âncora do endereço, quando é uma das seções da página. */
function secaoDaAncora() {
  const ancora = window.location.hash.replace(/^#/, '')
  return ANCORAS_DE_SECAO.includes(ancora) ? ancora : null
}

/**
 * Página inicial de apresentação, sem dado do caixa e sem chamada ao servidor.
 * Os três acessos chamam `aoEntrar`. Ao ser mostrada, começa no topo; só com
 * `abrirNaAncora` verdadeiro (a primeira decisão da tela de entrada) ela vai
 * à seção `#recursos` ou `#canais` do endereço. A logo, o nome, o lema e os
 * contatos vêm da marca em uso; sem nenhum contato, a lista não aparece.
 */
export default function PaginaInicialPage({ aoEntrar, abrirNaAncora = false }) {
  const raiz = useRef(null)
  const { marca } = useMarca()
  const logo = urlLogo(marca)
  const contatos = contatosDaMarca(marca)

  useEffect(() => {
    const secao = abrirNaAncora ? secaoDaAncora() : null
    const alvo = secao ? raiz.current?.querySelector(`#${secao}`) : null
    if (alvo) {
      alvo.scrollIntoView()
    } else {
      window.scrollTo(0, 0)
    }
    // Só ao montar: a ida à seção vale para a página recém mostrada.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="ini" ref={raiz}>
      <header className="ini-topo">
        <div className="ini-miolo ini-topo-linha">
          <a className="ini-marca" href="#inicio" aria-label={nomeAcessivelDaMarca(marca.nome)}>
            <img src={logo} alt="" />
            <span>{marca.nome}</span>
          </a>
          <nav className="ini-nav" aria-label={TOPO.navegacao}>
            <a href="#recursos">{TOPO.linkRecursos}</a>
            <a href="#canais">{TOPO.linkCanais}</a>
          </nav>
          <button type="button" className="ini-botao ini-botao-contorno" onClick={aoEntrar}>
            {TOPO.entrar}
          </button>
        </div>
      </header>

      <main id="inicio">
        <section className="ini-hero">
          <div className="ini-miolo ini-hero-grade">
            <div className="ini-hero-texto">
              <p className="ini-lema">{marca.lema}</p>
              <h1>
                {APRESENTACAO.tituloAntes}
                <span>{APRESENTACAO.tituloDestaque}</span>
                {APRESENTACAO.tituloDepois}
              </h1>
              <p className="ini-hero-sub">{APRESENTACAO.texto}</p>
              <div className="ini-busca">
                <span className="ini-busca-texto">{textoAcessoAoCaixa(marca.nome)}</span>
                <button type="button" className="ini-botao" onClick={aoEntrar}>
                  {APRESENTACAO.entrar}
                </button>
              </div>
            </div>
            <div className="ini-hero-imagem">
              <img src={logo} alt={textoAlternativoLogo(marca)} />
            </div>
          </div>
        </section>

        <section id="recursos" className="ini-secao" aria-labelledby="ini-titulo-recursos">
          <div className="ini-miolo">
            <h2 id="ini-titulo-recursos" className="ini-titulo">
              {TITULO_RECURSOS}
            </h2>
            <ul className="ini-categorias">
              {CATEGORIAS.map(({ chave, nome }) => (
                <li key={chave}>
                  <span className="ini-categoria-icone">
                    <IconePaginaInicial nome={chave} />
                  </span>
                  <span className="ini-categoria-nome">{nome}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="ini-secao" data-secao="beneficios">
          <div className="ini-miolo ini-banners">
            {BENEFICIOS.map(({ cor, icone, titulo, texto }) => (
              <article key={cor} className={`ini-banner ${cor}`}>
                <h3>{titulo}</h3>
                <p>{texto}</p>
                <span className="ini-banner-icone">
                  <IconePaginaInicial nome={icone} />
                </span>
              </article>
            ))}
          </div>
        </section>

        <section id="canais" className="ini-secao" aria-labelledby="ini-titulo-canais">
          <div className="ini-miolo">
            <h2 id="ini-titulo-canais" className="ini-titulo">
              {SECAO_CANAIS.titulo}
            </h2>
            <p className="ini-texto">{SECAO_CANAIS.texto}</p>
            <ul className="ini-canais">
              {CANAIS.map((canal) => (
                <li key={canal}>{canal}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className="ini-secao" data-secao="chamada">
          <div className="ini-miolo">
            <div className="ini-chamada">
              <div>
                <h2>{CHAMADA_FINAL.titulo}</h2>
                <p>{CHAMADA_FINAL.texto}</p>
              </div>
              <button type="button" className="ini-botao ini-botao-claro" onClick={aoEntrar}>
                {CHAMADA_FINAL.botao}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="ini-rodape">
        <div className="ini-miolo ini-rodape-linha">
          <div className="ini-marca ini-marca-rodape">
            <img src={logo} alt="" />
            <div>
              <strong>{marca.nome}</strong>
              <span>{marca.lema}</span>
            </div>
          </div>
          {contatos.length > 0 && (
            <div className="ini-contatos">
              {contatos.map((contato) => (
                <span key={contato}>{contato}</span>
              ))}
            </div>
          )}
        </div>
      </footer>
    </div>
  )
}
