import { useState } from 'react'
import Cabecalho from './components/Cabecalho.jsx'
import DiaPage from './pages/DiaPage.jsx'
import HistoricoPage from './pages/HistoricoPage.jsx'

export default function App() {
  const [aba, setAba] = useState('caixa')

  return (
    <div className="app">
      <Cabecalho aba={aba} onAba={setAba} />
      <main className="app-main">
        {aba === 'caixa' && <DiaPage />}
        {aba === 'historico' && <HistoricoPage />}
      </main>
    </div>
  )
}
