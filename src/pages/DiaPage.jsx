import { useCallback, useEffect, useState } from 'react'
import Fechamento from '../components/Fechamento.jsx'
import FormSaida from '../components/FormSaida.jsx'
import FormVenda from '../components/FormVenda.jsx'
import ResumoDia from '../components/ResumoDia.jsx'
import { MENSAGENS_DIA } from '../constants/venda.js'
import { buscarDiaAtual, encerrarDia } from '../services/diaService.js'

export default function DiaPage() {
  const [dia, setDia] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [encerrando, setEncerrando] = useState(false)
  const [erroFechamento, setErroFechamento] = useState('')
  const [tipoLancamento, setTipoLancamento] = useState('venda')

  const carregarDia = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setCarregando(true)
    setErro('')
    try {
      const atual = await buscarDiaAtual()
      setDia(atual)
      return atual
    } catch (falha) {
      setErro(falha.message)
      return null
    } finally {
      if (!silencioso) setCarregando(false)
    }
  }, [])

  useEffect(() => {
    carregarDia()
  }, [carregarDia])

  const aoRegistrar = () => {
    setMensagem('')
    carregarDia({ silencioso: true })
  }

  const aoAtualizarDia = async () => {
    setMensagem('')
    await carregarDia({ silencioso: true })
  }

  const confirmarFechamento = async () => {
    if (!dia || encerrando) return
    setEncerrando(true)
    setErroFechamento('')
    try {
      const resposta = await encerrarDia(dia.id)
      setConfirmando(false)
      // O estado da tela é descartado e o dia em andamento é relido do servidor.
      // A resposta do encerramento só vale se a releitura falhar.
      const atual = await carregarDia({ silencioso: true })
      if (!atual) setDia(resposta.diaEmAndamento)
      setMensagem('Caixa encerrado. O novo dia já está em andamento.')
    } catch (falha) {
      setErroFechamento(falha.message)
      const diaDesatualizado =
        falha.status === 404 ||
        (falha.status === 422 &&
          (falha.message === MENSAGENS_DIA.DIA_JA_ENCERRADO ||
            falha.message === MENSAGENS_DIA.DIA_ENCERRADO))
      if (diaDesatualizado) {
        setConfirmando(false)
        await carregarDia({ silencioso: true })
      }
    } finally {
      setEncerrando(false)
    }
  }

  if (carregando && !dia) {
    return <p className="texto-suave">Carregando o dia em andamento...</p>
  }

  if (!dia) {
    return (
      <section className="cartao vazio-pagina">
        <p className="aviso-erro" role="alert">
          {erro || 'Não foi possível carregar o dia em andamento.'}
        </p>
        <button type="button" className="botao botao-contorno" onClick={() => carregarDia()}>
          Tentar de novo
        </button>
      </section>
    )
  }

  return (
    <>
      {erro && (
        <p className="aviso-erro" role="alert">
          {erro}
        </p>
      )}

      {!confirmando && erroFechamento && (
        <p className="aviso-atencao" role="alert">
          {erroFechamento}
        </p>
      )}

      <ResumoDia
        dia={dia}
        mensagem={mensagem}
        onFechar={() => {
          setErroFechamento('')
          setConfirmando(true)
        }}
      />

      <section className="cartao lancar">
        <div className="seletor" role="tablist" aria-label="Tipo de lançamento">
          <button
            type="button"
            role="tab"
            id="aba-venda"
            aria-selected={tipoLancamento === 'venda'}
            aria-controls="painel-lancamento"
            className={`seletor-item ${tipoLancamento === 'venda' ? 'ativo venda' : ''}`}
            onClick={() => setTipoLancamento('venda')}
          >
            Nova venda
          </button>
          <button
            type="button"
            role="tab"
            id="aba-saida"
            aria-selected={tipoLancamento === 'saida'}
            aria-controls="painel-lancamento"
            className={`seletor-item ${tipoLancamento === 'saida' ? 'ativo saida' : ''}`}
            onClick={() => setTipoLancamento('saida')}
          >
            Nova saída
          </button>
        </div>
        <div
          id="painel-lancamento"
          role="tabpanel"
          aria-labelledby={tipoLancamento === 'venda' ? 'aba-venda' : 'aba-saida'}
        >
          {tipoLancamento === 'venda' ? (
            <FormVenda
              diaId={dia.id}
              onRegistrar={aoRegistrar}
              onAtualizarDia={aoAtualizarDia}
              desabilitado={dia.estado === 'ENCERRADO'}
            />
          ) : (
            <FormSaida
              diaId={dia.id}
              onRegistrar={aoRegistrar}
              onAtualizarDia={aoAtualizarDia}
              desabilitado={dia.estado === 'ENCERRADO'}
            />
          )}
        </div>
      </section>

      {confirmando && (
        <Fechamento
          dia={dia}
          enviando={encerrando}
          erro={erroFechamento}
          onCancelar={() => setConfirmando(false)}
          onConfirmar={confirmarFechamento}
        />
      )}
    </>
  )
}
