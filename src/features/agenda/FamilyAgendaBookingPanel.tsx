import { CapoWhatsAppIcon, capoWhatsAppStyle } from '../../components/contact/PatientWhatsAppButton'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AccessContext } from '../../types/access'
import { getSupabaseClient } from '../../lib/supabase/client'
import { getRpcService } from '../../lib/supabase/rpc'
import { openCapoWhatsAppTab, reserveCapoWhatsAppTab } from '../../components/contact/whatsapp-tab'
import { capoGreeting } from './appointment-communication'
import { FamilyPsychologyReturnAction } from './FamilyPsychologyReturnAction'

type Family = Readonly<{ family_member_id: string; full_name: string; capo_number: string | null; cms: string | null; source_patient_name: string }>
type RecordValue = Record<string, unknown>
const obj = (value: unknown): RecordValue | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : null
const val = (value: unknown): string => typeof value === 'string' ? value : ''

export function FamilyAgendaBookingPanel({
  family, professionalId, slotStart, isPsychology, generalNotes, accessContext, onBooked, onKindResolved,
}: Readonly<{
  family: Family
  professionalId: string
  slotStart: string
  isPsychology: boolean
  generalNotes?: string
  accessContext: AccessContext
  onBooked: () => void
  onKindResolved?: (kind: string) => void
}>) {
  const [context, setContext] = useState<RecordValue | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [notice, setNotice] = useState<{ phone: string; text: string } | null>(null)

  async function refresh(active = true) {
    const { data, error } = await getSupabaseClient().rpc(
      'get_family_agenda_booking_context_for_interface',
      { p_family_member_id: family.family_member_id },
    )
    if (!active) return
    if (error || !obj(data)) throw new Error(error?.message ?? 'Não foi possível verificar a situação do familiar.')
    setContext(obj(data))
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    setContext(null)
    setFeedback('')
    setNotice(null)
    void refreshForSelection()
    async function refreshForSelection() {
      try {
        const { data, error } = await getSupabaseClient().rpc(
          'get_family_agenda_booking_context_for_interface',
          { p_family_member_id: family.family_member_id },
        )
        if (!active) return
        if (error || !obj(data)) throw new Error(error?.message ?? 'Consulta familiar indisponível.')
        setContext(obj(data))
      } catch (error) {
        if (active) setFeedback(error instanceof Error ? error.message : 'Falha na consulta familiar.')
      } finally {
        if (active) setLoading(false)
      }
    }
    return () => { active = false }
  }, [family.family_member_id])

  const appointment = obj(context?.appointment)
  const queue = obj(context?.queue)
  const status = val(appointment?.attendance_status)
  const queueStatus = val(queue?.status)
  const queueId = val(queue?.waiting_list_id)
  const familyLinkId = val(context?.family_link_id)
  const previousDate = val(appointment?.appointment_date)
  const previousIsPast = Boolean(previousDate && new Date(previousDate).getTime() < Date.now())
  const pendingPreviousAttendance = status === 'agendado' && previousIsPast
  const activeAppointment = status === 'confirmado' || (status === 'agendado' && !previousIsPast)
  const canReturn = ['confirmado', 'realizado'].includes(status)
  const missedPrevious = status === 'faltou'
  const previousProfessionalId = val(appointment?.professional_id)
  const matchingProfessional = Boolean(professionalId && professionalId === previousProfessionalId)
  const eligibleReturnSlot = Boolean(canReturn && matchingProfessional && isPsychology && slotStart)

  useEffect(() => {
    if (!context) return
    const kind = missedPrevious ? 'Falta — remarcação administrativa' : canReturn ? 'Retorno' : pendingPreviousAttendance
      ? 'Aguardando confirmação do atendimento anterior' : activeAppointment
      ? 'Consulta já agendada' : queueStatus === 'waiting'
        ? 'Primeiro atendimento — fila de Psicologia' : 'Avaliar situação do vínculo'
    onKindResolved?.(kind)
  }, [context, missedPrevious, canReturn, activeAppointment, pendingPreviousAttendance, queueStatus, onKindResolved])

  async function confirmPreviousAttendance() {
    if (!pendingPreviousAttendance || !appointment || busy) return
    const previousId = val(appointment.appointment_id)
    if (!previousId) return
    setBusy(true)
    setFeedback('')
    try {
      const { data, error } = await getSupabaseClient().rpc('update_family_psychology_attendance_for_interface', {
        p_appointment_id: previousId, p_action: 'confirmado', p_reason: null, p_notes: null,
      })
      if (error || obj(data)?.success !== true) throw new Error(error?.message ?? 'O banco não confirmou a presença.')
      await refresh()
      setFeedback('Presença anterior confirmada. Agora selecione a vaga de retorno e confirme o agendamento.')
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível confirmar a presença anterior.')
    } finally { setBusy(false) }
  }

  async function includeInQueue() {
    if (!familyLinkId || busy) return
    setBusy(true)
    setFeedback('')
    try {
      const result = await getRpcService().addFamilyToWaitingList(familyLinkId, 3, null)
      if (result.status !== 'success' || obj(result.data)?.success !== true) {
        throw new Error(result.status === 'error' ? result.error.message : 'O banco não confirmou a inclusão na fila.')
      }
      await refresh()
      setFeedback('Familiar incluído na fila de Psicologia. Selecione um psicólogo e uma vaga para agendar.')
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível incluir o familiar na fila.')
    } finally { setBusy(false) }
  }

  async function schedule() {
    if (busy || !professionalId || !slotStart || !isPsychology || !queueId ||
        queueStatus !== 'waiting' || activeAppointment || canReturn) return
    const reservation = reserveCapoWhatsAppTab()
    setBusy(true)
    setFeedback('')
    let created = false
    try {
      // A vaga, a prioridade e a incompatibilidade com o psicólogo do paciente
      // são obrigatoriamente validadas pelo mesmo contrato usado na Fila.
      const candidates = await getRpcService().getFamilyQueueCandidatesForSlot(professionalId, slotStart, 20)
      if (candidates.status !== 'success' || !Array.isArray(candidates.data)) {
        throw new Error(candidates.status === 'error' ? candidates.error.message : 'Não foi possível validar a elegibilidade.')
      }
      const first = obj(candidates.data[0])
      if (val(first?.waiting_list_id) !== queueId) {
        throw new Error('Este familiar não é o próximo elegível para o profissional e horário selecionados. Confira a prioridade na fila de Psicologia.')
      }
      const result = await getRpcService().createFamilyPsychologyAppointment({
        waitingListId: queueId, professionalId, slotStart, generalNotes: generalNotes?.trim() || null,
      })
      if (result.status !== 'success' || obj(result.data)?.success !== true) {
        throw new Error(result.status === 'error' ? result.error.message : 'O banco não confirmou o agendamento familiar.')
      }
      created = true
      setFeedback('Consulta familiar registrada na agenda oficial da Psicologia.')
      onBooked()
      try { await refresh() } catch { setFeedback('Consulta familiar salva, mas não foi possível atualizar o histórico na tela.') }

      const raw = val(context?.family_phone).replace(/\D/g, '')
      const national = raw.startsWith('55') && raw.length >= 12 ? raw.slice(2) : raw
      if (!/^[1-9][0-9]{9,10}$/.test(national)) {
        reservation?.cancel()
        setFeedback('Consulta familiar salva. Confira o telefone antes do aviso por WhatsApp.')
        return
      }
      const care = await getRpcService().getProfessionalCareLocation(professionalId)
      const location = care.status === 'success' ? obj(care.data) : null
      const address = val(location?.care_location)
      if (!address) {
        reservation?.cancel()
        setFeedback('Consulta familiar salva. Confira o endereço do atendimento para preparar o WhatsApp.')
        return
      }
      const senderName = accessContext.real_identity.full_name?.trim()
        || accessContext.full_name?.trim() || accessContext.username
      const senderTitle = accessContext.function_title?.trim()
        || accessContext.real_identity.function_title?.trim()
        || accessContext.primary_context.name?.trim() || 'Equipe CAPO'
      const prepared = {
        phone: '55' + national,
        text: [
          capoGreeting() + ', ' + family.full_name + '! 💙', '',
          'Sua consulta de *Psicologia* no CAPO foi agendada.', '',
          '📅 *Data:* ' + new Date(slotStart).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
          '🕒 *Horário:* ' + new Date(slotStart).toLocaleTimeString('pt-BR', {
            timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit',
          }),
          '👩‍⚕️ *Profissional:* ' + (val(first?.professional_name) || 'Psicologia'),
          '📍 *Local:* ' + address, '',
          'Estamos à disposição!', '', senderName + ' — ' + senderTitle + ' — CAPO',
        ].join('\n'),
      }
      setNotice(prepared)
      const url = 'https://web.whatsapp.com/send?phone='
        + encodeURIComponent(prepared.phone) + '&text=' + encodeURIComponent(prepared.text)
      if (!reservation?.open(url)) setFeedback('Consulta salva. Abra o WhatsApp manualmente pelo botão abaixo.')
    } catch (error) {
      reservation?.cancel()
      setFeedback(created
        ? 'Consulta familiar salva. Não foi possível concluir o aviso: ' + (error instanceof Error ? error.message : 'erro de comunicação.')
        : error instanceof Error ? error.message : 'Não foi possível agendar este familiar.')
    } finally { setBusy(false) }
  }

  function openNotice() {
    if (!notice) return
    const url = 'https://web.whatsapp.com/send?phone='
      + encodeURIComponent(notice.phone) + '&text=' + encodeURIComponent(notice.text)
    openCapoWhatsAppTab(url)
  }

  return <div className="agenda-contract-note" aria-label="Agendamento de Familiar/Cuidador">
    <strong>Familiar/Cuidador — {family.full_name}</strong>
    <p>CAPO {family.capo_number ?? 'Pendente'} · CMS {family.cms ?? 'Não informado'}.
      Paciente vinculado: {family.source_patient_name}. Atendimento exclusivamente pela Psicologia.</p>
    {loading && <p role="status">Verificando vínculo, fila e histórico familiar…</p>}
    {!loading && !context && <p role="alert">Não foi possível validar o familiar. Nenhum agendamento será efetuado.</p>}
    {context && <>
      {pendingPreviousAttendance && <div role="status">
        <p>A consulta anterior foi em {new Date(previousDate).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', hour12: false })}, mas continua registrada como agendada. Isso não significa que exista uma vaga ocupada na data escolhida.</p>
        <p>Se o familiar compareceu e foi atendido nessa consulta, confirme a presença anterior para liberar o retorno. Se não compareceu, utilize o fluxo de falta/remarcação, sem registrar presença indevida.</p>
        <button type="button" disabled={busy} onClick={() => void confirmPreviousAttendance()}>
          {busy ? 'Confirmando…' : 'Confirmar presença da consulta anterior'}
        </button>
      </div>}
      {activeAppointment && <p>Consulta familiar existente: {val(appointment?.appointment_date)
        ? new Date(val(appointment?.appointment_date)).toLocaleString('pt-BR', {
          timeZone: 'America/Sao_Paulo', hour12: false,
        }) : 'Data não informada'}.
        {status === 'agendado'
          ? ' Utilize a consulta existente, sem criar outra.'
          : ' Retorno disponível apenas conforme os critérios do atendimento anterior.'}</p>}
      {activeAppointment && appointment && val(appointment.appointment_date) &&
        <p><Link to="/agenda" state={{
          origin: 'home_professional_schedule',
          professionalId: val(appointment.professional_id),
          slotDate: new Date(val(appointment.appointment_date))
            .toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }),
        }}>Abrir dia da consulta familiar na agenda oficial</Link></p>}
      {missedPrevious && <p role="status">A consulta anterior foi registrada como falta. O próximo agendamento é atribuição do Administrativo no fluxo de Faltosos, sem registrar presença indevida nem reiniciar a primeira consulta. <Link to="/faltosos">Abrir Faltosos — Familiar/Cuidador</Link>.</p>}
      {canReturn && appointment && <>
        {!matchingProfessional && <p role="status">
          Para o retorno, selecione o mesmo psicólogo do atendimento anterior.
          Se for necessário mudar de profissional, utilize o encaminhamento ou a remarcação autorizados.
        </p>}
        {matchingProfessional && (!isPsychology || !slotStart) &&
          <p role="status">Selecione uma vaga livre na agenda de Psicologia para confirmar o retorno.</p>}
        {eligibleReturnSlot && <FamilyPsychologyReturnAction
          family={appointment}
          presetSlot={slotStart}
          accessContext={accessContext}
          onSaved={() => { onBooked(); void refresh() }}
          onFeedback={setFeedback} />}
      </>}
      {!missedPrevious && !pendingPreviousAttendance && !activeAppointment && !canReturn && queueStatus === 'waiting' && <>
        <p>Familiar aguardando na fila de Psicologia. Escolha a especialidade Psicologia,
          um profissional elegível e um horário disponível acima.</p>
        <button type="button" disabled={busy || !professionalId || !slotStart || !isPsychology}
          onClick={() => void schedule()}>
          {busy ? 'Validando…' : 'Confirmar agendamento do familiar'}
        </button>
      </>}
      {!missedPrevious && !pendingPreviousAttendance && !activeAppointment && !canReturn && ['called', 'paused'].includes(queueStatus) &&
        <p>Familiar com fila {queueStatus === 'paused' ? 'pausada' : 'já chamada'}.
          Regularize a situação na Fila de Psicologia antes de gravar o agendamento.</p>}
      {!missedPrevious && !pendingPreviousAttendance && !activeAppointment && !canReturn &&
        !['waiting', 'called', 'paused'].includes(queueStatus) && <>
        <p>Não há encaminhamento familiar aguardando agendamento.
          A inclusão na fila é necessária para a primeira consulta; o histórico será preservado.</p>
        <button type="button" disabled={busy || !familyLinkId} onClick={() => void includeInQueue()}>
          {busy ? 'Registrando…' : 'Incluir familiar na fila de Psicologia'}
        </button>
      </>}
      {queueId && ['waiting', 'called', 'paused'].includes(queueStatus) &&
        <p><Link to={'/fila?queueKind=family&waitingListId=' + encodeURIComponent(queueId)}>
          Consultar prioridade e elegibilidade na fila de familiares
        </Link></p>}
    </>}
    {notice && <button type="button" style={capoWhatsAppStyle} onClick={openNotice}><CapoWhatsAppIcon /> Abrir aviso familiar no WhatsApp</button>}
    {feedback && <p role="status">{feedback}</p>}
  </div>
}
