import { ArrowLeft } from 'lucide-react'

export default function BackButton({ label, onClick, disabled }: {
  label: string; onClick: () => void; disabled?: boolean
}) {
  return <button type="button" className="back-icon" aria-label={label} title={label}
    disabled={disabled} onClick={onClick}><ArrowLeft size={18} strokeWidth={2.2} aria-hidden="true" /><span>Назад</span></button>
}
