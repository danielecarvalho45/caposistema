import { CapoWhatsAppIcon, capoWhatsAppStyle } from '../../components/contact/PatientWhatsAppButton'
import { CapoDateInput } from '../../components/inputs/CapoDateInput'
import { useCallback, useEffect, useState } from 'react'
import {
  getRpcService,
  loadingState,
  type AsyncState,
  type PendingItem,
} from '../../lib/supabase/rpc'
import type { AccessContext } from '../../types/access'
import { PatientSearch } from '../../components/forms/PatientSearch'
import type { ReferralPatient } from '../../lib/supabase/rpc'
import { Link, useLocation } from 'react-router-dom'
import { canAccessAppRoute, type AppRoute } from '../../app/route-access'
import './queue-page.css'
import { getSupabaseClient } from '../../lib/supabase/client'
import { openCapoWhatsAppTab } from '../../components/contact/whatsapp-tab'
import { capoGreeting } from '../agenda/appointment-communication'

type PendingItemsLoader = () => Promise<AsyncState<readonly PendingItem[]>>

const defaultPendingItemsLoader: PendingItemsLoader = () =>
  getRpcService().getPendingItems()

function formatDate(value: string | null) {
  if (!value) return 'Sem prazo'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('pt-BR').format(date)
}

function waitingRows(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is Record<string, unknown> =>
    Boolean(item) && typeof item === 'object' && !Array.isArray(item))
}

function rowText(row: Record<string, unknown>, key: string) {
  const value = row[key]
  return value === null || value === undefined ? '—' : String(value)
}

const pendingRoutes: Readonly<Record<string, AppRoute>> = {
  agenda: '/agenda',
  waiting_list: '/fila',
  faltosos: '/faltosos',
  no_show_followups: '/faltosos',
  administrative_requests: '/solicitacoes',
  solicitacoes: '/solicitacoes',
  referrals: '/encaminhamentos',
  encaminhamentos: '/encaminhamentos',
  transport: '/transporte',
  prescription_renewal: '/receita',
  receita: '/receita',
  nutricao: '/nutricao',
  care_closures: '/encerramentos',
  encerramentos: '/encerramentos',
  familiares: '/familiar-cuidador',
}

export function QueuePage({
  accessContext,
  loadPendingItems = defaultPendingItemsLoader,
}: Readonly<{
  accessContext: AccessContext
  loadPendingItems?: PendingItemsLoader
}>) {
  const location = useLocation()
  const queueParams = new URLSearchParams(location.search)
  const highlightedWaitingListId = queueParams.get('waitingListId') ?? ''
  const vacancyNoticeId = queueParams.get('vacancyNoticeId') ?? ''
  const [familyVacancy, setFamilyVacancy] = useState<{ status: string; professional_name?: string; slots?: string[] } | null>(null)
  const highlightedQueueKind =
    queueParams.get('queueKind') === 'family' ? 'family' : 'patient'
  const [state, setState] =
    useState<AsyncState<readonly PendingItem[]>>(loadingState)
  const [professionalQueue, setProfessionalQueue] =
    useState<AsyncState<unknown>>(loadingState)
  const [patientQueue, setPatientQueue] =
    useState<AsyncState<unknown>>(loadingState)
  const [familyQueue, setFamilyQueue] =
    useState<AsyncState<unknown>>(loadingState)
  const [psychologists, setPsychologists] = useState<readonly Record<string, unknown>[]>([])
  const [familyProfessionalId, setFamilyProfessionalId] = useState('')
  const [familyEligibleProfessionalIds, setFamilyEligibleProfessionalIds] = useState<readonly string[] | null>(null)
  const [familyEligibilityLoading, setFamilyEligibilityLoading] = useState(false)
  const [familyNewAppointmentNotice, setFamilyNewAppointmentNotice] = useState<{ phone: string; message: string } | null>(null)
  const [familySlotDate, setFamilySlotDate] = useState('')
  const [familySlots, setFamilySlots] = useState<readonly Record<string, unknown>[]>([])
  const [familySlotStart, setFamilySlotStart] = useState('')
  const [selectedFamilyWaitingId, setSelectedFamilyWaitingId] = useState('')
  const [familyCandidates, setFamilyCandidates] = useState<readonly Record<string, unknown>[]>([])
  const [familyNotes, setFamilyNotes] = useState('')
  const [familyFeedback, setFamilyFeedback] = useState<string | null>(null)
  const [familyBusy, setFamilyBusy] = useState(false)
  const [queuePatient, setQueuePatient] = useState<ReferralPatient | null>(null)
  const [showQueueForm, setShowQueueForm] = useState(false)
  const [queueSpecialties, setQueueSpecialties] = useState<AsyncState<readonly { specialty_id: string; specialty_name: string }[]>>(loadingState)
  const [queueSpecialty, setQueueSpecialty] = useState('')
  const [queuePriority, setQueuePriority] = useState(3)
  const [queueNotes, setQueueNotes] = useState('')
  const [queueFeedback, setQueueFeedback] = useState<string | null>(null)
  const [queueBusy, setQueueBusy] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<Readonly<{ id: string; kind: 'patient' | 'family'; label: string }> | null>(null)
  const [cancelReason, setCancelReason] = useState('')

  const isAdministrativeOperational = [
    'administrador',
    'administrativo_operacional',
    'coordenador',
  ].includes(accessContext.primary_context.code ?? '')
  const isProfessionalQueue =
    accessContext.primary_context.code === 'profissional' &&
    Boolean(accessContext.professional_id) &&
    accessContext.roles.some((role) => role.code === 'profissional')
  const canScheduleFamily = accessContext.roles.some(
    (role) =>
      role.code === 'administrador' ||
      role.code === 'administrativo_operacional',
  )
  const canAddPatient = accessContext.roles.some((role) =>
    role.code === 'administrador' || role.code === 'administrativo_operacional',
  )

  useEffect(() => {
    setFamilyVacancy(null)
    if (!isAdministrativeOperational || highlightedQueueKind !== 'family' || !highlightedWaitingListId) return
    let active = true
    const client = getSupabaseClient() as unknown as { rpc: (name: string, args: Record<string, unknown>) => Promise<{data: unknown; error: unknown}> }
    const refresh = async () => {
      try {
        const result = await client.rpc('get_family_vacancy_notice_for_interface', {p_waiting_list_id: highlightedWaitingListId, p_notification_id: vacancyNoticeId || null})
        if (active) setFamilyVacancy(result.error ? {status:'error'} : result.data as {status:string; professional_name?:string; slots?:string[]})
      } catch { if (active) setFamilyVacancy({status:'error'}) }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 30000)
    window.addEventListener('focus', refresh)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [isAdministrativeOperational, highlightedQueueKind, highlightedWaitingListId, vacancyNoticeId, familyQueue])

  useEffect(() => {
    if (!canAddPatient) return
    const stateValue =
      location.state && typeof location.state === 'object'
        ? location.state as Record<string, unknown>
        : null
    const patientId =
      typeof stateValue?.patientId === 'string' ? stateValue.patientId : ''
    const patientName =
      typeof stateValue?.patientName === 'string' ? stateValue.patientName : ''
    if (!patientId || !patientName) return

    setQueuePatient({
      patient_id: patientId,
      full_name: patientName,
      patient_number:
        typeof stateValue?.patientNumber === 'string' && stateValue.patientNumber
          ? stateValue.patientNumber
          : null,
      cms:
        typeof stateValue?.cms === 'string' && stateValue.cms
          ? stateValue.cms
          : null,
    })
    setShowQueueForm(true)
    setQueueSpecialties(loadingState())
    void getRpcService().getReferralSpecialties().then(setQueueSpecialties)
  }, [canAddPatient, location.state])

  async function addPatient() {
    if (!canAddPatient || !queuePatient || !queueSpecialty || queueBusy) return
    setQueueBusy(true)
    setQueueFeedback(null)
    const result = await getRpcService().addPatientToWaitingList(queuePatient.patient_id, queueSpecialty, queuePriority, queueNotes.trim() || null)
    if (result.status === 'success') {
      setQueuePatient(null)
      setQueueSpecialty('')
      setQueueNotes('')
      setPatientQueue(loadingState())
      const reloaded = await getRpcService().getWaitingList(null, 'waiting', 50, 0)
      setPatientQueue(reloaded)
      setQueueFeedback(reloaded.status === 'error' ? 'Paciente incluído, mas não foi possível atualizar a lista: ' + reloaded.error.message : 'Paciente incluído na fila de espera.')
    } else {
      setQueueFeedback(result.status === 'error' ? result.error.message : 'A inclusão não foi confirmada. Tente novamente.')
    }
    setQueueBusy(false)
  }

  async function openQueueForm() {
    setShowQueueForm(true)
    setQueueSpecialties(loadingState())
    setQueueSpecialties(await getRpcService().getReferralSpecialties())
  }

  const loadFamilyQueue = useCallback(async () => {
    setFamilyQueue(loadingState())
    const result = await getRpcService().getFamilyWaitingList('waiting', 50, 0)
    setFamilyQueue(result)
    return result
  }, [])

  const load = useCallback(async () => {
    if (isProfessionalQueue) {
      setProfessionalQueue(loadingState())
      setProfessionalQueue(await getRpcService().getWaitingList(null, 'waiting', 50, 0))
      return
    }
    setState(loadingState())
    setPatientQueue(loadingState())
    setState(await loadPendingItems())
    setPatientQueue(await getRpcService().getWaitingList(null, 'waiting', 50, 0))
    await loadFamilyQueue()
  }, [isProfessionalQueue, loadFamilyQueue, loadPendingItems])

  useEffect(() => {
    let active = true
    if (isProfessionalQueue) {
      void getRpcService().getWaitingList(null, 'waiting', 50, 0).then((nextState) => {
        if (active) setProfessionalQueue(nextState)
      })
    } else if (isAdministrativeOperational) {
      void loadPendingItems().then((nextState) => {
        if (active) setState(nextState)
      })
      void getRpcService().getWaitingList(null, 'waiting', 50, 0).then((nextState) => {
        if (active) setPatientQueue(nextState)
      })
      void getRpcService().getFamilyWaitingList('waiting', 50, 0).then((nextState) => {
        if (active) setFamilyQueue(nextState)
      })
      void getRpcService().getSchedulingCatalog().then((catalogState) => {
        if (!active || catalogState.status !== 'success' || !Array.isArray(catalogState.data)) return
        const psychologyRows = catalogState.data.filter((item): item is Record<string, unknown> =>
          Boolean(item) &&
          typeof item === 'object' &&
          !Array.isArray(item) &&
          String((item as Record<string, unknown>).specialty_name ?? '')
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .trim().toLowerCase() === 'psicologia',
        )
        setPsychologists(psychologyRows)
      })
    }
    return () => { active = false }
  }, [isAdministrativeOperational, isProfessionalQueue, loadPendingItems])

  async function chooseFamilyForScheduling(waitingListId: string, familyName: string) {
    setSelectedFamilyWaitingId(waitingListId)
    setFamilyProfessionalId('')
    setFamilySlots([])
    setFamilySlotStart('')
    setFamilyCandidates([])
    setFamilyEligibleProfessionalIds(null)
    setFamilyNewAppointmentNotice(null)
    setFamilyEligibilityLoading(true)
    setFamilyFeedback(null)
    try {
      const { data, error } = await getSupabaseClient().rpc(
        'get_family_eligible_psychologists_for_interface',
        { p_waiting_list_id: waitingListId },
      )
      if (error) throw error
      if (!Array.isArray(data)) throw new Error('O banco não confirmou os profissionais elegíveis.')
      setFamilyEligibleProfessionalIds(data.map((item) => String((item as { professional_id: unknown }).professional_id)))
      setFamilyFeedback(`Familiar selecionado: ${familyName}. Escolha um dos psicólogos disponíveis e consulte a agenda.`)
    } catch (error) {
      setFamilyFeedback(error instanceof Error ? error.message : 'Não foi possível conferir a compatibilidade psicológica.')
    } finally {
      setFamilyEligibilityLoading(false)
    }
  }

  function familyPhone(raw: string) {
    const digits = raw.replace(/\D/g, '')
    const national = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits
    return /^[1-9][0-9]{9,10}$/.test(national) ? `55${national}` : ''
  }

  function openFamilyAppointmentWhatsApp(notice: { phone: string; message: string }) {
    if (!openCapoWhatsAppTab(`https://web.whatsapp.com/send?phone=${encodeURIComponent(notice.phone)}&text=${encodeURIComponent(notice.message)}`)) {
      setFamilyFeedback('Agendamento salvo. O navegador bloqueou a abertura do WhatsApp; use o botão para abrir a mensagem.')
    }
  }

  async function prepareFamilyAppointmentWhatsApp(
    candidate: Record<string, unknown>,
    professionalId: string,
    slotStart: string,
  ) {
    const phone = familyPhone(rowText(candidate, 'family_phone'))
    if (!phone) {
      setFamilyFeedback('Consulta agendada. Informe um telefone válido para o Familiar/Cuidador antes do envio pelo WhatsApp.')
      return
    }
    const locationResult = await getRpcService().getProfessionalCareLocation(professionalId)
    const locationData = locationResult.status === 'success' && locationResult.data &&
      typeof locationResult.data === 'object' && !Array.isArray(locationResult.data)
      ? locationResult.data as Record<string, unknown> : null
    const careLocation = typeof locationData?.care_location === 'string' ? locationData.care_location.trim() : ''
    if (!careLocation) {
      setFamilyFeedback('Consulta agendada. Local de atendimento não confirmado; corrija o endereço para preparar o aviso.')
      return
    }
    const when = new Date(slotStart)
    const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(
      'pt-BR', { timeZone: 'America/Sao_Paulo', ...options },
    ).format(when)
    const professionalName = psychologists.find((item) => rowText(item, 'professional_id') === professionalId)
    const sender = accessContext.real_identity.full_name?.trim()
      || accessContext.full_name?.trim() || accessContext.username
    const title = accessContext.function_title?.trim()
      || accessContext.real_identity.function_title?.trim()
      || accessContext.primary_context.name?.trim() || 'Equipe CAPO'
    const message = [
      `${capoGreeting()}, ${rowText(candidate, 'family_name')}! 💙`, '',
      'Sua consulta de *Psicologia* no CAPO foi agendada.', '',
      `📅 *Data:* ${format({ dateStyle: 'short' })}`,
      `🕒 *Horário:* ${format({ hour: '2-digit', minute: '2-digit' })}`,
      `👩‍⚕️ *Profissional:* ${professionalName ? rowText(professionalName, 'professional_name') : 'Psicologia'}`,
      `📍 *Local:* ${careLocation}`, '',
      'Estamos à disposição!', '', `${sender} — ${title} — CAPO`,
    ].join('\n')
    const notice = { phone, message }
    setFamilyNewAppointmentNotice(notice)
    openFamilyAppointmentWhatsApp(notice)
  }

  async function loadFamilySlots() {
    if (!familyProfessionalId || !familySlotDate) return
    setFamilyBusy(true)
    setFamilyFeedback(null)
    const result = await getRpcService().getAvailableAppointmentSlots(
      familyProfessionalId,
      familySlotDate,
    )
    if (result.status === 'success') {
      setFamilySlots(result.data as readonly Record<string, unknown>[])
      setFamilyFeedback(result.data.length ? null : 'Nenhuma vaga disponível nesta data.')
    } else {
      setFamilySlots([])
      setFamilyFeedback(result.status === 'error' ? result.error.message : 'Nenhuma vaga disponível nesta data.')
    }
    setFamilyBusy(false)
  }

  async function loadFamilyCandidates() {
    if (!familyProfessionalId || !familySlotStart) return
    setFamilyBusy(true)
    setFamilyFeedback(null)
    const result = await getRpcService().getFamilyQueueCandidatesForSlot(
      familyProfessionalId,
      familySlotStart,
      20,
    )
    if (result.status === 'success' && Array.isArray(result.data)) {
      setFamilyCandidates(result.data as readonly Record<string, unknown>[])
      setFamilyFeedback(result.data.length ? null : 'Nenhum familiar elegível para esta vaga.')
    } else {
      setFamilyCandidates([])
      setFamilyFeedback(result.status === 'error' ? result.error.message : 'Nenhum familiar elegível para esta vaga.')
    }
    setFamilyBusy(false)
  }

  async function scheduleSelectedFamily() {
    if (!canScheduleFamily || !familyProfessionalId || !familySlotStart || familyBusy) return
    setFamilyBusy(true)
    setFamilyFeedback(null)
    // A vaga precisa ser cruzada com a fila antes de gravar. Não presumir que
    // selecionar uma data equivale à autorização de agendamento.
    const candidates = await getRpcService().getFamilyQueueCandidatesForSlot(
      familyProfessionalId, familySlotStart, 20,
    )
    if (candidates.status !== 'success' || !Array.isArray(candidates.data)) {
      setFamilyFeedback(candidates.status === 'error'
        ? candidates.error.message : 'Não foi possível verificar a elegibilidade nesta vaga.')
      setFamilyBusy(false)
      return
    }
    const first = (candidates.data as readonly Record<string, unknown>[])[0]
    const eligibleId = first ? rowText(first, 'waiting_list_id') : ''
    if (!eligibleId) {
      setFamilyFeedback('Nenhum familiar elegível para esse psicólogo e horário. Selecione outra vaga ou profissional.')
      setFamilyBusy(false)
      return
    }
    if (selectedFamilyWaitingId && selectedFamilyWaitingId !== eligibleId) {
      setFamilyCandidates(candidates.data as readonly Record<string, unknown>[])
      setFamilyFeedback('O familiar selecionado não é o próximo elegível para esta vaga. Confira a prioridade e a incompatibilidade do psicólogo; nenhum agendamento foi criado.')
      setFamilyBusy(false)
      return
    }
    const result = await getRpcService().createFamilyPsychologyAppointment({
      waitingListId: eligibleId,
      professionalId: familyProfessionalId,
      slotStart: familySlotStart,
      generalNotes: familyNotes.trim() || null,
    })
    if (result.status === 'success') {
      setFamilyFeedback('Consulta de Psicologia agendada. Aviso pelo WhatsApp disponível.')
      void prepareFamilyAppointmentWhatsApp(first, familyProfessionalId, familySlotStart)
      setFamilyCandidates([])
      setFamilySlotStart('')
      setSelectedFamilyWaitingId('')
      setFamilyNotes('')
      await loadFamilyQueue()
    } else {
      setFamilyFeedback(result.status === 'error' ? result.error.message : 'O banco não confirmou o agendamento.')
    }
    setFamilyBusy(false)
  }

  async function scheduleFamily(waitingListId: string) {
    if (!canScheduleFamily || !familyProfessionalId || !familySlotStart || familyBusy) return
    setFamilyBusy(true)
    const result = await getRpcService().createFamilyPsychologyAppointment({
      waitingListId,
      professionalId: familyProfessionalId,
      slotStart: familySlotStart,
      generalNotes: familyNotes.trim() || null,
    })
    if (result.status === 'success') {
      setFamilyFeedback('Atendimento do familiar agendado e retirado da fila ativa.')
      const candidate = familyCandidates.find((item) => rowText(item, 'waiting_list_id') === waitingListId)
      if (candidate) void prepareFamilyAppointmentWhatsApp(candidate, familyProfessionalId, familySlotStart)
      else setFamilyFeedback('Consulta registrada; confira o telefone do familiar antes de preparar o WhatsApp.')
      setFamilyCandidates([])
      setFamilySlotStart('')
      setFamilyNotes('')
      await loadFamilyQueue()
    } else {
      setFamilyFeedback(result.status === 'error' ? result.error.message : 'O banco não confirmou o agendamento.')
    }
    setFamilyBusy(false)
  }


  function prepareQueueCancellation(id: string, kind: 'patient' | 'family', label: string) {
    setCancelTarget({ id, kind, label })
    setCancelReason('')
    if (kind === 'patient') setQueueFeedback(null)
    else setFamilyFeedback(null)
  }

  async function cancelQueueEntry() {
    if (!cancelTarget || queueBusy || familyBusy) return
    const reason = cancelReason.trim()
    if (reason.length < 5) return

    if (cancelTarget.kind === 'patient') {
      setQueueBusy(true)
      const result = await getRpcService().updateWaitingListStatus(cancelTarget.id, 'cancel', reason)
      if (result.status === 'success') {
        const reloaded = await getRpcService().getWaitingList(null, 'waiting', 50, 0)
        setPatientQueue(reloaded)
        setQueueFeedback(
          reloaded.status === 'error'
            ? 'Fila cancelada, mas a atualização da lista falhou: ' + reloaded.error.message
            : 'Paciente retirado da fila ativa com motivo registrado.',
        )
        setCancelTarget(null)
        setCancelReason('')
      } else {
        setQueueFeedback(result.status === 'error' ? result.error.message : 'O cancelamento não foi confirmado.')
      }
      setQueueBusy(false)
      return
    }

    setFamilyBusy(true)
    const result = await getRpcService().updateFamilyWaitingListStatus(cancelTarget.id, 'cancel', reason)
    if (result.status === 'success') {
      const reloaded = await loadFamilyQueue()
      setFamilyFeedback(
        reloaded.status === 'error'
          ? 'Fila do familiar cancelada, mas a atualização da lista falhou: ' + reloaded.error.message
          : 'Familiar retirado da fila ativa com motivo registrado.',
      )
      setCancelTarget(null)
      setCancelReason('')
    } else {
      setFamilyFeedback(result.status === 'error' ? result.error.message : 'O cancelamento não foi confirmado.')
    }
    setFamilyBusy(false)
  }

  if (!isAdministrativeOperational && !isProfessionalQueue) {
    return (
      <section className="home-page" aria-labelledby="queue-blocked-title">
        <p className="eyebrow">Fila</p>
        <h2 id="queue-blocked-title">Fila indisponível</h2>
        <p>Esta visão não está habilitada para o contexto atual.</p>
      </section>
    )
  }

  if (isProfessionalQueue) {
    const rows = professionalQueue.status === 'success'
      ? waitingRows(professionalQueue.data)
      : []
    return (
      <section className="home-page" aria-labelledby="queue-title">
        <div className="queue-card">
          <div className="queue-heading">
            <div>
              <p className="eyebrow">Minha atuação</p>
              <h2 id="queue-title">Fila da própria especialidade</h2>
              <p>Somente pacientes das especialidades vinculadas ao profissional são retornados pelo banco.</p>
            </div>
            <button type="button" onClick={() => void load()} disabled={professionalQueue.status === 'loading'}>
              Atualizar
            </button>
          </div>
          {professionalQueue.status === 'loading' && <p>Carregando fila…</p>}
          {professionalQueue.status === 'error' && <p role="alert">{professionalQueue.error.message}</p>}
          {(professionalQueue.status === 'empty' || (professionalQueue.status === 'success' && rows.length === 0)) && <p>Nenhum paciente aguardando na sua especialidade.</p>}
          {professionalQueue.status === 'success' && rows.length > 0 && (
            <div className="queue-table-wrap">
              <table className="queue-table">
                <thead><tr><th>Paciente</th><th>Especialidade</th><th>Prioridade</th><th>Entrada</th></tr></thead>
                <tbody>{rows.map((row, index) => (
                  <tr key={rowText(row, 'waiting_list_id') + index}>
                    <td>{rowText(row, 'patient_name')}</td>
                    <td>{rowText(row, 'specialty_name')}</td>
                    <td>{rowText(row, 'priority')}</td>
                    <td>{formatDate(typeof row.entered_at === 'string' ? row.entered_at : null)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="home-page" aria-labelledby="queue-title">
      <div className="queue-card">
        <div className="queue-heading">
          <div>
            <p className="eyebrow">Fila de Espera</p>
            <h2>Fila de Pacientes</h2>
            <p>Fila visual única. A especialidade permanece identificada na própria linha.</p>
          </div>
          <button type="button" onClick={() => void load()} disabled={patientQueue.status === 'loading'}>
            Atualizar
          </button>
        </div>
        {highlightedQueueKind === 'patient' && highlightedWaitingListId && (
          <p className="queue-suggestion-note" role="status">
            Vaga liberada: o paciente sugerido pelo CAPO está destacado abaixo.
          </p>
        )}
        {canAddPatient && <>
          <button type="button" onClick={() => void openQueueForm()} disabled={queueBusy}>Adicionar paciente à fila</button>
          {showQueueForm && <div className="queue-add-form">
            <PatientSearch label="Buscar paciente por nome, CMS ou Nº CAPO" loadPatients={(query, limit, offset) => getRpcService().searchReferralPatients(query, limit, offset)} onSelect={setQueuePatient} />
            {queuePatient && <p>Paciente selecionado: <strong>{queuePatient.full_name}</strong></p>}
            {queueSpecialties.status === 'loading' && <p>Carregando especialidades…</p>}
            {queueSpecialties.status === 'error' && <p role="alert">{queueSpecialties.error.message}</p>}
            {queueSpecialties.status === 'success' && <label>Especialidade
              <select value={queueSpecialty} onChange={(event) => setQueueSpecialty(event.target.value)}><option value="">Selecionar especialidade</option>{queueSpecialties.data.map((item) => <option key={item.specialty_id} value={item.specialty_id}>{item.specialty_name}</option>)}</select>
            </label>}
            <label>Prioridade
              <select value={queuePriority} onChange={(event) => setQueuePriority(Number(event.target.value))}>{[1, 2, 3, 4, 5].map((priority) => <option key={priority} value={priority}>{priority}</option>)}</select>
            </label>
            <label>Observação opcional
              <textarea value={queueNotes} maxLength={500} onChange={(event) => setQueueNotes(event.target.value)} />
            </label>
            <button type="button" disabled={queueBusy || !queuePatient || !queueSpecialty} onClick={() => void addPatient()}>Confirmar inclusão</button>
          </div>}
          {queueFeedback && <p role="status">{queueFeedback}</p>}
        </>}
        {patientQueue.status === 'loading' && <p>Carregando fila de pacientes…</p>}
        {patientQueue.status === 'error' && <p role="alert">{patientQueue.error.message}</p>}
        {(patientQueue.status === 'empty' || (patientQueue.status === 'success' && waitingRows(patientQueue.data).length === 0)) && (
          <p>Nenhum paciente aguardando.</p>
        )}
        {patientQueue.status === 'success' && waitingRows(patientQueue.data).length > 0 && (
          <div className="queue-table-wrap">
            <table className="queue-table">
              <thead><tr><th>Paciente</th><th>Especialidade</th><th>Prioridade</th><th>Entrada</th><th>Situação</th><th>Ação</th></tr></thead>
              <tbody>
                {waitingRows(patientQueue.data).map((row, index) => (
                  <tr
                    key={rowText(row, 'waiting_list_id') + index}
                    className={
                      highlightedQueueKind === 'patient' &&
                      rowText(row, 'waiting_list_id') === highlightedWaitingListId
                        ? 'queue-row-highlight'
                        : undefined
                    }
                  >
                    <td>{rowText(row, 'patient_name')}</td>
                    <td>{rowText(row, 'specialty_name')}</td>
                    <td>{rowText(row, 'priority')}</td>
                    <td>{formatDate(typeof row.entered_at === 'string' ? row.entered_at : null)}</td>
                    <td>{row.status === 'waiting' ? 'Aguardando' : rowText(row, 'status')}</td>
                    <td>
                      {canScheduleFamily ? (
                        <div className="queue-row-actions">
                          <Link
                            to="/agenda"
                            state={{
                              patientId: rowText(row, 'patient_id'),
                              patientName: rowText(row, 'patient_name'),
                              specialtyId: rowText(row, 'specialty_id'),
                              waitingListId: rowText(row, 'waiting_list_id'),
                              origin: 'waiting_list',
                            }}
                          >
                            Agendar
                          </Link>
                          <button
                            type="button"
                            disabled={queueBusy}
                            onClick={() => prepareQueueCancellation(
                              rowText(row, 'waiting_list_id'),
                              'patient',
                              rowText(row, 'patient_name'),
                            )}
                          >
                            Cancelar da fila
                          </button>
                        </div>
                      ) : (
                        <span>Supervisão</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {cancelTarget?.kind === 'patient' && (
          <div className="queue-cancel-panel">
            <strong>Cancelar da fila — {cancelTarget.label}</strong>
            <p>O registro será retirado da fila ativa, mas permanecerá no histórico.</p>
            <label>
              Motivo do cancelamento *
              <textarea
                value={cancelReason}
                minLength={5}
                maxLength={500}
                onChange={(event) => setCancelReason(event.target.value)}
              />
            </label>
            <button type="button" disabled={queueBusy || cancelReason.trim().length < 5} onClick={() => void cancelQueueEntry()}>
              Confirmar cancelamento
            </button>
            <button type="button" disabled={queueBusy} onClick={() => { setCancelTarget(null); setCancelReason('') }}>
              Manter na fila
            </button>
          </div>
        )}
      </div>

      <div className="queue-card">
        <div className="queue-heading">
          <div>
            <p className="eyebrow">Fila de Espera</p>
            <h2>Fila de Familiares</h2>
            <p>Fluxo próprio de familiares vinculados a pacientes, com incompatibilidade entre psicólogo do paciente e psicólogo do familiar validada pelo CAPO.</p>
          </div>
          <button type="button" onClick={() => void loadFamilyQueue()} disabled={familyQueue.status === 'loading' || familyBusy}>
            Atualizar
          </button>
        </div>

        {highlightedQueueKind === 'family' && highlightedWaitingListId && (
          <p className="queue-suggestion-note" role="status">
            {familyVacancy?.status === 'available' && familyVacancy.slots?.length ? <>
              <strong>Vaga liberada — {familyVacancy.professional_name}</strong>{' — '}
              {familyVacancy.slots.map(slot => new Date(slot).toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})).join(' | ')}
              {' · Familiar sugerido destacado abaixo.'}
            </> : familyVacancy?.status === 'unavailable' ? 'A vaga indicada não está mais disponível. Consulte a agenda oficial.' : familyVacancy?.status === 'not_found' ? 'Familiar sugerido destacado abaixo. Aviso sem data e horário vinculados; consulte a agenda oficial.' : familyVacancy?.status === 'error' ? 'Não foi possível verificar a vaga. Consulte a agenda oficial.' : 'Consultando data e horário da vaga na agenda oficial…'}
          </p>
        )}
        {familyQueue.status === 'loading' && <p>Carregando fila de familiares…</p>}
        {familyQueue.status === 'error' && <p role="alert">{familyQueue.error.message}</p>}
        {familyQueue.status === 'empty' && <p>Nenhum familiar aguardando.</p>}
        {familyQueue.status === 'success' && waitingRows(familyQueue.data).length === 0 && <p>Nenhum familiar aguardando.</p>}
        {familyQueue.status === 'success' && waitingRows(familyQueue.data).length > 0 && (
          <div className="queue-table-wrap">
            <table className="queue-table">
              <thead><tr><th>Familiar</th><th>Paciente vinculado</th><th>Relação</th><th>Prioridade</th><th>Entrada</th><th>Ação</th></tr></thead>
              <tbody>
                {waitingRows(familyQueue.data).map((row, index) => (
                  <tr
                    key={rowText(row, 'waiting_list_id') + index}
                    className={
                      highlightedQueueKind === 'family' &&
                      rowText(row, 'waiting_list_id') === highlightedWaitingListId
                        ? 'queue-row-highlight'
                        : undefined
                    }
                  >
                    <td>
                      {canScheduleFamily ? (
                        <button type="button" className="queue-family-name-button" onClick={() => {
                          void chooseFamilyForScheduling(rowText(row, 'waiting_list_id'), rowText(row, 'family_name'))
                        }}>{rowText(row, 'family_name')}</button>
                      ) : rowText(row, 'family_name')}
                    </td>
                    <td>{rowText(row, 'source_patient_name')}</td>
                    <td>{rowText(row, 'relationship')}</td>
                    <td>{rowText(row, 'priority')}</td>
                    <td>{formatDate(typeof row.entered_at === 'string' ? row.entered_at : null)}</td>
                    <td>
                      {canScheduleFamily ? (
                        <button
                          type="button"
                          disabled={familyBusy}
                          onClick={() => prepareQueueCancellation(
                            rowText(row, 'waiting_list_id'),
                            'family',
                            rowText(row, 'family_name'),
                          )}
                        >
                          Cancelar da fila
                        </button>
                      ) : (
                        <span>Supervisão</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="queue-heading">
          <div>
            <h3>Cruzar vaga com próximo familiar elegível</h3>
            <p>Selecione primeiro o familiar; o CAPO cruzará seu vínculo com o paciente para mostrar somente psicólogos elegíveis.</p>
            {familyEligibilityLoading && <p role="status">Verificando psicólogos elegíveis…</p>}
            {selectedFamilyWaitingId && familyEligibleProfessionalIds && <p role="status">O psicólogo do paciente vinculado não aparece nas opções; a prioridade da fila continuará sendo validada no agendamento.</p>}
          </div>
        </div>

        <label>
          Psicólogo
          <select value={familyProfessionalId} disabled={!selectedFamilyWaitingId || !familyEligibleProfessionalIds || familyEligibilityLoading} onChange={(event) => {
            setFamilyProfessionalId(event.target.value)
            setFamilySlots([])
            setFamilySlotStart('')
            setFamilyCandidates([])
          }}>
            <option value="">Selecionar</option>
            {psychologists.filter((row) => familyEligibleProfessionalIds?.includes(rowText(row, 'professional_id'))).map((row, index) => (
              <option key={rowText(row, 'professional_id') + index} value={rowText(row, 'professional_id')}>
                {rowText(row, 'professional_name')}
              </option>
            ))}
          </select>
        </label>

        <label>
          Data da vaga
          <CapoDateInput  value={familySlotDate} onChange={(event) => {
            setFamilySlotDate(event.target.value)
            setFamilySlots([])
            setFamilySlotStart('')
            setFamilyCandidates([])
          }} />
        </label>
        <button type="button" disabled={familyBusy || !familyProfessionalId || !familySlotDate} onClick={() => void loadFamilySlots()}>
          Buscar vagas
        </button>

        {familyNewAppointmentNotice && (
          <button type="button" style={capoWhatsAppStyle} onClick={() => openFamilyAppointmentWhatsApp(familyNewAppointmentNotice)}>
            <CapoWhatsAppIcon /> Abrir aviso de agendamento no WhatsApp
          </button>
        )}
        {familySlots.length > 0 && (
          <label>
            Vaga
            <select value={familySlotStart} onChange={(event) => {
              setFamilySlotStart(event.target.value)
              setFamilyCandidates([])
            }}>
              <option value="">Selecionar</option>
              {familySlots.map((slot, index) => (
                <option key={rowText(slot, 'slot_start') + index} value={rowText(slot, 'slot_start')}>
                  {new Date(rowText(slot, 'slot_start')).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', hour12: false })}
                </option>
              ))}
            </select>
          </label>
        )}

        {familySlotStart && (
          <label>Observação do agendamento
            <textarea value={familyNotes} onChange={(event) => setFamilyNotes(event.target.value)} maxLength={500} />
          </label>
        )}
        {familySlotStart && canScheduleFamily && (
          <button type="button" className="queue-schedule-primary" disabled={familyBusy} onClick={() => void scheduleSelectedFamily()}>
            ✓ {selectedFamilyWaitingId ? 'Agendar consulta do familiar selecionado' : 'Agendar próximo familiar elegível'}
          </button>
        )}
        <button type="button" disabled={familyBusy || !familyProfessionalId || !familySlotStart} onClick={() => void loadFamilyCandidates()}>
          Consultar elegibilidade e prioridade
        </button>

        {familyCandidates.length > 0 && (
          <>
            <ul>
              {familyCandidates.map((candidate, index) => (
                <li key={rowText(candidate, 'waiting_list_id') + index}>
                  <strong>{rowText(candidate, 'family_name')}</strong>
                  <span>Paciente vinculado: {rowText(candidate, 'source_patient_name')}</span>
                  <span>Prioridade: {rowText(candidate, 'priority')}</span>
                  {canScheduleFamily && index === 0 && (!selectedFamilyWaitingId || selectedFamilyWaitingId === rowText(candidate, 'waiting_list_id')) && (
                    <button type="button" disabled={familyBusy} onClick={() => void scheduleFamily(rowText(candidate, 'waiting_list_id'))}>
                      Agendar próximo elegível
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        {cancelTarget?.kind === 'family' && (
          <div className="queue-cancel-panel">
            <strong>Cancelar da fila — {cancelTarget.label}</strong>
            <p>O vínculo e o histórico do familiar serão preservados; apenas a entrada ativa da fila será cancelada.</p>
            <label>
              Motivo do cancelamento *
              <textarea
                value={cancelReason}
                minLength={5}
                maxLength={500}
                onChange={(event) => setCancelReason(event.target.value)}
              />
            </label>
            <button type="button" disabled={familyBusy || cancelReason.trim().length < 5} onClick={() => void cancelQueueEntry()}>
              Confirmar cancelamento
            </button>
            <button type="button" disabled={familyBusy} onClick={() => { setCancelTarget(null); setCancelReason('') }}>
              Manter na fila
            </button>
          </div>
        )}
        {familyFeedback && <p role="status">{familyFeedback}</p>}
        {!canScheduleFamily && <p>Coordenação: consulta e cruzamento disponíveis; a efetivação do agendamento permanece no Administrativo Operacional.</p>}
      </div>

      <div className="queue-card">
        <div className="queue-heading">
          <div>
            <p className="eyebrow">Operacional</p>
            <h2 id="queue-title">Filas, pendências e fluxos</h2>
          </div>
          <button type="button" onClick={() => void load()} disabled={state.status === 'loading'}>
            Atualizar
          </button>
        </div>

        <div aria-live="polite">
          {state.status === 'loading' && <p>Carregando pendências…</p>}
          {state.status === 'empty' && <p>Nenhuma pendência operacional encontrada.</p>}
          {state.status === 'error' && (
            <div className="queue-error" role="alert">
              <p>Não foi possível carregar a fila: {state.error.message}</p>
              <button type="button" onClick={() => void load()}>Tentar novamente</button>
            </div>
          )}
          {state.status === 'success' && state.data.length === 0 && <p>Nenhuma pendência operacional encontrada.</p>}
          {state.status === 'success' && state.data.length > 0 && (
            <div className="queue-table-wrap">
              <table className="queue-table">
                <caption>{state.data[0].total_count} pendência(s) encontrada(s)</caption>
                <thead><tr><th scope="col">Pendência</th><th scope="col">Paciente</th><th scope="col">Situação</th><th scope="col">Prazo</th></tr></thead>
                <tbody>
                  {state.data.map((item) => (
                    <tr key={`${item.source_table}:${item.source_id}`}>
                      <td>{pendingRoutes[item.context_module] && canAccessAppRoute(accessContext, pendingRoutes[item.context_module])
                        ? <Link to={pendingRoutes[item.context_module]} state={{ contextId: item.context_id, patientId: item.patient_id }}>{item.title}</Link>
                        : item.title}</td>
                      <td>{item.patient_name ?? 'Não se aplica'}</td>
                      <td>{item.status}</td>
                      <td>{formatDate(item.due_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
