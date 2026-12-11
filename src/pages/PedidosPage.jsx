import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import CardapioPedido from '../components/CardapioPedido.jsx'
import FormPedido from '../components/FormPedido.jsx'
import ItensVendidosHoje from '../components/ItensVendidosHoje.jsx'
import JanelaPedido from '../components/JanelaPedido.jsx'
import ListaPedidos from '../components/ListaPedidos.jsx'
import {
  MENSAGENS_CANCELAMENTO,
  ORIGEM_WHATSAPP,
  TEXTOS_LISTA_PEDIDOS,
} from '../constants/listaPedidos.js'
import { FORMA_DINHEIRO, MENSAGENS_DIA } from '../constants/venda.js'
import { listar } from '../services/cardapioService.js'
import { buscarDiaAtual } from '../services/diaService.js'
import { cancelar as cancelarPedido, listar as listarPedidos } from '../services/pedidoService.js'
import {
  adicionarItem,
  atualizarLinhasComCardapio,
  mudarQuantidade,
  removerItem,
} from '../utils/pedido.js'

const CAMPOS_VAZIOS = {
  cliente: '',
  telefone: '',
  observacao: '',
  canal: '',
  formaPagamento: '',
  valorRecebido: '',
}

const PEDIDO_VAZIO = {
  linhas: [],
  busca: '',
  campos: CAMPOS_VAZIOS,
  erros: {},
  mensagem: '',
}

const PEDIDOS_DO_DIA_VAZIO = { diaId: null, lista: null, falhou: false, pedindo: false }

const INICIAL = {
  carga: 'carregando',
  pedindo: true,
  dia: null,
  itens: [],
  ...PEDIDO_VAZIO,
  pedidosDoDia: PEDIDOS_DO_DIA_VAZIO,
  avisoCancelamento: '',
}

/** Recusa de dia: o dia exibido foi encerrado ou não existe mais. */
function recusaDeDia(erro) {
  return (
    (erro?.status === 422 && erro.message === MENSAGENS_DIA.DIA_ENCERRADO) ||
    (erro?.status === 404 && erro.message === MENSAGENS_DIA.DIA_NAO_ENCONTRADO)
  )
}

/** Recusa de pedido: não existe mais no dia ou já foi cancelado por outro caminho. */
function recusaDePedido(erro) {
  return (
    (erro?.status === 404 && erro.message === MENSAGENS_CANCELAMENTO.PEDIDO_NAO_ENCONTRADO) ||
    (erro?.status === 422 && erro.message === MENSAGENS_CANCELAMENTO.PEDIDO_JA_CANCELADO)
  )
}

function semErros(erros, ...campos) {
  if (!campos.some((campo) => erros[campo])) return erros
  const proximos = { ...erros }
  for (const campo of campos) delete proximos[campo]
  return proximos
}

function pedido(estado, acao) {
  switch (acao.tipo) {
    case 'carregando':
      // Na nova tentativa, o aviso de falha fica até a resposta, com o botão indisponível.
      return { ...estado, pedindo: true, carga: estado.carga === 'falha' ? 'falha' : 'carregando' }
    case 'carregado':
      return {
        ...estado,
        carga: 'pronto',
        pedindo: false,
        dia: acao.dia,
        itens: acao.itens,
        linhas: atualizarLinhasComCardapio(estado.linhas, acao.itens),
      }
    case 'cardapioRelido':
      return {
        ...estado,
        itens: acao.itens,
        linhas: atualizarLinhasComCardapio(estado.linhas, acao.itens),
      }
    case 'falhou':
      return { ...estado, carga: 'falha', pedindo: false }
    case 'diaRelido':
      return { ...estado, dia: acao.dia }
    case 'escolher':
      return {
        ...estado,
        linhas: adicionarItem(estado.linhas, acao.item),
        erros: semErros(estado.erros, 'itens', 'total'),
      }
    case 'quantidade':
      return {
        ...estado,
        linhas: mudarQuantidade(estado.linhas, acao.id, acao.variacao),
        erros: semErros(estado.erros, 'total'),
      }
    case 'remover':
      return {
        ...estado,
        linhas: removerItem(estado.linhas, acao.id),
        erros: semErros(estado.erros, 'total'),
      }
    case 'busca':
      return { ...estado, busca: acao.texto }
    case 'campo': {
      const campos = { ...estado.campos, [acao.nome]: acao.valor }
      let erros = semErros(estado.erros, acao.nome)
      // Fora do dinheiro a calculadora some e o valor recebido digitado é descartado.
      if (acao.nome === 'formaPagamento' && acao.valor !== FORMA_DINHEIRO) {
        campos.valorRecebido = ''
        erros = semErros(erros, 'valorRecebido')
      }
      return { ...estado, campos, erros }
    }
    case 'validado':
      return { ...estado, erros: acao.erros, mensagem: '' }
    case 'recusado':
      return {
        ...estado,
        erros: acao.erros ? { ...estado.erros, ...acao.erros } : estado.erros,
        mensagem: acao.mensagem ?? '',
      }
    case 'registrado':
    case 'limpar':
      return { ...estado, ...PEDIDO_VAZIO }
    case 'listaPedindo': {
      const atual = estado.pedidosDoDia
      // Outro dia exibido: as linhas do dia anterior são descartadas.
      if (atual.diaId !== acao.diaId) {
        return {
          ...estado,
          pedidosDoDia: { ...PEDIDOS_DO_DIA_VAZIO, diaId: acao.diaId, pedindo: true },
        }
      }
      return { ...estado, pedidosDoDia: { ...atual, pedindo: true } }
    }
    case 'listaChegou':
      return {
        ...estado,
        pedidosDoDia: { diaId: acao.diaId, lista: acao.lista, falhou: false, pedindo: false },
      }
    case 'listaFalhou':
      return { ...estado, pedidosDoDia: { ...estado.pedidosDoDia, falhou: true, pedindo: false } }
    case 'pedidoCancelado': {
      const { lista } = estado.pedidosDoDia
      if (!lista) return estado
      const itens = lista.itens.map((item) => (item.id === acao.pedido.id ? acao.pedido : item))
      return { ...estado, pedidosDoDia: { ...estado.pedidosDoDia, lista: { ...lista, itens } } }
    }
    case 'avisoCancelamento':
      return { ...estado, avisoCancelamento: acao.texto }
    default:
      return estado
  }
}

/**
 * Aba Pedidos. Ao ser exibida, pede o dia em andamento e os itens ativos do
 * cardápio; enquanto não chegam, e se algum falha, `Registrar pedido` fica
 * indisponível. Cada carga leva uma numeração crescente e só a resposta da
 * mais recente vale, inclusive a recarga do cardápio pedida por uma recusa.
 * O pedido em montagem vive aqui e some ao trocar de aba, como no protótipo.
 * A aba não pede o painel nem a listagem do dia: eles são lidos quando a aba
 * de vendas volta a ser exibida.
 *
 * Depois do registro, o formulário já limpo abre a janela do pedido com a
 * resposta do servidor, sem nova leitura, e ao fechá-la o foco volta para
 * `Registrar pedido`.
 *
 * Abaixo do pedido em montagem fica a seção `Pedidos de hoje`. A lista do dia
 * exibido é pedida quando o dia chega ou muda, depois de cada registro, depois
 * de cada cancelamento e das recusas de pedido, e em `Tentar de novo`, sem
 * pedido periódico; cada pedido de lista leva uma numeração crescente e só o
 * mais recente vale. O `404` da lista relê o dia em andamento uma única vez.
 * `Reimprimir` abre a janela do pedido no modo de leitura, `WhatsApp` também,
 * com o foco inicial na seção das mensagens, e o cancelamento
 * estorna a venda ligada pelo `pedidoService.cancelar`.
 *
 * Depois da lista fica a seção `Itens vendidos hoje`, com a relação do dia
 * exibido. O contador `recarga` faz a seção pedir a relação de novo depois de
 * cada registro com sucesso (`aoRegistrarPedido`) e de cada cancelamento
 * confirmado (`aoCancelarPedido`); a troca do dia exibido também a pede.
 */
export default function PedidosPage() {
  const [estado, despachar] = useReducer(pedido, INICIAL)
  const [janela, setJanela] = useState(null)
  const [recarga, recarregarItensVendidos] = useReducer((contador) => contador + 1, 0)
  const ultimaCarga = useRef(0)
  const ultimaLeituraDoDia = useRef(0)
  const ultimaLista = useRef(0)
  const montada = useRef(false)

  const carregar = useCallback(async ({ comDia }) => {
    ultimaCarga.current += 1
    const numero = ultimaCarga.current
    const vigente = () => montada.current && ultimaCarga.current === numero
    if (comDia) despachar({ tipo: 'carregando' })
    try {
      const [dia, itens] = await Promise.all([comDia ? buscarDiaAtual() : null, listar()])
      if (!vigente()) return
      despachar(comDia ? { tipo: 'carregado', dia, itens } : { tipo: 'cardapioRelido', itens })
    } catch {
      if (vigente()) despachar({ tipo: 'falhou' })
    }
  }, [])

  const recarregarDia = useCallback(async () => {
    ultimaLeituraDoDia.current += 1
    const numero = ultimaLeituraDoDia.current
    try {
      const dia = await buscarDiaAtual()
      if (montada.current && ultimaLeituraDoDia.current === numero) {
        despachar({ tipo: 'diaRelido', dia })
      }
    } catch {
      // Sem o dia novo, o próximo envio recebe a mesma recusa e pede o dia de novo.
    }
  }, [])

  const carregarLista = useCallback(async (diaId) => {
    ultimaLista.current += 1
    const numero = ultimaLista.current
    const vigente = () => montada.current && ultimaLista.current === numero
    despachar({ tipo: 'listaPedindo', diaId })
    try {
      const lista = await listarPedidos(diaId)
      if (vigente()) despachar({ tipo: 'listaChegou', diaId, lista })
    } catch (erro) {
      if (!vigente()) return
      if (erro?.status !== 404) {
        despachar({ tipo: 'listaFalhou' })
        return
      }
      // O dia exibido não existe mais: uma única releitura do dia, sem laço.
      try {
        const dia = await buscarDiaAtual()
        if (!vigente()) return
        if (dia && dia.id !== diaId) despachar({ tipo: 'diaRelido', dia })
        else despachar({ tipo: 'listaFalhou' })
      } catch {
        if (vigente()) despachar({ tipo: 'listaFalhou' })
      }
    }
  }, [])

  useEffect(() => {
    montada.current = true
    carregar({ comDia: true })
    return () => {
      montada.current = false
    }
  }, [carregar])

  const diaExibido = estado.dia?.id
  useEffect(() => {
    if (diaExibido !== undefined && diaExibido !== null) carregarLista(diaExibido)
  }, [diaExibido, carregarLista])

  const { pedidosDoDia } = estado
  const listaDoDia = pedidosDoDia.diaId === diaExibido ? pedidosDoDia : PEDIDOS_DO_DIA_VAZIO

  const cancelar = async (pedidoDaLinha) => {
    const diaId = listaDoDia.diaId
    try {
      const cancelado = await cancelarPedido(diaId, pedidoDaLinha.id)
      if (!montada.current) return {}
      despachar({ tipo: 'pedidoCancelado', pedido: cancelado })
      carregarLista(diaId)
      return { pedido: cancelado }
    } catch (erro) {
      if (!montada.current) return {}
      if (recusaDeDia(erro)) {
        despachar({ tipo: 'avisoCancelamento', texto: erro.message })
        recarregarDia()
        return { fechar: true }
      }
      if (recusaDePedido(erro)) {
        despachar({ tipo: 'avisoCancelamento', texto: erro.message })
        carregarLista(diaId)
        return { fechar: true }
      }
      despachar({
        tipo: 'avisoCancelamento',
        texto: TEXTOS_LISTA_PEDIDOS.FALHA_CANCELAMENTO,
      })
      return {}
    }
  }

  const pronto = estado.carga === 'pronto' && Boolean(estado.dia)

  return (
    <section className="pedidos-tela">
      <div className="duas-colunas pedidos-colunas">
        <CardapioPedido
          situacao={estado.carga}
          pedindo={estado.pedindo}
          itens={estado.itens}
          busca={estado.busca}
          onBusca={(texto) => despachar({ tipo: 'busca', texto })}
          onEscolher={(item) => despachar({ tipo: 'escolher', item })}
          onTentarDeNovo={() => carregar({ comDia: true })}
        />
        <FormPedido
          diaId={estado.dia?.id}
          pronto={pronto}
          linhas={estado.linhas}
          campos={estado.campos}
          erros={estado.erros}
          mensagem={estado.mensagem}
          despachar={despachar}
          onRecarregarCardapio={() => carregar({ comDia: false })}
          onRecarregarDia={recarregarDia}
          aoRegistrarPedido={(registrado, origem) => {
            setJanela({ pedido: registrado, origem })
            if (diaExibido !== undefined && diaExibido !== null) carregarLista(diaExibido)
            recarregarItensVendidos()
          }}
        />
      </div>
      {estado.dia && (
        <ListaPedidos
          lista={listaDoDia.lista}
          falhou={listaDoDia.falhou}
          pedindo={listaDoDia.pedindo}
          onTentarDeNovo={() => carregarLista(diaExibido)}
          onReimprimir={(pedidoDaLinha, origem, abertaPor) =>
            setJanela({
              diaId: listaDoDia.diaId,
              pedidoId: pedidoDaLinha.id,
              numero: pedidoDaLinha.numero,
              origem,
              focoInicial: abertaPor === ORIGEM_WHATSAPP ? 'whatsapp' : 'padrao',
            })
          }
          onCancelar={cancelar}
          aoCancelarPedido={recarregarItensVendidos}
          aviso={estado.avisoCancelamento}
          onLimparAviso={() => despachar({ tipo: 'avisoCancelamento', texto: '' })}
        />
      )}
      {estado.dia && <ItensVendidosHoje diaId={diaExibido} recarga={recarga} />}
      {janela && (
        <JanelaPedido
          pedido={janela.pedido}
          diaId={janela.diaId}
          pedidoId={janela.pedidoId}
          numero={janela.numero}
          origem={janela.origem}
          focoInicial={janela.focoInicial}
          onFechar={() => setJanela(null)}
        />
      )}
    </section>
  )
}
