import { MessageCircle } from 'lucide-react'

type Props = {
  phone?: string | null
  message: string
  label?: string
  className?: string
}

function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return null
  if (digits.startsWith('598')) return digits
  if (digits.startsWith('0')) return `598${digits.slice(1)}`
  if (digits.length === 8 || digits.length === 9) return `598${digits}`
  return digits
}

export function WhatsAppButton({
  phone,
  message,
  label = 'WhatsApp',
  className,
}: Props) {
  const normalized = phone ? normalizePhone(phone) : null
  if (!normalized) {
    return (
      <span className="text-xs text-slate-400" title="Sin teléfono celular">
        Sin WhatsApp
      </span>
    )
  }

  const href = `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={
        className ??
        'inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100'
      }
    >
      <MessageCircle className="h-3.5 w-3.5" />
      {label}
    </a>
  )
}
