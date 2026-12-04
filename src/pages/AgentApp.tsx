import { useState } from 'react'
import { Agenda } from '../components/Agenda'
import { Chat } from '../components/Chat'
import { DevNoticeModal } from '../components/DevNoticeModal'
import { Footer } from '../components/Footer'
import { Header, type Tab } from '../components/Header'
import { Recommendations } from '../components/Recommendations'

export function AgentApp() {
  const [tab, setTab] = useState<Tab>('chat')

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
      <DevNoticeModal />
    </div>
  )
}
