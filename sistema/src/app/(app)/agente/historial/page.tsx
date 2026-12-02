import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { AgentSectionNav } from '@/components/agent-section-nav'
import { AgentChatHistory } from '@/components/agent-chat-history'
import {
  listAgentChatContactsAction,
  listAgentChatLogsAction,
} from '@/app/actions/agent-chat-logs'

export default async function AgenteHistorialPage() {
  await requireRole('ADMIN')
  const [initial, contacts] = await Promise.all([
    listAgentChatLogsAction({ page: 1, pageSize: 30 }),
    listAgentChatContactsAction(200),
  ])

  return (
    <div>
      <PageHeader
        title="Agente"
        description="Historial de conversaciones del chat web y WhatsApp (preguntas, respuestas y errores)."
      />
      <AgentSectionNav />
      <AgentChatHistory initial={initial} contacts={contacts} />
    </div>
  )
}
