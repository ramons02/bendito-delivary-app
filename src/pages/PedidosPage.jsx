import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import CardapioPedido from '../components/CardapioPedido.jsx'
import FormPedido from '../components/FormPedido.jsx'
import JanelaPedido from '../components/JanelaPedido.jsx'
import { FORMA_DINHEIRO } from '../constants/venda.js'
import { listar } from '../services/cardapioService.js'
import { buscarDiaAtual } from '../services/diaService.js'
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

const INICIAL = { carga: 'carregando', pedindo: true, dia: null, itens: [], ...PEDIDO_VAZIO }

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
 */
export default function PedidosPage() {
  const [estado, despachar] = useReducer(pedido, INICIAL)
  const [janela, setJanela] = useState(null)
  const ultimaCarga = useRef(0)
  const ultimaLeituraDoDia = useRef(0)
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

  useEffect(() => {
    montada.current = true
    carregar({ comDia: true })
    return () => {
      montada.current = false
    }
  }, [carregar])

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
          aoRegistrarPedido={(registrado, origem) => setJanela({ pedido: registrado, origem })}
        />
      </div>
      {janela && (
        <JanelaPedido
          pedido={janela.pedido}
          origem={janela.origem}
          onFechar={() => setJanela(null)}
        />
      )}
    </section>
  )
}
