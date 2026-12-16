import { useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase/client'
import { getRpcService, type AvailableAppointmentSlot } from '../../lib/supabase/rpc'
import { CapoDateInput } from '../../components/inputs/CapoDateInput'
import { CapoWhatsAppIcon, capoWhatsAppStyle } from '../../components/contact/PatientWhatsAppButton'
import { openCapoWhatsAppTab } from '../../components/contact/whatsapp-tab'
import type { AccessContext } from '../../types/access'

export type FamilyNoShowItem = {
  appointment_id: string
  family_name: string
  family_phone?: string | null
  professional_name: string
  professional_id: string
  appointment_date: string
  followup_status: 'pendente' | 'contatado'
  contact_notes?: string | null
}

type RpcResponse = { data: unknown; error: {message: string} | null }
const rpc = getSupabaseClient().rpc.bind(getSupabaseClient()) as unknown as
  (name: string, args?: Record<string, unknown>) => Promise<RpcResponse>

function dateTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(value))
}

function whatsappUrl(item: FamilyNoShowItem, context: AccessContext) {
  const digits = (item.family_phone ?? '').replace(/\D/g, '')
  const local = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits
  if (!/^[1-9][0-9]{9,10}$/.test(local)) return null
  const identity = context.real_identity ?? context
  const operatorName = identity.full_name?.trim() || context.username
  const operatorFunction = identity.function_title?.trim()
  const signature = [operatorName,
    operatorFunction && !/gestor|gestora|titular/i.test(operatorFunction) ? operatorFunction : null,
    'Centro de Apoio ao Paciente Oncológico – CAPO.',
  ].filter(Boolean).join('\n')
  const firstName = item.family_name.trim().split(/\s+/)[0]
  const message = `Olá, ${firstName}! Tudo bem? 🌻\n\nAqui é do Centro de Apoio ao Paciente Oncológico – CAPO.\n\nVerificamos que você não compareceu ao atendimento de Psicologia com ${item.professional_name}, no dia ${dateTime(item.appointment_date)}. Gostaríamos de saber se está tudo bem e se podemos remarcar seu atendimento.\n\nAguardamos seu retorno.\n\nAtenciosamente,\n${signature}`
  return `https://web.whatsapp.com/send?phone=55${local}&text=${encodeURIComponent(message)}`
}

/** Familiares são exibidos nas mesmas colunas de Faltosos CAPO, sem fila visual paralela. */
export function FamilyNoShowsPanel({ item, accessContext, onRefresh }: {
  item: FamilyNoShowItem
  accessContext: AccessContext
  onRefresh: () => Promise<void>
}) {
  const [expanded, setExpanded] = useState(false)
  const [date, setDate] = useState('')
  const [slots, setSlots] = useState<readonly AvailableAppointmentSlot[]>([])
  const [slot, setSlot] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  async function contact() {
    if (busy || notes.trim().length < 3) return
    setBusy(true); setError(''); setFeedback('')
    try {
      const {data, error: failure} = await rpc('contact_family_no_show_for_interface', {
        p_appointment_id: item.appointment_id, p_notes: notes.trim(),
      })
      if (failure || (data as {success?: boolean} | null)?.success !== true)
        throw Error(failure?.message || 'Contato não confirmado.')
      setFeedback('Resultado do contato registrado. A falta permanece no histórico.')
      setNotes('')
      await onRefresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao registrar contato.')
    } finally { setBusy(false) }
  }

  async function search() {
    if (!date || busy) return
    setBusy(true); setError(''); setSlots([]); setSlot('')
    try {
      const result = await getRpcService().getAvailableAppointmentSlots(item.professional_id, date)
      if (result.status === 'error') throw result.error
      setSlots(result.status === 'success' ? result.data : [])
      if (result.status !== 'success') setFeedback('Nenhuma vaga oficial disponível na data selecionada.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao consultar vagas.')
    } finally { setBusy(false) }
  }

  async function book() {
    if (!slot || busy || !slots.some(s => s.slot_start === slot)) return
    if (!window.confirm('Remarcar ' + item.family_name + ' com ' + item.professional_name +
      ' em ' + dateTime(slot) + ' e preservar a falta anterior?')) return
    setBusy(true); setError(''); setFeedback('')
    try {
      const {data, error: failure} = await rpc('rebook_family_no_show_for_interface', {
        p_appointment_id: item.appointment_id, p_new_slot_start: slot,
      })
      if (failure || (data as {success?: boolean} | null)?.success !== true)
        throw Error(failure?.message || 'O banco não confirmou o agendamento.')
      setFeedback('Remarcação confirmada. Falta e vínculo familiar preservados.')
      setExpanded(false)
      await onRefresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha na remarcação.')
    } finally { setBusy(false) }
  }

  const url = whatsappUrl(item, accessContext)
  return <article className="no-shows-card" aria-label={`Faltoso familiar ${item.family_name}`}>
    <strong>{item.family_name}</strong>
    <p><small>Familiar/Cuidador · Psicologia · {item.professional_name}</small></p>
    <small>Falta em {dateTime(item.appointment_date)} · {item.followup_status === 'contatado' ? 'Contatado' : 'Pendente'}</small>
    {item.contact_notes && <p><small>Último contato: {item.contact_notes}</small></p>}
    <div className="no-show-reschedule">
      <button type="button" style={capoWhatsAppStyle} disabled={!url} title={url ? 'Abrir WhatsApp' : 'Familiar sem telefone válido cadastrado'}
        onClick={() => {
          if (url && !openCapoWhatsAppTab(url))
            setError('O navegador bloqueou o WhatsApp. Autorize a abertura da aba do CAPO.')
        }}>
        <CapoWhatsAppIcon /> WhatsApp
      </button>
      <button type="button" disabled={busy} onClick={() => setExpanded(value => !value)}>
        {expanded ? 'Fechar acompanhamento' : 'Contato / Remarcação'}
      </button>
    </div>
    {error && <p role="alert">{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
    {expanded && <div className="no-show-form">
      <h4>Acompanhamento de falta — Familiar/Cuidador</h4>
      <p>Registrar contato e remarcação na mesma Fila de Faltosos do CAPO. A mensagem de WhatsApp deve ser enviada manualmente; apenas abrir a conversa não registra contato.</p>
      <label>Resultado do contato
        <textarea value={notes} maxLength={500} rows={2} onChange={e => setNotes(e.target.value)} />
      </label>
      <button type="button" disabled={busy || notes.trim().length < 3} onClick={() => void contact()}>Registrar contato</button>
      <h4>Remanejamento / Remarcação</h4>
      <p>Remarcação com a mesma psicóloga da falta, utilizando a agenda oficial.</p>
      <label>Nova data <CapoDateInput value={date} onChange={event => { setDate(event.target.value); setSlots([]); setSlot(''); setError(''); setFeedback('') }} /></label>
      <button type="button" disabled={!date || busy} onClick={() => void search()}>Consultar horários</button>
      {slots.length > 0 && <label>Horário disponível
        <select value={slot} onChange={e => setSlot(e.target.value)}>
          <option value="">Selecione o horário</option>
          {slots.map(s => <option key={s.slot_start} value={s.slot_start}>{s.slot_time}</option>)}
        </select>
      </label>}
      <button type="button" disabled={!slot || busy} onClick={() => void book()}>Confirmar remarcação após falta</button>
    </div>}
  </article>
}
