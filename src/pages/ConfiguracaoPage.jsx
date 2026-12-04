import { useEffect, useRef } from 'react'
import ContasAdministrador from '../components/ContasAdministrador.jsx'
import IdentidadeMarca from '../components/IdentidadeMarca.jsx'
import MinhaConta from '../components/MinhaConta.jsx'
import { TEXTOS_CONFIGURACAO } from '../constants/configuracao.js'

/**
 * Tela Configuração: o título, que recebe o foco ao abrir, e as seções
 * Minha conta, Contas e Identidade da marca, em cartões, uma abaixo da outra.
 */
export default function ConfiguracaoPage({ usuario, aoTrocarUsuario }) {
  const titulo = useRef(null)

  useEffect(() => {
    titulo.current?.focus()
  }, [])

  return (
    <div className="config">
      <h2 className="titulo-secao config-titulo" tabIndex={-1} ref={titulo}>
        {TEXTOS_CONFIGURACAO.TITULO}
      </h2>
      <MinhaConta usuario={usuario} aoTrocarUsuario={aoTrocarUsuario} />
      <ContasAdministrador />
      <IdentidadeMarca />
    </div>
  )
}
