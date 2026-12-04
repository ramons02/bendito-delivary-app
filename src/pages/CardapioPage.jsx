import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import FormItemCardapio from '../components/FormItemCardapio.jsx'
import ItemCardapioLinha from '../components/ItemCardapioLinha.jsx'
import { TEXTOS_CARDAPIO } from '../constants/cardapio.js'
import { listar } from '../services/cardapioService.js'
import { ordenarItens } from '../utils/itemCardapio.js'

const INICIAL = { situacao: 'carregando', itens: [] }

function lista(estado, acao) {
  switch (acao.tipo) {
    case 'carregando':
      return { situacao: 'carregando', itens: [] }
    case 'carregado':
      return { situacao: 'pronto', itens: acao.itens }
    case 'falhou':
      return { situacao: 'falha', itens: [] }
    case 'gravado': {
      const existe = estado.itens.some((item) => item.id === acao.item.id)
      const itens = existe
        ? estado.itens.map((item) => (item.id === acao.item.id ? acao.item : item))
        : [...estado.itens, acao.item]
      return { ...estado, itens }
    }
    default:
      return estado
  }
}

/**
 * Aba Cardápio. A lista de todos os itens, ativos e inativos, é lida do
 * servidor a cada montagem da página e ordenada na tela: ativos primeiro e,
 * em cada grupo, o nome em ordem alfabética do português. Só a resposta da
 * leitura mais recente vale. Na falha, a tela avisa com `Tentar de novo`, sem
 * mostrar lista antiga, e o formulário do item novo continua disponível.
 */
export default function CardapioPage() {
  const [estado, despachar] = useReducer(lista, INICIAL)
  const [leitura, setLeitura] = useState(0)
  const ultimaLeitura = useRef(0)

  useEffect(() => {
    const numero = ultimaLeitura.current + 1
    ultimaLeitura.current = numero
    let ativa = true
    const vigente = () => ativa && ultimaLeitura.current === numero

    despachar({ tipo: 'carregando' })
    listar({ incluirInativos: true })
      .then((itens) => {
        if (vigente()) despachar({ tipo: 'carregado', itens })
      })
      .catch(() => {
        if (vigente()) despachar({ tipo: 'falhou' })
      })
    return () => {
      ativa = false
    }
  }, [leitura])

  const lerDeNovo = () => setLeitura((atual) => atual + 1)

  const itemCriado = (item) => {
    // Sem a lista na tela, a leitura é refeita para mostrar o cardápio com o item novo.
    if (estado.situacao === 'pronto') despachar({ tipo: 'gravado', item })
    else lerDeNovo()
  }

  const ordenados = useMemo(() => ordenarItens(estado.itens), [estado.itens])

  return (
    <div className="duas-colunas cardapio">
      <FormItemCardapio itens={estado.itens} onCriar={itemCriado} />

      <section className="cartao" aria-labelledby="cardapio-itens-titulo">
        <h2 className="titulo-secao" id="cardapio-itens-titulo">
          {TEXTOS_CARDAPIO.ITENS}
        </h2>
        {estado.situacao === 'carregando' && (
          <p className="texto-suave" role="status">
            {TEXTOS_CARDAPIO.CARREGANDO}
          </p>
        )}
        {estado.situacao === 'falha' && (
          <div className="cardapio-falha">
            <p className="aviso-erro" role="alert">
              {TEXTOS_CARDAPIO.FALHA_CARREGAR}
            </p>
            <button type="button" className="botao botao-contorno botao-mini" onClick={lerDeNovo}>
              {TEXTOS_CARDAPIO.TENTAR_DE_NOVO}
            </button>
          </div>
        )}
        {estado.situacao === 'pronto' && ordenados.length === 0 && (
          <p className="vazio-bloco">{TEXTOS_CARDAPIO.VAZIO}</p>
        )}
        {estado.situacao === 'pronto' && ordenados.length > 0 && (
          <ul className="itens-cardapio" aria-labelledby="cardapio-itens-titulo">
            {ordenados.map((item) => (
              <ItemCardapioLinha key={item.id} item={item} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
