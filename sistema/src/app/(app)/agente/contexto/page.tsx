import { requireRole } from '@/lib/auth-guards'
import { PageHeader } from '@/components/page-header'
import { AgentSectionNav } from '@/components/agent-section-nav'
import { AgentKnowledgePanel } from '@/components/agent-knowledge-panel'
import { listKnowledgeChunksAction } from '@/app/actions/agent-knowledge'

export default async function AgenteContextoPage() {
  await requireRole('ADMIN')
  const chunks = await listKnowledgeChunksAction()

  return (
    <div>
      <PageHeader
        title="Agente"
        description="Fichas internas que WhatsApp y el chat web usan según palabras clave. No son respuestas fijas: Gemini las lee y arma el mensaje."
      />
      <AgentSectionNav />
      <AgentKnowledgePanel initialChunks={chunks} />
    </div>
  )
}
