import { useEffect, useState } from 'react'
import { CapoDateInput } from '../../components/inputs/CapoDateInput'
import { getRpcService } from '../../lib/supabase/rpc'
import { getSupabaseClient } from '../../lib/supabase/client'

type GroupContext = {
  appointment_id: string
  is_group: boolean
  group_id: string | null
  professional_id: string
  attendance_status: string
}
type GroupSession = {
  group_id: string
  name: string
  capacity: number
  date: string
  start: string
  end: string
  blocked?: boolean
  participants: readonly {patient_id: string; attendance_status: string}[]
}
function clock(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {timeZone:'America/Sao_Paulo', hour:'2-digit',minute:'2-digit'}).format(new Date(value))
}

export function GroupLinkRebookingAction({appointmentId, context, onSaved}: {
  appointmentId: string
  context: GroupContext
  onSaved: () => void
}) {
  const [date, setDate] = useState('')
  const [sessions, setSessions] = useState<readonly GroupSession[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [feedback, setFeedback] = useState('')
  const available = sessions.filter(s =>
    s.group_id === context.group_id && !s.blocked &&
    new Date(s.start).getTime() > Date.now() &&
    s.participants.filter(p => !['cancelado','remarcado'].includes(p.attendance_status)).length < s.capacity)

  useEffect(() => {
    let active = true
    const today = new Date().toLocaleDateString('sv-SE', {timeZone:'America/Sao_Paulo'})
    const end = new Date(today + 'T12:00:00Z')
    end.setUTCDate(end.getUTCDate() + 42)
    void getRpcService().getPsychologyGroupSessions(
      context.professional_id,today,end.toISOString().slice(0,10),
    ).then(result => {
      if (!active) return
      const next = result.status === 'success' ? result.data.find(s =>
        s.group_id === context.group_id && !s.blocked && new Date(s.start).getTime() > Date.now() &&
        s.participants.filter(p => !['cancelado','remarcado'].includes(p.attendance_status)).length < s.capacity) : undefined
      setDate(next?.date ?? today)
      if (result.status === 'error') setFeedback(result.error.message)
    }).catch((err: unknown) => {
      if (active) setFeedback(err instanceof Error ? err.message : 'Falha ao consultar sessões.')
    })
    return () => { active = false }
  }, [context.group_id, context.professional_id])

  useEffect(() => {
    if (!date) {setSessions([]);return}
    let active = true
    setLoading(true);setFeedback('');setSessions([])
    void getRpcService().getPsychologyGroupSessions(context.professional_id,date,date)
      .then(result => {
        if (!active) return
        if (result.status === 'error') setFeedback(result.error.message)
        else setSessions(result.status === 'success' ? result.data.filter(s => s.group_id === context.group_id) : [])
      }).catch((err: unknown) => {
        if (active) setFeedback(err instanceof Error ? err.message : 'Falha na agenda do grupo.')
      }).finally(() => {if(active)setLoading(false)})
    return () => {active=false}
  }, [context.group_id,context.professional_id,date])

  async function confirm() {
    if (busy || loading || done || available.length===0 || !date) return
    setBusy(true);setFeedback('Confirmando nova sessão na agenda oficial do grupo…')
    try {
      const {data,error} = await getSupabaseClient().rpc('rebook_group_patient_link_cancellation_for_interface', {
        p_appointment_id:appointmentId,p_new_date:date,
      })
      if (error) throw error
      if (!data || typeof data !== 'object' || Array.isArray(data) ||
          (data as {success?:boolean}).success !== true) throw Error('O banco não confirmou a nova participação.')
      setDone(true)
      setFeedback('Remarcação coletiva confirmada. Consulta cancelada preservada e notificação concluída.')
      onSaved()
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Falha na remarcação da Arteterapia.')
    } finally {setBusy(false)}
  }
  return <section className="agenda-schedule-form" aria-label="Remarcação de sessão coletiva cancelada pelo link">
    <h3>Remarcação pelo link — Arteterapia / Grupo</h3>
    <p>Esta solicitação é de uma sessão coletiva. O paciente permanece no mesmo grupo e a consulta cancelada fica no histórico.</p>
    {!done && <>
      <label>Nova data de sessão oficial
        <CapoDateInput value={date} onChange={setDate} />
      </label>
      {loading && <p role="status">Consultando vagas do grupo…</p>}
      {!loading && date && sessions.length===0 && <p>Não existe sessão deste grupo nesta data.</p>}
      {sessions.map(session => {
        const count=session.participants.filter(p => !['cancelado','remarcado'].includes(p.attendance_status)).length
        return <p key={session.group_id+session.date}>
          <strong>{session.name}</strong> — {clock(session.start)} às {clock(session.end)} — {count}/{session.capacity} vagas ocupadas
          {session.blocked ? ' — bloqueada' : count >= session.capacity ? ' — lotada' : ' — disponível'}
        </p>
      })}
      <button type="button" disabled={busy || loading || available.length===0} onClick={() => void confirm()}>
        {busy ? 'Confirmando…' : 'Confirmar remarcação na Arteterapia'}
      </button>
    </>}
    {feedback && <p role="status">{feedback}</p>}
  </section>
}
