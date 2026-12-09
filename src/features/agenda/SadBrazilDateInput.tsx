import { useEffect, useRef, useState } from 'react'

// Formato visual fixo brasileiro; a API continua recebendo AAAA-MM-DD.
export function toBrazilDate(iso: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''
}

export function fromBrazilDate(text: string): string {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(text)) return ''
  const [d, m, y] = text.split('/').map(Number)
  const check = new Date(Date.UTC(y, m - 1, d))
  if (y < 1000 || check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return ''
  return String(y).padStart(4, '0') + '-' +
    String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0')
}

function maskDate(text: string) {
  const digits = text.replace(/\D/g, '').slice(0, 8)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
    .filter(Boolean).join('/')
}

type Props = Readonly<{
  value: string
  onChange: (iso: string) => void
  min: string
  max: string
  label: string
}>

export function SadBrazilDateInput({ value, onChange, min, max, label }: Props) {
  const [display, setDisplay] = useState(() => toBrazilDate(value))
  const picker = useRef<HTMLInputElement>(null)

  useEffect(() => { setDisplay(toBrazilDate(value)) }, [value])

  function update(text: string) {
    const masked = maskDate(text)
    setDisplay(masked)
    const iso = fromBrazilDate(masked)
    onChange(iso && iso >= min && iso <= max ? iso : '')
  }

  const parsed = fromBrazilDate(display)
  const invalid = display.length === 10 && (!parsed || parsed < min || parsed > max)
  return <div className="sad-brazil-date">
    <input type="text" inputMode="numeric" autoComplete="off"
      aria-label={label + ' (DD/MM/AAAA)'} placeholder="DD/MM/AAAA"
      maxLength={10} value={display} onChange={event => update(event.target.value)}
      aria-invalid={invalid} />
    <div className="sad-calendar-control">
      <span aria-hidden="true">📅</span>
      <input ref={picker} type="date" aria-label={'Selecionar ' + label + ' no calendário'}
        value={value} min={min} max={max}
        onChange={event => update(toBrazilDate(event.target.value))} />
    </div>
    {invalid && <small className="sad-date-invalid">Informe uma data válida entre {toBrazilDate(min)} e {toBrazilDate(max)}.</small>}
  </div>
}
