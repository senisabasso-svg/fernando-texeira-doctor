import { useEffect, useState } from 'react'
import { Agenda } from '../components/Agenda'
import { Chat } from '../components/Chat'
import { Footer } from '../components/Footer'
import { Header, type Tab } from '../components/Header'
import { Recommendations } from '../components/Recommendations'

export function AgentApp() {
  const [tab, setTab] = useState<Tab>('chat')

  useEffect(() => {
    // RA-03: limpiar token admin legado si quedó en el origen público
    try {
      window.localStorage.removeItem('ft_admin_token')
    } catch {
      // ignore
    }
  }, [])

  return (
    <div className="app-shell">
      <div className="ambient" aria-hidden="true" />
      <Header activeTab={tab} onTabChange={setTab} />
      <main className="main-stage">
        {tab === 'chat' && <Chat />}
        {tab === 'recomendaciones' && (
          <Recommendations onOpenConsultas={() => setTab('chat')} />
        )}
        {tab === 'agenda' && <Agenda onOpenConsultas={() => setTab('chat')} />}
      </main>
      <Footer />
    </div>
  )
}
