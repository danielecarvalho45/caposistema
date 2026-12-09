import { useEffect, useState } from 'react'
import './sad-public.css'
import { SadPartnerAppointments } from './SadPartnerAppointments'
import { SadAbsenceFollowups } from './SadAbsenceFollowups'
import type { NewSadReceipt } from './SadAppointmentManage'
import { SadMondayAgendaPicker } from './SadMondayAgendaPicker'

// Link revogável do parceiro: o segredo fica no fragmento, fora da requisição HTTP.
const token = window.location.hash.replace(/^#/, '')
const endpoint = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/sad-juliana-booking`
type Slot = { start: string; end: string; minutes: number }

function brazilDate(addDays = 0) {
  const date = new Date(Date.now() + addDays * 86400000)
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

function monday(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date + 'T12:00:00Z').getUTCDay() === 1
}

function time(value: string) {
  const d = new Date(value)
  return Number.isFinite(d.getTime()) ? new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(d) : '--:--'
}

async function callSad(input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, token }), cache: 'no-store', referrerPolicy: 'no-referrer',
  })
  const payload = await response.json() as Record<string, unknown>
  if (!response.ok) throw new Error(String(payload.error || 'Serviço indisponível.'))
  return payload
}

export function SadPublicBooking() {
  const [kind, setKind] = useState<'primeira_consulta' | 'retorno'>('primeira_consulta')
  const [previousReceipt, setPreviousReceipt] = useState('')
  const [date, setDate] = useState('')
  const [slots, setSlots] = useState<Slot[]>([])
  const [selected, setSelected] = useState('')
  const [name, setName] = useState('')
  const [cms, setCms] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [receipt, setReceipt] = useState<NewSadReceipt | null>(null)

  useEffect(() => {
    document.title = 'CAPO — Agendamento externo SAD | Nutrição'
    if (!date || !monday(date) || !/^[a-f0-9]{64}$/.test(token)) return
    let active = true
    let requestId = 0
    let firstLoad = true
    setLoading(true)
    setSlots([])
    setSelected('')
    setError('')

    // A disponibilidade pode mudar em outro navegador ou no CAPO interno.
    async function refreshSlots() {
      if (document.visibilityState === 'hidden') return
      const current = ++requestId
      if (firstLoad) setLoading(true)
      try {
        const response = await callSad({ action: 'slots', date })
        if (!active || current !== requestId) return
        const available = Array.isArray(response.slots) ? response.slots as Slot[] : []
        setSlots(available)
        const eligible = available.filter(slot =>
          slot.minutes === 30 && (kind === 'retorno' || available.some(next =>
            next.minutes === 30 && next.start === slot.end &&
            Date.parse(next.end) - Date.parse(slot.start) === 60 * 60000)))
        setSelected(previous => eligible.some(slot => slot.start === previous) ? previous : '')
        setError('')
      } catch (reason) {
        if (!active || current !== requestId) return
        // Nunca manter vagas antigas visíveis se a consulta mais recente falhar.
        setSlots([])
        setSelected('')
        setError(reason instanceof Error ? reason.message : 'Não foi possível atualizar vagas.')
      } finally {
        if (active && current === requestId) {
          firstLoad = false
          setLoading(false)
        }
      }
    }

    void refreshSlots()
    const interval = window.setInterval(() => { void refreshSlots() }, 30000)
    const onFocus = () => { void refreshSlots() }
    window.addEventListener('focus', onFocus)
    return () => {
      active = false
      window.clearInterval(interval)
      window.removeEventListener('focus', onFocus)
    }
  }, [date, kind])

  // Grade oficial de 30 min: primeira consulta consome duas vagas contíguas, retorno uma.
  const eligibleSlots = slots.filter((slot) =>
    slot.minutes === 30 && (kind === 'retorno' || slots.some((next) =>
      next.minutes === 30 && next.start === slot.end &&
      Date.parse(next.end) - Date.parse(slot.start) === 60 * 60000)))

  async function book(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !monday(date) || !/^[0-9]{5,20}$/.test(cms) ||
      (kind === 'primeira_consulta' && name.trim().length < 3) ||
      (kind === 'retorno' && !/^[a-f0-9]{48}$/.test(previousReceipt))) return
    setSubmitting(true)
    setError('')
    setSuccess('')
    try {
      const result = await callSad(kind === 'primeira_consulta'
        ? { action: 'book', start: selected, name: name.trim(), cms }
        : { action: 'book_return', start: selected, receipt: previousReceipt, cms })
      if (typeof result.receipt !== 'string' || !/^[a-f0-9]{48}$/.test(result.receipt)) {
        throw new Error('A consulta foi processada, mas o comprovante não foi retornado. Contate o CAPO antes de repetir o agendamento.')
      }
      setReceipt({ code: result.receipt, cms })
      setSuccess(`${kind === 'retorno' ? 'Retorno SAD (30 minutos)' : 'Primeira consulta SAD (60 minutos)'} registrado na agenda CAPO em ${date.split('-').reverse().join('/')} às ${time(selected)}. Guarde o novo comprovante abaixo.`)
      setName('')
      setPreviousReceipt('')
      setCms('')
      setSelected('')
      const response = await callSad({ action: 'slots', date })
      setSlots(Array.isArray(response.slots) ? response.slots as Slot[] : [])
    } catch (reason) {
      // Um conflito em outra sessão invalida a seleção até atualizar a agenda real.
      setSelected('')
      setSlots([])
      try {
        const updated = await callSad({ action: 'slots', date })
        setSlots(Array.isArray(updated.slots) ? updated.slots as Slot[] : [])
      } catch {
        // Mantém a grade vazia caso a atualização não esteja disponível.
      }
      setError(reason instanceof Error ? reason.message : 'Falha ao agendar. Atualize a lista.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="sad-page">
      <header className="sad-brand">
        <img src="/assets/capo-logo.jpg" alt="Logotipo oficial do CAPO" />
        <div>
          <strong>CAPO — Agendamento externo</strong>
          <span>Centro de Apoio ao Paciente Oncológico · Pouso Alegre/MG</span>
        </div>
      </header>
      <section className="sad-card">
        <div className="sad-heading">
          <span className="sad-pill">SAD · Estabelecimento parceiro</span>
          <h1>Agendamento de Nutrição</h1>
          <p>Nutricionista Juliana Teixeira Rios Camargo</p>
          <small>Segundas-feiras · Horários oficiais do CAPO</small>
        </div>
        {!/^[a-f0-9]{64}$/.test(token) ? (
          <p role="alert" className="sad-error">Link inválido. Solicite novo endereço à equipe CAPO.</p>
        ) : (
          <form onSubmit={(event) => void book(event)} className="sad-form">
            <fieldset className="sad-kind-selector">
              <legend>1. Tipo de consulta</legend>
              <label><input type="radio" name="sad-kind" checked={kind === 'primeira_consulta'}
                onChange={() => { setKind('primeira_consulta');setSelected('');setReceipt(null);setSuccess('') }} />
                Primeira consulta — 60 minutos (2 horários de 30)</label>
              <label><input type="radio" name="sad-kind" checked={kind === 'retorno'}
                onChange={() => { setKind('retorno');setSelected('');setReceipt(null);setSuccess('') }} />
                Retorno — 30 minutos (1 horário)</label>
            </fieldset>
            {kind === 'retorno' && <p className="sad-privacy">
              Para solicitar retorno, utilize o comprovante de um atendimento SAD anterior confirmado.
            </p>}
            <div className="sad-agenda-selection">
              <h2>2. Agenda da Juliana — segundas-feiras</h2>
              <SadMondayAgendaPicker label="Agenda da Juliana" value={date}
                min={brazilDate()} max={brazilDate(120)}
                onChange={(value) => { setDate(value);setSelected('');setSlots([]);setSuccess('') }} />
            </div>
            {date && !monday(date) && <p role="alert" className="sad-error">Selecione uma segunda-feira.</p>}
            <fieldset disabled={!monday(date) || loading || submitting}>
              <legend>3. Horários disponíveis — {kind === 'retorno' ? 'retorno (30 minutos)' : 'primeira consulta (60 minutos)'}</legend>
              {loading ? <p>Consultando a agenda oficial…</p> : (
                <div className="sad-slots">
                  {eligibleSlots.map((slot) => (
                    <label key={slot.start} className={selected===slot.start?'sad-slot is-active':'sad-slot'}>
                      <input type="radio" name="slot" value={slot.start} checked={selected===slot.start}
                        onChange={() => setSelected(slot.start)} />
                      {time(slot.start)}–{time(new Date(Date.parse(slot.start)+(kind === 'retorno' ? 30 : 60)*60000).toISOString())}
                    </label>
                  ))}
                  {monday(date) && !loading && eligibleSlots.length===0 &&
                    <p>Não há horários livres para {kind === 'retorno' ? 'retorno' : 'primeira consulta'} nesta segunda-feira.</p>}
                </div>
              )}
            </fieldset>
            {kind === 'primeira_consulta' && <label>4. Nome completo do paciente
              <input type="text" autoComplete="off" required maxLength={160} minLength={3}
                value={name} onChange={(event) => setName(event.target.value)}
                placeholder="Nome completo" />
            </label>}
            <label>{kind === 'retorno' ? '4. CMS do paciente do retorno' : '5. Número do CMS'}
              <input type="text" autoComplete="off" inputMode="numeric" required pattern="[0-9]{5,20}"
                value={cms} onChange={(event) => setCms(event.target.value.replace(/\D/g,''))}
                placeholder="Número do Cartão Municipal de Saúde" />
            </label>
            {kind === 'retorno' && <label>5. Código do comprovante anterior
              <input type="text" autoComplete="off" maxLength={48} required
                value={previousReceipt}
                onChange={event => setPreviousReceipt(event.target.value.toLowerCase().replace(/[^0-9a-f]/g,''))}
                placeholder="Comprovante do atendimento SAD confirmado" />
            </label>}
            <p className="sad-privacy">O paciente será identificado exclusivamente como SAD.
              Não será criado cadastro de paciente no CAPO.</p>
            {error && <p className="sad-error" role="alert">{error}</p>}
            {success && <p className="sad-success" role="status">{success}</p>}
            <button type="submit" disabled={!selected||!/^[0-9]{5,20}$/.test(cms)||submitting||
              (kind === 'primeira_consulta' && name.trim().length < 3)||
              (kind === 'retorno' && !/^[a-f0-9]{48}$/.test(previousReceipt))}>
              {submitting ? 'Confirmando…' : kind === 'retorno' ? 'Confirmar retorno SAD (30 min)' : 'Confirmar primeira consulta SAD (60 min)'}
            </button>
            <small>Os retornos são vinculados a um atendimento SAD confirmado e usam a mesma agenda oficial da Juliana.</small>
          </form>
        )}
      </section>
      {receipt && <section className="sad-card sad-receipt-code">
        <h2>Comprovante de agendamento</h2>
        <p><strong>Código:</strong> <code>{receipt.code}</code></p>
        <button type="button" onClick={() => void navigator.clipboard.writeText(receipt.code)}>
          Copiar código do comprovante
        </button>
        <p>Guarde este código e o CMS. O comprovante não é recuperado publicamente.</p>
      </section>}
      <SadPartnerAppointments latest={receipt} />
      <SadAbsenceFollowups />
      <footer>Secretaria Municipal de Saúde de Pouso Alegre – MG<br/>
        Juntos construindo um mundo melhor.</footer>
    </main>
  )
}
