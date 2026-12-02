import { useEffect, useState } from 'react'
import { listarEncerrados } from '../services/diaService.js'
import { formatarData, formatarDataHora, formatarHora, formatarMoeda } from '../utils/formato.js'

/**
 * Histórico mínimo: um dia encerrado por linha, somente leitura. A lista de
 * movimentações de cada dia fica para a consulta detalhada.
 */
export default function HistoricoPage() {
  const [dias, setDias] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let ativo = true
    listarEncerrados()
      .then((resposta) => {
        if (ativo) setDias(resposta?.itens ?? [])
      })
      .catch((falha) => {
        if (ativo) setErro(falha.message)
      })
      .finally(() => {
        if (ativo) setCarregando(false)
      })
    return () => {
      ativo = false
    }
  }, [])

  return (
    <section className="historico" aria-label="Histórico de dias encerrados">
      <h1 className="titulo-script">Histórico</h1>
      <p className="texto-suave">Dias encerrados, do fechamento mais recente para o mais antigo.</p>

      {carregando && <p className="texto-suave">Carregando o histórico...</p>}

      {!carregando && erro && (
        <p className="aviso-erro" role="alert">
          {erro}
        </p>
      )}

      {!carregando && !erro && dias.length === 0 && (
        <p className="vazio-bloco">Nenhum dia encerrado até agora.</p>
      )}

      {!carregando && !erro && dias.length > 0 && (
        <div className="cartao tabela-rolagem">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Início</th>
                <th scope="col">Encerramento</th>
                <th scope="col" className="num">
                  Lançamentos
                </th>
                <th scope="col" className="num">
                  Entradas
                </th>
                <th scope="col" className="num">
                  Despesas
                </th>
                <th scope="col" className="num">
                  Sangrias
                </th>
                <th scope="col" className="num">
                  Resultado
                </th>
              </tr>
            </thead>
            <tbody>
              {dias.map((dia) => (
                <tr key={dia.id}>
                  <td>
                    {formatarData(dia.dataInicio)} às {formatarHora(dia.horaInicio)}
                  </td>
                  <td>{formatarDataHora(dia.encerradoEm)}</td>
                  <td className="num">{Number(dia.totalLancamentos ?? 0)}</td>
                  <td className="num">{formatarMoeda(dia.totalEntradas)}</td>
                  <td className="num">{formatarMoeda(dia.totalDespesas)}</td>
                  <td className="num">{formatarMoeda(dia.totalSangrias)}</td>
                  <td className="num">{formatarMoeda(dia.resultado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
