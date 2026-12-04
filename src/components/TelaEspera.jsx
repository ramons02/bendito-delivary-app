import { TEXTO_CARREGANDO } from '../constants/paginaInicial.js'
import '../styles/paginaInicial.css'

/** Tela mostrada enquanto a sessão é conferida, sem nenhum dado do caixa. */
export default function TelaEspera() {
  return (
    <div className="espera">
      <img className="espera-logo" src="/logo.jpeg" alt="" />
      <p className="espera-texto" role="status">
        {TEXTO_CARREGANDO}
      </p>
    </div>
  )
}
