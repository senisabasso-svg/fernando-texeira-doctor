import { CLINIC_INFO } from '../data/clinicContext'

type Props = {
  onOpenConsultas?: () => void
}

export function Agenda({ onOpenConsultas }: Props) {
  return (
    <section className="agenda-panel" aria-label="Horarios y turnos">
      <div className="recs-intro">
        <h2>Agenda</h2>
        <p>
          Horarios de atención del consultorio. Para sacar o reprogramar un turno, usá
          Consultas (el chat) o llamá por teléfono.
        </p>
      </div>

      <div className="agenda-hours">
        {CLINIC_INFO.hours.map((h) => (
          <div key={h.days} className="agenda-hours-item">
            <strong>{h.days}</strong>
            <span>{h.time}</span>
          </div>
        ))}
      </div>
      <p className="agenda-hours-note">{CLINIC_INFO.hoursNote}</p>

      <aside className="agenda-info-cta">
        <h3>Pedí tu turno en Consultas</h3>
        <p>
          El asistente en la pestaña Consultas te ayuda a coordinar el turno. Ideal: pedir
          con una semana de anticipación. Dentro del horario puede haber urgencias del día.
        </p>
        <div className="agenda-info-actions">
          {onOpenConsultas && (
            <button type="button" className="btn btn-primary" onClick={onOpenConsultas}>
              Ir a Consultas
            </button>
          )}
          <a className="btn btn-ghost" href={`tel:${CLINIC_INFO.phone}`}>
            Tel. {CLINIC_INFO.phoneDisplay}
          </a>
        </div>
      </aside>
    </section>
  )
}
