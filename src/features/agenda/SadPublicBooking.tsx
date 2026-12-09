import { useEffect, useState } from 'react'
import './sad-public.css'
import { SadAppointmentManage, type NewSadReceipt } from './SadAppointmentManage'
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
    setLoading(true)
    setSlots([])
    setSelected('')
    setError('')
    void callSad({ action: 'slots', date }).then((response) => {
      if (!active) return
      setSlots(Array.isArray(response.slots) ? response.slots as Slot[] : [])
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Não foi possível consultar vagas.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [date])

  // Na Nutrição a primeira consulta exige dois horários contíguos de 30 min.
  const firstConsultationSlots = slots.filter((slot) =>
    slot.minutes === 60 ||
    (slot.minutes === 30 && slots.some((next) =>
      next.start === slot.end && Date.parse(next.end) - Date.parse(slot.start) === 60 * 60000)))

  async function book(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !monday(date) || !name.trim() || !/^[0-9]{5,20}$/.test(cms)) return
    setSubmitting(true)
    setError('')
    setSuccess('')
    try {
      const result = await callSad({ action: 'book', start: selected, name: name.trim(), cms })
      if (typeof result.receipt !== 'string' || !/^[a-f0-9]{48}$/.test(result.receipt)) {
        throw new Error('A consulta foi processada, mas o comprovante não foi retornado. Contate o CAPO antes de repetir o agendamento.')
      }
      setReceipt({ code: result.receipt, cms })
      setSuccess(`Primeira consulta SAD registrada na agenda CAPO em ${date.split('-').reverse().join('/')} às ${time(selected)}. Guarde o código do comprovante abaixo para consultar, cancelar ou remarcar.`)
      setName('')
      setCms('')
      setSelected('')
      const response = await callSad({ action: 'slots', date })
      setSlots(Array.isArray(response.slots) ? response.slots as Slot[] : [])
    } catch (reason) {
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
            <div className="sad-agenda-selection">
              <h2>1. Agenda da Juliana — segundas-feiras</h2>
              <SadMondayAgendaPicker label="Agenda da Juliana" value={date}
                min={brazilDate()} max={brazilDate(120)}
                onChange={(value) => { setDate(value);setSelected('');setSlots([]);setSuccess('') }} />
            </div>
            {date && !monday(date) && <p role="alert" className="sad-error">Selecione uma segunda-feira.</p>}
            <fieldset disabled={!monday(date) || loading || submitting}>
              <legend>2. Horários disponíveis para primeira consulta (60 minutos)</legend>
              {loading ? <p>Consultando a agenda oficial…</p> : (
                <div className="sad-slots">
                  {firstConsultationSlots.map((slot) => (
                    <label key={slot.start} className={selected===slot.start?'sad-slot is-active':'sad-slot'}>
                      <input type="radio" name="slot" value={slot.start} checked={selected===slot.start}
                        onChange={() => setSelected(slot.start)} />
                      {time(slot.start)}–{time(new Date(Date.parse(slot.start)+60*60000).toISOString())}
                    </label>
                  ))}
                  {monday(date) && !loading && firstConsultationSlots.length===0 &&
                    <p>Não há horário livre para primeira consulta nesta segunda-feira.</p>}
                </div>
              )}
            </fieldset>
            <label>3. Nome completo do paciente
              <input type="text" autoComplete="off" required maxLength={160} minLength={3}
                value={name} onChange={(event) => setName(event.target.value)}
                placeholder="Nome completo" />
            </label>
            <label>4. Número do CMS
              <input type="text" autoComplete="off" inputMode="numeric" required pattern="[0-9]{5,20}"
                value={cms} onChange={(event) => setCms(event.target.value.replace(/\D/g,''))}
                placeholder="Número do Cartão Municipal de Saúde" />
            </label>
            <p className="sad-privacy">O paciente será identificado exclusivamente como SAD.
              Não será criado cadastro de paciente no CAPO.</p>
            {error && <p className="sad-error" role="alert">{error}</p>}
            {success && <p className="sad-success" role="status">{success}</p>}
            <button type="submit" disabled={!selected||!name.trim()||!/^[0-9]{5,20}$/.test(cms)||submitting}>
              {submitting ? 'Confirmando…' : 'Confirmar agendamento SAD'}
            </button>
            <small>Os retornos serão realizados pela nutricionista Juliana em sua agenda oficial.</small>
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
      <SadAppointmentManage latest={receipt} />
      <footer>Secretaria Municipal de Saúde de Pouso Alegre – MG<br/>
        Juntos construindo um mundo melhor.</footer>
    </main>
  )
}
