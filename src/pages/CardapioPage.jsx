import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import CardapioParaEnviar from '../components/CardapioParaEnviar.jsx'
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
 *
 * Só uma edição fica aberta por vez: abrir outra descarta a anterior sem
 * gravar. O item salvo troca a linha na lista, sem nova leitura. Quando o
 * servidor não encontra o item, a página avisa, fecha a edição e lê a lista
 * de novo. Inativar e reativar trocam a linha pelo item devolvido, que vai
 * para a sua posição na ordem. Não há exclusão de item.
 *
 * Com a lista lida, a seção `Cardápio para enviar` vem depois do formulário
 * e da lista, na largura inteira, com os mesmos itens gravados; enquanto a
 * lista é lida e depois de uma falha, ela não aparece.
 */
export default function CardapioPage() {
  const [estado, despachar] = useReducer(lista, INICIAL)
  const [leitura, setLeitura] = useState(0)
  const [editandoId, setEditandoId] = useState(null)
  const [aviso, setAviso] = useState('')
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
    setAviso('')
    // Sem a lista na tela, a leitura é refeita para mostrar o cardápio com o item novo.
    if (estado.situacao === 'pronto') despachar({ tipo: 'gravado', item })
    else lerDeNovo()
  }

  const abrirEdicao = (id) => {
    setAviso('')
    setEditandoId(id)
  }

  const itemSalvo = (item) => {
    setEditandoId(null)
    despachar({ tipo: 'gravado', item })
  }

  const situacaoAlterada = (item) => {
    setAviso('')
    despachar({ tipo: 'gravado', item })
  }

  // O item sumiu do servidor: avisa, fecha a edição e lê a lista de novo.
  const itemNaoEncontrado = (mensagem) => {
    setAviso(mensagem)
    setEditandoId(null)
    lerDeNovo()
  }

  const ordenados = useMemo(() => ordenarItens(estado.itens), [estado.itens])

  return (
    <div className="duas-colunas cardapio">
      <FormItemCardapio itens={estado.itens} onCriar={itemCriado} />

      <section className="cartao" aria-labelledby="cardapio-itens-titulo">
        <h2 className="titulo-secao" id="cardapio-itens-titulo">
          {TEXTOS_CARDAPIO.ITENS}
        </h2>
        {aviso && (
          <p className="aviso-erro cardapio-aviso" role="alert">
            {aviso}
          </p>
        )}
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
              <ItemCardapioLinha
                key={item.id}
                item={item}
                itens={estado.itens}
                editando={editandoId === item.id}
                onEditar={abrirEdicao}
                onCancelar={() => setEditandoId(null)}
                onSalvo={itemSalvo}
                onSituacaoAlterada={situacaoAlterada}
                onNaoEncontrado={itemNaoEncontrado}
              />
            ))}
          </ul>
        )}
      </section>

      {estado.situacao === 'pronto' && <CardapioParaEnviar itens={estado.itens} />}
    </div>
  )
}
