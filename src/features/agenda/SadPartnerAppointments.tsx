import { useEffect, useState } from 'react'
import './sad-public.css'
import { SadMondayAgendaPicker } from './SadMondayAgendaPicker'

type Appointment = {
  id: string
  patient_name: string
  start: string
  end: string
  kind: 'primeira_consulta' | 'retorno'
  status: string
}
type Slot = { start: string; end: string; minutes: number }

const token = window.location.hash.replace(/^#/, '')
const endpoint = import.meta.env.VITE_SUPABASE_URL + '/functions/v1/sad-juliana-booking'

function isoDay(offset = 0) {
  const date = new Date(Date.now() + offset * 86400000)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const value = (key: string) => parts.find(part => part.type === key)?.value ?? ''
  return value('year') + '-' + value('month') + '-' + value('day')
}
function localDay(timestamp: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(timestamp))
  const value = (key: string) => parts.find(part => part.type === key)?.value ?? ''
  return value('year') + '-' + value('month') + '-' + value('day')
}
function dateTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(new Date(value))
}
function time(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit',
  }).format(new Date(value))
}
async function sadRequest(action: string, input: Record<string, unknown>) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    cache: 'no-store', referrerPolicy: 'no-referrer',
    body: JSON.stringify({ token, action, ...input }),
  })
  const data = await response.json() as Record<string, unknown>
  if (!response.ok) throw Error(String(data.error || 'Serviço indisponível.'))
  return data
}

export function SadPartnerAppointments({ latest }: { latest: { code: string; cms: string } | null }) {
  const [period, setPeriod] = useState(0)
  const [items, setItems] = useState<Appointment[]>([])
  const [active, setActive] = useState<Appointment | null>(null)
  const [date, setDate] = useState('')
  const [slots, setSlots] = useState<Slot[]>([])
  const [chosen, setChosen] = useState('')
  const [loading, setLoading] = useState(true)
  const [slotLoading, setSlotLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [refresh, setRefresh] = useState(0)
  const startDate = isoDay(period * 60)
  const endDate = isoDay(Math.min(period * 60 + 59, 120))

  useEffect(() => {
    if (!/^[a-f0-9]{64}$/.test(token)) {
      setLoading(false)
      return
    }
    let mounted = true
    let sequence = 0
    async function reload() {
      if (document.visibilityState === 'hidden') return
      const current = ++sequence
      try {
        const data = await sadRequest('list', { startDate, endDate })
        if (!mounted || current !== sequence) return
        const appointments = Array.isArray(data.appointments)
          ? data.appointments as Appointment[] : []
        setItems(appointments)
        setActive(selected => selected
          ? appointments.find(item => item.id === selected.id) ?? null : null)
        setError('')
      } catch (cause) {
        if (!mounted || current !== sequence) return
        setItems([])
        setActive(null)
        setError(cause instanceof Error ? cause.message : 'Falha ao consultar agenda SAD.')
      } finally {
        if (mounted && current === sequence) setLoading(false)
      }
    }
    setLoading(true)
    void reload()
    const timer = window.setInterval(() => { void reload() }, 30000)
    const onFocus = () => { void reload() }
    window.addEventListener('focus', onFocus)
    return () => {
      mounted = false
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [startDate, endDate, refresh, latest])

  useEffect(() => {
    if (!active || !date || localDay(active.start) === date) {
      setSlots([])
      setChosen('')
      return
    }
    let mounted = true
    setSlotLoading(true)
    setSlots([])
    setChosen('')
    void sadRequest('slots', { date }).then(data => {
      if (mounted) setSlots(Array.isArray(data.slots) ? data.slots as Slot[] : [])
    }).catch(cause => {
      if (mounted) setError(cause instanceof Error ? cause.message : 'Falha ao consultar vagas.')
    }).finally(() => { if (mounted) setSlotLoading(false) })
    return () => { mounted = false }
  }, [active?.id, date])

  const eligible = slots.filter(slot =>
    slot.minutes === 30 && (active?.kind === 'retorno' || slots.some(next =>
      next.minutes === 30 && next.start === slot.end &&
      Date.parse(next.end) - Date.parse(slot.start) === 60 * 60000)))

  async function reschedule() {
    if (!active || !chosen || busy || !window.confirm(
      'Remarcar ' + active.patient_name + ' para ' + dateTime(chosen) + '?')) return
    setBusy(true)
    setError('')
    setMessage('')
    const name = active.patient_name
    try {
      await sadRequest('reschedule_by_id', { appointmentId: active.id, start: chosen })
      setActive(null)
      setDate('')
      setChosen('')
      setSlots([])
      setMessage('Remarcação de ' + name + ' confirmada na agenda da Juliana.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível remarcar.')
      setChosen('')
      setSlots([])
    } finally {
      setBusy(false)
      setRefresh(value => value + 1)
    }
  }

  async function cancel(appointment: Appointment) {
    if (busy || !window.confirm('Cancelar a consulta SAD de ' + appointment.patient_name +
      ' em ' + dateTime(appointment.start) + ' e liberar o horário?')) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await sadRequest('cancel_by_id', { appointmentId: appointment.id })
      if (active?.id === appointment.id) {
        setActive(null)
        setDate('')
        setSlots([])
        setChosen('')
      }
      setMessage('Agendamento de ' + appointment.patient_name + ' cancelado. Horário liberado.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível cancelar.')
    } finally {
      setBusy(false)
      setRefresh(value => value + 1)
    }
  }

  return <section className="sad-card sad-manage" aria-labelledby="sad-partner-list">
    <div className="sad-heading">
      <h2 id="sad-partner-list">Pacientes agendados — Administrativo SAD</h2>
      <p>Agenda da Juliana · Consulte os pacientes e use o ícone para remarcar.</p>
    </div>
    <div className="sad-partner-period">
      <button type="button" className={period === 0 ? 'is-selected' : ''}
        disabled={busy} onClick={() => { setPeriod(0);setActive(null);setDate('') }}>
        Próximos 60 dias
      </button>
      <button type="button" className={period === 1 ? 'is-selected' : ''}
        disabled={busy} onClick={() => { setPeriod(1);setActive(null);setDate('') }}>
        Dias 61 a 120
      </button>
      <button type="button" disabled={busy || loading}
        onClick={() => setRefresh(value => value + 1)}>Atualizar agenda</button>
    </div>
    {message && <p className="sad-success" role="status">{message}</p>}
    {error && <p className="sad-error" role="alert">{error}</p>}
    {loading ? <p>Consultando pacientes SAD agendados…</p> :
      items.length === 0 ? <p>Nenhum paciente agendado no período selecionado.</p> :
      <div className="sad-partner-table-wrap">
        <table className="sad-partner-table">
          <thead><tr><th>Data e horário</th><th>Paciente SAD</th><th>Consulta</th><th>Situação</th><th>Ação</th></tr></thead>
          <tbody>{items.map(item =>
            <tr key={item.id}>
              <td>{dateTime(item.start)}</td>
              <td><strong>{item.patient_name}</strong></td>
              <td>{item.kind === 'retorno' ? 'Retorno · 30 min' : 'Primeira consulta · 60 min'}</td>
              <td>{item.status === 'agendado' ? 'Agendado' : item.status}</td>
              <td><div className="sad-partner-row-actions">
                <button type="button" className="sad-partner-remarcar" disabled={busy}
                  aria-label={'Remarcar ' + item.patient_name}
                  onClick={() => {
                    setActive(item)
                    setDate('')
                    setChosen('')
                    setSlots([])
                    setError('')
                    setMessage('')
                  }}>↻ Remarcar</button>
                <button type="button" className="sad-partner-cancel" disabled={busy}
                  aria-label={'Cancelar agendamento de ' + item.patient_name}
                  onClick={() => void cancel(item)}>Cancelar</button>
              </div></td>
            </tr>)}</tbody>
        </table>
      </div>}
    {active && <div className="sad-partner-edit">
      <h3>Remarcar: {active.patient_name}</h3>
      <p>Consulta atual: <strong>{dateTime(active.start)}</strong></p>
      <p>Duração preservada: <strong>{active.kind === 'retorno' ? '30 minutos' : '60 minutos'}</strong></p>
      <div className="sad-agenda-selection sad-form">
        <SadMondayAgendaPicker label="Outra segunda-feira para remarcação"
          value={date} min={isoDay()} max={isoDay(120)}
          excludeDate={localDay(active.start)}
          onChange={value => { setDate(value);setChosen('');setSlots([]) }} />
        {date && <fieldset disabled={slotLoading || busy}>
          <legend>Horários disponíveis ({active.kind === 'retorno' ? '30' : '60'} minutos)</legend>
          <div className="sad-slots">
            {slotLoading ? <p>Consultando horários…</p> :
              eligible.length ? eligible.map(slot =>
                <label key={slot.start} className={chosen === slot.start ? 'sad-slot is-active' : 'sad-slot'}>
                  <input type="radio" name="partner-reschedule-slot"
                    checked={chosen === slot.start} onChange={() => setChosen(slot.start)} />
                  {time(slot.start)}–{time(new Date(Date.parse(slot.start) +
                    (active.kind === 'retorno' ? 30 : 60) * 60000).toISOString())}
                </label>) : <p>Não há horários livres nesta segunda-feira.</p>}
          </div>
        </fieldset>}
        <div className="sad-partner-actions">
          <button type="button" onClick={() => void reschedule()} disabled={busy || !chosen}>
            {busy ? 'Confirmando…' : 'Confirmar remarcação'}
          </button>
          <button type="button" className="sad-partner-close" disabled={busy}
            onClick={() => { setActive(null);setDate('');setSlots([]);setChosen('') }}>Fechar</button>
        </div>
      </div>
    </div>}
    <p className="sad-privacy">Lista operacional restrita aos pacientes SAD da Juliana.
      Este link deve ser compartilhado somente com o Administrativo autorizado do SAD.</p>
  </section>
}
