import { useState } from 'react'
import { toBrazilDate } from './SadBrazilDateInput'

type Props = Readonly<{
  value: string
  onChange: (iso: string) => void
  min: string
  max: string
  label: string
  excludeDate?: string
}>

function monthLabel(month: string) {
  const [year, number] = month.split('-').map(Number)
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, number - 1, 1)))
}

function moveMonth(month: string, delta: number) {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7)
}

// A grade é apenas navegação: dias/horários disponíveis vêm exclusivamente da API SAD.
export function SadMondayAgendaPicker({ value, onChange, min, max, label, excludeDate }: Props) {
  const [month, setMonth] = useState(() => (value || min).slice(0, 7))
  const [year, number] = month.split('-').map(Number)
  const firstWeekday = new Date(Date.UTC(year, number - 1, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, number, 0)).getUTCDate()
  const previousAllowed = moveMonth(month, -1) >= min.slice(0, 7)
  const nextAllowed = moveMonth(month, 1) <= max.slice(0, 7)

  return <div className="sad-monday-agenda" aria-label={label}>
    <div className="sad-monday-toolbar">
      <button type="button" disabled={!previousAllowed} aria-label="Mês anterior"
        onClick={() => setMonth(moveMonth(month, -1))}>‹</button>
      <strong>{monthLabel(month)}</strong>
      <button type="button" disabled={!nextAllowed} aria-label="Próximo mês"
        onClick={() => setMonth(moveMonth(month, 1))}>›</button>
    </div>
    <div className="sad-monday-grid">
      {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(day =>
        <span key={day} className="sad-monday-weekday">{day}</span>)}
      {Array.from({ length: firstWeekday }, (_, index) =>
        <span key={'blank-' + index} className="sad-monday-empty" aria-hidden="true" />)}
      {Array.from({ length: daysInMonth }, (_, index) => {
        const date = month + '-' + String(index + 1).padStart(2, '0')
        const monday = new Date(Date.UTC(year, number - 1, index + 1)).getUTCDay() === 1
        const allowed = monday && date >= min && date <= max && date !== excludeDate
        const selected = value === date
        return allowed
          ? <button key={date} type="button" className={'sad-monday-day' + (selected ? ' is-selected' : '')}
              aria-pressed={selected} aria-label={'Segunda-feira ' + toBrazilDate(date)}
              onClick={() => onChange(date)}>{index + 1}</button>
          : <span key={date} className="sad-monday-unavailable"
              aria-label={toBrazilDate(date) + (monday ? ' indisponível' : '')}>{index + 1}</span>
      })}
    </div>
    <p className="sad-monday-caption">
      Selecione uma segunda-feira para consultar os horários reais disponíveis na agenda da Juliana.
    </p>
    {value && <p className="sad-monday-picked">Data selecionada: <strong>{toBrazilDate(value)} (segunda-feira)</strong></p>}
  </div>
}
