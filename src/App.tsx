import { Navigate, Route, Routes } from 'react-router-dom'
import { AgentApp } from './pages/AgentApp'
import { ClinicWeb } from './pages/ClinicWeb'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<AgentApp />} />
      <Route path="/web" element={<ClinicWeb />} />
      {/* Admin de la landing removido: historial/agente viven en el sistema → /agente */}
      <Route path="/admin/*" element={<Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
