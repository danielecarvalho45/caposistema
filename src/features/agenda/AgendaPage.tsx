import { capoTodayIso } from '../../lib/date/capo-locale'
import { CapoDateInput } from '../../components/inputs/CapoDateInput'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  getRpcService,
  loadingState,
  type AgendaAppointment,
  type AgendaScheduleSlot,
  type AvailableAppointmentSlot,
  type AsyncState,
  type ReschedulableAppointment,
} from '../../lib/supabase/rpc'
import type { AccessContext } from '../../types/access'
import { OwnAgendaManager } from './OwnAgendaManager'
import { FamilyPsychologyReturnAction } from './FamilyPsychologyReturnAction'
import { FamilyAgendaBookingPanel } from './FamilyAgendaBookingPanel'
import { FamilyLinkRebookingAction } from './FamilyLinkRebookingAction'
import { GroupLinkRebookingAction } from './GroupLinkRebookingAction'
import { SadJulianaAgendaPanel } from './SadJulianaAgendaPanel'
import { SocialHomeVisits } from './SocialHomeVisits'
import { resolveProfessionalScreenKind } from '../professional/professional-screen'
import { PatientWhatsAppButton, CapoWhatsAppIcon, capoWhatsAppStyle } from '../../components/contact/PatientWhatsAppButton'
import { openCapoWhatsAppTab, reserveCapoWhatsAppTab } from '../../components/contact/whatsapp-tab'
import { movementWhatsAppMessage, type CommunicationContact } from './appointment-communication'
import { prepareAppointmentReminder, prepareFamilyPsychologyReminder } from './appointment-confirmation-link'
import { isVisibleOnAgenda } from './agenda-visibility'
import { getSupabaseClient } from '../../lib/supabase/client'
import { getNotificationsService } from '../notifications/notifications-integration'
import { AgendaBlockIndicator } from '../../components/icons/AgendaBlockIndicator'
import { ProfessionalDailyCancellations } from './ProfessionalDailyCancellations'
import { CapoIcon } from '../../components/icons/CapoIcon'
import { ManualConfirmationCorrection } from './ManualConfirmationCorrection'
import './agenda-page.css'

function ProfessionalMonthlyCalendar() {
  const [today, setToday] = useState(() => capoTodayIso())
  const [month, setMonth] = useState(() => capoTodayIso().slice(0, 7))
  useEffect(() => {
    const refresh = () => setToday(capoTodayIso())
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  const [year, number] = month.split('-').map(Number)
  const first = new Date(Date.UTC(year, number - 1, 1))
  const offset = first.getUTCDay()
  const total = new Date(Date.UTC(year, number, 0)).getUTCDate()
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first)
  function move(delta: number) {
    const next = new Date(Date.UTC(year, number - 1 + delta, 1))
    setMonth(next.toISOString().slice(0, 7))
  }
  return (
    <article aria-label="Calendário mensal" style={{ minWidth: 0, padding: 8, border: '1px solid #d9e7f3', borderRadius: 9, background: '#fff', color: '#17365f' }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginBottom: 6 }}><h3 style={{ display: 'flex', alignItems: 'center', gap: 4, margin: 0, fontSize: 12, fontWeight: 700 }}><CapoIcon name="calendar" size={13} /> Calendário Mensal</h3><button type="button" style={{ border: '1px solid #d4e4f3', borderRadius: 5, background: '#f5faff', color: '#006bd9', padding: '3px 5px', fontSize: 10, cursor: 'pointer' }} onClick={() => { const now = capoTodayIso(); setToday(now); setMonth(now.slice(0, 7)) }}>Hoje</button></header>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginBottom: 5 }}>
        <button type="button" aria-label="Mês anterior" onClick={() => move(-1)} style={{ border: '1px solid #d4e4f3', borderRadius: 6, background: '#f5faff', color: '#006bd9', padding: '2px 6px', cursor: 'pointer' }}>‹</button>
        <strong aria-live="polite" style={{ textTransform: 'capitalize', fontSize: 11 }}>{label}</strong>
        <button type="button" aria-label="Próximo mês" onClick={() => move(1)} style={{ border: '1px solid #d4e4f3', borderRadius: 6, background: '#f5faff', color: '#006bd9', padding: '2px 6px', cursor: 'pointer' }}>›</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 0, textAlign: 'center', fontSize: 10, border: '1px solid #d9e7f3', borderRadius: 6, overflow: 'hidden', background: '#fff' }}>
        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => <strong key={day} style={{ color: '#17365f', fontSize: 9, background: '#e8f4ff', padding: '4px 0', borderBottom: '1px solid #d9e7f3', borderRight: day === 'Sáb' ? 0 : '1px solid #d9e7f3' }}>{day}</strong>)}
        {Array.from({ length: Math.ceil((offset + total) / 7) * 7 }, (_, index) => {
          const day = index - offset + 1
          if (day < 1 || day > total) return <span key={index} aria-hidden="true" style={{ minHeight: 23, boxSizing: 'border-box', background: '#f1f4f7', borderRight: index % 7 === 6 ? 0 : '1px solid #d9e7f3', borderBottom: index >= Math.ceil((offset + total) / 7) * 7 - 7 ? 0 : '1px solid #d9e7f3' }} />
          const date = month + '-' + String(day).padStart(2, '0')
          const current = date === today
          return <time key={index} dateTime={date} aria-current={current ? 'date' : undefined} style={{ display: 'grid', placeItems: 'center', minHeight: 23, boxSizing: 'border-box', padding: '3px 0', borderRight: index % 7 === 6 ? 0 : '1px solid #d9e7f3', borderBottom: index >= Math.ceil((offset + total) / 7) * 7 - 7 ? 0 : '1px solid #d9e7f3', background: current ? '#006bd9' : index % 7 === 0 || index % 7 === 6 ? '#f4f8fc' : '#fff', color: current ? '#fff' : index % 7 === 0 || index % 7 === 6 ? '#ad6671' : '#17365f', fontWeight: current ? 700 : 400 }}>{day}</time>
        })}
      </div>
    </article>
  )
}

type PendingAgendaRemanejamento = Readonly<{
  request_id: string
  appointment_id: string
  professional_id: string
  professional_name: string
  patient_id: string | null
  patient_name: string
  kind: 'individual' | 'grupo' | 'familiar'
  slot_date: string
  original_start: string
  original_end: string
}>

type MonthlyAgendaTarget = { date: string; professionalId?: string; appointmentId?: string; groupId?: string; visitId?: string }
type OpenMonthlyAgenda = (target: MonthlyAgendaTarget) => void

function MonthlyAgendaLine({ time, name, onOpen, description }: Readonly<{ time: string; name: string; onOpen?: () => void; description?: string }>) {
  return <div className="agenda-month-compact-line"><time>{time}</time>{onOpen ? <button type="button" className="agenda-month-name-link" title={description} onClick={onOpen}>{name}</button> : <span title={description}>{name}</span>}</div>
}

type AgendaView = 'day' | 'week' | 'month'

type HomeVisitPatient = Readonly<{
  patient_id: string
  patient_name: string
  patient_number: string | null
  address: string | null
  phone: string | null
  status: string
}>
type HomeVisitBlock = Readonly<{
  block_id: string
  date: string
  start_time: string
  end_time: string
  patients: readonly HomeVisitPatient[]
}>

// Período coletivo na agenda oficial; inclusão de pacientes no próprio bloqueio.
function HomeVisitCalendarCard({ visit, actions }: Readonly<{ visit: HomeVisitBlock; actions?: ReactNode }>) {
  return (
    <div className="agenda-home-visit-card" aria-label={`Visita Domiciliar — ${visit.date}`}>
      <strong>{visit.start_time.slice(0, 5)}–{visit.end_time.slice(0, 5)} · Visita Domiciliar</strong>
      <small>{visit.patients.length} paciente(s) programado(s)</small>
      {visit.patients.map((patient) => (
        <div className="agenda-home-visit-person" key={patient.patient_id}>
          <span>{patient.patient_name}</span>
          {patient.patient_number && <small>Nº CAPO {patient.patient_number}</small>}
          <small>Situação: {patient.status.replace(/_/g, ' ')}</small>
          {patient.address && <small>Endereço: {patient.address}</small>}
          {patient.phone && <small>Telefone: {patient.phone}</small>}
        </div>
      ))}
      {actions}
    </div>
  )
}


type PsychologyGroupSession = {
  professional_id: string
  professional_name: string
  group_id: string
  name: string
  capacity: number
  date: string
  start: string
  end: string
  blocked?: boolean
  participants: readonly {
    appointment_id: string
    patient_id: string
    patient_name: string
    attendance_status: string
  }[]
}

type AgendaLoader = (
  startDate: string,
  endDate: string,
  professionalId: string | null,
) => Promise<AsyncState<readonly AgendaAppointment[]>>

const defaultAgendaLoader: AgendaLoader = (
  startDate,
  endDate,
  professionalId,
) => getRpcService().getAgenda(startDate, endDate, professionalId)

function dateInputValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function localDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function agendaBounds(anchor: string, view: AgendaView) {
  const start = localDate(anchor)
  const end = new Date(start)

  if (view === 'week') {
    const weekday = start.getDay() || 7
    start.setDate(start.getDate() - weekday + 1)
    end.setTime(start.getTime())
    end.setDate(end.getDate() + 6)
  } else if (view === 'month') {
    start.setDate(1)
    end.setMonth(end.getMonth() + 1, 0)
  }

  return { startDate: dateInputValue(start), endDate: dateInputValue(end) }
}

function moveAnchor(anchor: string, view: AgendaView, direction: -1 | 1) {
  const date = localDate(anchor)
  if (view === 'day') date.setDate(date.getDate() + direction)
  if (view === 'week') date.setDate(date.getDate() + 7 * direction)
  if (view === 'month') date.setMonth(date.getMonth() + direction)
  return dateInputValue(date)
}

function formatPeriod(startDate: string, endDate: string, view: AgendaView) {
  const formatter = new Intl.DateTimeFormat(
    'pt-BR',
    view === 'month'
      ? { month: 'long', year: 'numeric' }
      : { day: '2-digit', month: '2-digit', year: 'numeric' },
  )
  if (view === 'month' || startDate === endDate) {
    return formatter.format(localDate(startDate))
  }
  return `${formatter.format(localDate(startDate))} a ${formatter.format(localDate(endDate))}`
}

function previsitIndicator(result?: string) {
  switch (result) {
    case 'confirmou_paciente': return '✅ Confirmada pelo paciente (link)'
    case 'aguardando_paciente': return '◌ Aguardando confirmação pelo link'
    case 'avisado': return '💬 Avisado previamente'
    case 'confirmou': return '✓ Avisado · Confirmado manualmente pelo Administrativo'
    case 'correcao_pendente': return 'Confirmação manual corrigida · Aguardando resposta'
    case 'sem_resposta': return '◌ Aviso sem resposta'
    case 'solicitou_cancelamento': return '✕ Solicitou cancelamento'
    case 'solicitou_remarcacao': return '↻ Solicitou remarcação'
    default: return ''
  }
}

function attendanceMarker(status?: string) {
  if (status === 'confirmado') return <span className="agenda-attendance-state is-confirmed">✓ Confirmado</span>
  if (status === 'faltou') return <span className="agenda-attendance-state is-absent">✕ Falta</span>
  return null
}

function formatCAPOMessageDateTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short',
  }).format(date)
}

function appointmentNoticeMessage(contact: {
  patientName: string
  professionalName: string
  specialtyName: string
  slotStart: string
  careLocation: string
  senderName: string
  senderTitle: string
}) {
  if (!contact.professionalName.trim() || !contact.specialtyName.trim()) {
    throw new Error('Nome do profissional ou especialidade ausente neste agendamento. Confira o cadastro antes de avisar.')
  }
  const start = new Date(contact.slotStart)
  const valid = !Number.isNaN(start.getTime())
  const date = valid
    ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(start)
    : contact.slotStart
  const time = valid
    ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(start)
    : 'Consultar agendamento'

  const hour = Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23',
  }).format(new Date()))
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'

  return [
    `${greeting}, ${contact.patientName}!`,
    '',
    'Seu atendimento no CAPO — Centro de Apoio ao Paciente Oncológico foi agendado.',
    '',
    `📅 Data: ${date}`,
    `🕒 Horário: ${time}`,
    `👩‍⚕️ Profissional: ${contact.professionalName}`,
    `🩺 Especialidade: ${contact.specialtyName}`,
    `📍 Local: ${contact.careLocation}`,
    '',
    'Pedimos que compareça no horário agendado.',
    '',
    '⚠️ Importante:',
    'Qualquer dúvida ou necessidade de reagendamento, estamos à disposição por aqui.',
    '',
    'Obrigado(a)!',
    '',
    contact.senderName.toLocaleUpperCase('pt-BR'),
    contact.senderTitle.toLocaleUpperCase('pt-BR'),
  ].join('\n')
}

function formatDateTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(date)
}

function appointmentDay(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 10)
  return dateInputValue(date)
}

function formatTimeRange(appointment: AgendaAppointment) {
  const formatter = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })
  const start = new Date(appointment.appointment_date)
  if (Number.isNaN(start.getTime())) return appointment.appointment_date

  const startLabel = formatter.format(start)
  if (!appointment.appointment_end) return startLabel

  const end = new Date(appointment.appointment_end)
  return Number.isNaN(end.getTime())
    ? startLabel
    : `${startLabel}–${formatter.format(end)}`
}

function datesBetween(startDate: string, endDate: string) {
  const dates: string[] = []
  const cursor = localDate(startDate)
  const end = localDate(endDate)
  while (cursor <= end) {
    dates.push(dateInputValue(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return dates
}

function appointmentsForDay(
  appointments: readonly AgendaAppointment[],
  day: string,
) {
  return appointments.filter(
    (appointment) => appointmentDay(appointment.appointment_date) === day &&
      isVisibleOnAgenda(appointment.attendance_status),
  )
}

type PatientSpecialtiesState = AsyncState<readonly { specialty_id: string; specialty_name: string }[]>
const defaultPatientSpecialtiesLoader = (patientId: string) => getRpcService().getPatientCareSpecialties(patientId)
function specialtyText(state: PatientSpecialtiesState) {
  if (state.status === 'success') return `Especialidades: ${state.data.map((item) => item.specialty_name).join(', ') || 'nenhuma retornada'}`
  if (state.status === 'loading') return 'Consultando especialidades…'
  if (state.status === 'error') return 'Especialidades indisponíveis'
  return 'Nenhuma especialidade retornada'
}

function AppointmentTable({
  appointments,
  includeDate = true,
  showSpecialty = true,
  onAttendance,
  onReturn,
  onCancel,
  busyAppointmentId,
  patientSpecialties,
  previsitContacts,
  embeddedHome,
}: Readonly<{
  appointments: readonly AgendaAppointment[]
  includeDate?: boolean
  showSpecialty?: boolean
  onAttendance?: (appointmentId: string, action: string) => void
  onReturn?: (appointment: AgendaAppointment) => void
  onCancel?: (appointmentId: string) => void
  busyAppointmentId?: string | null
  patientSpecialties?: Readonly<Record<string, PatientSpecialtiesState>>
  previsitContacts?: Readonly<Record<string, { result: string }>>
  embeddedHome?: boolean
}>) {
  return (
    <div className="assistential-table-wrap">
      <table className="assistential-table">
        <caption>{appointments.length} agendamento(s)</caption>
        <thead>
          <tr>
            <th scope="col">{includeDate ? 'Data e hora' : 'Horário'}</th>
            <th scope="col">Paciente</th>
            {(onAttendance || onCancel) && <th scope="col">Ações</th>}
            <th scope="col">Profissional</th>
            {showSpecialty && <th scope="col">Especialidade</th>}
            <th scope="col">Tipo</th>
            <th scope="col">Situação</th>
          </tr>
        </thead>
        <tbody>
          {appointments.map((appointment) => (
            <tr key={appointment.appointment_id} data-month-appointment={appointment.appointment_id}>
              <td data-label={includeDate ? 'Data e hora' : 'Horário'}>
                {includeDate
                  ? formatDateTime(appointment.appointment_date)
                  : formatTimeRange(appointment)}
              </td>
              <td data-label="Paciente">{appointment.patient_name}{attendanceMarker(appointment.attendance_status)}{previsitContacts?.[appointment.appointment_id] && <small title="Aviso administrativo prévio; não representa presença">{previsitIndicator(previsitContacts[appointment.appointment_id].result)}</small>}{patientSpecialties?.[appointment.patient_id] && <small className="agenda-patient-specialties">{specialtyText(patientSpecialties[appointment.patient_id])}</small>}</td>
              {(onAttendance || onCancel) && (
                <td data-label="Ações" className="agenda-attendance-actions">
                  {onAttendance && appointment.attendance_status === 'agendado' && (
                    <>
                      <button type="button" className="agenda-attendance-confirm" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onAttendance(appointment.appointment_id, 'confirmado')}><span aria-hidden="true">✓</span> Iniciar atendimento</button>
                      <button type="button" className="agenda-attendance-absence" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onAttendance(appointment.appointment_id, 'faltou')}><span aria-hidden="true">✕</span> Falta</button>
                    </>
                  )}
                  {onReturn && appointment.attendance_status === 'confirmado' && (
                    <button type="button" className="agenda-slot-schedule-button agenda-slot-return-button" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onReturn(appointment)}>Agendar retorno</button>
                  )}
                  {onCancel && ['agendado', 'confirmado'].includes(appointment.attendance_status) && (
                    <button type="button" className="agenda-cancel-button" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onCancel(appointment.appointment_id)}>Cancelar agendamento</button>
                  )}
                </td>
              )}
              <td data-label="Profissional">{appointment.professional_name}</td>
              {showSpecialty && (
                <td data-label="Especialidade">{appointment.specialty_name ?? 'Não informada'}</td>
              )}
              <td data-label="Tipo">{appointment.appointment_type}</td>
              <td data-label="Situação">{appointment.attendance_status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}


function slotClock(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(date)
}

export function HomeScheduleGrid({
  slots,
  startDate,
  endDate,
  view,
  appointments,
  onAttendance,
  onReturn,
  onCancel,
  onSchedule,
  busyAppointmentId,
  patientSpecialties,
  previsitContacts,
  attendanceOverrides,
  groupSessions,
  familyAppointments,
  pendingRemanejamentos = [],
  onRemanejarPending,
  homeVisits = [],
  renderVisitActions,
  renderAdministrativeActions,
  renderFamilyReturnAction,
  renderIndividualPeriod,
  onOpenMonthly,
  showProfessional = false,
}: Readonly<{
  slots: readonly AgendaScheduleSlot[]
  startDate: string
  endDate: string
  view: AgendaView
  appointments: readonly AgendaAppointment[]
  onAttendance?: (appointmentId: string, action: string) => void
  onReturn?: (appointment: AgendaAppointment) => void
  onCancel?: (appointmentId: string) => void
  onSchedule?: (slot: AgendaScheduleSlot) => void
  busyAppointmentId?: string | null
  patientSpecialties?: Readonly<Record<string, PatientSpecialtiesState>>
  previsitContacts?: Readonly<Record<string, { result: string }>>
  attendanceOverrides?: Readonly<Record<string, string>>
  groupSessions?: readonly PsychologyGroupSession[]
  familyAppointments?: readonly Record<string, unknown>[]
  pendingRemanejamentos?: readonly PendingAgendaRemanejamento[]
  onRemanejarPending?: (item: PendingAgendaRemanejamento) => void
  homeVisits?: readonly HomeVisitBlock[]
  renderVisitActions?: (visit: HomeVisitBlock) => ReactNode
  showProfessional?: boolean
  renderAdministrativeActions?: (appointmentId: string) => ReactNode
  renderFamilyReturnAction?: (appointmentId: string) => ReactNode
  renderIndividualPeriod?: (appointmentId: string) => ReactNode
  onOpenMonthly?: OpenMonthlyAgenda
}>) {
  const appointmentById = new Map(
    appointments.map((appointment) => [appointment.appointment_id, appointment] as const),
  )
  const periodDays = datesBetween(startDate, endDate)
  // No mês, compactar apenas as datas efetivas da grade autorizada.
  // Horários livres, bloqueados e ocupados, visitas e sessões coletivas contam.
  const monthlyDates = new Set([
    ...slots.map((slot) => slot.slot_date),
    ...homeVisits.map((visit) => visit.date),
    ...(groupSessions ?? []).map((session) => session.date),
    ...pendingRemanejamentos.map((item) => item.slot_date),
  ])
  const days = view === 'month'
    ? periodDays.filter((day) => monthlyDates.has(day))
    : periodDays
  const monthlyColumns = Math.max(1, new Set(days.map((day) => localDate(day).getDay())).size)
  // Um bloco de visita deve ocupar uma única faixa coletiva, não repetir linhas de bloqueio.
  const ordinarySlots = slots.filter(slot => !homeVisits.some(visit =>
    slot.slot_status === 'bloqueado'
    && slot.block_type === 'visita_domiciliar'
    && slot.slot_date === visit.date
    && slotClock(slot.slot_start) >= visit.start_time.slice(0, 5)
    && slotClock(slot.slot_start) < visit.end_time.slice(0, 5)
  ))
  const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
    weekday: view === 'month' ? 'short' : 'long',
    day: '2-digit',
    month: '2-digit',
  })

  if (view === 'month' && days.length === 0) {
    return <p className="agenda-schedule-no-hours">Nenhum dia de atendimento configurado neste período.</p>
  }

  if (slots.length === 0 && homeVisits.length === 0 && pendingRemanejamentos.length === 0 && view === 'day') {
    return <p className="agenda-schedule-no-hours">Nenhum horário configurado neste período.</p>
  }

  if (view === 'day') {
    const daySlots = ordinarySlots.filter((slot) => slot.slot_date === days[0])
    return (
      <div className="assistential-table-wrap agenda-day-table-wrap">
        <table className="assistential-table agenda-day-table">
          <thead>
            <tr>
              <th scope="col">Horário</th>
              {showProfessional && <th scope="col">Profissional</th>}
              <th scope="col">Paciente</th>
              <th scope="col">Especialidades</th>
              <th scope="col">Tipo</th>
              <th scope="col">Situação</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {daySlots.map((slot) => {
              const group = groupSessions?.find((item) => item.professional_id === slot.professional_id && item.date === slot.slot_date
                && Date.parse(item.start) === Date.parse(slot.slot_start)
                && Date.parse(item.end) === Date.parse(slot.slot_end))
              const appointment = slot.appointment_id
                ? appointmentById.get(slot.appointment_id)
                : undefined
              const visiblePatientId = appointment?.patient_id ?? slot.patient_id
              const visiblePatientName = appointment?.patient_name ?? slot.patient_name
              const patientIsVisible = Boolean(visiblePatientName && (visiblePatientId || familyAppointments?.some((item) => String(item.appointment_id) === slot.appointment_id)))
              const patientName =
                visiblePatientName ??
                (appointment?.patient_number
                  ? `Paciente Nº CAPO ${appointment.patient_number}`
                  : slot.slot_status === 'agendado'
                    ? 'Horário ocupado'
                    : '—')
              const attendanceStatus = (slot.appointment_id ? attendanceOverrides?.[slot.appointment_id] : undefined) ?? appointment?.attendance_status ?? String(familyAppointments?.find((item) => String(item.appointment_id) === slot.appointment_id)?.attendance_status ?? 'agendado')
              const statusLabel = group ? (group.blocked ? 'Grupo bloqueado' : `${group.participants.length}/${group.capacity} vagas`) :
                slot.slot_status === 'livre'
                  ? 'Livre'
                  : slot.slot_status === 'bloqueado'
                    ? 'Bloqueado'
                    : attendanceStatus === 'confirmado'
                      ? 'Confirmado'
                      : attendanceStatus === 'faltou'
                        ? 'Falta'
                        : 'Agendado'
              const familyCard = familyAppointments?.find((item) => String(item.appointment_id) === slot.appointment_id)
              const typeLabel = group ? 'Terapia em grupo' :
                slot.slot_status === 'bloqueado' && slot.block_type
                  ? <AgendaBlockIndicator type={slot.block_type} />
                  : familyCard?.appointment_kind === 'retorno'
                    ? 'Retorno — Familiar/Cuidador — Psicologia'
                    : slot.appointment_type ?? '—'
              return (
                <tr key={`${slot.professional_id}:${slot.slot_start}`} className={`is-${slot.slot_status}`} data-month-appointment={slot.appointment_id ?? undefined}>
                  <td data-label="Horário"><strong>{slotClock(slot.slot_start)}–{slotClock(slot.slot_end)}</strong></td>
                  {showProfessional && <td data-label="Profissional"><strong>{slot.professional_name}</strong></td>}
                  <td data-label="Paciente">
                    <div className="agenda-home-patient-line">
                      <strong>{group ? group.name : patientName}</strong>
                      {group?.participants.map((person) => <small key={person.appointment_id}>{person.patient_name} · {person.attendance_status}</small>)}
                      {familyCard && <small>Familiar/Cuidador · CAPO {String(familyCard.family_capo_number ?? 'Pendente')} · CMS {String(familyCard.family_cms ?? 'Não informado')}</small>}
                      {familyCard?.source_patient_deceased === true && <small>Paciente vinculado em óbito · {String(familyCard.source_patient_death_date ?? '').split('-').reverse().join('/')}</small>}
                      {familyCard?.confirmation_decision === 'comparecera' && <small>✓ Confirmado antecipadamente pelo link</small>}
                      {familyCard?.last_notice_result === 'confirmou' && familyCard.confirmation_decision !== 'comparecera' && <small>✓ Avisado · Confirmado manualmente pelo Administrativo</small>}
                      {attendanceMarker(attendanceStatus)}
                      {slot.appointment_id && previsitContacts?.[slot.appointment_id] && <small title="Aviso administrativo prévio; não representa presença">{previsitIndicator(previsitContacts[slot.appointment_id].result)}</small>}
                      {slot.slot_status === 'agendado' &&
                        patientIsVisible &&
                        slot.appointment_id &&
                        onAttendance &&
                        attendanceStatus === 'agendado' && (
                          <span className="agenda-home-patient-actions">
                            {!group && slot.appointment_id && renderIndividualPeriod?.(slot.appointment_id)}
                            <button
                              type="button"
                              className="agenda-attendance-confirm"
                              disabled={busyAppointmentId === slot.appointment_id}
                              onClick={() => onAttendance(slot.appointment_id!, 'confirmado')}
                              aria-label={`Iniciar atendimento de ${patientName}`}
                            >
                              Iniciar atendimento
                            </button>
                            <button
                              type="button"
                              className="agenda-attendance-absence"
                              disabled={busyAppointmentId === slot.appointment_id}
                              onClick={() => onAttendance(slot.appointment_id!, 'faltou')}
                              aria-label={`Marcar falta de ${patientName}`}
                            >
                              Falta
                            </button>
                          </span>
                        )}
                    </div>
                  </td>
                  <td data-label="Especialidades">
                    {patientIsVisible && visiblePatientId && patientSpecialties?.[visiblePatientId]
                      ? <small className="agenda-patient-specialties">{specialtyText(patientSpecialties[visiblePatientId])}</small>
                      : '—'}
                  </td>
                  <td data-label="Tipo">{typeLabel}</td>
                  <td data-label="Situação">{statusLabel}</td>
                  <td data-label="Ações" className="agenda-attendance-actions">
                    {group && <a href={`#grupo-${group.group_id}-${group.date}`}>Ver participantes e ações administrativas</a>}
                    {!group && slot.slot_status === 'agendado' && slot.appointment_id && renderAdministrativeActions?.(slot.appointment_id)}
                    {!group && slot.appointment_id && renderFamilyReturnAction?.(slot.appointment_id)}
                    {slot.slot_status === 'livre' && onSchedule && (
                      <button type="button" className="agenda-slot-schedule-button" onClick={() => onSchedule(slot)}>
                        Agendar
                      </button>
                    )}
                    {appointment && onReturn && appointment.attendance_status === 'confirmado' && (
                      <button type="button" className="agenda-slot-schedule-button agenda-slot-return-button" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onReturn(appointment)}>
                        Agendar retorno
                      </button>
                    )}
                    {slot.slot_status === 'agendado' &&
                      patientIsVisible &&
                      slot.appointment_id &&
                      onCancel &&
                      (!appointment || ['agendado', 'confirmado'].includes(appointment.attendance_status)) && (
                        <button
                          type="button"
                          className="agenda-cancel-button"
                          disabled={busyAppointmentId === slot.appointment_id}
                          onClick={() => onCancel(slot.appointment_id!)}
                        >
                          Cancelar
                        </button>
                      )}
                  </td>
                </tr>
              )
            })}
            {pendingRemanejamentos.filter((item) => item.slot_date === days[0]).map((item) => (
              <tr key={`pending:${item.request_id}:${item.appointment_id}`}
                className="agenda-remanejamento-pendente">
                <td data-label="Horário">{slotClock(item.original_start)}–{slotClock(item.original_end)}</td>
                {showProfessional && <td data-label="Profissional">{item.professional_name}</td>}
                <td data-label="Paciente"><strong>{item.patient_name}</strong></td>
                <td data-label="Especialidades">—</td>
                <td data-label="Tipo">{item.kind === 'familiar' ? 'Familiar/cuidador' : item.kind === 'grupo' ? 'Grupo de Psicologia' : 'Consulta individual'}</td>
                <td data-label="Situação"><strong>Aguardando remanejamento</strong></td>
                <td data-label="Ações">{onRemanejarPending && (
                  <button type="button" onClick={() => onRemanejarPending(item)}>Remanejar</button>
                )}</td>
              </tr>
            ))}
            {homeVisits.filter((visit) => visit.date === days[0]).map((visit) => (
              <tr key={`home-visit:${visit.block_id}`} className="agenda-home-visit-row" data-month-visit={visit.block_id}>
                <td data-label="Horário">{visit.start_time.slice(0, 5)}–{visit.end_time.slice(0, 5)}</td>
                <td data-label="Paciente"><HomeVisitCalendarCard visit={visit} actions={renderVisitActions?.(visit)} /></td>
                <td data-label="Especialidades">Assistência Social</td>
                <td data-label="Tipo">Visita Domiciliar</td>
                <td data-label="Situação">{visit.patients.length} paciente(s)</td>
                <td data-label="Ações">Programação domiciliar</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  if (view === 'month') {
    return (
      <div className="agenda-schedule-grid agenda-schedule-grid--month agenda-month-compact" style={{ gridTemplateColumns: `repeat(${monthlyColumns}, minmax(0, 1fr))` }} aria-label="Grade efetiva da agenda">
        {days.map((day) => {
          const seen = new Set<string>()
          const dayGroups = (groupSessions ?? []).filter((group) => group.date === day)
          const entries: { time: string; key: string; node: ReactNode }[] = []
          for (const group of dayGroups) {
            const time = slotClock(group.start)
            const target = { date: day, professionalId: group.professional_id, groupId: group.group_id }
            entries.push({ time, key: 'group:' + group.group_id, node: <div className="agenda-month-compact-group">
              <MonthlyAgendaLine time={time} name={group.name + (group.blocked ? ' · Bloqueado' : '')} onOpen={onOpenMonthly ? () => onOpenMonthly(target) : undefined} />
              {group.participants.map((person) => {
                seen.add(person.appointment_id)
                return <MonthlyAgendaLine key={person.appointment_id} time={time} name={person.patient_name} onOpen={onOpenMonthly ? () => onOpenMonthly({ ...target, appointmentId: person.appointment_id }) : undefined} />
              })}
            </div> })
          }
          for (const visit of homeVisits.filter((item) => item.date === day)) {
            const time = visit.start_time.slice(0, 5)
            entries.push({ time, key: 'visit:' + visit.block_id, node: <MonthlyAgendaLine time={time} name={'Visita domiciliar · ' + visit.patients.length} onOpen={onOpenMonthly ? () => onOpenMonthly({ date: day, visitId: visit.block_id }) : undefined} /> })
          }
          for (const item of pendingRemanejamentos.filter((entry) => entry.slot_date === day)) {
            entries.push({
              time: slotClock(item.original_start),
              key: 'pending:' + item.request_id + ':' + item.appointment_id,
              node: <div className="agenda-remanejamento-pendente">
                <strong>{item.patient_name}</strong>
                <small> Aguardando remanejamento</small>
                {onRemanejarPending && <button type="button" onClick={() => onRemanejarPending(item)}>Remanejar</button>}
              </div>,
            })
          }
          for (const slot of ordinarySlots.filter((item) => item.slot_date === day && item.slot_status !== 'livre')) {
            if (dayGroups.some((group) => group.professional_id === slot.professional_id && Date.parse(group.start) === Date.parse(slot.slot_start) && Date.parse(group.end) === Date.parse(slot.slot_end))) continue
            const id = slot.appointment_id
            const time = slotClock(slot.slot_start)
            const target = { date: day, professionalId: slot.professional_id, appointmentId: id ?? undefined }
            if (slot.slot_status === 'bloqueado') {
              entries.push({ time, key: 'block:' + slot.professional_id + ':' + slot.slot_start, node: <MonthlyAgendaLine time={time} name="Bloqueado" description={slot.professional_name} onOpen={onOpenMonthly ? () => onOpenMonthly(target) : undefined} /> })
              continue
            }
            if (!id || seen.has(id)) continue
            seen.add(id)
            const appointment = appointmentById.get(id)
            const family = familyAppointments?.find((item) => String(item.appointment_id) === id)
            const name = appointment?.patient_name ?? (slot.patient_id || family ? slot.patient_name : null)
            entries.push({ time, key: id, node: <MonthlyAgendaLine time={appointment ? slotClock(appointment.appointment_date) : time} name={name ?? 'Horário ocupado'} description={slot.professional_name} onOpen={name && onOpenMonthly ? () => onOpenMonthly(target) : undefined} /> })
          }
          return <article className="agenda-schedule-day" key={day}>
            <h3>{dateFormatter.format(localDate(day))}</h3>
            <div className="agenda-schedule-slots">{entries.sort((a, b) => a.time.localeCompare(b.time)).map((entry) => <div key={entry.key}>{entry.node}</div>)}</div>
          </article>
        })}
      </div>
    )
  }

  return (
    <div
      className={[
        'agenda-schedule-grid',
        view === 'week' ? 'agenda-schedule-grid--week' : '',
      ].filter(Boolean).join(' ')}
      aria-label="Grade efetiva da agenda"
    >
      {days.map((day) => {
        const daySlots = ordinarySlots.filter((slot) => slot.slot_date === day)
        return (
          <article className="agenda-schedule-day" key={day}>
            <h3>{dateFormatter.format(localDate(day))}</h3>
            <div className="agenda-schedule-slots">
                {daySlots.length === 0 && !homeVisits.some((visit) => visit.date === day) && !pendingRemanejamentos.some((item) => item.slot_date === day) && <small className="agenda-schedule-no-hours">Sem horários</small>}
                {pendingRemanejamentos.filter((item) => item.slot_date === day).map((item) => (
                  <div className="agenda-remanejamento-pendente"
                    key={`pending:${item.request_id}:${item.appointment_id}`}>
                    <strong>{slotClock(item.original_start)} · {item.patient_name}</strong>
                    <small> Aguardando remanejamento</small>
                    {onRemanejarPending && <button type="button" onClick={() => onRemanejarPending(item)}>Remanejar</button>}
                  </div>
                ))}
                {homeVisits.filter((visit) => visit.date === day).map((visit) => (
                  <HomeVisitCalendarCard key={visit.block_id} visit={visit} actions={renderVisitActions?.(visit)} />
                ))}
                {daySlots.map((slot) => {
                  const group = groupSessions?.find((item) => item.professional_id === slot.professional_id && item.date === slot.slot_date
                    && Date.parse(item.start) === Date.parse(slot.slot_start)
                    && Date.parse(item.end) === Date.parse(slot.slot_end))
                  const appointment = slot.appointment_id
                    ? appointmentById.get(slot.appointment_id)
                    : undefined
                  const visiblePatientId = appointment?.patient_id ?? slot.patient_id
                  const visiblePatientName = appointment?.patient_name ?? slot.patient_name
                  const patientIsVisible = Boolean(visiblePatientName && (visiblePatientId || familyAppointments?.some((item) => String(item.appointment_id) === slot.appointment_id)))
                  const familyCard = familyAppointments?.find((item) => String(item.appointment_id) === slot.appointment_id)
                  const attendanceStatus = (slot.appointment_id ? attendanceOverrides?.[slot.appointment_id] : undefined) ?? appointment?.attendance_status ?? String(familyCard?.attendance_status ?? 'agendado')
                  const patientName =
                    visiblePatientName ??
                    (appointment?.patient_number
                      ? `Paciente Nº CAPO ${appointment.patient_number}`
                      : 'Horário ocupado')
                  return (
                    <div
                      className={`agenda-schedule-slot is-${slot.slot_status}`}
                      key={`${slot.professional_id}:${slot.slot_start}`}
                    >
                      <strong>{slotClock(slot.slot_start)}–{slotClock(slot.slot_end)}</strong>
                      {showProfessional && <small className="agenda-schedule-professional">{slot.professional_name}</small>}
                      <span className="agenda-schedule-status">
                        {group ? (group.blocked ? `${group.name} · Grupo bloqueado` : `${group.name} · ${group.participants.length}/${group.capacity} vagas`) :
                        slot.slot_status === 'livre'
                          ? 'Livre'
                          : slot.slot_status === 'bloqueado'
                            ? 'Bloqueado'
                            : patientName}
                      </span>
                      {group?.participants.map((person) => <small key={person.appointment_id}>{person.patient_name} · {person.attendance_status}</small>)}
                      {familyCard && <small>Familiar/Cuidador · CAPO {String(familyCard.family_capo_number ?? 'Pendente')} · CMS {String(familyCard.family_cms ?? 'Não informado')}</small>}
                      {familyCard?.source_patient_deceased === true && <small>Paciente vinculado em óbito · {String(familyCard.source_patient_death_date ?? '').split('-').reverse().join('/')}</small>}
                      {familyCard?.confirmation_decision === 'comparecera' && <small>✓ Confirmado antecipadamente pelo link</small>}
                      {familyCard?.last_notice_result === 'confirmou' && familyCard.confirmation_decision !== 'comparecera' && <small>✓ Avisado · Confirmado manualmente pelo Administrativo</small>}
                      {slot.slot_status === 'livre' && onSchedule && (
                        <button
                          type="button"
                          className="agenda-slot-schedule-button"
                          onClick={() => onSchedule(slot)}
                        >
                          Agendar
                        </button>
                      )}
                      {slot.slot_status === 'agendado' && (slot.appointment_type || attendanceStatus !== 'agendado' || (slot.appointment_id && previsitContacts?.[slot.appointment_id])) && (
                        <small className="agenda-schedule-details">
                          {slot.appointment_type && <span>{familyAppointments?.some((family) =>
                            String(family.appointment_id) === slot.appointment_id && family.appointment_kind === 'retorno')
                            ? 'Retorno — Familiar/Cuidador — Psicologia' : slot.appointment_type}</span>}
                          {attendanceMarker(attendanceStatus)}
                          {slot.appointment_id && previsitContacts?.[slot.appointment_id] && (
                            <span className="agenda-previsit-indicator" title="Aviso administrativo prévio; não representa presença">
                              {previsitIndicator(previsitContacts[slot.appointment_id].result)}
                            </span>
                          )}
                        </small>
                      )}
                      {slot.slot_status === 'bloqueado' && slot.block_type && (
                        <small>{group ? <a href={`#grupo-${group.group_id}-${group.date}`}>Ver participantes</a> : <AgendaBlockIndicator type={slot.block_type} />}</small>
                      )}
                      {slot.slot_status === 'agendado' &&
                        patientIsVisible &&
                        slot.appointment_id &&
                        onAttendance &&
                        attendanceStatus === 'agendado' && (
                        <div className="agenda-week-home-actions">
                          {!group && slot.appointment_id && renderIndividualPeriod?.(slot.appointment_id)}
                          <button
                            type="button"
                            className="agenda-attendance-confirm"
                            disabled={busyAppointmentId === slot.appointment_id}
                            onClick={() => onAttendance(slot.appointment_id!, 'confirmado')}
                            aria-label={`Iniciar atendimento de ${patientName}`}
                          >
                            Iniciar atendimento
                          </button>
                          <button
                            type="button"
                            className="agenda-attendance-absence"
                            disabled={busyAppointmentId === slot.appointment_id}
                            onClick={() => onAttendance(slot.appointment_id!, 'faltou')}
                            aria-label={`Marcar falta de ${patientName}`}
                          >
                            Falta
                          </button>
                        </div>
                      )}
                      {appointment && onReturn && attendanceStatus === 'confirmado' && (
                        <button type="button" className="agenda-slot-schedule-button agenda-slot-return-button" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onReturn(appointment)} aria-label={`Agendar retorno de ${patientName}`}>Agendar retorno</button>
                      )}
                      {!group && slot.slot_status === 'agendado' && slot.appointment_id && renderAdministrativeActions?.(slot.appointment_id)}
                      {!group && slot.appointment_id && renderFamilyReturnAction?.(slot.appointment_id)}
                      {slot.slot_status === 'agendado' && patientIsVisible && slot.appointment_id && onCancel && (!appointment || ['agendado', 'confirmado'].includes(appointment.attendance_status)) && (
                        <button
                          type="button"
                          className="agenda-cancel-button"
                          disabled={busyAppointmentId === slot.appointment_id}
                          onClick={() => onCancel(slot.appointment_id!)}
                        >
                          Cancelar agendamento
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
          </article>
        )
      })}
    </div>
  )
}

function AgendaResults({
  appointments,
  startDate,
  endDate,
  view,
  showSpecialty,
  onAttendance,
  onReturn,
  onCancel,
  busyAppointmentId,
  patientSpecialties,
  previsitContacts,
  onOpenMonthly,
  embeddedHome = false,
}: Readonly<{
  appointments: readonly AgendaAppointment[]
  startDate: string
  endDate: string
  view: AgendaView
  showSpecialty: boolean
  onAttendance?: (appointmentId: string, action: string) => void
  onReturn?: (appointment: AgendaAppointment) => void
  onCancel?: (appointmentId: string) => void
  busyAppointmentId?: string | null
  patientSpecialties?: Readonly<Record<string, PatientSpecialtiesState>>
  previsitContacts?: Readonly<Record<string, { result: string }>>
  embeddedHome?: boolean
  onOpenMonthly?: OpenMonthlyAgenda
}>) {
  if (view === 'day') {
    return (
      <AppointmentTable
        appointments={appointments}
        showSpecialty={showSpecialty}
        onAttendance={onAttendance}
        onReturn={onReturn}
        onCancel={onCancel}
        busyAppointmentId={busyAppointmentId}
        patientSpecialties={patientSpecialties}
        previsitContacts={previsitContacts}
      />
    )
  }

  const days = datesBetween(startDate, endDate)
  if (view === 'week') {
    const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    })
    return (
      <div className={embeddedHome ? 'agenda-week agenda-week--home' : 'agenda-week'} aria-label="Agenda da semana">
        {days.map((day) => {
          const dayAppointments = appointmentsForDay(appointments, day)
          return (
            <article className="agenda-week-day" key={day}>
              <h3>{dateFormatter.format(localDate(day))}</h3>
              {embeddedHome ? (
                dayAppointments.length > 0 ? (
                  <div className="agenda-week-home-list">
                    {dayAppointments.map((appointment) => (
                      <div className="agenda-week-home-item" key={appointment.appointment_id}>
                        <strong>{formatTimeRange(appointment)}</strong>
                        <span>{appointment.patient_name}</span>
                        {previsitContacts?.[appointment.appointment_id] && <small title="Aviso administrativo prévio; não representa presença">{previsitIndicator(previsitContacts[appointment.appointment_id].result)}</small>}
                        <small>{appointment.appointment_type}</small>
                        {attendanceMarker(appointment.attendance_status)}
                        {onAttendance && appointment.attendance_status === 'agendado' && (
                          <div className="agenda-week-home-actions">
                            <button type="button" className="agenda-attendance-confirm" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onAttendance(appointment.appointment_id, 'confirmado')} aria-label={`Iniciar atendimento de ${appointment.patient_name}`}>Iniciar atendimento</button>
                            <button type="button" className="agenda-attendance-absence" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onAttendance(appointment.appointment_id, 'faltou')} aria-label={`Marcar falta de ${appointment.patient_name}`}>Falta</button>
                          </div>
                        )}
                        {onReturn && appointment.attendance_status === 'confirmado' && (
                          <button type="button" className="agenda-slot-schedule-button agenda-slot-return-button" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onReturn(appointment)} aria-label={`Agendar retorno de ${appointment.patient_name}`}>Agendar retorno</button>
                        )}
                        {onCancel && ['agendado', 'confirmado'].includes(appointment.attendance_status) && (
                          <button type="button" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onCancel(appointment.appointment_id)} aria-label={`Cancelar agendamento de ${appointment.patient_name}`}>Cancelar</button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="agenda-week-empty">Sem atendimento</p>
                )
              ) : dayAppointments.length > 0 ? (
                <div className="agenda-week-home-list">
                  {dayAppointments.map((appointment) => (
                    <div className="agenda-week-home-item" key={appointment.appointment_id}>
                      <strong>{formatTimeRange(appointment)}</strong>
                      <span>{appointment.patient_name}</span>
                      <small>{showSpecialty ? appointment.specialty_name ?? appointment.appointment_type : appointment.appointment_type}</small>
                      {attendanceMarker(appointment.attendance_status)}
                      {onAttendance && appointment.attendance_status === 'agendado' && (
                        <div className="agenda-week-home-actions">
                          <button type="button" className="agenda-attendance-confirm" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onAttendance(appointment.appointment_id, 'confirmado')}>Iniciar atendimento</button>
                          <button type="button" className="agenda-attendance-absence" disabled={busyAppointmentId === appointment.appointment_id} onClick={() => onAttendance(appointment.appointment_id, 'faltou')}>Falta</button>
                        </div>
                      )}
                      {onCancel && ['agendado', 'confirmado'].includes(appointment.attendance_status) && <button type="button" onClick={() => onCancel(appointment.appointment_id)}>Cancelar</button>}
                    </div>
                  ))}
                </div>
              ) : (
                <p>Nenhum atendimento neste dia.</p>
              )}
            </article>
          )
        })}
      </div>
    )
  }

  // Sem grade disponível, mostrar somente datas com consultas retornadas.
  const calendarDays = days.filter((day) => appointmentsForDay(appointments, day).length > 0)
  const columns = Math.max(1, new Set(calendarDays.map((day) => localDate(day).getDay())).size)
  const monthlyFormatter = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })

  return (
    <div className="agenda-month agenda-month-compact" aria-label="Agenda do mês" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {calendarDays.length === 0 && <p>Nenhum atendimento retornado neste período.</p>}
      {calendarDays.map((day) => {
        const dayAppointments = appointmentsForDay(appointments, day)
        return (
          <article
            className="agenda-month-day"
            key={day}
          >
            <time dateTime={day}>{monthlyFormatter.format(localDate(day))}</time>
            {dayAppointments.map((appointment) => (
              <MonthlyAgendaLine key={appointment.appointment_id} time={slotClock(appointment.appointment_date)} name={appointment.patient_name} description={appointment.professional_name} onOpen={onOpenMonthly ? () => onOpenMonthly({ date: day, professionalId: appointment.professional_id, appointmentId: appointment.appointment_id }) : undefined} />
            ))}
          </article>
        )
      })}
    </div>
  )
}

type SchedulingCatalogRow = Readonly<{
  specialty_id: string
  specialty_name: string
  professional_id: string
  professional_name: string
  function_title: string | null
  professional_registration: string | null
  is_primary: boolean
}>

function schedulingCatalogRows(value: unknown): readonly SchedulingCatalogRow[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is SchedulingCatalogRow => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false
    const row = item as Record<string, unknown>
    return typeof row.specialty_id === 'string' &&
      typeof row.specialty_name === 'string' &&
      typeof row.professional_id === 'string' &&
      typeof row.professional_name === 'string'
  })
}


export function AgendaPage({
  accessContext,
  loadAgenda = defaultAgendaLoader,
  showSpecialty = true,
  onConfirmed,
  loadPatientSpecialties = defaultPatientSpecialtiesLoader,
  initialManageOpen = false,
  embeddedHome = false,
}: Readonly<{
  accessContext: AccessContext
  loadAgenda?: AgendaLoader
  showSpecialty?: boolean
  onConfirmed?: (appointment: AgendaAppointment) => void
  loadPatientSpecialties?: (patientId: string) => Promise<AsyncState<unknown>>
  initialManageOpen?: boolean
  embeddedHome?: boolean
}>) {
  const location = useLocation()
  const navigate = useNavigate()
  const [view, setView] = useState<AgendaView>('day')
  const [monthlyTarget, setMonthlyTarget] = useState<MonthlyAgendaTarget | null>(null)
  const [showScheduleForm, setShowScheduleForm] = useState(false)
  const [socialVisitMode, setSocialVisitMode] = useState(false)
  const [activeHomeVisitId, setActiveHomeVisitId] = useState('')
  const [selectedProfessionalId, setSelectedProfessionalId] = useState('')
  const [selectedSpecialtyId, setSelectedSpecialtyId] = useState('')
  const [schedulingCatalog, setSchedulingCatalog] = useState<AsyncState<unknown>>(loadingState)
  const [selectedSlotStart, setSelectedSlotStart] = useState('')
  const [slotResult, setSlotResult] = useState<{ key: string; rows: readonly AvailableAppointmentSlot[]; status: 'success' | 'empty' | 'error' } | null>(null)
  const [returnScheduleGrid, setReturnScheduleGrid] = useState<{
    key: string
    state: AsyncState<readonly AgendaScheduleSlot[]>
  } | null>(null)
  const [appointmentPatientQuery, setAppointmentPatientQuery] = useState('')
  const [appointmentPatientId, setAppointmentPatientId] = useState('')
  const [appointmentPatients, setAppointmentPatients] = useState<readonly { patient_id: string; full_name: string; patient_number: string | null; cms: string | null }[]>([])
  type FamilySearchRow = Readonly<{
    family_member_id: string; full_name: string; capo_number: string | null;
    cms: string | null; source_patient_name: string
  }>
  const [appointmentFamilyResults, setAppointmentFamilyResults] = useState<readonly FamilySearchRow[]>([])
  const [selectedAppointmentFamily, setSelectedAppointmentFamily] = useState<FamilySearchRow | null>(null)
  const [familyAppointmentKind, setFamilyAppointmentKind] = useState('')
  const appointmentSearchRequest = useRef(0)
  const [appointmentType, setAppointmentType] = useState('')
  const [appointmentOrigin, setAppointmentOrigin] = useState('')
  const [patientLinkCancelledSourceId, setPatientLinkCancelledSourceId] = useState('')
  const [patientLinkGroupContext, setPatientLinkGroupContext] = useState<{
    appointmentId: string
    isGroup: boolean
    groupId: string | null
    professionalId: string
    attendanceStatus: string
    error: string | null
  } | null>(null)
  const [appointmentNotes, setAppointmentNotes] = useState('')
  const [appointmentFeedback, setAppointmentFeedback] = useState<string | null>(null)
  const [pendingIndividualReturn, setPendingIndividualReturn] = useState<string | null>(null)
  const [continuityResult, setContinuityResult] = useState<{status?: string; interval_days?: number; appointment_id?: string; appointment_date?: string} | null>(null)
  const continuitySlotRequest = useRef(0)
  const [continuityDate, setContinuityDate] = useState('')
  const [continuitySlots, setContinuitySlots] = useState<readonly AvailableAppointmentSlot[]>([])
  const [continuitySlot, setContinuitySlot] = useState('')
  const [continuitySpecific, setContinuitySpecific] = useState(false)
  const [returnPeriodDialog, setReturnPeriodDialog] = useState(false)
  const [individualFeedback, setIndividualFeedback] = useState('')
  const [groupDecision, setGroupDecision] = useState<{ id: string; date: string; source?: AgendaAppointment } | null>(null)
  const [groupContinuityFeedback, setGroupContinuityFeedback] = useState('')
  const [pendingGroupReturn, setPendingGroupReturn] = useState<string | null>(null)
  // Evita que um novo retorno seja confundido com remarcação de consulta ainda ativa.
  const [additionalAppointmentApproval, setAdditionalAppointmentApproval] = useState('')
  const [existingAppointmentWarning, setExistingAppointmentWarning] = useState<{
    key: string
    dates: readonly string[]
  } | null>(null)
  const [awaitingNextAppointmentChoice, setAwaitingNextAppointmentChoice] = useState(false)
  const [returnNoticeAcknowledged, setReturnNoticeAcknowledged] = useState(false)
  const [queueInclusionBusy, setQueueInclusionBusy] = useState(false)
  const [lastScheduledContact, setLastScheduledContact] = useState<Readonly<{
    patientId: string
    patientName: string
    professionalName: string
    specialtyName: string
    careLocation: string
    slotStart: string
    isReturn: boolean
  }> | null>(null)
  const [lastRescheduledContact, setLastRescheduledContact] = useState<Readonly<{
    patientId: string
    appointmentId: string
    kind: 'remarcacao' | 'remanejamento'
    contact: Omit<CommunicationContact, 'senderName' | 'senderTitle'>
  }> | null>(null)
  const [rescheduleNoticeBusy, setRescheduleNoticeBusy] = useState(false)
  const [familyReturnNotice, setFamilyReturnNotice] = useState<{ phone: string; text: string } | null>(null)
  const [familyRescheduledNotice, setFamilyRescheduledNotice] = useState<Readonly<{
    professionalId: string
    phone: string
    kind: 'remarcacao'
    contact: Omit<CommunicationContact, 'senderName' | 'senderTitle'>
  }> | null>(null)
  const [prefillWaitingListId, setPrefillWaitingListId] = useState('')
  const [prefillRenewalId, setPrefillRenewalId] = useState('')
  const [prefillReferralId, setPrefillReferralId] = useState('')
  const [attendanceNotes, setAttendanceNotes] = useState('')
  const [attendanceReason, setAttendanceReason] = useState('')
  const cancelPanelRef = useRef<HTMLElement | null>(null)
  const reschedulePanelRef = useRef<HTMLElement | null>(null)
  const [cancelAppointmentId, setCancelAppointmentId] = useState('')
  const [cancelReason, setCancelReason] = useState('')
  const [busyAppointmentId, setBusyAppointmentId] = useState<string | null>(null)
  const [showRescheduleForm, setShowRescheduleForm] = useState(false)
  const [movementKind, setMovementKind] = useState<'' | 'remarcacao' | 'remanejamento' | 'retorno'>('')
  const [reschedulableResult, setReschedulableResult] = useState<{ key: string; rows: readonly ReschedulableAppointment[] } | null>(null)
  const [selectedReschedulableId, setSelectedReschedulableId] = useState('')
  const [rescheduleReason, setRescheduleReason] = useState('')
  const [groupBlockTargetDate, setGroupBlockTargetDate] = useState(() => capoTodayIso())
  const [groupBlockBusy, setGroupBlockBusy] = useState(false)
  const [groupBlockFeedback, setGroupBlockFeedback] = useState<string | null>(null)
  const [rescheduleOrigin, setRescheduleOrigin] = useState('')
  const [rescheduleNotes, setRescheduleNotes] = useState('')
  const [rescheduleTargetDate, setRescheduleTargetDate] = useState(() => capoTodayIso())

  const [rescheduleSlotResult, setRescheduleSlotResult] = useState<{
    key: string
    rows: readonly AvailableAppointmentSlot[]
  } | null>(null)
  const [selectedRescheduleSlotStart, setSelectedRescheduleSlotStart] = useState('')
  const [anchorDate, setAnchorDate] = useState(() => capoTodayIso())
  const [consultationStartDate, setConsultationStartDate] = useState(() => capoTodayIso())
  const [consultationEndDate, setConsultationEndDate] = useState(() => capoTodayIso())
  const [state, setState] =
    useState<AsyncState<readonly AgendaAppointment[]>>(loadingState)
  const [scheduleGrid, setScheduleGrid] =
    useState<AsyncState<readonly AgendaScheduleSlot[]>>(loadingState)
  const [pendingRemanejamentos, setPendingRemanejamentos] =
    useState<readonly PendingAgendaRemanejamento[]>([])
  const [pendingRemanejamentoError, setPendingRemanejamentoError] = useState('')
  const [pendingRemanejamentoRevision, setPendingRemanejamentoRevision] = useState(0)
  const [unreadNotifications, setUnreadNotifications] = useState<number | null>(null)
  const [attendanceOverrides, setAttendanceOverrides] = useState<Readonly<Record<string, string>>>({})
  const [previsitContacts, setPrevisitContacts] = useState<Readonly<Record<string, { result: string; recorded_at: string }>>>({})
  const [previsitFeedback, setPrevisitFeedback] = useState<string | null>(null)
  const [previsitBusyId, setPrevisitBusyId] = useState<string | null>(null)
  const [previsitOutcomes, setPrevisitOutcomes] = useState<Readonly<Record<string, string>>>({})
  const [previsitLoadError, setPrevisitLoadError] = useState<string | null>(null)
  const [familyPsychologyCards, setFamilyPsychologyCards] = useState<readonly Record<string, unknown>[]>([])
  const [familyAgendaError, setFamilyAgendaError] = useState('')
  const [psychologyGroupSessions, setPsychologyGroupSessions] = useState<readonly PsychologyGroupSession[]>([])
  const [psychologyGroupError, setPsychologyGroupError] = useState('')
  const [groupBookingId, setGroupBookingId] = useState('')
  const [groupBookingDate, setGroupBookingDate] = useState('')
  const [groupPatientQuery, setGroupPatientQuery] = useState('')
  const [groupPatientId, setGroupPatientId] = useState('')
  const [groupPatients, setGroupPatients] = useState<readonly {
    patient_id: string; full_name: string; patient_number: string | null; cms: string | null
  }[]>([])
  const [groupBookingBusy, setGroupBookingBusy] = useState(false)
  const [groupBookingFeedback, setGroupBookingFeedback] = useState('')
  const [groupRescheduleAppointmentId, setGroupRescheduleAppointmentId] = useState('')
  const [groupRescheduleDate, setGroupRescheduleDate] = useState('')
  const [groupRescheduleReason, setGroupRescheduleReason] = useState('')
  const [groupRescheduleBusy, setGroupRescheduleBusy] = useState(false)
  const [groupRescheduleFeedback, setGroupRescheduleFeedback] = useState('')
  const [familyRescheduleId, setFamilyRescheduleId] = useState('')
  const [familyRescheduleDate, setFamilyRescheduleDate] = useState('')
  const [familyRescheduleStart, setFamilyRescheduleStart] = useState('')
  const [familyRescheduleReason, setFamilyRescheduleReason] = useState('')
  const [familyRescheduleSlots, setFamilyRescheduleSlots] = useState<readonly AvailableAppointmentSlot[]>([])
  const [familyRescheduleBusy, setFamilyRescheduleBusy] = useState(false)
  const [specialtyResult, setSpecialtyResult] = useState<{ agenda: AsyncState<readonly AgendaAppointment[]>; byPatient: Record<string, AsyncState<readonly { specialty_id: string; specialty_name: string }[]>> } | null>(null)
  const requestSequence = useRef(0)
  const automaticBounds = agendaBounds(anchorDate, view)
  const startDate = embeddedHome ? automaticBounds.startDate : consultationStartDate
  const endDate = embeddedHome ? automaticBounds.endDate : consultationEndDate
  const roleCodes = [
    ...new Set([
      ...accessContext.roles.map((role) => role.code),
      ...(accessContext.is_homologation_account &&
      accessContext.homologation_context?.enabled &&
      accessContext.primary_context.code
        ? [accessContext.primary_context.code]
        : []),
    ]),
  ]
  // Coordenação acumulada utiliza a agenda geral ao chegar pelo painel de
  // Coordenação; sem esse contexto a rota /agenda preserva a agenda médica.
  const coordinationGeneralAgenda = location.state?.origin === 'coordination_general_agenda' &&
    roleCodes.includes('coordenador')
  const isProfessional =
    Boolean(accessContext.professional_id) &&
    roleCodes.includes('profissional') &&
    accessContext.primary_context.code === 'profissional' &&
    !coordinationGeneralAgenda
  // Presença/Falta inicia o fluxo assistencial: somente no contexto profissional ativo.
  const canRegisterAttendance = isProfessional
  const isPsychology2Test = isProfessional && accessContext.is_homologation_account && accessContext.homologation_context?.enabled === true && accessContext.professional_id === 'dc47611e-9612-4240-a6c0-111d22c27ad3'
  const [testAdminSwitching, setTestAdminSwitching] = useState(false)
  const isScheillaFlow = isProfessional && ['32b4efb3-b464-4abc-b810-2c4f2ebb74f4', 'dc47611e-9612-4240-a6c0-111d22c27ad3'].includes(accessContext.professional_id ?? '')
  const isDaniloFlow = isProfessional && (
    (!accessContext.is_homologation_account &&
      accessContext.professional_id === '050e2fc4-f71b-4364-b887-e12c979d5f6f') ||
    (accessContext.is_homologation_account && accessContext.homologation_context?.enabled === true &&
      accessContext.professional_id === '8d6cd14a-37fc-4d56-9aa7-71ffada2e3e8')
  )
  const hasIndividualContinuity = isScheillaFlow || isDaniloFlow
  const canAccess = roleCodes.some((role) =>
    ['administrador', 'administrativo_operacional', 'coordenador', 'profissional'].includes(role),
  )
  const professionalId = isProfessional
    ? accessContext.professional_id
    : selectedProfessionalId || null
  useEffect(() => {
    if (!canAccess) {
      setPendingRemanejamentos([])
      return
    }
    let active = true
    void getRpcService().getAgendaRemanejamentoPending(startDate, endDate, professionalId)
      .then((result) => {
        if (!active) return
        if (result.status === 'success' && Array.isArray(result.data)) {
          setPendingRemanejamentos(result.data.filter((item): item is PendingAgendaRemanejamento =>
            !!item && typeof item === 'object' && !Array.isArray(item) &&
            typeof (item as Record<string, unknown>).appointment_id === 'string',
          ))
          setPendingRemanejamentoError('')
        } else if (result.status === 'error') {
          setPendingRemanejamentoError(result.error.message)
          setPendingRemanejamentos([])
        } else {
          setPendingRemanejamentoError('')
          setPendingRemanejamentos([])
        }
      }).catch(() => {
        if (!active) return
        setPendingRemanejamentoError('Não foi possível consultar as pendências de remanejamento.')
        setPendingRemanejamentos([])
      })
    return () => { active = false }
  }, [canAccess, startDate, endDate, professionalId, pendingRemanejamentoRevision])

  // Ações abertas pela Home devem chegar ao formulário, não apenas à página Agenda.
  // A navegação nunca grava ou cancela um atendimento sem confirmação do operador.
  useEffect(() => {
    if (cancelAppointmentId) cancelPanelRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [cancelAppointmentId])
  useEffect(() => {
    if (showRescheduleForm && !isProfessional) {
      reschedulePanelRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    }
  }, [showRescheduleForm, isProfessional])

  const navigationState = location.state && typeof location.state === 'object'
    ? location.state as Record<string, unknown>
    : null
  // A Home administrativa abre a mesma agenda canônica de familiar/cuidador.
  // Confirmação prévia e remarcação não modificam presença/falta assistencial.
  useEffect(() => {
    if (isProfessional || !navigationState) return
    const origin = navigationState.origin
    if (origin !== 'home_family_reschedule_appointment' &&
        origin !== 'home_family_notice_appointment') return
    const appointmentId = typeof navigationState.appointmentId === 'string'
      ? navigationState.appointmentId : ''
    const requestedProfessional = typeof navigationState.professionalId === 'string'
      ? navigationState.professionalId : ''
    const requestedDate = typeof navigationState.slotDate === 'string'
      ? navigationState.slotDate : ''
    if (!appointmentId || !requestedProfessional) return
    if (requestedDate && (consultationStartDate !== requestedDate || consultationEndDate !== requestedDate)) {
      setConsultationStartDate(requestedDate)
      setConsultationEndDate(requestedDate)
      setView('day')
      return
    }
    if (selectedProfessionalId !== requestedProfessional) {
      setSelectedProfessionalId(requestedProfessional)
      return
    }
    const family = familyPsychologyCards.find((item) => String(item.appointment_id) === appointmentId)
    if (!family) return
    if (origin === 'home_family_reschedule_appointment' && familyRescheduleId !== appointmentId) {
      setFamilyRescheduleId(appointmentId)
      setFamilyRescheduleDate('')
      setFamilyRescheduleSlots([])
      setFamilyRescheduleStart('')
      setFamilyRescheduleReason('')
      setAppointmentFeedback('Remarcação do familiar selecionada na agenda oficial da Psicologia.')
    } else if (origin === 'home_family_notice_appointment') {
      setAppointmentFeedback('Consulta familiar selecionada. Use “Lembrar consulta com link” na agenda para preparar o aviso.')
    }
  }, [navigationState, isProfessional, consultationStartDate, consultationEndDate,
      selectedProfessionalId, familyPsychologyCards, familyRescheduleId])

  const familyLinkRebookingId = navigationState?.origin === 'family_link_cancellation'
    && typeof navigationState.appointmentId === 'string'
    ? navigationState.appointmentId : ''
  const appointmentFromHistoryId = navigationState?.origin === 'patient_appointment_history' && typeof navigationState.appointmentId === 'string'
    ? navigationState.appointmentId
    : ''
  const visibleAppointments = state.status === 'success'
    ? state.data.map((appointment) => attendanceOverrides[appointment.appointment_id]
      ? { ...appointment, attendance_status: attendanceOverrides[appointment.appointment_id] }
      : appointment)
    : []
  // Histórico e auditoria conservam os registros; a agenda mostra só horários ativos.
  const calendarAppointments = visibleAppointments.filter(
    (appointment) => isVisibleOnAgenda(appointment.attendance_status),
  )
  const appointmentFromHistory = appointmentFromHistoryId
    ? visibleAppointments.find((appointment) => appointment.appointment_id === appointmentFromHistoryId)
    : undefined

  // Resolver o profissional a partir do agendamento que a própria agenda autorizada retornou.
  useEffect(() => {
    if (!appointmentFromHistoryId || isProfessional || selectedProfessionalId || state.status !== 'success') return
    const selected = state.data.find((appointment) => appointment.appointment_id === appointmentFromHistoryId)
    if (selected) setSelectedProfessionalId(selected.professional_id)
  }, [appointmentFromHistoryId, isProfessional, selectedProfessionalId, state])

  function openMonthlyAgenda(target: MonthlyAgendaTarget) {
    setMonthlyTarget(target.appointmentId || target.groupId || target.visitId ? target : null)
    setShowScheduleForm(false)
    setShowRescheduleForm(false)
    setView('day')
    setAnchorDate(target.date)
    setConsultationStartDate(target.date)
    setConsultationEndDate(target.date)
    if (!isProfessional && target.professionalId) setSelectedProfessionalId(target.professionalId)
  }



  const periodScheduled =
    state.status === 'success'
      ? visibleAppointments.filter((appointment) => appointment.attendance_status === 'agendado').length
      : state.status === 'empty'
        ? 0
        : null
  const periodConfirmed =
    state.status === 'success'
      ? visibleAppointments.filter((appointment) => appointment.attendance_status === 'confirmado').length
      : state.status === 'empty'
        ? 0
        : null
  const periodNoShows =
    state.status === 'success'
      ? visibleAppointments.filter((appointment) => appointment.attendance_status === 'faltou').length
      : state.status === 'empty'
        ? 0
        : null

  useEffect(() => {
    if (!embeddedHome || !isProfessional) {
      setUnreadNotifications(null)
      return
    }
    let active = true
    void getNotificationsService().getNotifications(true, 1, 0).then((nextState) => {
      if (!active) return
      setUnreadNotifications(
        nextState.status === 'success'
          ? (nextState.data[0]?.total_count ?? 0)
          : nextState.status === 'empty'
            ? 0
            : null,
      )
    })
    return () => {
      active = false
    }
  }, [embeddedHome, isProfessional])

  const effectiveSpecialties = accessContext.specialties ?? []
  const isSocialWorkerAgenda = isProfessional && Boolean(professionalId) &&
    resolveProfessionalScreenKind(accessContext) === 'assistencia_social'
  const contextHasSingleSpecialty = effectiveSpecialties.length === 1
  const shouldShowSpecialty = showSpecialty && !contextHasSingleSpecialty
  const pendingSpecialties: PatientSpecialtiesState = { status: 'loading' }
  const rescheduleProfessionalId = isProfessional
    ? accessContext.professional_id ?? ''
    : selectedProfessionalId
  const slotKey = `${rescheduleProfessionalId}:${anchorDate}`
  const availableSlots =
    rescheduleProfessionalId && slotResult?.key === slotKey ? slotResult.rows : []
  const reschedulableKey = isProfessional
    ? `own:${rescheduleProfessionalId}`
    : `${appointmentPatientId}:${selectedProfessionalId}`
  const reschedulableAppointments =
    showRescheduleForm &&
    rescheduleProfessionalId &&
    reschedulableResult?.key === reschedulableKey
      ? reschedulableResult.rows
      : []
  const validSlotStart = availableSlots.some((slot) => slot.slot_start === selectedSlotStart) ? selectedSlotStart : ''
  const rescheduleSlotKey = `${rescheduleProfessionalId}:${rescheduleTargetDate}`
  const rescheduleSlots =
    showRescheduleForm &&
    rescheduleProfessionalId &&
    rescheduleSlotResult?.key === rescheduleSlotKey
      ? rescheduleSlotResult.rows
      : []
  const validRescheduleSlotStart = rescheduleSlots.some(
    (slot) => slot.slot_start === selectedRescheduleSlotStart,
  )
    ? selectedRescheduleSlotStart
    : ''
  const validReschedulableId = reschedulableAppointments.some((item) => item.appointment_id === selectedReschedulableId) ? selectedReschedulableId : ''
  const patientSpecialties: Record<string, PatientSpecialtiesState> = state.status === 'success' && isProfessional
    ? Object.fromEntries([...new Set(state.data.map((item) => item.patient_id))].map((id) => [id, specialtyResult?.agenda === state ? specialtyResult.byPatient[id] ?? pendingSpecialties : pendingSpecialties]))
    : {}
  useEffect(() => {
    if (!isProfessional || !roleCodes.includes('profissional') || state.status !== 'success') {
      return
    }
    let active = true
    const ids = [...new Set(state.data.map((item) => item.patient_id))]
    void (async () => {
      for (let offset = 0; offset < ids.length && active; offset += 4) {
        const batch = await Promise.all(ids.slice(offset, offset + 4).map(async (id) => [id, await loadPatientSpecialties(id)] as const))
        if (!active) break
        setSpecialtyResult((current) => {
          const updated = current?.agenda === state ? { ...current.byPatient } : {}
          for (const [id, result] of batch) {
            if (result.status === 'success') {
              const list = Array.isArray(result.data) ? result.data : []
              updated[id] = { status: 'success', data: list.filter((item): item is { specialty_id: string; specialty_name: string } =>
                !!item && typeof item === 'object' && typeof (item as Record<string, unknown>).specialty_id === 'string' && typeof (item as Record<string, unknown>).specialty_name === 'string') }
            } else updated[id] = result
          }
          return { agenda: state, byPatient: updated }
        })
      }
    })()
    return () => { active = false }
    // A lista de IDs muda somente depois da consulta real da agenda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, isProfessional, loadPatientSpecialties])
  const catalogRows = schedulingCatalog.status === 'success'
    ? schedulingCatalogRows(schedulingCatalog.data)
    : []
  const specialtyOptions = Array.from(
    new Map(catalogRows.map((row) => [row.specialty_id, row.specialty_name])),
  )
  const socialProfessionalSelected = !isProfessional &&
    roleCodes.some((code) => code === 'administrador' || code === 'administrativo_operacional') &&
    Boolean(selectedProfessionalId) && catalogRows.some((row) =>
    row.professional_id === selectedProfessionalId &&
    row.specialty_name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('assistencia social'))
  const professionalOptions = Array.from(
    new Map(
      catalogRows
        .filter((row) => !selectedSpecialtyId || row.specialty_id === selectedSpecialtyId)
        .map((row) => [row.professional_id, row.professional_name]),
    ),
  )

  const [homeVisitRevision, setHomeVisitRevision] = useState(0)
  const [homeVisitResult, setHomeVisitResult] = useState<{
    key: string
    visits: readonly HomeVisitBlock[]
    error: string | null
  } | null>(null)
  // A própria RPC valida autorização e isolamento de profissionais/pacientes.
  const canReadHomeVisits = isSocialWorkerAgenda || socialProfessionalSelected
  const homeVisitKey = `${professionalId ?? ''}:${startDate}:${endDate}`
  useEffect(() => {
    if (!canReadHomeVisits || !professionalId) {
      setHomeVisitResult(null)
      return
    }
    let active = true
    const key = homeVisitKey
    void getSupabaseClient().rpc('manage_social_home_visits_for_interface', {
      p_action: 'list', p_professional_id: professionalId,
    }).then(({ data, error }) => {
      if (!active) return
      if (error) {
        setHomeVisitResult({ key, visits: [], error: error.message })
        return
      }
      const response = data && typeof data === 'object' && !Array.isArray(data)
        ? data as Record<string, unknown> : null
      if (response?.success !== true || !Array.isArray(response.visits)) {
        setHomeVisitResult({ key, visits: [], error: 'Não foi possível consultar as visitas domiciliares.' })
        return
      }
      const visits = response.visits.filter((item): item is HomeVisitBlock => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return false
        const visit = item as Record<string, unknown>
        return typeof visit.block_id === 'string' && typeof visit.date === 'string'
          && typeof visit.start_time === 'string' && typeof visit.end_time === 'string'
          && Array.isArray(visit.patients)
      }).filter((visit) => visit.date >= startDate && visit.date <= endDate)
      setHomeVisitResult({ key, visits, error: null })
    }).catch((error: unknown) => {
      if (active) setHomeVisitResult({
        key, visits: [], error: error instanceof Error ? error.message : 'Falha ao consultar visitas domiciliares.',
      })
    })
    return () => { active = false }
  }, [canReadHomeVisits, professionalId, homeVisitKey, homeVisitRevision, startDate, endDate])
  const visibleHomeVisits = canReadHomeVisits && homeVisitResult?.key === homeVisitKey
    ? homeVisitResult.visits : []

  useEffect(() => {
    if (!monthlyTarget || view !== 'day' || startDate !== monthlyTarget.date || endDate !== monthlyTarget.date) return
    if (!isProfessional && monthlyTarget.professionalId && professionalId !== monthlyTarget.professionalId) return
    if (scheduleGrid.status === 'loading' || state.status === 'loading') return
    const timer = window.setTimeout(() => {
      const target = monthlyTarget.groupId && monthlyTarget.appointmentId
        ? document.getElementById('month-group-participant-' + monthlyTarget.appointmentId)
        : monthlyTarget.groupId
          ? document.getElementById('grupo-' + monthlyTarget.groupId + '-' + monthlyTarget.date)
          : monthlyTarget.appointmentId
            ? Array.from(document.querySelectorAll<HTMLElement>('[data-month-appointment]')).find((element) => element.dataset.monthAppointment === monthlyTarget.appointmentId)
            : monthlyTarget.visitId
              ? Array.from(document.querySelectorAll<HTMLElement>('[data-month-visit]')).find((element) => element.dataset.monthVisit === monthlyTarget.visitId)
              : undefined
      if (target) {
        target.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
        target.setAttribute('tabindex', '-1')
        target.focus({ preventScroll: true })
        setMonthlyTarget(null)
      }
    }, 50)
    return () => window.clearTimeout(timer)
  }, [monthlyTarget, view, startDate, endDate, professionalId, isProfessional, scheduleGrid, state, psychologyGroupSessions, familyPsychologyCards, homeVisitResult])

  const load = useCallback(async () => {
    const requestId = ++requestSequence.current
    setState(loadingState())
    const nextState = await loadAgenda(startDate, endDate, professionalId)
    if (requestId === requestSequence.current) setState(nextState)
    return nextState
  }, [endDate, loadAgenda, professionalId, startDate])

  const loadPrevisitContacts = useCallback(async () => {
    const rpc = getRpcService()
    if (typeof rpc.getAppointmentPrevisitContacts !== 'function') return
    const result = await rpc.getAppointmentPrevisitContacts(startDate, endDate, professionalId)
    if (result.status === 'error') {
      setPrevisitLoadError(result.error.message)
      return
    }
    const data = result.status === 'success' && result.data && typeof result.data === 'object' && !Array.isArray(result.data)
      ? result.data as Record<string, unknown>
      : null
    const items = Array.isArray(data?.items) ? data.items : []
    const next: Record<string, { result: string; recorded_at: string }> = {}
    for (const item of items) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue
      const row = item as Record<string, unknown>
      if (typeof row.appointment_id !== 'string' || typeof row.result !== 'string') continue
      next[row.appointment_id] = {
        result: row.result,
        recorded_at: typeof row.recorded_at === 'string' ? row.recorded_at : '',
      }
    }
    const confirmationClient = getSupabaseClient() as unknown as {
      rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>
    }
    const confirmation = await confirmationClient.rpc('get_patient_confirmation_states_for_interface', {
      p_start_date: startDate, p_end_date: endDate, p_professional_id: professionalId || null,
    })
    if (!confirmation.error && Array.isArray(confirmation.data)) {
      for (const item of confirmation.data) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue
        const row = item as Record<string, unknown>
        if (typeof row.appointment_id !== 'string') continue
        if (row.decision === 'comparecera') next[row.appointment_id] = {
          result: 'confirmou_paciente', recorded_at: String(row.responded_at ?? ''),
        }
        else if (row.decision === null && !next[row.appointment_id]) next[row.appointment_id] = {
          result: 'aguardando_paciente', recorded_at: '',
        }
      }
    }
    setPrevisitContacts(next)
    setPrevisitLoadError(null)
  }, [startDate, endDate, professionalId])

  useEffect(() => {
    if (!canAccess || state.status !== 'success') return
    void loadPrevisitContacts()
  }, [canAccess, state, loadPrevisitContacts])

  // Cartões de familiares da Psicologia: acesso geral para administração/
  // coordenação ou acesso profissional somente com especialidade Psicologia.
  // Não consultar essa RPC nos demais perfis (ex.: Assistência Social).
  const canConsultFamilyPsychologyAgenda =
    roleCodes.some((role) => ['administrador', 'administrativo_operacional', 'coordenador'].includes(role)) ||
    (isProfessional && (
      effectiveSpecialties.some((specialty) => specialty.specialty_name.trim().toLowerCase() === 'psicologia') ||
      accessContext.primary_specialty_name?.trim().toLowerCase() === 'psicologia' ||
      (accessContext.is_homologation_account &&
        accessContext.homologation_context?.enabled &&
        accessContext.homologation_context.specialty_name?.trim().toLowerCase() === 'psicologia')
    ))
  // O familiar possui cadastro próprio; nunca abrimos a ficha do paciente de
  // origem como se fosse o atendimento psicológico do familiar.
  useEffect(() => {
    if (!canAccess || !canConsultFamilyPsychologyAgenda ||
      (state.status !== 'success' && state.status !== 'empty')) {
      setFamilyPsychologyCards([])
      setFamilyAgendaError('')
      return
    }
    let active = true
    const rpcClient = getSupabaseClient() as unknown as {
      rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>
    }
    setFamilyPsychologyCards([])
    setFamilyAgendaError('')
    void rpcClient.rpc('get_family_psychology_agenda_cards_for_interface', {
      p_start_date: startDate, p_end_date: endDate, p_professional_id: professionalId || null,
    }).then(({ data, error }) => {
      if (!active) return
      if (error || !Array.isArray(data)) {
        setFamilyAgendaError(error && typeof error === 'object' && 'message' in error
          ? String(error.message) : 'Não foi possível consultar a agenda de familiares.')
        setFamilyPsychologyCards([])
        return
      }
      setFamilyPsychologyCards(data.filter((item): item is Record<string, unknown> =>
        !!item && typeof item === 'object' && !Array.isArray(item)))
    }).catch(() => {
      if (active) {
        setFamilyAgendaError('Não foi possível consultar a agenda de familiares. Tente novamente.')
        setFamilyPsychologyCards([])
      }
    })
    return () => { active = false }
  }, [canAccess, canConsultFamilyPsychologyAgenda, state, startDate, endDate, professionalId])

  useEffect(() => {
    setPsychologyGroupSessions([])
    setPsychologyGroupError('')
    if (!canAccess) return
    const scoped = scheduleGrid.status === 'success' ? scheduleGrid.data : []
    const professionals = professionalId
      ? [[professionalId, scoped.find((slot) => slot.professional_id === professionalId)?.professional_name ?? ''] as const]
      : Array.from(new Map(scoped.filter((slot) => slot.block_type === 'outro')
          .map((slot) => [slot.professional_id, slot.professional_name] as const)))
    if (!professionals.length) return
    let active = true
    void Promise.all(professionals.map(async ([id, name]) => {
      const result = await getRpcService().getPsychologyGroupSessions(id, startDate, endDate)
      return { result, id, name }
    })).then((results) => {
      if (!active) return
      setPsychologyGroupSessions(results.flatMap(({ result, id, name }) =>
        result.status === 'success' ? result.data.map((session) => ({
          ...session, professional_id: id, professional_name: name,
        })) : []))
      setPsychologyGroupError(results.filter(({ result }) => result.status === 'error')
        .map(({ result }) => result.status === 'error' ? result.error.message : '').join('; '))
    }).catch(() => {
      if (active) setPsychologyGroupError('Não foi possível consultar os grupos.')
    })
    return () => { active = false }
  }, [canAccess, professionalId, startDate, endDate, state, scheduleGrid])

  async function searchGroupPatients() {
    if (groupPatientQuery.trim().length < 2) {
      setGroupBookingFeedback('Digite pelo menos dois caracteres do nome ou Nº CAPO.')
      return
    }
    setGroupBookingBusy(true)
    const result = await getRpcService().searchReferralPatients(groupPatientQuery.trim(), 20, 0)
    const found = result.status === 'success' ? result.data : []
    setGroupPatients(found)
    setGroupPatientId(found.length === 1 ? found[0].patient_id : '')
    setGroupBookingFeedback(result.status === 'error' ? result.error.message :
      found.length === 0 ? 'Nenhum paciente localizado.' : '')
    setGroupBookingBusy(false)
  }

  async function bookGroupPatient() {
    if (!groupPatientId || !groupBookingId || !groupBookingDate || groupBookingBusy) return
    setGroupBookingBusy(true)
    const result = await getRpcService().bookPsychologyGroupParticipant(
      groupBookingId, groupBookingDate, groupPatientId,
    )
    if (result.status === 'success' && result.data.success) {
      setGroupBookingFeedback('Paciente agendado no grupo. Confirme o aviso da consulta pelo fluxo administrativo.')
      setGroupBookingId('')
      setGroupPatientId('')
      setGroupPatientQuery('')
      setGroupPatients([])
      await load()
    } else {
      setGroupBookingFeedback(result.status === 'error'
        ? result.error.message : 'Não foi possível confirmar o agendamento coletivo.')
    }
    setGroupBookingBusy(false)
  }

  async function prepareGroupNotice(
    session: PsychologyGroupSession,
    participant: PsychologyGroupSession['participants'][number],
  ) {
    const result = await getRpcService().getAppointmentCareLocation(participant.appointment_id)
    const location = result.status === 'success' && result.data &&
      typeof result.data === 'object' && !Array.isArray(result.data)
      ? result.data as Record<string, unknown> : null
    const careLocation = typeof location?.care_location === 'string' ? location.care_location.trim() : ''
    if (!careLocation) throw new Error('Local do agendamento não confirmado. Confira antes de avisar.')
    return appointmentNoticeMessage({
      patientName: participant.patient_name,
      professionalName: session.professional_name || catalogRows.find((row) => row.professional_id === session.professional_id)?.professional_name || '',
      specialtyName: 'Psicologia — ' + session.name,
      slotStart: session.start, careLocation,
      senderName: accessContext.real_identity.full_name?.trim() || accessContext.full_name?.trim() || accessContext.username,
      senderTitle: accessContext.function_title?.trim() || accessContext.real_identity.function_title?.trim() ||
        accessContext.primary_context.name?.trim() || 'Equipe CAPO',
    })
  }

  async function rescheduleGroupParticipant(
    session: PsychologyGroupSession,
    participant: PsychologyGroupSession['participants'][number],
  ) {
    if (groupRescheduleBusy || !groupRescheduleDate) return
    if (groupRescheduleDate === session.date) {
      setGroupRescheduleFeedback('Escolha uma data diferente da sessão original.')
      return
    }
    setGroupRescheduleBusy(true)
    setGroupRescheduleFeedback('')
    setLastRescheduledContact(null)
    try {
      const result = await getRpcService().reschedulePsychologyGroupParticipant(
        participant.appointment_id, groupRescheduleDate, groupRescheduleReason.trim(),
      )
      if (result.status !== 'success' || !result.data.success) {
        setGroupRescheduleFeedback(result.status === 'error' ? result.error.message : 'O banco não confirmou a remarcação.')
        return
      }
      const locationResult = await getRpcService().getAppointmentCareLocation(result.data.new_appointment_id)
      const location = locationResult.status === 'success' && locationResult.data &&
        typeof locationResult.data === 'object' && !Array.isArray(locationResult.data)
        ? locationResult.data as Record<string, unknown> : null
      const careLocation = typeof location?.care_location === 'string' ? location.care_location.trim() : ''
      const groupProfessionalName = session.professional_name || catalogRows.find((row) => row.professional_id === session.professional_id)?.professional_name || ''
      setLastRescheduledContact(groupProfessionalName ? {
        patientId: participant.patient_id,
        appointmentId: result.data.new_appointment_id,
        kind: 'remarcacao',
        contact: {
          patientName: participant.patient_name,
          oldStart: session.start,
          newStart: result.data.new_appointment_start,
          professionalName: groupProfessionalName,
          specialtyName: 'Psicologia',
          careLocation,
        },
      } : null)
      setGroupRescheduleFeedback(!groupProfessionalName
        ? 'Participante remarcado. Identificação do psicólogo ausente no catálogo; aviso pendente.'
        : careLocation
        ? 'Participante remarcado. Confira o aviso de remarcação antes de enviar.'
        : 'Participante remarcado. Aviso de alteração pendente; confirme o endereço no painel de comunicação antes de enviar.')
      setGroupRescheduleAppointmentId('')
      setGroupRescheduleReason('')
      await loadProfessionalConsultation()
    } finally {
      setGroupRescheduleBusy(false)
    }
  }

  async function registerPrevisitContact(appointmentId: string) {
    const outcome = previsitOutcomes[appointmentId]
    if (!outcome || previsitBusyId) return
    setPrevisitBusyId(appointmentId)
    setPrevisitFeedback(null)
    const result = await getRpcService().registerAppointmentPrevisitContact(appointmentId, outcome)
    if (result.status === 'success') {
      // O contato administrativo não altera a situação da consulta.
      setPrevisitContacts((current) => ({
        ...current,
        [appointmentId]: { result: outcome, recorded_at: new Date().toISOString() },
      }))
      setPrevisitOutcomes((current) => ({ ...current, [appointmentId]: outcome }))
      setPrevisitFeedback('Contato prévio registrado. Isso não registra presença nem inicia atendimento.')
      await loadPrevisitContacts()
    } else {
      setPrevisitFeedback(result.status === 'error' ? result.error.message : 'O banco não confirmou o contato prévio.')
    }
    setPrevisitBusyId(null)
  }

  function preparePrevisitReschedule(appointment: AgendaAppointment) {
    setShowScheduleForm(false)
    setShowRescheduleForm(true)
    setAppointmentPatientId(appointment.patient_id)
    setAppointmentPatientQuery(appointment.patient_name)
    setSelectedProfessionalId(appointment.professional_id)
    setSelectedReschedulableId(appointment.appointment_id)
    setMovementKind('')
    setLastRescheduledContact(null)
    setRescheduleOrigin('manual')
    setRescheduleReason('')
    // Remarcar somente o horário deve manter, por padrão, o dia da consulta.
    // O operador continua podendo escolher outra data manualmente.
    setRescheduleTargetDate(
      new Date(appointment.appointment_date).toLocaleDateString('en-CA', {
        timeZone: 'America/Sao_Paulo',
      }),
    )
    setAppointmentFeedback(null)
  }

  function prepareAdministrativeReturn(appointment: AgendaAppointment) {
    if (isProfessional) return
    const matching = catalogRows.filter((row) => row.professional_id === appointment.professional_id)
    const specialty = matching.find((row) => row.specialty_name === appointment.specialty_name)
      ?? (matching.length === 1 ? matching[0] : null)
    setShowRescheduleForm(false)
    setShowScheduleForm(true)
    setMovementKind('retorno')
    setAppointmentPatientId(appointment.patient_id)
    setAppointmentPatientQuery(appointment.patient_name)
    setSelectedProfessionalId(appointment.professional_id)
    setSelectedSpecialtyId(specialty?.specialty_id ?? '')
    setAppointmentType('Retorno')
    setAppointmentOrigin('retorno_administrativo')
    setSelectedSlotStart('')
    setLastScheduledContact(null)
    setAppointmentFeedback(null)
  }

  const loadScheduleGrid = useCallback(async () => {
    if (!professionalId) {
      setScheduleGrid({ status: 'empty' })
      return { status: 'empty' } as AsyncState<readonly AgendaScheduleSlot[]>
    }
    setScheduleGrid(loadingState())
    const nextState = await getRpcService().getAgendaScheduleGrid(
      startDate,
      endDate,
      professionalId,
    )
    setScheduleGrid(nextState)
    return nextState
  }, [endDate, professionalId, startDate])

  const loadProfessionalConsultation = useCallback(async () => {
    await Promise.all([load(), loadScheduleGrid()])
  }, [load, loadScheduleGrid])

  function setConsultationRangeForView(anchor: string, nextView: AgendaView) {
    const bounds = agendaBounds(anchor, nextView)
    setConsultationStartDate(bounds.startDate)
    setConsultationEndDate(bounds.endDate)
  }

  function moveConsultationRange(direction: -1 | 1) {
    const nextAnchor = moveAnchor(consultationStartDate, view, direction)
    setConsultationRangeForView(nextAnchor, view)
  }

  async function searchAppointmentPatients() {
    const query = appointmentPatientQuery.trim()
    if (query.length < 2 && !/^\d$/.test(query)) {
      setAppointmentFeedback('Informe ao menos dois caracteres ou o Nº CAPO exato.')
      return
    }

    const request = ++appointmentSearchRequest.current
    const [patientResult, familyResult] = await Promise.allSettled([
      getRpcService().searchReferralPatients(query, 20, 0),
      getSupabaseClient().rpc('search_family_caregivers_in_patient_search_for_interface', {
        p_query: query, p_limit: 20,
      }),
    ])
    if (request !== appointmentSearchRequest.current) return
    const result = patientResult.status === 'fulfilled' ? patientResult.value : null
    const patients = result?.status === 'success' ? result.data : []
    const families = familyResult.status === 'fulfilled' && !familyResult.value.error &&
      Array.isArray(familyResult.value.data)
      ? familyResult.value.data.filter((item: unknown): item is FamilySearchRow => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return false
        const row = item as Record<string, unknown>
        return typeof row.family_member_id === 'string' && typeof row.full_name === 'string'
          && typeof row.source_patient_name === 'string'
      }) : []
    setAppointmentPatients(patients)
    setAppointmentFamilyResults(families)
    setSelectedAppointmentFamily(null)
    setFamilyAppointmentKind('')
    if (patients.length === 1 && families.length === 0) {
      setAppointmentPatientId(patients[0].patient_id)
      setAppointmentPatientQuery(patients[0].full_name)
      setAppointmentFeedback(null)
      return
    }
    setAppointmentPatientId('')
    if (patients.length + families.length > 0) {
      setAppointmentFeedback('Selecione a identidade correta: Paciente ou Familiar/Cuidador.')
    } else if (familyResult.status === 'fulfilled' && familyResult.value.error) {
      setAppointmentFeedback('A busca de familiares não foi concluída: ' + familyResult.value.error.message)
    } else {
      setAppointmentFeedback(result?.status === 'error' ? result.error.message : 'Nenhum paciente ou familiar encontrado.')
    }
  }

  function selectAppointmentPatient(patient: {
    patient_id: string
    full_name: string
    patient_number: string | null
    cms: string | null
  }) {
    setAppointmentPatientId(patient.patient_id)
    setAppointmentPatientQuery(patient.full_name)
    setSelectedAppointmentFamily(null)
    setFamilyAppointmentKind('')
    setAppointmentFamilyResults([])
    setAppointmentFeedback(null)
  }

  function selectAppointmentFamily(family: FamilySearchRow) {
    setSelectedAppointmentFamily(family)
    setFamilyAppointmentKind('')
    setAppointmentPatientId('')
    setAppointmentPatientQuery(family.full_name)
    setAppointmentPatients([])
    setAppointmentFamilyResults([family])
    setAppointmentType('')
    setSocialVisitMode(false)
    const psychology = catalogRows.find((item) =>
      item.specialty_name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase().includes('psicolog'))
    if (psychology) {
      setSelectedSpecialtyId(psychology.specialty_id)
      if (selectedProfessionalId &&
        !catalogRows.some((item) => item.professional_id === selectedProfessionalId &&
          item.specialty_id === psychology.specialty_id)) {
        setSelectedProfessionalId('')
        setSelectedSlotStart('')
      }
    }
    setAppointmentFeedback('Familiar selecionado. Atendimento exclusivamente na agenda oficial da Psicologia.')
  }

  async function addSelectedPatientToQueue() {
    if (!appointmentPatientId || !selectedSpecialtyId || queueInclusionBusy || isProfessional || !roleCodes.some((role) => ['administrador', 'administrativo_operacional'].includes(role))) return
    setQueueInclusionBusy(true)
    setAppointmentFeedback(null)
    const result = await getRpcService().addPatientToWaitingList(appointmentPatientId, selectedSpecialtyId, 3, null)
    setAppointmentFeedback(result.status === 'success' ? 'Paciente incluído na fila de espera desta especialidade.' : result.status === 'error' ? result.error.message : 'A inclusão na fila não foi confirmada.')
    setQueueInclusionBusy(false)
  }

  // Exclusivo Psicólogo 2: executar a operação no contexto administrativo real de homologação,
  // nunca conceder poder administrativo ao contexto profissional.
  async function openTestAdministrativeAgenda(slot?: AgendaScheduleSlot, appointment?: AgendaAppointment) {
    if (!isPsychology2Test || testAdminSwitching) return
    const ownId = accessContext.professional_id
    if ((slot && slot.professional_id !== ownId) || (appointment && appointment.professional_id !== ownId)) return
    const patientId = appointment?.patient_id ?? accessContext.homologation_context?.test_patient_id
    if (!patientId) { setAppointmentFeedback('Selecione um paciente fictício no contexto de homologação.'); return }
    setTestAdminSwitching(true)
    try {
      const target = slot ? {origin:'home_free_slot',professionalId:ownId,slotDate:slot.slot_date,slotStart:slot.slot_start}
        : appointment ? {origin:'home_reschedule_appointment',professionalId:ownId,slotDate:appointmentDay(appointment.appointment_date),appointmentId:appointment.appointment_id,patientId:appointment.patient_id,patientName:appointment.patient_name}
        : {origin:'home_professional_schedule',professionalId:ownId,slotDate:anchorDate}
      const result = await getRpcService().setHomologationContext({roleCode:'administrativo_operacional',professionalId:null,specialtyId:null,testPatientId:patientId,reason:'Simulação administrativa da agenda Psicólogo 2.'})
      if (result.status !== 'success') {setAppointmentFeedback('Não foi possível abrir o Administrativo de homologação.'); return}
      // O contexto é recarregado da sessão autorizada; a origem apenas abre o formulário.
      sessionStorage.setItem('capo.psicologo2.adminAgenda', JSON.stringify({account:accessContext.user_account_id,target}))
      window.location.assign('/agenda')
    } catch { setAppointmentFeedback('Não foi possível abrir a agenda administrativa de teste. Confira o perfil ativo.') }
    finally {setTestAdminSwitching(false)}
  }

  useEffect(() => {
    if (!accessContext.is_homologation_account || accessContext.homologation_context?.enabled !== true ||
        accessContext.primary_context.code !== 'administrativo_operacional' || embeddedHome) return
    const raw = sessionStorage.getItem('capo.psicologo2.adminAgenda')
    if (!raw) return
    sessionStorage.removeItem('capo.psicologo2.adminAgenda')
    try {
      const pending = JSON.parse(raw)
      if (pending.account === accessContext.user_account_id && pending.target?.professionalId === 'dc47611e-9612-4240-a6c0-111d22c27ad3')
        navigate('/agenda',{replace:true,state:pending.target})
    } catch { /* origem inválida: permanecer na agenda administrativa */ }
  }, [accessContext.user_account_id, accessContext.is_homologation_account, accessContext.primary_context.code, accessContext.homologation_context?.enabled, embeddedHome, navigate])

  function prepareSlotScheduling(slot: AgendaScheduleSlot) {
    if (isProfessional) return
    const catalogRow = catalogRows.find(
      (item) => item.professional_id === slot.professional_id,
    )

    setShowRescheduleForm(false)
    setMovementKind('')
    setShowScheduleForm(true)
    setSelectedProfessionalId(slot.professional_id)
    if (catalogRow) setSelectedSpecialtyId(catalogRow.specialty_id)
    setAnchorDate(slot.slot_date)
    setSelectedSlotStart(slot.slot_start)
    setAppointmentFeedback(null)
  }

  async function createAppointment() {
    if (awaitingNextAppointmentChoice) return
    const isPatientLinkRebooking = location.state?.origin === 'patient_link_cancellation'
      && patientLinkCancelledSourceId.length > 0
    if (!appointmentPatientId || !selectedSpecialtyId || !selectedProfessionalId || !validSlotStart ||
      (!appointmentType && !isPatientLinkRebooking)) {
      setAppointmentFeedback('Selecione paciente, especialidade, profissional, horário e tipo de atendimento.')
      return
    }
    if (location.state?.origin === 'patient_link_cancellation' && !isPatientLinkRebooking) {
      setAppointmentFeedback('A consulta cancelada pelo link ainda não foi validada. Reabra a solicitação pela Home.')
      return
    }
    // A remarcação pelo link é substituição da consulta cancelada, não vaga adicional.
    // A RPC específica valida vínculo com o agendamento anterior e duplicidade.
    // Preservar a confirmação de consultas extras somente para agendamentos comuns.
    if (!isProfessional && !isPatientLinkRebooking) {
      const checkKey = [appointmentPatientId, selectedProfessionalId, selectedSpecialtyId, validSlotStart].join(':')
      const history = await getRpcService().getPatientAppointmentHistory(appointmentPatientId, 100, 0)
      if (history.status === 'error' || history.status === 'loading') {
        setAppointmentFeedback(history.status === 'error'
          ? 'Não foi possível conferir as consultas existentes: ' + history.error.message
          : 'Consulta ao histórico ainda não concluída. Tente novamente.')
        return
      }
      const professionalName = professionalOptions.find(([id]) => id === selectedProfessionalId)?.[1]
      if (!professionalName) {
        setAppointmentFeedback('Não foi possível validar o profissional selecionado no catálogo. Atualize a agenda antes de agendar.')
        return
      }
      const conflicts = (history.status === 'success' ? history.data : []).filter((item) =>
        ['agendado', 'confirmado'].includes(item.attendance_status)
        && item.professional_name === professionalName
        && new Date(item.appointment_date).getTime() >= Date.now()
        && new Date(item.appointment_date).getTime() !== new Date(validSlotStart).getTime(),
      )
      if (conflicts.length > 0 && additionalAppointmentApproval !== checkKey) {
        setExistingAppointmentWarning({
          key: checkKey,
          dates: conflicts.map((item) => new Date(item.appointment_date).toLocaleString('pt-BR', {
            timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short',
          })),
        })
        setAppointmentFeedback('Já existe consulta ativa com este profissional. Para substituir a anterior, use Remarcação. Só confirme uma nova consulta se for atendimento adicional.')
        return
      }
      setExistingAppointmentWarning(null)
      setAdditionalAppointmentApproval('')
    }

    // A reserva precisa ocorrer no clique, antes da primeira chamada assíncrona.
    // O WhatsApp só recebe destino/mensagem se a consulta for realmente gravada.
    const whatsappReservation = !isProfessional ? reserveCapoWhatsAppTab() : null
    setAppointmentFeedback('Criando agendamento no banco…')
    let result: Awaited<ReturnType<ReturnType<typeof getRpcService>['createAppointment']>>
    try {
      result = isPatientLinkRebooking
        ? await getRpcService().rebookPatientLinkCancellation({
          appointmentId: patientLinkCancelledSourceId,
          professionalId: selectedProfessionalId,
          slotStart: validSlotStart,
          notes: appointmentNotes.trim() || null,
        })
        : await getRpcService().createAppointment({
          patientId: appointmentPatientId,
          professionalId: selectedProfessionalId,
          slotStart: validSlotStart,
          appointmentType,
          generalNotes: appointmentNotes.trim() || null,
          operationalOrigin: appointmentOrigin.trim() || null,
        })
    } catch (error) {
      whatsappReservation?.cancel()
      setAppointmentFeedback(error instanceof Error ? error.message : 'Não foi possível registrar o agendamento.')
      return
    }
    if (result.status === 'success') {
      if (isPatientLinkRebooking) {
        setPatientLinkCancelledSourceId('')
        // Consome a origem de navegação para que uma atualização da agenda não reabra a solicitação.
        navigate(location.pathname, { replace: true, state: null })
      }
      // O retorno administrativo deve apresentar o aviso antes de permitir concluir a operação.
      if (!isProfessional && appointmentType === 'Retorno') setReturnNoticeAcknowledged(false)
      let locationWarning = false
      let whatsappFeedback = ''
      const resultRecord =
        result.data && typeof result.data === 'object' && !Array.isArray(result.data)
          ? result.data as Record<string, unknown>
          : null
      const appointmentId =
        typeof resultRecord?.appointment_id === 'string'
          ? resultRecord.appointment_id
          : ''
      if (appointmentId && !isProfessional) {
        const professionalName = professionalOptions.find(([id]) => id === selectedProfessionalId)?.[1]?.trim() ?? ''
        const specialtyName = specialtyOptions.find(([id]) => id === selectedSpecialtyId)?.[1]?.trim() ?? ''
        const locationResult = await getRpcService().getAppointmentCareLocation(appointmentId)
        const locationData = locationResult.status === 'success' && locationResult.data &&
          typeof locationResult.data === 'object' && !Array.isArray(locationResult.data)
          ? locationResult.data as Record<string, unknown> : null
        const careLocation = typeof locationData?.care_location === 'string'
          ? locationData.care_location.trim() : ''
        setLastScheduledContact(careLocation && professionalName && specialtyName ? {
          patientId: appointmentPatientId,
          patientName: appointmentPatientQuery,
          professionalName,
          specialtyName,
          careLocation,
          slotStart: validSlotStart,
          isReturn: appointmentType === 'Retorno',
        } : null)
        if (!careLocation) locationWarning = true
        if (careLocation && (!professionalName || !specialtyName)) {
          whatsappFeedback = 'Consulta salva. Aviso pendente: nome do profissional ou especialidade não confirmados no catálogo.'
        }
        if (careLocation && professionalName && specialtyName) {
          // Consultar o contato autorizado já após a gravação. A reserva feita no
          // clique permite direcionar a aba mesmo depois das chamadas ao Supabase.
          try {
            const contactResult = await getRpcService().getPatientContact(appointmentPatientId)
            const contactData = contactResult.status === 'success' && contactResult.data &&
              typeof contactResult.data === 'object' && !Array.isArray(contactResult.data)
              ? contactResult.data as Record<string, unknown> : null
            const digits = typeof contactData?.phone === 'string'
              ? contactData.phone.replace(/\D/g, '') : ''
            if (!digits) {
              whatsappReservation?.cancel()
              whatsappFeedback = 'WhatsApp pendente: paciente sem telefone disponível. Verifique o cadastro e utilize o botão de aviso.'
            } else if (!whatsappReservation) {
              whatsappFeedback = 'O navegador bloqueou o WhatsApp. Autorize pop-ups e use o botão de aviso, sem reagendar.'
            } else {
              const phone = digits.startsWith('55') ? digits : `55${digits}`
              const senderName = accessContext.real_identity.full_name?.trim()
                || accessContext.full_name?.trim() || accessContext.username
              const senderTitle = accessContext.function_title?.trim()
                || accessContext.real_identity.function_title?.trim()
                || accessContext.primary_context.name?.trim() || 'Equipe CAPO'
              const patientName = appointmentPatientQuery
              const message = appointmentType === 'Retorno'
                ? movementWhatsAppMessage('retorno', {
                  patientName, professionalName, newStart: validSlotStart,
                  specialtyName,
                  careLocation, senderName, senderTitle,
                })
                : appointmentNoticeMessage({
                  patientName,
                  professionalName,
                  specialtyName,
                  slotStart: validSlotStart, careLocation, senderName, senderTitle,
                })
              const url = `https://web.whatsapp.com/send?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(message)}`
              whatsappFeedback = whatsappReservation.open(url)
                ? 'WhatsApp aberto com o aviso preparado. Confira e envie manualmente.'
                : 'A consulta foi salva, mas o WhatsApp não abriu. Use o botão de aviso sem reagendar.'
            }
          } catch {
            whatsappReservation?.cancel()
            whatsappFeedback = 'Consulta salva; não foi possível preparar o WhatsApp. Use o botão de aviso sem reagendar.'
          }
        } else {
          whatsappReservation?.cancel()
        }
      } else {
        whatsappReservation?.cancel()
      }
      if (prefillWaitingListId && appointmentId) {
        const completed = await getRpcService().completeWaitingListScheduling(
          prefillWaitingListId,
          appointmentId,
        )
        if (completed.status === 'error') {
          setAppointmentFeedback(
            'Agendamento criado, mas a baixa da fila não foi confirmada: ' +
              completed.error.message,
          )
          await load()
          return
        }
        setPrefillWaitingListId('')
      }
      if (prefillRenewalId && appointmentId) {
        const linked =
          await getRpcService().linkPrescriptionRenewalConsultAppointment(
            prefillRenewalId,
            appointmentId,
          )
        if (linked.status === 'error') {
          setAppointmentFeedback(
            'Agendamento criado, mas o vínculo com a Renovação de Receita não foi confirmado: ' +
              linked.error.message,
          )
          await load()
          return
        }
        setPrefillRenewalId('')
      }
      if (prefillReferralId && appointmentId) {
        const linked = await getRpcService().completeInterprofessionalReferralScheduling(
          prefillReferralId,
          appointmentId,
        )
        if (linked.status !== 'success') {
          setAppointmentFeedback(
            'Consulta salva, mas não foi possível concluir o vínculo com o encaminhamento: ' +
              (linked.status === 'error' ? linked.error.message : 'confirmação não recebida do banco.'),
          )
          await load()
          return
        }
        setPrefillReferralId('')
      }
      setAppointmentFeedback(locationWarning
        ? 'Agendamento criado, mas o local de atendimento não foi confirmado. Cadastre o endereço do profissional antes de enviar o WhatsApp.'
        : whatsappFeedback || 'Agendamento criado. Agenda recarregada do banco.')
      setAwaitingNextAppointmentChoice(!isProfessional)
      if (isProfessional) {
        setAppointmentPatientId('')
        setAppointmentPatientQuery('')
        setAppointmentPatients([])
        setSelectedSpecialtyId('')
        setSelectedSlotStart('')
        setAppointmentType('')
        setMovementKind('')
        setAppointmentNotes('')
      }
      await load()
    } else {
      whatsappReservation?.cancel()
      if (result.status === 'error') setAppointmentFeedback(result.error.message)
      else setAppointmentFeedback('Agendamento não confirmado no banco.')
    }
  }

  useEffect(() => {
    if (!isProfessional || !showScheduleForm || appointmentOrigin !== 'retorno_profissional') return
    document.getElementById('schedule-title')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [isProfessional, showScheduleForm, appointmentOrigin])

  function prepareProfessionalReturn(appointment: AgendaAppointment) {
    if (!isProfessional || !accessContext.professional_id) return
    if (embeddedHome) {
      navigate('/agenda', { state: { origin: 'professional_home_return', appointmentId: appointment.appointment_id, slotDate: appointmentDay(appointment.appointment_date) } })
      return
    }
    const ownSpecialty =
      effectiveSpecialties.find((item) => item.is_primary) ??
      effectiveSpecialties[0]
    if (!ownSpecialty) {
      setAppointmentFeedback('Nenhuma especialidade ativa foi encontrada para o retorno.')
      return
    }
    setShowRescheduleForm(false)
    setMovementKind('retorno')
    setShowScheduleForm(true)
    setAppointmentPatientId(appointment.patient_id)
    setAppointmentPatientQuery(appointment.patient_name)
    setSelectedSpecialtyId(ownSpecialty.specialty_id)
    setSelectedProfessionalId(accessContext.professional_id)
    setAppointmentType('Retorno')
    setAppointmentOrigin('retorno_profissional')
    setSelectedSlotStart('')
    setAppointmentFeedback(null)
  }

  // A Home encaminha para a agenda canônica; revalida a consulta no escopo do profissional.
  useEffect(() => {
    const source = location.state as { origin?: string; appointmentId?: string; slotDate?: string } | null
    const ownId = accessContext.professional_id
    if (embeddedHome || !isProfessional || !ownId || source?.origin !== 'professional_home_return' ||
        !source.appointmentId || !source.slotDate) return
    let active = true
    const sourceDate = source.slotDate
    const sourceId = source.appointmentId
    void loadAgenda(sourceDate, sourceDate, ownId).then((result) => {
      if (!active) return
      const appointment = result.status === 'success' ? result.data.find((item) =>
        item.appointment_id === sourceId && item.professional_id === ownId &&
        item.attendance_status === 'confirmado') : undefined
      if (!appointment) {
        setAppointmentFeedback('Consulta confirmada não localizada na sua agenda. Selecione novamente o atendimento.')
      } else {
        prepareProfessionalReturn(appointment)
      }
      navigate('/agenda', { replace: true, state: null })
    }).catch(() => {
      if (!active) return
      setAppointmentFeedback('Não foi possível consultar o atendimento para retorno.')
      navigate('/agenda', { replace: true, state: null })
    })
    return () => { active = false }
  }, [embeddedHome, isProfessional, accessContext.professional_id, location.state, loadAgenda, navigate])

  async function rescheduleGroupBlockedAppointment() {
    const source = navigationState
    const appointmentId = typeof source?.appointmentId === 'string' ? source.appointmentId : ''
    if (isProfessional || source?.origin !== 'agenda_block_remanejamento' ||
        source.groupParticipant !== true || !appointmentId || groupBlockBusy) return
    setGroupBlockBusy(true)
    setGroupBlockFeedback(null)
    const result = await getRpcService().reschedulePsychologyGroupParticipant(
      appointmentId, groupBlockTargetDate, 'Bloqueio de agenda',
    )
    if (result.status === 'success' && result.data.success) {
      const newAppointmentId = result.data.new_appointment_id
      const placeResult = newAppointmentId ? await getRpcService().getAppointmentCareLocation(newAppointmentId) : null
      const place = placeResult?.status === 'success' && placeResult.data &&
        typeof placeResult.data === 'object' && !Array.isArray(placeResult.data)
        ? placeResult.data as Record<string, unknown> : null
      const careLocation = typeof place?.care_location === 'string' ? place.care_location.trim() : ''
      const professionalId = typeof source?.professionalId === 'string' ? source.professionalId : ''
      const professionalName = catalogRows.find((row) => row.professional_id === professionalId)?.professional_name || ''
      const patientId = typeof source?.patientId === 'string' ? source.patientId : ''
      const patientName = typeof source?.patientName === 'string' ? source.patientName : ''
      const oldStart = typeof source?.originalStart === 'string' ? source.originalStart : ''
      if (newAppointmentId && patientId && patientName && oldStart && professionalName) {
        setLastRescheduledContact({
          patientId,
          appointmentId: newAppointmentId,
          kind: 'remanejamento',
          contact: {
            patientName, oldStart, newStart: result.data.new_appointment_start,
            professionalName, specialtyName: 'Psicologia', careLocation,
          },
        })
      }
      setGroupBlockFeedback(newAppointmentId && careLocation && patientId && professionalName && oldStart
        ? 'Participante remanejado. Confira e envie manualmente o aviso pelo WhatsApp antes de voltar à solicitação.'
        : 'Participante remanejado. O aviso está pendente de dados completos; consulte a ficha autorizada antes de contatar o paciente.')
      setPendingRemanejamentoRevision((current) => current + 1)
      await load()
    } else {
      setGroupBlockFeedback(result.status === 'error' ? result.error.message : 'Não foi possível confirmar o remanejamento do grupo.')
    }
    setGroupBlockBusy(false)
  }

  async function rescheduleAppointment() {
    if (isProfessional) {
      setAppointmentFeedback('Remarcações de consultas pertencem ao fluxo Administrativo.')
      return
    }
    if (!['remarcacao', 'remanejamento'].includes(movementKind) || !validReschedulableId || !rescheduleProfessionalId || !validRescheduleSlotStart) {
      setAppointmentFeedback('Selecione o tipo de movimentação, o agendamento e o novo horário.')
      return
    }
    const previous = reschedulableAppointments.find((item) => item.appointment_id === validReschedulableId)
    if (rescheduleOrigin === 'faltoso' && (
      !previous || previous.professional_id !== rescheduleProfessionalId ||
      previous.patient_id !== appointmentPatientId
    )) {
      setAppointmentFeedback('Remarcação de faltoso deve manter o paciente e o profissional da consulta original.')
      return
    }
    const patientId = appointmentPatientId
    const newSlotStart = validRescheduleSlotStart
    setLastRescheduledContact(null)
    setAppointmentFeedback('Remarcando agendamento no banco…')
    const result = await getRpcService().rescheduleAppointment({
      appointmentId: validReschedulableId,
      newProfessionalId: rescheduleProfessionalId,
      newSlotStart: validRescheduleSlotStart,
      reason: rescheduleReason.trim(),
      origin: movementKind === 'remanejamento' ? 'alteracao_agenda'
        : rescheduleOrigin === 'faltoso' ? 'faltoso' : 'manual',
      newNotes: rescheduleNotes.trim(),
    })
    if (result.status === 'success') {
      const response = result.data && typeof result.data === 'object' && !Array.isArray(result.data)
        ? result.data as Record<string, unknown> : null
      const newAppointmentId = typeof response?.new_appointment_id === 'string' ? response.new_appointment_id : ''
      const locationResult = newAppointmentId ? await getRpcService().getAppointmentCareLocation(newAppointmentId) : null
      const locationData = locationResult?.status === 'success' && locationResult.data &&
        typeof locationResult.data === 'object' && !Array.isArray(locationResult.data)
        ? locationResult.data as Record<string, unknown> : null
      const careLocation = typeof locationData?.care_location === 'string' ? locationData.care_location.trim() : ''
      const newProfessional = catalogRows.find((row) =>
        row.professional_id === rescheduleProfessionalId &&
        (!selectedSpecialtyId || row.specialty_id === selectedSpecialtyId))
        ?? catalogRows.find((row) => row.professional_id === rescheduleProfessionalId)
      if (previous && patientId && newProfessional?.professional_name && newProfessional.specialty_name) {
        setLastRescheduledContact({
          patientId,
          appointmentId: newAppointmentId,
          kind: movementKind === 'remanejamento' ? 'remanejamento' : 'remarcacao',
          contact: { patientName: previous.patient_name, oldStart: previous.appointment_date,
            newStart: newSlotStart, careLocation,
            professionalName: newProfessional.professional_name,
            specialtyName: newProfessional.specialty_name },
        })
      }
      setAppointmentFeedback(previous && patientId && (!newProfessional?.professional_name || !newProfessional.specialty_name)
        ? 'Movimentação salva. Identificação do profissional indisponível; confira o cadastro antes de preparar o aviso.'
        : previous && patientId
        ? careLocation
          ? 'Movimentação registrada. Confira o WhatsApp de alteração antes de enviar.'
          : 'Movimentação registrada. O aviso de alteração está pendente: confirme o endereço do novo atendimento e tente preparar a mensagem novamente.'
        : 'Movimentação registrada, mas não foi possível recuperar os dados da consulta anterior para o aviso. Consulte o histórico antes de contatar o paciente.')
      setShowRescheduleForm(false)
      setPendingRemanejamentoRevision((current) => current + 1)
      setSelectedReschedulableId('')
      setRescheduleReason('')
      setRescheduleOrigin('')
      setRescheduleNotes('')
      setSelectedRescheduleSlotStart('')
      await load()
    } else if (result.status === 'error') setAppointmentFeedback(result.error.message)
  }

  useEffect(() => {
    const id = familyRescheduledNotice ? 'agenda-family-movement-notice'
      : lastRescheduledContact ? 'agenda-movement-notice' : ''
    if (id) document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [lastRescheduledContact, familyRescheduledNotice])

  async function retryRescheduleNoticeLocation() {
    if (!lastRescheduledContact?.appointmentId || rescheduleNoticeBusy) return
    setRescheduleNoticeBusy(true)
    const result = await getRpcService().getAppointmentCareLocation(lastRescheduledContact.appointmentId)
    const record = result.status === 'success' && result.data &&
      typeof result.data === 'object' && !Array.isArray(result.data)
      ? result.data as Record<string, unknown> : null
    const careLocation = typeof record?.care_location === 'string' ? record.care_location.trim() : ''
    if (careLocation) {
      setLastRescheduledContact((previous) => previous ? {
        ...previous, contact: { ...previous.contact, careLocation },
      } : null)
      setAppointmentFeedback('Local confirmado. Confira a mensagem de alteração antes de enviar.')
    } else setAppointmentFeedback('O endereço desta consulta ainda não está confirmado no banco. Regularize o local antes de enviar.')
    setRescheduleNoticeBusy(false)
  }

  async function selectFamilyRescheduleDate(professional: string, targetDate: string) {
    setFamilyRescheduleDate(targetDate)
    setFamilyRescheduleStart('')
    setFamilyRescheduleSlots([])
    if (!targetDate) return
    const result = await getRpcService().getAvailableAppointmentSlots(professional, targetDate)
    if (result.status === 'success') setFamilyRescheduleSlots(result.data)
    else if (result.status === 'error') setAppointmentFeedback(result.error.message)
  }

  async function openFamilyNotice(item: Record<string, unknown>) {
    const digits = String(item.family_phone ?? '').replace(/\D/g, '')
    const national = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits
    if (!/^[1-9][0-9]{9,10}$/.test(national)) {
      setAppointmentFeedback('Cadastre um telefone válido para este familiar.')
      return
    }
    const phone = `55${national}`
    setAppointmentFeedback(null)
    try {
      const locationResult = await getRpcService().getProfessionalCareLocation(String(item.professional_id))
      if (locationResult.status !== 'success') {
        throw new Error(locationResult.status === 'error'
          ? locationResult.error.message : 'Endereço da Psicologia não confirmado.')
      }
      const location = locationResult.data && typeof locationResult.data === 'object'
        && !Array.isArray(locationResult.data)
        ? locationResult.data as Record<string, unknown> : null
      const careLocation = typeof location?.care_location === 'string' ? location.care_location.trim() : ''
      const message = await prepareFamilyPsychologyReminder({
        appointmentId: String(item.appointment_id),
        patientName: String(item.family_name ?? 'Familiar'),
        professionalName: String(item.professional_name ?? 'Psicologia'),
        appointmentDate: String(item.appointment_date),
        careLocation,
        senderName: accessContext.real_identity.full_name?.trim()
          || accessContext.full_name?.trim() || accessContext.username,
        senderTitle: accessContext.function_title?.trim()
          || accessContext.real_identity.function_title?.trim()
          || accessContext.primary_context.name?.trim() || 'Equipe CAPO',
      })
      const url = `https://web.whatsapp.com/send?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(message)}`
      if (!openCapoWhatsAppTab(url)) {
        setAppointmentFeedback('O WhatsApp não abriu. Autorize pop-ups e tente novamente; a mensagem não foi enviada automaticamente.')
      } else {
        setAppointmentFeedback('WhatsApp aberto com o link individual de confirmação. Confira e envie manualmente.')
      }
    } catch (error) {
      setAppointmentFeedback(error instanceof Error ? error.message : 'Não foi possível preparar o link do familiar.')
    }
  }

  async function registerFamilyPrevisitContact(item: Record<string, unknown>) {
    const appointmentId = String(item.appointment_id)
    const outcome = previsitOutcomes[appointmentId]
    if (!outcome || previsitBusyId) return
    setPrevisitBusyId(appointmentId)
    const client = getSupabaseClient() as unknown as {
      rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>
    }
    try {
      const { data, error } = await client.rpc('register_family_psychology_previsit_contact_for_interface', {
        p_appointment_id: appointmentId, p_result: outcome,
      })
      if (error || !(data && typeof data === 'object' && (data as { success?: boolean }).success)) {
        setPrevisitFeedback(error?.message ?? 'O banco não confirmou o aviso familiar.')
      } else {
        setPrevisitFeedback('Aviso registrado sem modificar a presença.')
        setFamilyPsychologyCards((current) => current.map((row) =>
          String(row.appointment_id) === appointmentId ? { ...row, last_notice_result: outcome } : row))
      }
    } catch {
      setPrevisitFeedback('Não foi possível registrar o aviso familiar.')
    } finally {
      setPrevisitBusyId(null)
    }
  }

  function prepareFamilyReschedule(appointmentId: string) {
    setFamilyRescheduleId(appointmentId)
    setFamilyRescheduleDate('')
    setFamilyRescheduleSlots([])
    setFamilyRescheduleStart('')
    setFamilyRescheduleReason('')
  }

  async function applyFamilyReschedule(professional: string) {
    if (!familyRescheduleId || !familyRescheduleStart || familyRescheduleBusy || isProfessional) return
    const previousFamily = familyPsychologyCards.find((row) => String(row.appointment_id) === familyRescheduleId)
    const previousStart = String(previousFamily?.appointment_date ?? '')
    const familyName = String(previousFamily?.family_name ?? '')
    const familyPhone = String(previousFamily?.family_phone ?? '').replace(/\D/g, '')
    const newStart = familyRescheduleStart
    setFamilyRescheduledNotice(null)
    setFamilyRescheduleBusy(true)
    const result = await getRpcService().rescheduleFamilyPsychologyAppointment(
      familyRescheduleId, professional, familyRescheduleStart, familyRescheduleReason,
    )
    if (result.status === 'success') {
      // Agendamento familiar tem tabela própria; consultar o local real do profissional, não a RPC de paciente.
      const lookup = await getRpcService().getProfessionalCareLocation(professional)
      const place = lookup?.status === 'success' && lookup.data && typeof lookup.data === 'object' && !Array.isArray(lookup.data)
        ? lookup.data as Record<string, unknown> : null
      const careLocation = typeof place?.care_location === 'string' ? place.care_location.trim() : ''
      const familyProfessionalName = String(previousFamily?.professional_name ?? '').trim()
        || catalogRows.find((row) => row.professional_id === professional)?.professional_name || ''
      if (previousStart && familyName && familyProfessionalName) {
        setFamilyRescheduledNotice({
          professionalId: professional, phone: familyPhone, kind: 'remarcacao',
          contact: { patientName: familyName, oldStart: previousStart, newStart, careLocation,
            professionalName: familyProfessionalName, specialtyName: 'Psicologia' },
        })
      }
      setAppointmentFeedback(familyProfessionalName
        ? 'Consulta do familiar remarcada; histórico preservado. Confira o aviso específico de remarcação antes de concluir.'
        : 'Consulta do familiar remarcada. Aviso pendente: não foi possível confirmar o nome da psicóloga no cadastro.')
      setFamilyRescheduleId('')
      setFamilyRescheduleSlots([])
      setFamilyRescheduleStart('')
      setPendingRemanejamentoRevision((current) => current + 1)
      await load()
    } else if (result.status === 'error') setAppointmentFeedback(result.error.message)
    setFamilyRescheduleBusy(false)
  }

  async function retryFamilyRescheduleNoticeLocation() {
    if (!familyRescheduledNotice?.professionalId || rescheduleNoticeBusy) return
    setRescheduleNoticeBusy(true)
    const result = await getRpcService().getProfessionalCareLocation(familyRescheduledNotice.professionalId)
    const row = result.status === 'success' && result.data && typeof result.data === 'object' && !Array.isArray(result.data)
      ? result.data as Record<string, unknown> : null
    const careLocation = typeof row?.care_location === 'string' ? row.care_location.trim() : ''
    if (careLocation) setFamilyRescheduledNotice((old) => old ? {
      ...old, contact: { ...old.contact, careLocation },
    } : null)
    else setAppointmentFeedback('O novo local do atendimento familiar ainda não está confirmado. Não envie mensagem com endereço incompleto.')
    setRescheduleNoticeBusy(false)
  }

  function openFamilyRescheduledWhatsApp() {
    if (!familyRescheduledNotice?.contact.careLocation) return
    const digits = familyRescheduledNotice.phone
    if (digits.length < 10) {
      setAppointmentFeedback('Familiar sem telefone válido cadastrado. Confirme o contato próprio do familiar antes de avisar.')
      return
    }
    const phone = digits.startsWith('55') ? digits : `55${digits}`
    const message = movementWhatsAppMessage('remarcacao', {
      ...familyRescheduledNotice.contact,
      senderName: accessContext.real_identity.full_name?.trim() || accessContext.full_name?.trim() || accessContext.username,
      senderTitle: accessContext.function_title?.trim() || accessContext.real_identity.function_title?.trim()
        || accessContext.primary_context.name?.trim() || 'Equipe CAPO',
    })
    if (!openCapoWhatsAppTab(`https://web.whatsapp.com/send?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(message)}`))
      setAppointmentFeedback('O navegador não conseguiu abrir o WhatsApp. Autorize a aba e tente novamente.')
  }

  function prepareCancellation(appointmentId: string) {
    setCancelAppointmentId(appointmentId)
    setCancelReason('')
    setAppointmentFeedback(null)
  }

  async function cancelAppointment() {
    if (!cancelAppointmentId || busyAppointmentId) return
    const reason = cancelReason.trim()
    if (reason.length < 5) {
      setAppointmentFeedback('Informe o motivo do cancelamento com pelo menos 5 caracteres.')
      return
    }

    setBusyAppointmentId(cancelAppointmentId)
    setAppointmentFeedback('Cancelando agendamento no banco...')
    let cancelled = false
    let cancellationError = ''
    if (familyPsychologyCards.some((item) => String(item.appointment_id) === cancelAppointmentId)) {
      const client = getSupabaseClient() as unknown as {
        rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>
      }
      try {
        const { data, error } = await client.rpc('update_family_psychology_attendance_for_interface', {
          p_appointment_id: cancelAppointmentId, p_action: 'cancelado', p_reason: reason, p_notes: null,
        })
        cancelled = !error && !!data && typeof data === 'object' && (data as { success?: boolean }).success === true
        cancellationError = error?.message ?? 'O banco não confirmou o cancelamento familiar.'
      } catch {
        cancellationError = 'Falha ao cancelar atendimento familiar.'
      }
    } else {
      const result = await getRpcService().updateAppointmentAttendance({
        appointmentId: cancelAppointmentId, action: 'cancelado', notes: '', reason,
      })
      cancelled = result.status === 'success'
      cancellationError = result.status === 'error' ? result.error.message : 'Cancelamento não confirmado.'
    }

    if (cancelled) {
      setCancelAppointmentId('')
      setCancelReason('')
      setAppointmentFeedback('Agendamento cancelado. Agenda recarregada do banco.')
      if (professionalId) await loadProfessionalConsultation()
      else await load()
    } else {
      setAppointmentFeedback(
        cancellationError || 'O cancelamento não retornou confirmação.',
      )
    }
    setBusyAppointmentId(null)
  }

  function individualAppointment(id: string) {
    const row = state.status === 'success' ? state.data.find(item => item.appointment_id === id) : undefined
    const slot = scheduleGrid.status === 'success' ? scheduleGrid.data.find(item => item.appointment_id === id) : undefined
    const source = row ?? slot
    return source && source.professional_id === accessContext.professional_id &&
      ['primeiro_capo','primeiro_especialidade','primeira_consulta','retorno'].includes(String(source.appointment_type).toLowerCase()) &&
      !familyPsychologyCards.some(item => String(item.appointment_id) === id) &&
      !psychologyGroupSessions.some(session => session.participants.some(person => person.appointment_id === id)) ? source : undefined
  }

  function ownArtetherapySession(id: string) {
    return psychologyGroupSessions.find(session =>
      session.professional_id === accessContext.professional_id &&
      session.name.toLowerCase().replace(/\s+/g, '') === 'arteterapia' &&
      session.participants.some(person => person.appointment_id === id))
  }

  async function runGroupFollowup(id: string) {
    const client = getSupabaseClient() as unknown as {
      rpc: (name: string, args: Record<string, unknown>) => Promise<{data: unknown; error: {message?: string} | null}>
    }
    try {
      const {data,error} = await client.rpc('capo_scheilla_artetherapy_followup', {p_appointment_id:id})
      const result = data as {status?: string} | null
      if (!error && (result?.status === 'scheduled' || result?.status === 'existing')) {
        setPendingGroupReturn(null)
        setGroupContinuityFeedback(result.status === 'scheduled' ? 'Próxima Arteterapia agendada.' : 'Já existe retorno agendado; nenhuma duplicidade criada.')
      } else {
        setPendingGroupReturn(id)
        setGroupContinuityFeedback(error?.message ?? 'Próxima sessão indisponível. A presença foi registrada; encaminhe ao Administrativo.')
      }
    } catch {
      setPendingGroupReturn(id)
      setGroupContinuityFeedback('Presença registrada; falha de comunicação ao agendar próxima sessão.')
    }
  }

  async function runIndividualFollowup(id: string, days?: number, specific?: string, request = false, family = false) {
    const client = getSupabaseClient() as unknown as {
      rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: {message?: string} | null }>
    }
    setPendingIndividualReturn(id)
    setReturnPeriodDialog(true)
    try {
      const {data,error} = await client.rpc(family || (isScheillaFlow && familyPsychologyCards.some(item => String(item.appointment_id) === id)) ? 'capo_scheilla_family_continuity' : isDaniloFlow ? 'capo_danilo_individual_continuity' : 'capo_scheilla_individual_continuity', {p_appointment_id:id,p_interval_days:days ?? null,p_specific_start:specific ?? null,p_request_reschedule:request})
      const result = data as {status?: string; interval_days?: number; appointment_id?: string; appointment_date?: string; target?: string} | null
      if (error || !result) {
        const message = error?.message ?? 'Retorno não confirmado. Tente novamente.'
        setIndividualFeedback(request && /[Nn]ão existe retorno para remarcar/.test(message)
          ? 'Não existe retorno futuro para remarcar. Escolha Semanal, Quinzenal ou Data específica para programar o próximo atendimento; a presença já registrada permanece preservada.'
          : message)
        return
      }
      setContinuityResult(result)
      if (result.status === 'requested') {
        setIndividualFeedback('Solicitação de remarcação enviada ao Administrativo. Consulta preservada.')
        setReturnPeriodDialog(false)
        setPendingIndividualReturn(null)
      } else if (result.status === 'choose_interval') {
        setIndividualFeedback('Escolha a programação do acompanhamento.')
      } else if (result.status === 'unavailable') {
        setIndividualFeedback('Horário indisponível. Escolha uma data específica.')
      } else if (result.status === 'existing_mismatch') {
        setContinuitySpecific(false)
        const expected = result.target ? new Date(result.target).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}) : 'mesmo dia da semana e horário'
        setIndividualFeedback('Atenção: consulta existente fora da periodicidade. Retorno previsto: ' + expected + '. A consulta existente foi preservada. Utilize Remarcar para regularizar com o Administrativo.')
      } else if (result.status === 'scheduled' || result.status === 'existing') {
        setContinuitySpecific(false)
        setIndividualFeedback(result.status === 'scheduled' ? 'Próximo retorno agendado.' : 'Retorno já programado.')
      } else {
        setIndividualFeedback('Retorno não confirmado.')
      }
    } catch {
      setIndividualFeedback('Falha de comunicação. Presença registrada; verifique o retorno.')
    }
  }

  async function loadContinuitySlots(date: string) {
    const request = ++continuitySlotRequest.current
    setContinuityDate(date)
    setContinuitySlot('')
    setContinuitySlots([])
    if (!date || !accessContext.professional_id) return
    const result = await getRpcService().getAvailableAppointmentSlots(accessContext.professional_id, date)
    if (isDaniloFlow && request !== continuitySlotRequest.current) return
    if (result.status === 'success') {
      const origin = isDaniloFlow && pendingIndividualReturn
        ? individualAppointment(pendingIndividualReturn)
        : undefined
      const start = origin && ('appointment_date' in origin ? origin.appointment_date : origin.slot_start)
      const earliest = Math.max(start ? Date.parse(start) : -Infinity,
        accessContext.is_homologation_account ? -Infinity : Date.now())
      const available = isDaniloFlow
        ? result.data.filter(slot => Date.parse(slot.slot_start) > earliest)
        : result.data
      setContinuitySlots(available)
      if (isDaniloFlow && !available.length) setIndividualFeedback('Nenhum horário disponível nesta data.')
    } else if (isDaniloFlow && result.status === 'empty') {
      setIndividualFeedback('Nenhum horário disponível nesta data.')
    } else setIndividualFeedback('Não foi possível consultar as vagas desta data.')
  }

  function closeContinuity() {
    if (isDaniloFlow) {
      continuitySlotRequest.current++
      setContinuityDate('')
      setContinuitySlots([])
      setContinuitySlot('')
    }
    setReturnPeriodDialog(false)
    setPendingIndividualReturn(null)
    setContinuityResult(null)
    setContinuitySpecific(false)
    setIndividualFeedback('')
  }

    async function updateAttendance(appointmentId: string, action: string) {
    if (busyAppointmentId) return
    setBusyAppointmentId(appointmentId)
    setAppointmentFeedback('Atualizando atendimento no banco...')
    // Familiar tem identificador e função de atendimento próprios.
    // Nunca encaminhar o ID familiar à RPC de paciente, nem abrir a ficha oncológica de origem.
    const familyAppointment = familyPsychologyCards.find((item) =>
      String(item.appointment_id) === appointmentId)
    if (familyAppointment) {
      const client = getSupabaseClient() as unknown as {
        rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string } | null }>
      }
      try {
        const { data, error } = await client.rpc('update_family_psychology_attendance_for_interface', {
          p_appointment_id: appointmentId, p_action: action,
          p_reason: attendanceReason.trim() || null, p_notes: attendanceNotes.trim() || null,
        })
        if (error || !(data && typeof data === 'object' && (data as { success?: boolean }).success)) {
          setAppointmentFeedback(error?.message ?? 'O banco não confirmou o atendimento familiar.')
        } else {
          setAttendanceOverrides((current) => ({ ...current, [appointmentId]: action }))
          setFamilyPsychologyCards((current) => current.map((item) =>
            String(item.appointment_id) === appointmentId ? { ...item, attendance_status: action } : item))
          setAttendanceNotes('')
          setAttendanceReason('')
          setAppointmentFeedback(action === 'faltou'
            ? 'Falta familiar registrada. Atendimento permanece vinculado ao familiar.'
            : 'Presença do familiar registrada. Não abrir ficha do paciente de origem.')
          if (isScheillaFlow && action === 'confirmado') {
            setContinuityResult(null)
            setContinuitySpecific(false)
            setContinuityDate('')
            setContinuitySlots([])
            setContinuitySlot('')
            await runIndividualFollowup(appointmentId, undefined, undefined, false, true)
          }
          await load()
        }
      } catch {
        setAppointmentFeedback('Falha de comunicação ao registrar atendimento do familiar.')
      } finally {
        setBusyAppointmentId(null)
      }
      return
    }
    // Homologação da Assistência Social: a seleção de um NOVO paciente de teste
    // para iniciar atendimento deve atualizar o contexto técnico para esse paciente.
    // A lista de opções do backend comprova que é paciente de teste. Nunca ampliar
    // a proteção global de escrita nem aceitar pacientes reais neste fluxo.
    const testContext = accessContext.homologation_context
    if (action === 'confirmado' && accessContext.is_homologation_account &&
        testContext?.enabled && testContext.role_code === 'profissional' &&
        testContext.specialty_name === 'Assistência Social') {
      const appointment = (state.status === 'success'
        ? state.data.find(item => item.appointment_id === appointmentId)
        : undefined)
      const slot = scheduleGrid.status === 'success'
        ? scheduleGrid.data.find(item => item.appointment_id === appointmentId)
        : undefined
      const patientId = appointment?.patient_id ?? slot?.patient_id
      if (!patientId) {
        setAppointmentFeedback('Não foi possível identificar o paciente da consulta para iniciar o atendimento.')
        setBusyAppointmentId(null)
        return
      }
      if (testContext.test_patient_id !== patientId) {
        const options = await getRpcService().getHomologationOptions()
        if (options.status !== 'success' ||
            !options.data.test_patients.some(patient => patient.patient_id === patientId) ||
            !testContext.professional_id || !testContext.specialty_id ||
            testContext.professional_id !== accessContext.professional_id) {
          setAppointmentFeedback('Atendimento bloqueado pelo isolamento da homologação. Selecione um paciente de teste autorizado no contexto de manutenção.')
          setBusyAppointmentId(null)
          return
        }
        const switched = await getRpcService().setHomologationContext({
          roleCode: 'profissional',
          professionalId: testContext.professional_id,
          specialtyId: testContext.specialty_id,
          testPatientId: patientId,
          reason: 'Início de atendimento da Assistência Social: selecionar paciente de teste da consulta na homologação.',
        })
        if (switched.status !== 'success') {
          setAppointmentFeedback(switched.status === 'error'
            ? 'Não foi possível selecionar o paciente de teste: ' + switched.error.message
            : 'O contexto de homologação não confirmou a seleção do paciente.')
          setBusyAppointmentId(null)
          return
        }
      }
    }
    const result = await getRpcService().updateAppointmentAttendance({
      appointmentId,
      action,
      notes: attendanceNotes.trim(),
      reason: attendanceReason.trim(),
    })
    if (result.status === 'success') {
      setAttendanceOverrides((current) => ({ ...current, [appointmentId]: action }))
      setAttendanceNotes('')
      setAttendanceReason('')
      const individualSource = hasIndividualContinuity && action === 'confirmado' ? individualAppointment(appointmentId) : undefined
      const isIndividualFollowup = Boolean(individualSource)
      if (individualSource) {
        setShowScheduleForm(false)
        if (isDaniloFlow) continuitySlotRequest.current++
        setContinuityResult(null)
        setContinuitySpecific(false)
        setContinuityDate('')
        setContinuitySlots([])
        setContinuitySlot('')
        await runIndividualFollowup(appointmentId)
      }
      const groupSession = isScheillaFlow && action === 'confirmado' ? ownArtetherapySession(appointmentId) : undefined
      if (groupSession) {
        const source = state.status === 'success' ? state.data.find(item => item.appointment_id === appointmentId) : undefined
        setGroupDecision({ id: appointmentId, date: groupSession.date, source })
      }
      const reloaded = await load()
      if (reloaded.status === 'error') {
        setAppointmentFeedback('Atendimento registrado, mas a recarga da agenda falhou: ' + reloaded.error.message)
      } else {
        setAppointmentFeedback('Atendimento atualizado. Agenda recarregada do banco.')
        if (action === 'confirmado' && onConfirmed && !isIndividualFollowup && !groupSession) {
          const confirmedAppointment =
            (reloaded.status === 'success'
              ? reloaded.data.find((appointment) => appointment.appointment_id === appointmentId)
              : undefined) ??
            (state.status === 'success'
              ? state.data.find((appointment) => appointment.appointment_id === appointmentId)
              : undefined)

          if (confirmedAppointment) {
            onConfirmed(confirmedAppointment)
          } else if (scheduleGrid.status === 'success') {
            const slot = scheduleGrid.data.find(
              (item) => item.appointment_id === appointmentId,
            )
            if (slot?.patient_id && slot.patient_name) {
              onConfirmed({
                appointment_id: appointmentId,
                patient_id: slot.patient_id,
                patient_name: slot.patient_name,
                patient_number: null,
                professional_id: slot.professional_id,
                professional_name: slot.professional_name,
                specialty_name: null,
                appointment_date: slot.slot_start,
                appointment_end: slot.slot_end,
                appointment_type: slot.appointment_type ?? 'atendimento',
                attendance_status: 'confirmado',
                general_notes: null,
                rescheduled_from_id: null,
                reschedule_reason: null,
                reschedule_origin: null,
              })
            }
          }
        }
      }
    } else {
      setAppointmentFeedback(result.status === 'error' ? result.error.message : 'A atualização não retornou confirmação.')
    }
    setBusyAppointmentId(null)
  }

  useEffect(() => {
    if (isProfessional || !canAccess) return
    let active = true
    setSchedulingCatalog(loadingState())
    void getRpcService().getSchedulingCatalog().then((result) => {
      if (active) setSchedulingCatalog(result)
    })
    return () => { active = false }
  }, [canAccess, isProfessional])

  useEffect(() => {
    if (!canAccess || (isProfessional && !professionalId)) return
    const requestId = ++requestSequence.current
    void loadAgenda(startDate, endDate, professionalId).then((nextState) => {
      if (requestId === requestSequence.current) setState(nextState)
    })
    return () => {
      requestSequence.current += 1
    }
  }, [
    canAccess,
    endDate,
    isProfessional,
    loadAgenda,
    professionalId,
    startDate,
  ])

  useEffect(() => {
    if (!canAccess || (isProfessional && !professionalId)) {
      setScheduleGrid({ status: 'empty' })
      return
    }
    let active = true
    setScheduleGrid(loadingState())
    // NULL representa 'Todos os profissionais' nos perfis com acesso geral.
    void getRpcService()
      .getAgendaScheduleGrid(startDate, endDate, professionalId)
      .then((nextState) => {
        if (active) setScheduleGrid(nextState)
      })
    return () => {
      active = false
    }
  }, [canAccess, endDate, isProfessional, professionalId, startDate])

  useEffect(() => {
    const stateValue = location.state && typeof location.state === 'object'
      ? location.state as Record<string, unknown> : null
    if (isProfessional || stateValue?.origin !== 'patient_link_cancellation') {
      setPatientLinkGroupContext(null)
      return
    }
    const id = typeof stateValue.appointmentId === 'string' ? stateValue.appointmentId : ''
    if (!id) return
    let active = true
    setPatientLinkGroupContext(null)
    void getRpcService().getNoShowGroupContext(id).then(result => {
      if (!active) return
      setPatientLinkGroupContext({
        appointmentId: id,
        isGroup: result.status === 'success' && result.data.is_group,
        groupId: result.status === 'success' ? result.data.group_id : null,
        professionalId: result.status === 'success' ? result.data.professional_id : '',
        attendanceStatus: result.status === 'success' ? result.data.attendance_status : '',
        error: result.status === 'error' ? result.error.message
          : result.status === 'success' ? null : 'Não foi possível identificar a modalidade da consulta.',
      })
    }).catch((err: unknown) => {
      if (active) setPatientLinkGroupContext({appointmentId:id,isGroup:false,groupId:null,
        professionalId:'',attendanceStatus:'',error:err instanceof Error ? err.message : 'Falha ao consultar consulta cancelada.'})
    })
    return () => {active=false}
  }, [isProfessional, location.state])

  useEffect(() => {
    const stateValue = location.state && typeof location.state === 'object'
      ? location.state as Record<string, unknown> : null
    if (isProfessional || stateValue?.origin !== 'patient_link_cancellation' ||
      schedulingCatalog.status !== 'success') return
    const linkId = typeof stateValue.appointmentId === 'string' ? stateValue.appointmentId : ''
    if (!patientLinkGroupContext || patientLinkGroupContext.appointmentId !== linkId ||
        patientLinkGroupContext.error || patientLinkGroupContext.isGroup) return
    const patientId = typeof stateValue.patientId === 'string' ? stateValue.patientId : ''
    const appointmentId = typeof stateValue.appointmentId === 'string' ? stateValue.appointmentId : ''
    if (!patientId || !appointmentId) return
    let active = true
    setShowScheduleForm(true)
    setShowRescheduleForm(false)
    setAwaitingNextAppointmentChoice(false)
    setAppointmentPatientId(patientId)
    setAppointmentPatientQuery('')
    setAppointmentPatients([])
    setSelectedSpecialtyId('')
    setSelectedProfessionalId('')
    setSelectedSlotStart('')
    setAppointmentOrigin('cancelamento_link_paciente')
    setExistingAppointmentWarning(null)
    setAdditionalAppointmentApproval('')
    setPatientLinkCancelledSourceId(appointmentId)
    setAppointmentFeedback('Consultando os dados da consulta cancelada para preparar um novo agendamento…')
    void (async () => {
      const rpc = getRpcService()
      const [patient, history] = await Promise.all([
        rpc.getPatientForEdit(patientId),
        rpc.getPatientAppointmentHistory(patientId, 100, 0),
      ])
      if (!active) return
      const patientRow = patient.status === 'success'
        ? Array.isArray(patient.data) ? patient.data[0] : patient.data : null
      const patientName = patientRow && typeof patientRow === 'object' &&
        typeof (patientRow as Record<string, unknown>).full_name === 'string'
        ? (patientRow as Record<string, string>).full_name : ''
      if (!patientName || history.status !== 'success') {
        setAppointmentPatientId('')
        setAppointmentFeedback('Não foi possível validar o paciente e a consulta cancelada. Consulte o cadastro antes de agendar.')
        return
      }
      const original = history.data.find((item) => item.appointment_id === appointmentId && item.attendance_status === 'cancelado')
      if (!original) {
        setAppointmentPatientId('')
        setAppointmentFeedback('Consulta cancelada não localizada no histórico autorizado. Nenhum novo agendamento foi iniciado.')
        return
      }
      const candidates = schedulingCatalogRows(schedulingCatalog.data).filter((row) =>
        row.professional_name === original.professional_name &&
        row.specialty_name === original.specialty_name)
      setAppointmentPatientQuery(patientName)
      setAppointmentType(original.appointment_type === 'retorno' ? 'Retorno'
        : original.appointment_type === 'primeiro_capo' ? 'Primeiro atendimento no CAPO'
        : original.appointment_type === 'primeiro_especialidade' ? 'Primeiro atendimento na especialidade'
        : '')
      if (candidates.length === 1) {
        setSelectedSpecialtyId(candidates[0].specialty_id)
        setSelectedProfessionalId(candidates[0].professional_id)
      }
      setAppointmentFeedback(candidates.length === 1
        ? `Consulta anterior cancelada preservada no histórico. Escolha a nova data e o horário de ${original.specialty_name}.`
        : 'Paciente selecionado. Escolha a especialidade e o profissional; a agenda anterior não está disponível ou não é única no catálogo atual.')
    })().catch(() => {
      if (active) {
        setAppointmentPatientId('')
        setAppointmentFeedback('Falha ao consultar os dados do cancelamento. Tente novamente pela ficha do paciente.')
      }
    })
    return () => { active = false }
  }, [isProfessional, location.state, schedulingCatalog, patientLinkGroupContext])

  useEffect(() => {
    const stateValue =
      location.state && typeof location.state === 'object'
        ? location.state as Record<string, unknown>
        : null
    const patientId =
      typeof stateValue?.patientId === 'string' ? stateValue.patientId : ''
    const patientName =
      typeof stateValue?.patientName === 'string' ? stateValue.patientName : ''
    let specialtyId =
      typeof stateValue?.specialtyId === 'string' ? stateValue.specialtyId : ''
    const requestedProfessionalId =
      typeof stateValue?.professionalId === 'string'
        ? stateValue.professionalId
        : ''
    const requestedAppointmentId =
      typeof stateValue?.appointmentId === 'string'
        ? stateValue.appointmentId
        : ''
    const waitingListId =
      typeof stateValue?.waitingListId === 'string' ? stateValue.waitingListId : ''
    const renewalId =
      typeof stateValue?.renewalId === 'string' ? stateValue.renewalId : ''
    const referralId =
      typeof stateValue?.referralId === 'string' ? stateValue.referralId : ''
    const origin = typeof stateValue?.origin === 'string' ? stateValue.origin : ''
    if (origin === 'patient_link_cancellation' || origin === 'family_link_cancellation') return
    const requestedSlotDate =
      typeof stateValue?.slotDate === 'string' ? stateValue.slotDate : ''
    const requestedSlotStart =
      typeof stateValue?.slotStart === 'string' ? stateValue.slotStart : ''

    // A Home administrativa consulta a agenda filtrada do profissional, sem criar agendamento.
    if (origin === 'home_professional_schedule' && requestedProfessionalId && requestedSlotDate) {
      setShowScheduleForm(false)
      setShowRescheduleForm(false)
      setView('day')
      setConsultationStartDate(requestedSlotDate)
      setConsultationEndDate(requestedSlotDate)
      setAnchorDate(requestedSlotDate)
      setSelectedProfessionalId(requestedProfessionalId)
      return
    }

    // Histórico do paciente abre o dia da consulta sem iniciar novo agendamento.
    if (origin === 'patient_appointment_history' && requestedAppointmentId && requestedSlotDate) {
      setShowScheduleForm(false)
      setShowRescheduleForm(false)
      setView('day')
      setConsultationStartDate(requestedSlotDate)
      setConsultationEndDate(requestedSlotDate)
      setAnchorDate(requestedSlotDate)
      setAppointmentFeedback(null)
      if (requestedProfessionalId && !isProfessional) setSelectedProfessionalId(requestedProfessionalId)
      return
    }

    if (isProfessional) return

    if (
      origin === 'home_previsit_appointment' &&
      requestedAppointmentId && requestedProfessionalId && requestedSlotDate
    ) {
      setShowScheduleForm(false)
      setShowRescheduleForm(false)
      setSelectedProfessionalId(requestedProfessionalId)
      setConsultationStartDate(requestedSlotDate)
      setConsultationEndDate(requestedSlotDate)
      setAnchorDate(requestedSlotDate)
      setAppointmentFeedback(null)
      return
    }

    if (
      origin === 'home_cancel_appointment' &&
      requestedAppointmentId &&
      requestedProfessionalId &&
      requestedSlotDate
    ) {
      setShowScheduleForm(false)
      setShowRescheduleForm(false)
      setSelectedProfessionalId(requestedProfessionalId)
      setConsultationStartDate(requestedSlotDate)
      setConsultationEndDate(requestedSlotDate)
      setAnchorDate(requestedSlotDate)
      setCancelAppointmentId(requestedAppointmentId)
      setCancelReason('')
      setAppointmentFeedback(null)
      return
    }

    if (
      origin === 'home_reschedule_appointment' &&
      patientId && requestedAppointmentId && requestedProfessionalId
    ) {
      setShowScheduleForm(false)
      setShowRescheduleForm(true)
      setAppointmentPatientId(patientId)
      setAppointmentPatientQuery(patientName)
      setSelectedProfessionalId(requestedProfessionalId)
      setSelectedReschedulableId(requestedAppointmentId)
      setMovementKind('remarcacao')
      setRescheduleOrigin('manual')
      setRescheduleReason('')
      setRescheduleTargetDate(requestedSlotDate || capoTodayIso())
      setAppointmentFeedback(null)
      if (requestedSlotDate) {
        setConsultationStartDate(requestedSlotDate)
        setConsultationEndDate(requestedSlotDate)
      }
      return
    }

    if (
      origin === 'home_free_slot' &&
      requestedProfessionalId &&
      requestedSlotDate &&
      requestedSlotStart
    ) {
      if (schedulingCatalog.status !== 'success') return
      const professionalRows = schedulingCatalogRows(schedulingCatalog.data).filter(
        (item) => item.professional_id === requestedProfessionalId,
      )
      const specialtyIds = [...new Set(professionalRows.map((item) => item.specialty_id))]

      setShowRescheduleForm(false)
      setShowScheduleForm(true)
      setAppointmentPatientId('')
      setAppointmentPatientQuery('')
      setAppointmentPatients([])
      setSelectedProfessionalId(requestedProfessionalId)
      if (specialtyIds.length === 1) setSelectedSpecialtyId(specialtyIds[0])
      setAnchorDate(requestedSlotDate)
      setSelectedSlotStart(requestedSlotStart)
      setAppointmentOrigin('home_agenda')
      setAppointmentFeedback(null)
      return
    }

    if (origin === 'agenda_block_remanejamento' && stateValue?.groupParticipant === true) {
      if (requestedProfessionalId) setSelectedProfessionalId(requestedProfessionalId)
      if (requestedSlotDate) {
        setConsultationStartDate(requestedSlotDate)
        setConsultationEndDate(requestedSlotDate)
        setAnchorDate(requestedSlotDate)
      }
      setShowScheduleForm(false)
      setShowRescheduleForm(false)
      return
    }

    if (origin === 'agenda_block_remanejamento' && patientId &&
        requestedAppointmentId && requestedProfessionalId) {
      setShowScheduleForm(false)
      setShowRescheduleForm(true)
      setMovementKind('remanejamento')
      setAppointmentPatientId(patientId)
      setAppointmentPatientQuery(patientName)
      setSelectedProfessionalId(requestedProfessionalId)
      setSelectedReschedulableId(requestedAppointmentId)
      setRescheduleOrigin('alteracao_agenda')
      setRescheduleReason('Bloqueio de agenda')
      setSelectedRescheduleSlotStart('')
      setRescheduleTargetDate(requestedSlotDate || capoTodayIso())
      setAppointmentFeedback('Remanejamento pelo CAPO / Bloqueio de agenda. Escolha um horário disponível para o mesmo profissional.')
      return
    }

    if (!patientId) return

    if (origin === 'no_show_reschedule') {
      const sourceAppointmentId = requestedAppointmentId
      if (!requestedProfessionalId || !sourceAppointmentId) return
      setShowScheduleForm(false)
      setShowRescheduleForm(true)
      setMovementKind('remarcacao')
      setAppointmentPatientId(patientId)
      setAppointmentPatientQuery(patientName)
      setSelectedProfessionalId(requestedProfessionalId)
      setSelectedReschedulableId(sourceAppointmentId)
      setRescheduleOrigin('faltoso')
      setRescheduleReason('')
      setSelectedRescheduleSlotStart('')
      setRescheduleTargetDate(capoTodayIso())
      setAppointmentFeedback('Selecione a nova data e horário na agenda do profissional da falta. O encaminhamento será encerrado após a remarcação confirmada.')
      return
    }

    setShowScheduleForm(true)
    setShowRescheduleForm(false)
    setAwaitingNextAppointmentChoice(false)
    setAppointmentPatientId(patientId)
    setAppointmentPatientQuery(patientName)
    setPrefillWaitingListId(waitingListId)
    setPrefillRenewalId(renewalId)
    setPrefillReferralId(origin === 'interprofessional_referral' ? referralId : '')
    setAppointmentOrigin(
      origin === 'waiting_list'
        ? 'fila_de_espera'
        : origin === 'interprofessional_referral'
          ? 'encaminhamento_interprofissional'
        : origin === 'prescription_renewal'
          ? 'renovacao_receita_consulta'
          : origin === 'patient_record'
            ? 'cadastro_paciente'
            : '',
    )

    if (!specialtyId && requestedProfessionalId) {
      if (schedulingCatalog.status !== 'success') return
      const row = schedulingCatalogRows(schedulingCatalog.data).find(
        (item) => item.professional_id === requestedProfessionalId,
      )
      specialtyId = row?.specialty_id ?? ''
    }

    if (specialtyId) setSelectedSpecialtyId(specialtyId)
    if (requestedProfessionalId) setSelectedProfessionalId(requestedProfessionalId)
    if (origin === 'prescription_renewal') setAppointmentType('Retorno')
  }, [isProfessional, location.state, schedulingCatalog])

  useEffect(() => {
    if (!selectedProfessionalId) return
    if (!showScheduleForm) return
    let active = true
    void getRpcService()
      .getAvailableAppointmentSlots(selectedProfessionalId, anchorDate)
      .then((nextState) => {
        if (!active) return
        const rows = nextState.status === 'success' ? nextState.data : []
        setSlotResult({
          key: `${selectedProfessionalId}:${anchorDate}`,
          rows,
          status: nextState.status === 'error' ? 'error' : nextState.status === 'success' ? 'success' : 'empty',
        })
        setSelectedSlotStart((current) =>
          rows.some((slot) => slot.slot_start === current) ? current : '',
        )
      })
    return () => {
      active = false
    }
  }, [anchorDate, selectedProfessionalId, showScheduleForm])

  useEffect(() => {
    if (!isProfessional || !showScheduleForm || !selectedProfessionalId || !anchorDate) return
    let active = true
    const key = `${selectedProfessionalId}:${anchorDate}`
    setReturnScheduleGrid({ key, state: loadingState() })
    void getRpcService()
      .getAgendaScheduleGrid(anchorDate, anchorDate, selectedProfessionalId)
      .then((result) => {
        if (active) setReturnScheduleGrid({ key, state: result })
      })
    return () => { active = false }
  }, [isProfessional, showScheduleForm, selectedProfessionalId, anchorDate])

  useEffect(() => {
    if (!showRescheduleForm || !rescheduleProfessionalId || !rescheduleTargetDate) return
    let active = true
    void getRpcService()
      .getAvailableAppointmentSlots(
        rescheduleProfessionalId,
        rescheduleTargetDate,
      )
      .then((nextState) => {
        if (!active) return
        setRescheduleSlotResult({
          key: `${rescheduleProfessionalId}:${rescheduleTargetDate}`,
          rows: nextState.status === 'success' ? nextState.data : [],
        })
        setSelectedRescheduleSlotStart('')
      })
    return () => {
      active = false
    }
  }, [rescheduleProfessionalId, rescheduleTargetDate, showRescheduleForm])

  useEffect(() => {
    if (!showRescheduleForm || !rescheduleProfessionalId) return
    if (!isProfessional && !appointmentPatientId) return
    let active = true
    void getRpcService()
      .getReschedulableAppointments(
        isProfessional ? null : appointmentPatientId,
        rescheduleProfessionalId,
        null,
        50,
      )
      .then((nextState) => {
        if (!active) return
        setReschedulableResult({
          key: isProfessional
            ? `own:${rescheduleProfessionalId}`
            : `${appointmentPatientId}:${rescheduleProfessionalId}`,
          rows: nextState.status === 'success' ? nextState.data : [],
        })
        setSelectedReschedulableId((current) =>
          nextState.status === 'success' && nextState.data.some((item) => item.appointment_id === current)
            ? current
            : '',
        )
      })
    return () => {
      active = false
    }
  }, [
    appointmentPatientId,
    isProfessional,
    rescheduleProfessionalId,
    showRescheduleForm,
  ])

  if (!canAccess || (isProfessional && !professionalId)) {
    return (
      <section
        className="assistential-page"
        aria-labelledby="agenda-blocked-title"
      >
        <div className="assistential-card">
          <p className="eyebrow">Agenda</p>
          <h2 id="agenda-blocked-title">Agenda indisponível</h2>
          <p>
            Esta conta não possui um contexto autorizado para consultar a
            agenda.
          </p>
        </div>
      </section>
    )
  }

  if (isProfessional && professionalId && initialManageOpen) {
    return (
      <section className="assistential-page" aria-labelledby="manage-own-agenda-title">
        <div className="assistential-card">
          <div className="assistential-heading">
            <div>
              <p className="eyebrow">Disponibilidade profissional</p>
              <h2 id="manage-own-agenda-title">Gerenciar minha agenda</h2>
              <p>
                Ajustes temporários da própria disponibilidade. Esta área não exibe
                pacientes agendados nem substitui Minha Agenda.
              </p>
            </div>
          </div>
          <OwnAgendaManager professionalId={professionalId} />
        </div>
      </section>
    )
  }

  return (
    <section className={embeddedHome ? 'assistential-page agenda-home-embedded' : 'assistential-page'} aria-labelledby="agenda-title">
      <div className={embeddedHome ? 'assistential-card agenda-home-card' : 'assistential-card'}>
        <div className="assistential-heading">
          <div>
            <p className="eyebrow">
              {isProfessional ? 'Operacional assistencial' : 'Operacional geral'}
            </p>
            <h2 id="agenda-title">
              {isProfessional ? 'Minha Agenda' : 'Agenda Geral'}
            </h2>
            {!embeddedHome && (
              <p>
                {isProfessional
                  ? 'Seus atendimentos no período selecionado.'
                  : 'Atendimentos e movimentações autorizados no período selecionado.'}
              </p>
            )}
          </div>
          {!embeddedHome && (
          <div className="assistential-filters">
            {!isProfessional && (
              <label>
                Profissional
                <select
                  value={selectedProfessionalId}
                  disabled={professionalOptions.length === 0}
                  onChange={(event) => {
                    setSelectedProfessionalId(event.target.value)
                    setSocialVisitMode(false)
                    setState(loadingState())
                    setScheduleGrid(loadingState())
                  }}
                >
                  <option value="">
                    {professionalOptions.length === 0
                      ? 'Nenhum profissional no período'
                      : 'Todos os profissionais'}
                  </option>
                  {professionalOptions.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name ?? 'Profissional sem nome'}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Data inicial
              <CapoDateInput
                
                required
                value={consultationStartDate}
                onChange={(event) => {
                  if (event.target.value) {
                    const nextStart = event.target.value
                    setState(loadingState())
                    setScheduleGrid(loadingState())
                    setConsultationStartDate(nextStart)
                    if (!consultationEndDate || consultationEndDate < nextStart) {
                      setConsultationEndDate(nextStart)
                    }
                  }
                }}
              />
            </label>
            <label>
              Data final
              <CapoDateInput
                
                required
                min={consultationStartDate || undefined}
                value={consultationEndDate}
                onChange={(event) => {
                  if (event.target.value && event.target.value >= consultationStartDate) {
                    setState(loadingState())
                    setScheduleGrid(loadingState())
                    setConsultationEndDate(event.target.value)
                  }
                }}
              />
            </label>
            <button
              type="button"
              disabled={state.status === 'loading' || scheduleGrid.status === 'loading'}
              onClick={() => {
                if (professionalId) void loadProfessionalConsultation()
                else void load()
                if (canReadHomeVisits) setHomeVisitRevision((current) => current + 1)
              }}
            >
              Atualizar
            </button>
          </div>
          )}
        </div>

        {!isProfessional && (
          <>
            <div className="agenda-actions" aria-label="Operações da agenda">
              <button
                type="button"
                className="agenda-action-primary"
                aria-expanded={showScheduleForm}
                onClick={() => {
                  setShowScheduleForm((current) => !current)
                  setShowRescheduleForm(false)
                  setAwaitingNextAppointmentChoice(false)
                  setMovementKind('')
                  setLastScheduledContact(null)
                }}
              >
                Agendar
              </button>
              <button
                type="button"
                disabled={!selectedProfessionalId || scheduleGrid.status === 'loading'}
                onClick={() => {
                  void loadProfessionalConsultation()
                  if (canReadHomeVisits) setHomeVisitRevision((current) => current + 1)
                }}
              >
                Consultar
              </button>
              <button type="button" aria-expanded={showRescheduleForm} onClick={() => {
                setShowRescheduleForm((current) => !current)
                setShowScheduleForm(false)
                setAwaitingNextAppointmentChoice(false)
                setMovementKind('')
                setLastRescheduledContact(null)
              }}>Remarcar</button>
            </div>
          </>
        )}

        {isPsychology2Test && <div className="agenda-contract-note">
          <button type="button" className="agenda-slot-schedule-button" disabled={testAdminSwitching} onClick={() => void openTestAdministrativeAgenda()}>Administrativo de teste — agenda Psicólogo 2</button>
          <small> Agendar e remarcar abre o contexto administrativo autorizado. Para atendimento, selecione novamente Psicólogo 2 com grupo no menu Perfil.</small>
        </div>}
        {isScheillaFlow && groupContinuityFeedback && <section className="agenda-contract-note" aria-live="polite"><p>{groupContinuityFeedback}</p>{pendingGroupReturn && <button type="button" disabled={busyAppointmentId !== null} onClick={async () => { const id = pendingGroupReturn; setBusyAppointmentId(id); try {await runGroupFollowup(id); await load()} finally {setBusyAppointmentId(null)} }}>Tentar próximo grupo</button>}</section>}
        {hasIndividualContinuity && individualFeedback && !returnPeriodDialog && <section className="agenda-contract-note" aria-live="polite">{individualFeedback}</section>}
        {isScheillaFlow && groupDecision && (
          <div role="dialog" aria-modal="true" aria-label="Continuidade Arteterapia" style={{position:'fixed',inset:0,zIndex:10000,display:'grid',placeItems:'center',background:'rgba(35,40,55,.35)',padding:'1rem'}}>
            <section className="agenda-schedule-form" style={{width:'min(100%, 440px)',background:'var(--surface, #fff)',borderRadius:'16px',padding:'1.25rem'}}>
              <h3>Continuidade Arteterapia</h3><p>Presença registrada. Escolha a continuidade do participante.</p>
              <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'.75rem'}}>
                <button type="button" className="agenda-slot-schedule-button" disabled={busyAppointmentId!==null} onClick={async()=>{const id=groupDecision.id;setBusyAppointmentId(id);try{await runGroupFollowup(id);setGroupDecision(null);await load()}finally{setBusyAppointmentId(null)}}}>Próximo grupo semanal</button>
                <button type="button" className="agenda-slot-schedule-button" disabled={busyAppointmentId!==null} onClick={()=>{const decision=groupDecision;setGroupDecision(null);const source=(state.status==='success'?state.data.find(item=>item.appointment_id===decision.id):undefined)??decision.source;if(source)prepareProfessionalReturn({...source,attendance_status:'confirmado'});else navigate('/agenda',{state:{origin:'professional_home_return',appointmentId:decision.id,slotDate:decision.date}})}}>Individual</button>
                <button type="button" className="agenda-slot-schedule-button" disabled={busyAppointmentId!==null} onClick={()=>{setGroupDecision(null);navigate('/encerramentos')}}>Encerramento</button>
              </div>
            </section>
          </div>
        )}
        {hasIndividualContinuity && returnPeriodDialog && pendingIndividualReturn && (
          <div role="dialog" aria-modal="true" aria-labelledby="scheilla-period-title"
            style={{position:'fixed',inset:0,zIndex:10000,display:'grid',placeItems:'center',background:'rgba(35,40,55,.35)',padding:'1rem'}}>
            <section className="agenda-schedule-form" style={{width:'min(100%, 440px)',maxHeight:'90vh',overflow:'auto',background:'var(--surface, #fff)',borderRadius:'16px',padding:'1.25rem',boxShadow:'0 10px 35px #0003'}}>
              <h3 id="scheilla-period-title">Continuidade do atendimento</h3>
              <p role="status">{individualFeedback}</p>
              {continuityResult?.appointment_date && <p><strong>{new Date(continuityResult.appointment_date).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})}</strong> {continuityResult.interval_days===7?' — Semanal':continuityResult.interval_days===14?' — Quinzenal':''}</p>}
              <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'.75rem'}}>
                {(continuityResult?.appointment_id && continuityResult.status!=='choose_interval'
                  ? [{label:'✓ OK',color:'#dcebdd',action:'ok'},{label:'↻ Remarcar',color:'#dce8f5',action:'remarcar'},{label:'⇄ Alterar frequência',color:'#e8e2f3',action:'frequency'},{label:isDaniloFlow?'■ Encerramento':'Encerramento',color:'#f1dce2',action:'close'}]
                  : [{label:isDaniloFlow?'↻ Semanal':'Semanal',color:'#dcebdd',action:'7'},{label:isDaniloFlow?'↻ Quinzenal':'Quinzenal',color:'#dce8f5',action:'14'},{label:isDaniloFlow?'▦ Data específica':continuityResult?.appointment_id?'Remarcar':'Data específica',color:'#f6edcd',action:!isDaniloFlow && continuityResult?.appointment_id?'remarcar':'specific'},{label:isDaniloFlow?'■ Encerramento':'Encerramento',color:'#f1dce2',action:'close'}]
                ).map(item=><button key={item.action} type="button" disabled={busyAppointmentId!==null}
                  className="agenda-slot-schedule-button" style={{background:item.color,color:'#344650',minHeight:'66px',border:'none',borderRadius:'12px',boxShadow:'0 4px 0 #0002',fontWeight:700}}
                  onClick={async ()=>{
                    const id=pendingIndividualReturn
                    if (!id) return
                    if(item.action==='ok'){closeContinuity();return}
                    if(item.action==='close'){
                      if (isScheillaFlow && familyPsychologyCards.some(item=>String(item.appointment_id)===id)) {
                        setIndividualFeedback('Encerramento familiar: encaminhar ao Administrativo pelo fluxo próprio do familiar, sem encerrar o paciente vinculado.')
                        return
                      }
                      closeContinuity();navigate('/encerramentos');return
                    }
                    if(item.action==='specific'){
                      if (isDaniloFlow && continuityResult?.appointment_id) {
                        setIndividualFeedback('Já existe um retorno. Solicite a remarcação ao Administrativo para escolher outra data.')
                      } else setContinuitySpecific(true)
                      return
                    }
                    setBusyAppointmentId(id)
                    try {
                      if(item.action==='remarcar') await runIndividualFollowup(id,undefined,undefined,true)
                      else await runIndividualFollowup(id,item.action==='frequency'?(continuityResult?.interval_days===7?14:7):Number(item.action))
                      await load()
                    } finally {setBusyAppointmentId(null)}
                  }}>{item.label}</button>)}
              </div>
              <button type="button" className="agenda-slot-schedule-button"
                disabled={busyAppointmentId !== null}
                onClick={closeContinuity}
                aria-label="OK, fechar janela de continuidade"
                style={{marginTop:'1rem',width:'100%'}}>
                OK — Fechar janela
              </button>
              {isDaniloFlow && continuityResult?.status === 'choose_interval' && continuityResult.appointment_id && (
                <button type="button" disabled={busyAppointmentId !== null} onClick={async () => {
                  const id = pendingIndividualReturn
                  setBusyAppointmentId(id)
                  try { await runIndividualFollowup(id, undefined, undefined, true) }
                  finally { setBusyAppointmentId(null) }
                }}>Solicitar remarcação ao Administrativo</button>
              )}
              {isDaniloFlow && continuityResult?.interval_days && !continuityResult.appointment_date && (
                <p>Frequência registrada {continuityResult.interval_days === 7 ? 'semanal' : 'quinzenal'}.</p>
              )}
              {continuitySpecific && <div className="agenda-form-grid">
                <label>Data do retorno <CapoDateInput value={continuityDate} onChange={event=>void loadContinuitySlots(event.target.value)}/></label>
                <label>Horário disponível <select value={continuitySlot} onChange={event=>setContinuitySlot(event.target.value)}>
                  <option value="">Selecionar horário</option>
                  {continuitySlots.map(slot=><option key={slot.slot_start} value={slot.slot_start}>{new Date(slot.slot_start).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'})}</option>)}
                </select></label>
                <button type="button" disabled={!continuitySlot||busyAppointmentId!==null} onClick={async()=>{const id=pendingIndividualReturn;if(!id)return;setBusyAppointmentId(id);try{await runIndividualFollowup(id,undefined,continuitySlot);await load()}finally{setBusyAppointmentId(null)}}}>Confirmar retorno</button>
              </div>}
            </section>
          </div>
        )}
        {!isProfessional && location.state?.origin === 'patient_link_cancellation' &&
          (!patientLinkGroupContext || patientLinkGroupContext.appointmentId !== location.state?.appointmentId) &&
          <p role="status">Identificando a modalidade da consulta cancelada pelo link…</p>}
        {!isProfessional && location.state?.origin === 'patient_link_cancellation' &&
          patientLinkGroupContext?.error && <p role="alert">{patientLinkGroupContext.error}</p>}
        {!isProfessional && location.state?.origin === 'patient_link_cancellation' &&
          patientLinkGroupContext?.isGroup && patientLinkGroupContext.groupId &&
          patientLinkGroupContext.attendanceStatus === 'cancelado' && (
          <GroupLinkRebookingAction key={patientLinkGroupContext.appointmentId}
            appointmentId={patientLinkGroupContext.appointmentId}
            context={{
              appointment_id:patientLinkGroupContext.appointmentId,is_group:true,
              group_id:patientLinkGroupContext.groupId,
              professional_id:patientLinkGroupContext.professionalId,
              attendance_status:patientLinkGroupContext.attendanceStatus,
            }}
            onSaved={() => {void load()}} />
        )}
        {showScheduleForm && (location.state?.origin !== 'patient_link_cancellation' ||
          (patientLinkGroupContext?.appointmentId === location.state?.appointmentId &&
            !patientLinkGroupContext.isGroup && !patientLinkGroupContext.error)) && (
          <section className="agenda-schedule-form" aria-labelledby="schedule-title">
            <div className="agenda-section-heading">
              <div>
                <p className="eyebrow">Atendimento e Acompanhamento</p>
                <h3 id="schedule-title">{isProfessional || movementKind === 'retorno' ? 'Agendar retorno' : 'Novo Agendamento'}</h3>
              </div>
            </div>
            {socialProfessionalSelected && !awaitingNextAppointmentChoice && (
              <div className="capo-visit-mode" role="group" aria-label="Tipo de agendamento da Assistência Social">
                <button type="button" aria-pressed={!socialVisitMode} className={!socialVisitMode ? 'is-selected' : ''}
                  onClick={() => setSocialVisitMode(false)}>Atendimento local</button>
                <button type="button" aria-pressed={socialVisitMode} className={socialVisitMode ? 'is-selected' : ''}
                  onClick={() => setSocialVisitMode(true)}>Visita Domiciliar</button>
              </div>
            )}
            {socialProfessionalSelected && socialVisitMode && !awaitingNextAppointmentChoice ? (
              <div className="agenda-visit-appointment">
                <div className="agenda-form-grid">
                  <label>
                    Paciente *
                    <input type="search" value={appointmentPatientQuery}
                      placeholder="Nome, Nº CAPO ou CMS"
                      onChange={(event) => {
                        setAppointmentPatientQuery(event.target.value)
                        setAppointmentPatientId('')
                        setAppointmentPatients([])
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          void searchAppointmentPatients()
                        }
                      }} />
                    <button type="button" className="agenda-patient-search-button"
                      onClick={() => void searchAppointmentPatients()}>Buscar paciente</button>
                  </label>
                  {appointmentPatientId && (
                    <p className="agenda-patient-selected" role="status">
                      <strong>{appointmentPatients.find((patient) => patient.patient_id === appointmentPatientId)?.full_name || appointmentPatientQuery}</strong>
                    </p>
                  )}
                  {appointmentPatients.length > 0 && (
                    <div className="agenda-patient-results" aria-label="Pacientes encontrados para visita">
                      {appointmentPatients.map((patient) => (
                        <button key={patient.patient_id} type="button"
                          aria-pressed={appointmentPatientId === patient.patient_id}
                          className={appointmentPatientId === patient.patient_id ? 'is-selected' : ''}
                          onClick={() => selectAppointmentPatient(patient)}>
                          <strong>{patient.full_name}</strong>
                          <span>Nº CAPO {patient.patient_number ?? '—'} · CMS {patient.cms ?? '—'}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {appointmentPatientId ? (
                  <SocialHomeVisits administrative professionalId={selectedProfessionalId} mode="schedule"
                    onChanged={() => setHomeVisitRevision((current) => current + 1)}
                    preselectedPatientId={appointmentPatientId}
                    preselectedPatientName={appointmentPatients.find((patient) => patient.patient_id === appointmentPatientId)?.full_name || appointmentPatientQuery} />
                ) : (
                  <p className="agenda-contract-note">Localize e selecione o paciente para consultar os períodos de visita domiciliar disponíveis.</p>
                )}
              </div>
            ) : (
              <>
            {!isProfessional && schedulingCatalog.status === 'error' && <p role="alert">{schedulingCatalog.error.message}</p>}
            {!isProfessional && schedulingCatalog.status === 'empty' && <p>Nenhuma especialidade/profissional com agenda ativa foi encontrada.</p>}
            <div className="agenda-form-grid">
              <label>
                Paciente *
                <input
                  type="search"
                  readOnly={isProfessional || awaitingNextAppointmentChoice}
                  placeholder="Nome, Nº CAPO ou CMS"
                  value={appointmentPatientQuery}
                  onChange={(event) => {
                    setAppointmentPatientQuery(event.target.value)
                    if (!isProfessional) {
                      setAppointmentPatientId('')
                      setAppointmentPatients([])
                      setAppointmentFamilyResults([])
                      setSelectedAppointmentFamily(null)
                      setFamilyAppointmentKind('')
                      appointmentSearchRequest.current += 1
                    }
                  }}
                  onKeyDown={(event) => {
                    if (!isProfessional && event.key === 'Enter') {
                      event.preventDefault()
                      void searchAppointmentPatients()
                    }
                  }}
                />
                {!isProfessional && (
                  <button
                    type="button"
                    className="agenda-patient-search-button"
                    disabled={awaitingNextAppointmentChoice}
                    onClick={() => void searchAppointmentPatients()}
                  >
                    Buscar paciente
                  </button>
                )}
                {!isProfessional && <small>Pesquise também Familiar/Cuidador por nome, Nº CAPO ou CMS; selecione a identidade correta.</small>}
                {!isProfessional && appointmentPatients.length === 1 && appointmentPatientId && (
                  <div className="agenda-patient-selected" role="status" aria-label="Paciente selecionado">
                    <strong>{appointmentPatients[0].full_name}</strong>
                    <span>
                      Nº CAPO {appointmentPatients[0].patient_number ?? '—'} · CMS {appointmentPatients[0].cms ?? '—'}
                    </span>
                  </div>
                )}
                {!isProfessional && appointmentFamilyResults.length > 0 && (
                  <div className="agenda-patient-results" aria-label="Familiares/Cuidadores encontrados">
                    {appointmentFamilyResults.map((family) => (
                      <button key={family.family_member_id} type="button"
                        className={selectedAppointmentFamily?.family_member_id === family.family_member_id ? 'is-selected' : ''}
                        aria-pressed={selectedAppointmentFamily?.family_member_id === family.family_member_id}
                        onClick={() => selectAppointmentFamily(family)}>
                        <strong>{family.full_name} — Familiar/Cuidador</strong>
                        <span>CAPO {family.capo_number ?? 'Pendente'} · CMS {family.cms ?? '—'} · Vinculado a {family.source_patient_name}</span>
                      </button>
                    ))}
                  </div>
                )}
                {!isProfessional && (appointmentPatients.length > 1 || (appointmentPatients.length === 1 && appointmentFamilyResults.length > 0)) && (
                  <div className="agenda-patient-results" aria-label="Pacientes encontrados">
                    {appointmentPatients.map((patient) => (
                      <button
                        key={patient.patient_id}
                        type="button"
                        className={appointmentPatientId === patient.patient_id ? 'is-selected' : ''}
                        aria-pressed={appointmentPatientId === patient.patient_id}
                        onClick={() => selectAppointmentPatient(patient)}
                      >
                        <strong>{patient.full_name}</strong>
                        <span>
                          Nº CAPO {patient.patient_number ?? '—'} · CMS {patient.cms ?? '—'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </label>
              {isProfessional ? (
                <>
                  <label>
                    Especialidade
                    <input readOnly value={effectiveSpecialties.find((item) => item.specialty_id === selectedSpecialtyId)?.specialty_name ?? ''} />
                  </label>
                  <label>
                    Profissional
                    <input readOnly value={accessContext.full_name ?? accessContext.username} />
                  </label>
                </>
              ) : (
                <>
                                <label>
                                  Especialidade *
                                  <select
                                    value={selectedSpecialtyId}
                                    disabled={schedulingCatalog.status !== 'success' || specialtyOptions.length === 0}
                                    onChange={(event) => {
                                      setSelectedSpecialtyId(event.target.value)
                                      setSelectedProfessionalId('')
                                      setSocialVisitMode(false)
                                      setSelectedSlotStart('')
                                    }}
                                  >
                                    <option value="">Selecionar especialidade</option>
                                    {specialtyOptions.map(([id, name]) => (
                                      <option key={id} value={id}>{name}</option>
                                    ))}
                                  </select>
                                </label>
                                <label>
                                  Profissional *
                                  <select
                                    value={selectedProfessionalId}
                                    disabled={professionalOptions.length === 0}
                                    onChange={(event) => {
                                      const professionalId = event.target.value
                                      setSelectedProfessionalId(professionalId)
                                      setSocialVisitMode(false)
                                      if (professionalId && !selectedSpecialtyId) {
                                        const row = catalogRows.find((item) => item.professional_id === professionalId)
                                        if (row) setSelectedSpecialtyId(row.specialty_id)
                                      }
                                      setSelectedSlotStart('')
                                    }}
                                  >
                                    <option value="">Selecionar profissional</option>
                                    {professionalOptions.map(([id, name]) => (
                                      <option key={id} value={id}>
                                        {name ?? 'Profissional sem nome'}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                </>
              )}
              <label>
                Data *
                <CapoDateInput  value={anchorDate} onChange={(event) => setAnchorDate(event.target.value)} />
              </label>
              {isProfessional ? (
                <div className="agenda-form-wide agenda-return-grid" aria-label="Agenda do profissional para retorno">
                  <strong>Agenda do profissional — {formatPeriod(anchorDate, anchorDate, 'day')}</strong>
                  <p>Selecione um horário livre. Os horários agendados ou bloqueados não podem receber retorno.</p>
                  {(!returnScheduleGrid || returnScheduleGrid.key !== `${selectedProfessionalId}:${anchorDate}` ||
                    returnScheduleGrid.state.status === 'loading') && <p role="status">Consultando agenda…</p>}
                  {returnScheduleGrid?.key === `${selectedProfessionalId}:${anchorDate}` &&
                    returnScheduleGrid.state.status === 'error' && (
                      <p role="alert">Não foi possível consultar a agenda: {returnScheduleGrid.state.error.message}</p>
                    )}
                  {returnScheduleGrid?.key === `${selectedProfessionalId}:${anchorDate}` &&
                    returnScheduleGrid.state.status === 'empty' && <p>Nenhum horário configurado para esta data.</p>}
                  {returnScheduleGrid?.key === `${selectedProfessionalId}:${anchorDate}` &&
                    returnScheduleGrid.state.status === 'success' && (
                      <div className="assistential-table-wrap">
                        <table className="assistential-table agenda-return-slots">
                          <thead><tr><th>Horário</th><th>Situação</th><th>Paciente / bloqueio</th><th>Retorno</th></tr></thead>
                          <tbody>
                            {returnScheduleGrid.state.data.map((slot) => {
                              const freeSlot = availableSlots.find((available) => available.slot_start === slot.slot_start)
                              const canSelect = slot.slot_status === 'livre' && Boolean(freeSlot)
                              return (
                                <tr key={`${slot.professional_id}:${slot.slot_start}`}>
                                  <td>{slotClock(slot.slot_start)}–{slotClock(slot.slot_end)}</td>
                                  <td>{slot.slot_status === 'livre' ? (canSelect ? 'Livre' : 'Indisponível') :
                                    slot.slot_status === 'bloqueado' ? 'Bloqueado' : 'Agendado'}</td>
                                  <td>{slot.slot_status === 'bloqueado' ? <AgendaBlockIndicator type={slot.block_type} /> :
                                    slot.slot_status === 'agendado' ? (slot.patient_name ?? 'Horário ocupado') : '—'}</td>
                                  <td>{canSelect ? (
                                    <button
                                      type="button"
                                      className={validSlotStart === freeSlot!.slot_start ? 'agenda-slot-schedule-button is-selected' : 'agenda-slot-schedule-button'}
                                      aria-pressed={validSlotStart === freeSlot!.slot_start}
                                      onClick={() => setSelectedSlotStart(freeSlot!.slot_start)}
                                    >{validSlotStart === freeSlot!.slot_start ? 'Selecionado' : 'Selecionar'}</button>
                                  ) : '—'}</td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  {slotResult?.key === `${selectedProfessionalId}:${anchorDate}` && slotResult.status === 'error' &&
                    <p role="alert">Falha ao consultar vagas disponíveis. Tente outra data ou atualize a agenda.</p>}
                </div>
              ) : (
                <label className="agenda-form-wide">
                  Horários disponíveis *
                  <div className="agenda-slot-picker" aria-live="polite">
                    {availableSlots.length === 0 ? (
                      <span className="agenda-empty-slot">Selecione profissional e data.</span>
                    ) : (
                      availableSlots.map((slot) => (
                        <button
                          type="button"
                          className={validSlotStart === slot.slot_start ? 'is-selected' : undefined}
                          key={slot.slot_start}
                          onClick={() => setSelectedSlotStart(slot.slot_start)}
                        >{slot.slot_time}</button>
                      ))
                    )}
                  </div>
                </label>
              )}
              {!isProfessional && roleCodes.some((role) => ['administrador', 'administrativo_operacional'].includes(role)) && appointmentPatientId && selectedSpecialtyId && selectedProfessionalId && slotResult?.key === slotKey && slotResult.status !== 'error' && availableSlots.length === 0 && <button type="button" disabled={queueInclusionBusy} onClick={() => void addSelectedPatientToQueue()}>Incluir na fila</button>}
              {isProfessional ? (
                <label>
                  Tipo
                  <input readOnly value="Retorno" />
                </label>
              ) : (
                <label>
                  Tipo *
                  {selectedAppointmentFamily ? <input readOnly value={familyAppointmentKind || 'Consultando histórico do Familiar/Cuidador…'} /> : <select value={appointmentType} disabled={movementKind === 'retorno'} onChange={(event) => setAppointmentType(event.target.value)}>
                    <option value="">Selecionar</option>
                    <option>Primeiro atendimento no CAPO</option>
                    <option>Primeiro atendimento na especialidade</option>
                    <option>Retorno</option>
                  </select>}
                </label>
              )}
              {!isProfessional && !selectedAppointmentFamily && (
                <label>
                  Origem
                  <input type="text" placeholder="Origem da demanda" value={appointmentOrigin}
                    readOnly={location.state?.origin === 'patient_link_cancellation'}
                    onChange={(event) => setAppointmentOrigin(event.target.value)} />
                </label>
              )}
              <label className="agenda-form-wide">
                Observação administrativa mínima
                <textarea rows={3} value={appointmentNotes} onChange={(event) => setAppointmentNotes(event.target.value)} />
              </label>
            </div>
            {selectedAppointmentFamily && !isProfessional && (
              <FamilyAgendaBookingPanel
                key={selectedAppointmentFamily.family_member_id}
                family={selectedAppointmentFamily}
                professionalId={selectedProfessionalId}
                slotStart={validSlotStart}
                generalNotes={appointmentNotes}
                isPsychology={Boolean(specialtyOptions.find(([id]) => id === selectedSpecialtyId)?.[1]
                  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('psicolog'))}
                accessContext={accessContext}
                onKindResolved={setFamilyAppointmentKind}
                onBooked={() => { void loadProfessionalConsultation() }}
              />
            )}
            {location.state?.origin !== 'patient_link_cancellation' && existingAppointmentWarning && existingAppointmentWarning.key ===
              [appointmentPatientId, selectedProfessionalId, selectedSpecialtyId, validSlotStart].join(':') && (
              <div className="agenda-contract-note" role="alert">
                <strong>Consulta anterior ainda ativa</strong>
                <p>Este paciente já possui consulta com o mesmo profissional: {existingAppointmentWarning.dates.join('; ')}.</p>
                <p>Se a nova data substitui a anterior, utilize <strong>Remarcação</strong> para liberar o horário antigo e preservar o histórico. Não faça um novo agendamento independente.</p>
                <label>
                  <input type="checkbox"
                    checked={additionalAppointmentApproval === existingAppointmentWarning.key}
                    onChange={(event) => setAdditionalAppointmentApproval(event.target.checked ? existingAppointmentWarning.key : '')} />
                  Esta consulta é adicional. Manter os dois agendamentos.
                </label>
              </div>
            )}
            <div className="agenda-form-actions">
              {!selectedAppointmentFamily && <button type="button" disabled={awaitingNextAppointmentChoice || !appointmentPatientId || !selectedSpecialtyId || !selectedProfessionalId || !validSlotStart || (!appointmentType && !(location.state?.origin === 'patient_link_cancellation' && patientLinkCancelledSourceId.length > 0)) || Boolean(location.state?.origin !== 'patient_link_cancellation' && existingAppointmentWarning && existingAppointmentWarning.key === [appointmentPatientId, selectedProfessionalId, selectedSpecialtyId, validSlotStart].join(':') && additionalAppointmentApproval !== existingAppointmentWarning.key)} onClick={() => void createAppointment()}>
                {location.state?.origin === 'patient_link_cancellation' ? 'Confirmar remarcação' : 'Confirmar agendamento'}
              </button>}
              {!isProfessional && awaitingNextAppointmentChoice && appointmentType === 'Retorno' && !returnNoticeAcknowledged && (
                <div className="agenda-contract-note" role="group" aria-label="Aviso obrigatório de retorno agendado">
                  <strong>Retorno agendado — avisar paciente antes de continuar</strong>
                  {lastScheduledContact ? (
                    <>
                      <p>Confira a mensagem de retorno e abra o WhatsApp para enviá-la manualmente.</p>
                      <PatientWhatsAppButton
                        patientId={lastScheduledContact.patientId}
                        label="💬 WhatsApp — Retorno agendado"
                        message={movementWhatsAppMessage('retorno', {
                          patientName: lastScheduledContact.patientName,
                          professionalName: lastScheduledContact.professionalName,
                          specialtyName: lastScheduledContact.specialtyName,
                          newStart: lastScheduledContact.slotStart,
                          careLocation: lastScheduledContact.careLocation,
                          senderName: accessContext.real_identity.full_name?.trim()
                            || accessContext.full_name?.trim() || accessContext.username,
                          senderTitle: accessContext.function_title?.trim()
                            || accessContext.real_identity.function_title?.trim()
                            || accessContext.primary_context.name?.trim() || 'Equipe CAPO',
                        })}
                      />
                      <button type="button" onClick={() => setReturnNoticeAcknowledged(true)}>
                        Aviso de retorno conferido — continuar
                      </button>
                    </>
                  ) : (
                    <p role="alert">O retorno foi agendado, mas o local da consulta não foi confirmado. Corrija o endereço do profissional para preparar o aviso de retorno; nenhum WhatsApp foi enviado.</p>
                  )}
                </div>
              )}
              {!isProfessional && awaitingNextAppointmentChoice && (appointmentType !== 'Retorno' || returnNoticeAcknowledged) && (
                <>
                  <button type="button" onClick={() => {
                    setAwaitingNextAppointmentChoice(false)
                    setSelectedSpecialtyId('')
                    setSelectedProfessionalId('')
                    setSelectedSlotStart('')
                    setSlotResult(null)
                    setAppointmentType('')
                    setMovementKind('')
                    setAppointmentNotes('')
                    setLastScheduledContact(null)
                    setAppointmentFeedback('Paciente mantido. Escolha a próxima especialidade, profissional e horário.')
                  }}>Agendar outra especialidade</button>
                  <button type="button" onClick={() => {
                    setAwaitingNextAppointmentChoice(false)
                    setAppointmentPatientId('')
                    setAppointmentPatientQuery('')
                    setAppointmentPatients([])
                    setSelectedSpecialtyId('')
                    setSelectedProfessionalId('')
                    setSelectedSlotStart('')
                    setAppointmentType('')
                    setMovementKind('')
                    setAppointmentNotes('')
                    setLastScheduledContact(null)
                    setAppointmentFeedback(null)
                    setShowScheduleForm(false)
                  }}>Finalizar agendamentos</button>
                </>
              )}
            </div>
            {appointmentFeedback && <p className="agenda-contract-note" role="status">{appointmentFeedback}</p>}
            {!isProfessional && lastScheduledContact && (appointmentType !== 'Retorno' || returnNoticeAcknowledged) && (
              <PatientWhatsAppButton
                patientId={lastScheduledContact.patientId}
                label={lastScheduledContact.isReturn ? '💬 WhatsApp de retorno' : '💬 Avisar paciente pelo WhatsApp'}
                message={lastScheduledContact.isReturn ? movementWhatsAppMessage('retorno', {
                  patientName: lastScheduledContact.patientName,
                  professionalName: lastScheduledContact.professionalName,
                  specialtyName: lastScheduledContact.specialtyName,
                  newStart: lastScheduledContact.slotStart,
                  careLocation: lastScheduledContact.careLocation,
                  senderName: accessContext.real_identity.full_name?.trim()
                    || accessContext.full_name?.trim() || accessContext.username,
                  senderTitle: accessContext.function_title?.trim()
                    || accessContext.real_identity.function_title?.trim()
                    || accessContext.primary_context.name?.trim() || 'Equipe CAPO',
                }) : appointmentNoticeMessage({
                  ...lastScheduledContact,
                  senderName: accessContext.real_identity.full_name?.trim()
                    || accessContext.full_name?.trim()
                    || accessContext.username,
                  senderTitle: accessContext.function_title?.trim()
                    || accessContext.real_identity.function_title?.trim()
                    || accessContext.primary_context.name?.trim()
                    || 'Equipe CAPO',
                })}
              />
            )}
            <p className="agenda-contract-note">
              O agendamento é confirmado somente após retorno positivo do banco CAPO.
            </p>
              </>
            )}
          </section>
        )}

        {!isProfessional && navigationState?.origin === 'agenda_block_remanejamento' &&
          navigationState.groupParticipant === true && (
          <section className="agenda-schedule-form" aria-label="Remanejamento de participante do grupo">
            <h3>Remanejamento pelo CAPO / Bloqueio de agenda — Grupo de Psicologia</h3>
            <p>Escolha outra data do grupo. A confirmação depende da existência de sessão válida e vaga disponível no banco.</p>
            <label>Nova data do grupo
              <CapoDateInput value={groupBlockTargetDate}
                onChange={(date) => setGroupBlockTargetDate(date)} />
            </label>
            <button type="button" onClick={() => void rescheduleGroupBlockedAppointment()}
              disabled={groupBlockBusy || !groupBlockTargetDate}>
              {groupBlockBusy ? 'Remanejando…' : 'Remanejar participante'}
            </button>
            {groupBlockFeedback && <p role="status">{groupBlockFeedback}</p>}
          </section>
        )}

        {showRescheduleForm && !isProfessional && (
          <section ref={reschedulePanelRef} className="agenda-schedule-form" aria-labelledby="reschedule-title">
            <div className="agenda-section-heading">
              <p className="eyebrow">Atendimento e Acompanhamento</p>
              <h3 id="reschedule-title">
                {isProfessional ? 'Remarcar meu retorno' : 'Remarcação / Retorno'}
              </h3>
            </div>
            <div className="agenda-form-grid">
              <label>
                Tipo de movimentação *
                <select value={movementKind} disabled={rescheduleOrigin === 'faltoso' || navigationState?.origin === 'agenda_block_remanejamento'} onChange={(event) => {
                  const choice = event.target.value as typeof movementKind
                  if (choice === 'retorno') {
                    const original = visibleAppointments.find((item) => item.appointment_id === validReschedulableId)
                    if (original) prepareAdministrativeReturn(original)
                    else setAppointmentFeedback('Selecione o agendamento original antes de marcar um retorno.')
                    return
                  }
                  setMovementKind(choice)
                  setAppointmentFeedback(null)
                }}>
                  <option value="">Selecionar tipo</option>
                  <option value="remarcacao">Remarcação solicitada pelo paciente</option>
                  <option value="remanejamento">Remanejamento pelo CAPO / bloqueio de agenda</option>
                  <option value="retorno">Retorno — nova consulta</option>
                </select>
              </label>
              <label>
                Agendamento
                <select value={validReschedulableId} onChange={(event) => setSelectedReschedulableId(event.target.value)} disabled={reschedulableAppointments.length === 0 || rescheduleOrigin === 'faltoso'}>
                  <option value="">
                    {reschedulableAppointments.length
                      ? 'Selecionar agendamento'
                      : isProfessional
                        ? 'Nenhum retorno elegível nesta data'
                        : 'Selecione paciente e profissional'}
                  </option>
                  {reschedulableAppointments.map((item) => <option key={item.appointment_id} value={item.appointment_id}>{item.patient_name} · {new Date(item.appointment_date).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', hour12: false })}</option>)}
                </select>
              </label>
              <label>
                Data do novo atendimento
                <CapoDateInput
                  
                  value={rescheduleTargetDate}
                  onChange={(event) => setRescheduleTargetDate(event.target.value)}
                />
              </label>
              <label>
                Novo horário
                <select
                  value={validRescheduleSlotStart}
                  onChange={(event) => setSelectedRescheduleSlotStart(event.target.value)}
                  disabled={rescheduleSlots.length === 0}
                >
                  <option value="">Selecionar horário</option>
                  {rescheduleSlots.map((slot) => (
                    <option key={slot.slot_start} value={slot.slot_start}>
                      {slot.slot_time}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Motivo (opcional)
                <input list="agenda-reschedule-reasons" value={rescheduleReason} onChange={(event) => setRescheduleReason(event.target.value)} />
                <datalist id="agenda-reschedule-reasons">
                  <option value="Remanejamento de agenda" />
                </datalist>
              </label>
              {!isProfessional && (
                <label>
                  Origem registrada
                  <input readOnly value={movementKind === 'remanejamento' ? 'alteracao_agenda' : rescheduleOrigin === 'faltoso' ? 'faltoso' : 'manual'} />
                </label>
              )}
              <label className="agenda-form-wide">
                Novas observações
                <textarea rows={3} value={rescheduleNotes} onChange={(event) => setRescheduleNotes(event.target.value)} />
              </label>
            </div>
            <div className="agenda-form-actions">
              <button type="button" disabled={!movementKind || movementKind === 'retorno' || !validReschedulableId || !validRescheduleSlotStart} onClick={() => void rescheduleAppointment()}>
                {movementKind === 'remanejamento' ? 'Aplicar remanejamento' : 'Aplicar remarcação'}
              </button>
            </div>
          </section>
        )}

        {!isProfessional && navigationState?.returnRequestId &&
          typeof navigationState.returnRequestId === 'string' && (
          <section className="agenda-schedule-form" aria-label="Voltar à solicitação de remanejamento">
            <button type="button" onClick={() => navigate('/solicitacoes', {
              state: {
                requestId: navigationState.returnRequestId,
                requestStatus: navigationState.returnRequestStatus,
              },
            })}>Voltar à solicitação e atualizar pendências</button>
          </section>
        )}

        {!isProfessional && lastRescheduledContact && (
          <section id="agenda-movement-notice" className="agenda-schedule-form" aria-label="Comunicação após movimentação">
            <p>Consulta atualizada no banco. Confira o aviso de alteração antes de continuar.</p>
            {lastRescheduledContact.contact.careLocation ? (
              <PatientWhatsAppButton
                patientId={lastRescheduledContact.patientId}
                label={lastRescheduledContact.kind === 'remanejamento' ? '💬 WhatsApp de remanejamento' : '💬 WhatsApp de reagendamento'}
                message={movementWhatsAppMessage(lastRescheduledContact.kind, {
                  ...lastRescheduledContact.contact,
                  senderName: accessContext.real_identity.full_name?.trim()
                    || accessContext.full_name?.trim() || accessContext.username,
                  senderTitle: accessContext.function_title?.trim()
                    || accessContext.real_identity.function_title?.trim()
                    || accessContext.primary_context.name?.trim() || 'Equipe CAPO',
                })}
              />
            ) : (
              <div role="alert">
                <p>O endereço da nova consulta não foi confirmado. O aviso está pendente, sem envio automático.</p>
                <button type="button" disabled={!lastRescheduledContact.appointmentId || rescheduleNoticeBusy}
                  onClick={() => void retryRescheduleNoticeLocation()}>
                  {rescheduleNoticeBusy ? 'Consultando endereço…' : 'Verificar endereço e preparar aviso'}
                </button>
              </div>
            )}
          </section>
        )}

        {!isProfessional && familyLinkRebookingId && roleCodes.some((role) =>
          ['administrador', 'administrativo_operacional'].includes(role)) && (
          <FamilyLinkRebookingAction appointmentId={familyLinkRebookingId}
            accessContext={accessContext} notifyAdministrativeOnly={isProfessional} onSaved={() => { void load() }} />
        )}

        {familyReturnNotice && (
          <section className="agenda-schedule-form" aria-label="Aviso de retorno do Familiar/Cuidador">
            <p>Retorno de Familiar/Cuidador registrado. Confira a mensagem e envie manualmente.</p>
            <button type="button" style={capoWhatsAppStyle} onClick={() => {
              const url = `https://web.whatsapp.com/send?phone=${encodeURIComponent(familyReturnNotice.phone)}&text=${encodeURIComponent(familyReturnNotice.text)}`
              if (!openCapoWhatsAppTab(url)) setAppointmentFeedback('O navegador bloqueou o WhatsApp do retorno. Autorize a abertura e tente novamente.')
            }}><CapoWhatsAppIcon /> WhatsApp de retorno do Familiar/Cuidador</button>
          </section>
        )}

        {!isProfessional && familyRescheduledNotice && (
          <section id="agenda-family-movement-notice" className="agenda-schedule-form" aria-label="Comunicação de remarcação familiar">
            <p>Consulta do familiar/cuidador remarcada. Confira o aviso de alteração antes de continuar.</p>
            {familyRescheduledNotice.contact.careLocation ? (
              <button type="button" style={capoWhatsAppStyle} onClick={openFamilyRescheduledWhatsApp}><CapoWhatsAppIcon /> WhatsApp de remarcação do familiar</button>
            ) : (
              <div role="alert">
                <p>O novo endereço do atendimento familiar não foi confirmado; aviso pendente.</p>
                <button type="button" disabled={!familyRescheduledNotice.professionalId || rescheduleNoticeBusy}
                  onClick={() => void retryFamilyRescheduleNoticeLocation()}>
                  {rescheduleNoticeBusy ? 'Consultando endereço…' : 'Verificar endereço do familiar e preparar aviso'}
                </button>
              </div>
            )}
          </section>
        )}

        {appointmentFromHistoryId && state.status === 'success' && (
          <div className="agenda-history-selection" role="status">
            {appointmentFromHistory ? (
              <p><strong>Consulta localizada na agenda:</strong> {appointmentFromHistory.patient_name} · {formatDateTime(appointmentFromHistory.appointment_date)} · {appointmentFromHistory.professional_name} · {appointmentFromHistory.attendance_status}</p>
            ) : (
              <p>Este agendamento histórico não foi encontrado na agenda atual para a data selecionada. Consulte o histórico do paciente para conferir a situação registrada.</p>
            )}
          </div>
        )}

        <div className="agenda-toolbar">
          <div
            className="agenda-tabs"
            role="tablist"
            aria-label="Visualização da agenda"
          >
            {(['day', 'week', 'month'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={view === option}
                onClick={() => {
                  setState(loadingState())
                  setScheduleGrid(loadingState())
                  setMonthlyTarget(null)
                  setView(option)
                  if (!embeddedHome) {
                    setConsultationRangeForView(capoTodayIso(), option)
                  }
                }}
              >
                {{ day: 'Dia', week: 'Semana', month: 'Mês' }[option]}
              </button>
            ))}
          </div>
          <div className="agenda-navigation" aria-label="Navegar pelo período">
            <button
              type="button"
              aria-label="Período anterior"
              onClick={() => {
                setState(loadingState())
                setScheduleGrid(loadingState())
                if (embeddedHome) {
                  setAnchorDate((date) => moveAnchor(date, view, -1))
                } else {
                  moveConsultationRange(-1)
                }
              }}
            >
              Anterior
            </button>
            <button
              type="button"
              onClick={() => {
                setState(loadingState())
                setScheduleGrid(loadingState())
                if (embeddedHome) {
                  setAnchorDate(capoTodayIso())
                } else {
                  const today = capoTodayIso()
                  setConsultationRangeForView(today, view)
                }
              }}
            >
              Hoje
            </button>
            <button
              type="button"
              aria-label="Próximo período"
              onClick={() => {
                setState(loadingState())
                setScheduleGrid(loadingState())
                if (embeddedHome) {
                  setAnchorDate((date) => moveAnchor(date, view, 1))
                } else {
                  moveConsultationRange(1)
                }
              }}
            >
              Próximo
            </button>
          </div>
          <strong className="agenda-period" aria-live="polite">
            {formatPeriod(startDate, endDate, view)}
          </strong>
        </div>

        {!isProfessional && roleCodes.some((role) => ['administrador', 'administrativo_operacional'].includes(role)) && view === 'day' && ((state.status === 'success' && state.data.some((item) => item.attendance_status === 'agendado')) || familyPsychologyCards.some((item) => item.attendance_status === 'agendado') || psychologyGroupSessions.some((session) => session.participants.some((person) => person.attendance_status === 'agendado'))) && (
          <section className="agenda-schedule-form" aria-label="Avisos prévios das consultas">
            <h3>Avisos prévios das consultas</h3>
            {previsitLoadError && <p role="alert">{previsitLoadError}</p>}
            {previsitFeedback && <p role="status">{previsitFeedback}</p>}
            <div className="assistential-table-wrap">
              <table className="assistential-table">
                <thead><tr>
                  <th>Consulta</th><th>Paciente</th><th>Contato prévio</th>
                  {!isProfessional && <th>Ações administrativas</th>}
                </tr></thead>
                <tbody>
                  {(state.status === 'success' ? state.data : []).filter((item) => item.attendance_status === 'agendado').map((item) => {
                    const contact = previsitContacts[item.appointment_id]
                    return (
                      <tr key={item.appointment_id}>
                        <td>{formatDateTime(item.appointment_date)} — {item.professional_name}</td>
                        <td>{item.patient_name}</td>
                        <td>
                          {contact
                            ? ({
                                avisado: '✓ Paciente avisado',
                                confirmou: '✓ Paciente avisado',
                                confirmou_paciente: 'Confirmada pelo paciente (link)',
                                aguardando_paciente: 'Aguardando resposta pelo link',
                                sem_resposta: 'Contato sem resposta',
                                solicitou_cancelamento: 'Solicitou cancelamento',
                                solicitou_remarcacao: 'Solicitou remarcação',
                              } as Record<string, string>)[contact.result] ?? 'Contato registrado'
                            : 'Ainda sem registro de contato prévio'}
                        </td>
                        {!isProfessional && (
                          <td className="agenda-attendance-actions">
                            <PatientWhatsAppButton
                              patientId={item.patient_id}
                              label="💬 Lembrar consulta"
                              prepareMessage={() => prepareAppointmentReminder({
                                appointmentId: item.appointment_id,
                                patientName: item.patient_name,
                                professionalName: item.professional_name,
                                specialtyName: item.specialty_name ?? 'Consulta CAPO',
                                appointmentDate: item.appointment_date,
                                senderName: accessContext.real_identity.full_name?.trim()
                                  || accessContext.full_name?.trim() || accessContext.username,
                                senderTitle: accessContext.function_title?.trim()
                                  || accessContext.real_identity.function_title?.trim()
                                  || accessContext.primary_context.name?.trim() || 'Equipe CAPO',
                              })}
                            />
                            <select
                              aria-label={`Resultado do contato com ${item.patient_name}`}
                              value={previsitOutcomes[item.appointment_id] ?? (
                                contact && ['avisado', 'confirmou', 'solicitou_cancelamento'].includes(contact.result)
                                  ? (contact.result === 'confirmou' ? 'avisado' : contact.result)
                                  : ''
                              )}
                              onChange={(event) => setPrevisitOutcomes((current) => ({
                                ...current, [item.appointment_id]: event.target.value,
                              }))}
                            >
                              <option value="">Resultado do contato</option>
                              <option value="avisado">Paciente avisado</option>
                              <option value="solicitou_cancelamento">Solicitou cancelamento</option>
                            </select>
                            <button
                              type="button"
                              disabled={!previsitOutcomes[item.appointment_id] || previsitBusyId !== null}
                              onClick={() => void registerPrevisitContact(item.appointment_id)}
                            >{(contact?.result === 'avisado' || contact?.result === 'confirmou') && !previsitOutcomes[item.appointment_id]
                              ? '✓ Aviso registrado' : '✓ Registrar aviso'}</button>
                            {contact?.result === 'confirmou' && (
                              <ManualConfirmationCorrection appointmentId={item.appointment_id} kind="patient"
                                patientName={item.patient_name} disabled={previsitBusyId !== null}
                                onCorrected={async () => {
                                  await loadPrevisitContacts()
                                  setPrevisitFeedback('Confirmação corrigida sem alterar agendamento ou presença.')
                                }} />
                            )}
                            <button type="button" onClick={() => preparePrevisitReschedule(item)}>↻ Remarcar</button>
                            <button type="button" onClick={() => prepareAdministrativeReturn(item)}><CapoIcon name="calendar" /> Retorno</button>
                            <button type="button" onClick={() => prepareCancellation(item.appointment_id)}><CapoIcon name="block" /> Cancelar</button>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                  {familyPsychologyCards.filter((item) => item.attendance_status === 'agendado').map((item) => {
                    const aid = String(item.appointment_id)
                    const notice = String(item.last_notice_result ?? '')
                    return <tr key={aid}>
                      <td>{formatDateTime(String(item.appointment_date))} — {String(item.professional_name ?? 'Psicologia')}</td>
                      <td>{String(item.family_name ?? 'Familiar')} <small>Familiar/Cuidador · CAPO {String(item.family_capo_number ?? '')}</small></td>
                      <td>{item.confirmation_decision === 'comparecera'
                        ? '✓ Presença confirmada pelo link'
                        : notice === 'confirmou' ? '✓ Avisado · Confirmado manualmente pelo Administrativo'
                        : notice === 'correcao_pendente' ? 'Confirmação manual corrigida · Pendente'
                        : notice === 'sem_resposta' ? 'Contato sem resposta'
                        : notice === 'avisado' ? '✓ Paciente avisado'
                        : notice === 'solicitou_cancelamento' ? 'Solicitou cancelamento'
                        : 'Ainda sem registro de contato prévio'}</td>
                      <td className="agenda-attendance-actions">
                        <button type="button" style={capoWhatsAppStyle} onClick={() => openFamilyNotice(item)}><CapoWhatsAppIcon /> Lembrar consulta</button>
                        <select aria-label={`Resultado do contato com ${String(item.family_name ?? 'Familiar')}`}
                          value={previsitOutcomes[aid] ?? (notice === 'avisado' || notice === 'solicitou_cancelamento' ? notice : '')}
                          onChange={(event) => setPrevisitOutcomes((current) => ({ ...current, [aid]: event.target.value }))}>
                          <option value="">Resultado do contato</option>
                          <option value="avisado">Paciente avisado</option>
                          <option value="solicitou_cancelamento">Solicitou cancelamento</option>
                        </select>
                        <button type="button" disabled={!previsitOutcomes[aid] || previsitBusyId !== null}
                          onClick={() => void registerFamilyPrevisitContact(item)}>✓ Registrar aviso</button>
                        {notice === 'confirmou' && item.confirmation_decision !== 'comparecera' && (
                          <ManualConfirmationCorrection appointmentId={aid} kind="family"
                            patientName={String(item.family_name ?? 'Familiar')} disabled={previsitBusyId !== null}
                            onCorrected={(result) => {
                              setFamilyPsychologyCards((current) => current.map((row) =>
                                String(row.appointment_id) === aid
                                  ? { ...row, last_notice_result: result } : row))
                              setPrevisitFeedback('Confirmação familiar corrigida, histórico preservado.')
                            }} />
                        )}
                        <button type="button" onClick={() => prepareFamilyReschedule(aid)}>↻ Remarcar</button>
                        <button type="button" onClick={() => prepareCancellation(aid)}>Cancelar</button>
                        {familyRescheduleId === aid && (
                          <div className="agenda-form-grid" aria-label={`Remarcar consulta de ${String(item.family_name ?? 'familiar')}`}>
                            <label>Nova data
                              <CapoDateInput  value={familyRescheduleDate}
                                onChange={(event) => void selectFamilyRescheduleDate(String(item.professional_id), event.target.value)} />
                            </label>
                            <label>Novo horário
                              <select value={familyRescheduleStart} onChange={(event) => setFamilyRescheduleStart(event.target.value)}>
                                <option value="">Selecionar horário</option>
                                {familyRescheduleSlots.map((slot) => <option key={slot.slot_start} value={slot.slot_start}>{slot.slot_time}</option>)}
                              </select>
                            </label>
                            <label>Motivo (opcional)
                              <input value={familyRescheduleReason} maxLength={500}
                                onChange={(event) => setFamilyRescheduleReason(event.target.value)} />
                            </label>
                            <button type="button" disabled={!familyRescheduleStart || familyRescheduleBusy}
                              onClick={() => void applyFamilyReschedule(String(item.professional_id))}>Confirmar remarcação</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  })}
                  {psychologyGroupSessions.flatMap((session) => session.participants.filter((person) => person.attendance_status === 'agendado').map((person) => (
                    <tr key={person.appointment_id}>
                      <td>{formatDateTime(session.start)} — Psicologia / {session.name}</td>
                      <td>{person.patient_name} <small>Terapia em grupo</small></td>
                      <td>{previsitContacts[person.appointment_id] ? previsitIndicator(previsitContacts[person.appointment_id].result) : 'Ainda sem registro de contato prévio'}</td>
                      <td className="agenda-attendance-actions">
                        <PatientWhatsAppButton patientId={person.patient_id} label="💬 Lembrar consulta"
                          prepareMessage={() => prepareAppointmentReminder({
                            appointmentId: person.appointment_id,
                            patientName: person.patient_name,
                            professionalName: session.professional_name || professionalOptions.find(([id]) => id === session.professional_id)?.[1] || 'Profissional CAPO',
                            specialtyName: 'Psicologia — ' + session.name,
                            appointmentDate: session.start,
                            senderName: accessContext.real_identity.full_name?.trim() || accessContext.full_name?.trim() || accessContext.username,
                            senderTitle: accessContext.function_title?.trim() || accessContext.real_identity.function_title?.trim() || accessContext.primary_context.name?.trim() || 'Equipe CAPO',
                          })} />
                        <select aria-label={`Resultado do contato com ${person.patient_name}`}
                          value={previsitOutcomes[person.appointment_id] ?? ''}
                          onChange={(event) => setPrevisitOutcomes((current) => ({ ...current, [person.appointment_id]: event.target.value }))}>
                          <option value="">Resultado do contato</option>
                          <option value="avisado">Paciente avisado</option>
                          <option value="solicitou_cancelamento">Solicitou cancelamento</option>
                        </select>
                        <button type="button" disabled={!previsitOutcomes[person.appointment_id] || previsitBusyId !== null}
                          onClick={() => void registerPrevisitContact(person.appointment_id)}>✓ Registrar aviso</button>
                        <button type="button" onClick={() => {
                          const next = localDate(session.date)
                          next.setDate(next.getDate() + 7)
                          setGroupRescheduleAppointmentId(person.appointment_id)
                          setGroupRescheduleDate(dateInputValue(next))
                          setGroupRescheduleReason('')
                          document.getElementById(`grupo-${session.group_id}-${session.date}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }}>↻ Remarcar</button>
                        <button type="button" onClick={() => prepareCancellation(person.appointment_id)}>Cancelar</button>
                      </td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {isProfessional && !embeddedHome && (
          <div className="agenda-attendance-notes">
            <label>Observação do atendimento<input value={attendanceNotes} onChange={(event) => setAttendanceNotes(event.target.value)} /></label>
            <label>Motivo da falta<input value={attendanceReason} onChange={(event) => setAttendanceReason(event.target.value)} /></label>
          </div>
        )}

        {cancelAppointmentId && (
          <section ref={cancelPanelRef} className="agenda-cancel-panel" aria-labelledby="agenda-cancel-title">
            <div>
              <h3 id="agenda-cancel-title">Cancelar agendamento</h3>
              <p>O cancelamento exige motivo e mantém o registro para auditoria. Nenhuma consulta será cancelada antes de confirmar abaixo.</p>
            </div>
            <label>
              Motivo do cancelamento *
              <textarea
                rows={2}
                maxLength={500}
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
              />
            </label>
            <div className="agenda-cancel-actions">
              <button
                type="button"
                className="agenda-cancel-confirm"
                disabled={busyAppointmentId === cancelAppointmentId || cancelReason.trim().length < 5}
                onClick={() => void cancelAppointment()}
              >
                {busyAppointmentId === cancelAppointmentId ? 'Cancelando…' : 'Confirmar cancelamento'}
              </button>
              <button
                type="button"
                disabled={busyAppointmentId === cancelAppointmentId}
                onClick={() => {
                  setCancelAppointmentId('')
                  setCancelReason('')
                }}
              >
                Manter agendamento
              </button>
            </div>
          </section>
        )}

        <div aria-live="polite">
          {canReadHomeVisits && homeVisitResult?.key === homeVisitKey && homeVisitResult.error && (
            <p role="alert">Não foi possível consultar a programação de visitas domiciliares: {homeVisitResult.error}</p>
          )}
          {pendingRemanejamentoError && <p role="alert">{pendingRemanejamentoError}</p>}
          {scheduleGrid.status === 'loading' && <p>Carregando horários cadastrados…</p>}
          {scheduleGrid.status === 'error' && (
            <p className="assistential-error" role="alert">
              Não foi possível carregar a grade da agenda: {scheduleGrid.error.message}
            </p>
          )}
          {(scheduleGrid.status === 'empty' || scheduleGrid.status === 'success') && (
            <HomeScheduleGrid
              slots={scheduleGrid.status === 'success' ? scheduleGrid.data : []}
              pendingRemanejamentos={pendingRemanejamentos}
              onRemanejarPending={!isProfessional && roleCodes.some((role) =>
                ['administrador', 'administrativo_operacional'].includes(role))
                ? (item) => navigate('/agenda', { state: {
                    origin: item.kind === 'familiar'
                      ? 'home_family_reschedule_appointment' : 'agenda_block_remanejamento',
                    appointmentId: item.appointment_id,
                    patientId: item.patient_id,
                    patientName: item.patient_name,
                    professionalId: item.professional_id,
                    slotDate: item.slot_date,
                    originalStart: item.original_start,
                    groupParticipant: item.kind === 'grupo',
                    returnRequestId: item.request_id,
                  } }) : undefined}
              startDate={startDate}
              endDate={endDate}
              view={view}
              appointments={calendarAppointments}
              onOpenMonthly={openMonthlyAgenda}
              showProfessional={!professionalId}
              homeVisits={visibleHomeVisits}
              renderVisitActions={isSocialWorkerAgenda ? (visit) => (
                <div className="agenda-home-visit-actions">
                  <button type="button" className="agenda-slot-schedule-button" aria-expanded={activeHomeVisitId === visit.block_id}
                    onClick={() => setActiveHomeVisitId(current => current === visit.block_id ? '' : visit.block_id)}>
                    {activeHomeVisitId === visit.block_id ? 'Fechar' : 'Adicionar paciente'}
                  </button>
                  {activeHomeVisitId === visit.block_id && (
                    <SocialHomeVisits professionalId={professionalId} mode="schedule" compact onlyBlockId={visit.block_id}
                      onChanged={() => setHomeVisitRevision(current => current + 1)} />
                  )}
                </div>
              ) : undefined}
              attendanceOverrides={attendanceOverrides}
              onAttendance={canRegisterAttendance ? updateAttendance : undefined}
              onReturn={isProfessional ? (appointment) => {
                const id = appointment.appointment_id
                if (!hasIndividualContinuity || !individualAppointment(id)) {
                  prepareProfessionalReturn(appointment)
                  return
                }
                if (isDaniloFlow && busyAppointmentId) return
                setContinuityResult(null)
                setContinuitySpecific(false)
                if (isDaniloFlow) {
                  continuitySlotRequest.current++
                  setContinuityDate('')
                  setContinuitySlots([])
                  setContinuitySlot('')
                  setBusyAppointmentId(id)
                  void runIndividualFollowup(id).then(() => load()).finally(() => setBusyAppointmentId(null))
                } else void runIndividualFollowup(id)
              } : undefined}
              onCancel={isScheillaFlow ? undefined : prepareCancellation}
              onSchedule={
                isPsychology2Test ? (slot) => void openTestAdministrativeAgenda(slot) : !isProfessional &&
                roleCodes.some((role) =>
                  ['administrador', 'administrativo_operacional'].includes(role),
                )
                  ? prepareSlotScheduling
                  : undefined
              }
              busyAppointmentId={busyAppointmentId}
              patientSpecialties={patientSpecialties}
              previsitContacts={previsitContacts}
              groupSessions={psychologyGroupSessions}
              familyAppointments={familyPsychologyCards}
              renderIndividualPeriod={undefined}
              renderFamilyReturnAction={(appointmentId) => {
                const family = familyPsychologyCards.find((item) => String(item.appointment_id) === appointmentId)
                if (isScheillaFlow) return family && ['confirmado', 'realizado'].includes(String(family.attendance_status)) ? <button type="button" disabled={busyAppointmentId!==null} onClick={async()=>{setBusyAppointmentId(appointmentId);setContinuityResult(null);setContinuitySpecific(false);setContinuityDate('');setContinuitySlots([]);setContinuitySlot('');try{await runIndividualFollowup(appointmentId,undefined,undefined,false,true);await load()}finally{setBusyAppointmentId(null)}}}>Continuidade</button> : null
                return family && (isProfessional || roleCodes.some((code) => ['administrador', 'administrativo_operacional'].includes(code)))
                  ? <FamilyPsychologyReturnAction key={appointmentId} family={family}
                      accessContext={accessContext} onSaved={() => { void load() }}
                      onNotice={setFamilyReturnNotice} onFeedback={setAppointmentFeedback} />
                  : null
              }}
              renderAdministrativeActions={isScheillaFlow ? undefined : isPsychology2Test ? (appointmentId) => {
                const appointment = calendarAppointments.find(item => item.appointment_id === appointmentId)
                return appointment && appointment.attendance_status === 'agendado' && !ownArtetherapySession(appointmentId)
                  ? <button type="button" className="agenda-slot-schedule-button" disabled={testAdminSwitching} onClick={() => void openTestAdministrativeAgenda(undefined,appointment)}>Remarcar</button> : null
              } : !isProfessional && roleCodes.some((role) => ['administrador', 'administrativo_operacional'].includes(role))
                ? (appointmentId) => {
                    const family = familyPsychologyCards.find((item) => String(item.appointment_id) === appointmentId)
                    if (family) return ['agendado', 'confirmado'].includes(String(family.attendance_status))
                      ? <>
                          <button type="button" style={capoWhatsAppStyle} onClick={() => void openFamilyNotice(family)}><CapoWhatsAppIcon /> Lembrar consulta com link</button>
                          <label>Resultado do aviso
                            <select value={previsitOutcomes[appointmentId] ?? String(family.last_notice_result ?? '')}
                              onChange={(event) => setPrevisitOutcomes((current) => ({ ...current, [appointmentId]: event.target.value }))}>
                              <option value="">Selecionar resultado</option>
                              <option value="avisado">Paciente avisado</option>
                              <option value="solicitou_cancelamento">Solicitou cancelamento</option>
                            </select>
                          </label>
                          <button type="button" disabled={!previsitOutcomes[appointmentId] || previsitBusyId !== null}
                            onClick={() => void registerFamilyPrevisitContact(family)}>Registrar aviso</button>
                          <button type="button" disabled={familyRescheduleBusy} onClick={() => prepareFamilyReschedule(appointmentId)}>Remarcar familiar</button>
                          <button type="button" onClick={() => prepareCancellation(appointmentId)}>Cancelar</button>
                        </> : null
                    const appointment = state.status === 'success' ? state.data.find((item) => item.appointment_id === appointmentId) : undefined
                    if (!appointment || !['agendado', 'confirmado'].includes(appointment.attendance_status)) return null
                    return <>
                      <PatientWhatsAppButton patientId={appointment.patient_id} label="Lembrar consulta"
                        prepareMessage={() => prepareAppointmentReminder({
                          appointmentId: appointment.appointment_id,
                          patientName: appointment.patient_name,
                          professionalName: appointment.professional_name,
                          specialtyName: appointment.specialty_name ?? 'Consulta CAPO',
                          appointmentDate: appointment.appointment_date,
                          senderName: accessContext.real_identity.full_name?.trim() || accessContext.full_name?.trim() || accessContext.username,
                          senderTitle: accessContext.function_title?.trim() || accessContext.real_identity.function_title?.trim() || accessContext.primary_context.name?.trim() || 'Equipe CAPO',
                        })} />
                      <label>Resultado do aviso
                        <select aria-label={`Resultado do aviso para ${appointment.patient_name}`}
                          value={previsitOutcomes[appointmentId] ?? (previsitContacts[appointmentId]?.result === 'confirmou' ? 'avisado' : previsitContacts[appointmentId]?.result ?? '')}
                          onChange={(event) => setPrevisitOutcomes((current) => ({ ...current, [appointmentId]: event.target.value }))}>
                          <option value="">Selecionar resultado</option>
                          <option value="avisado">Paciente avisado</option>
                          <option value="solicitou_cancelamento">Solicitou cancelamento</option>
                        </select>
                      </label>
                      <button type="button" disabled={!previsitOutcomes[appointmentId] || previsitBusyId !== null}
                        onClick={() => void registerPrevisitContact(appointmentId)}>Registrar aviso</button>
                      <button type="button" onClick={() => preparePrevisitReschedule(appointment)}>Remarcar</button>
                      {previsitContacts[appointmentId] && <small>{previsitIndicator(previsitContacts[appointmentId].result)}</small>}
                    </>
                  }
                : undefined}
            />
          )}


          {view !== 'month' && psychologyGroupSessions.length > 0 && (
            <section className="agenda-psychology-sessions" aria-label="Terapia em grupo na agenda oficial">
              <h3>Atendimentos em grupo — Psicologia</h3>
              {psychologyGroupSessions.map((session) => {
                const occupied = session.participants.length
                const canBook = !isProfessional && roleCodes.some((code) =>
                  ['administrador', 'administrativo_operacional'].includes(code))
                const selected = groupBookingId === session.group_id && groupBookingDate === session.date
                return (
                  <article id={`grupo-${session.group_id}-${session.date}`} key={`${session.group_id}:${session.date}`} className="agenda-psychology-session">
                    <div className="agenda-psychology-session-heading">
                      <div>
                        <strong>{session.name}</strong>
                        {!professionalId && <span>{session.professional_name}</span>}
                        <span>{session.date.split('-').reverse().join('/')} · {slotClock(session.start)}–{slotClock(session.end)}</span>
                      </div>
                      <strong>{session.blocked ? 'Grupo bloqueado' : `${occupied}/${session.capacity} vagas`}</strong>
                    </div>
                    {session.blocked && <p role="status">Período bloqueado na agenda da Psicologia. Novas reservas indisponíveis; participantes precisam de remanejamento.</p>}
                    {session.participants.length === 0 && <p>Nenhum paciente agendado neste grupo.</p>}
                    {session.participants.map((participant) => (
                      <div className="agenda-psychology-participant" id={`month-group-participant-${participant.appointment_id}`} key={participant.appointment_id}>
                        <span><strong>{participant.patient_name}</strong> · {participant.attendance_status}</span>
                        {canRegisterAttendance && participant.attendance_status === 'agendado' && (
                          <span className="agenda-home-patient-actions">
                            <button type="button" className="agenda-attendance-confirm"
                              disabled={busyAppointmentId !== null}
                              onClick={() => void updateAttendance(participant.appointment_id, 'confirmado')}>{isScheillaFlow ? 'Iniciar atendimento' : 'Confirmar'}</button>
                            <button type="button" className="agenda-attendance-absence"
                              disabled={busyAppointmentId !== null}
                              onClick={() => void updateAttendance(participant.appointment_id, 'faltou')}>Falta</button>
                          </span>
                        )}
                        {isScheillaFlow && ownArtetherapySession(participant.appointment_id) && ['confirmado','realizado'].includes(participant.attendance_status) && <button type="button" disabled={busyAppointmentId!==null} onClick={()=>setGroupDecision({id:participant.appointment_id,date:session.date})}>Continuidade</button>}
                        {canBook && (
                          <div className="agenda-psychology-participant-admin" aria-label={`Ações administrativas de ${participant.patient_name}`}>
                            {['agendado', 'confirmado'].includes(participant.attendance_status) && (
                              <>
                                <PatientWhatsAppButton patientId={participant.patient_id}
                                  label="Avisar agendamento"
                                  prepareMessage={() => prepareGroupNotice(session, participant)} />
                                <PatientWhatsAppButton patientId={participant.patient_id}
                                  label="Lembrar consulta"
                                  prepareMessage={() => prepareAppointmentReminder({
                                    appointmentId: participant.appointment_id,
                                    patientName: participant.patient_name,
                                    professionalName: session.professional_name || professionalOptions.find(([id]) => id === session.professional_id)?.[1] || 'Profissional CAPO',
                                    specialtyName: 'Psicologia — ' + session.name,
                                    appointmentDate: session.start,
                                    senderName: accessContext.real_identity.full_name?.trim()
                                      || accessContext.full_name?.trim() || accessContext.username,
                                    senderTitle: accessContext.function_title?.trim()
                                      || accessContext.real_identity.function_title?.trim()
                                      || accessContext.primary_context.name?.trim() || 'Equipe CAPO',
                                  })} />
                                <label>Resultado do aviso
                                  <select aria-label={`Resultado do aviso para ${participant.patient_name}`}
                                    value={previsitOutcomes[participant.appointment_id] ?? ''}
                                    onChange={(event) => setPrevisitOutcomes((current) =>
                                      ({ ...current, [participant.appointment_id]: event.target.value }))}>
                                    <option value="">Selecionar resultado</option>
                                    <option value="avisado">Paciente avisado</option>
                                    <option value="solicitou_cancelamento">Solicitou cancelamento</option>
                                  </select>
                                </label>
                                <button type="button"
                                  disabled={!previsitOutcomes[participant.appointment_id] || previsitBusyId !== null}
                                  onClick={() => void registerPrevisitContact(participant.appointment_id)}>
                                  Registrar aviso
                                </button>
                                {previsitContacts[participant.appointment_id] && (
                                  <small>{previsitIndicator(previsitContacts[participant.appointment_id].result)}</small>
                                )}
                              </>
                            )}
                            {['agendado', 'confirmado', 'faltou'].includes(participant.attendance_status) && (
                              <button type="button" disabled={groupRescheduleBusy}
                                onClick={() => {
                                  const next = localDate(session.date)
                                  next.setDate(next.getDate() + 7)
                                  setGroupRescheduleAppointmentId(participant.appointment_id)
                                  setGroupRescheduleDate(dateInputValue(next))
                                  setGroupRescheduleReason('')
                                  setGroupRescheduleFeedback('')
                                }}>Remarcar</button>
                            )}
                            {['agendado', 'confirmado'].includes(participant.attendance_status) && (
                              <button type="button" disabled={busyAppointmentId !== null}
                                onClick={() => prepareCancellation(participant.appointment_id)}>Cancelar</button>
                            )}
                            {groupRescheduleAppointmentId === participant.appointment_id && (
                              <div className="agenda-psychology-booking">
                                <p>Remarcar somente este participante para outra sessão do mesmo grupo.</p>
                                <label>Nova data
                                  <CapoDateInput  min={accessContext.is_homologation_account && accessContext.homologation_context?.enabled ? undefined : capoTodayIso()}
                                    value={groupRescheduleDate} onChange={(event) => setGroupRescheduleDate(event.target.value)} />
                                </label>
                                <label>Motivo (opcional)
                                  <input value={groupRescheduleReason}
                                    onChange={(event) => setGroupRescheduleReason(event.target.value)} />
                                </label>
                                <button type="button" disabled={groupRescheduleBusy || !groupRescheduleDate}
                                  onClick={() => void rescheduleGroupParticipant(session, participant)}>
                                  {groupRescheduleBusy ? 'Salvando…' : 'Confirmar remarcação'}
                                </button>
                                <button type="button" disabled={groupRescheduleBusy}
                                  onClick={() => setGroupRescheduleAppointmentId('')}>Voltar</button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                    {canBook && (
                      <button type="button" disabled={session.blocked || occupied >= session.capacity || groupBookingBusy}
                        onClick={() => {
                          setGroupBookingId(session.group_id)
                          setGroupBookingDate(session.date)
                          setGroupPatientQuery('')
                          setGroupPatientId('')
                          setGroupPatients([])
                          setGroupBookingFeedback('')
                        }}>
                        {session.blocked ? 'Grupo bloqueado' : occupied >= session.capacity ? 'Grupo completo' : `Agendar paciente · ${session.capacity - occupied} vagas`}
                      </button>
                    )}
                    {selected && !session.blocked && (
                      <div className="agenda-psychology-booking">
                        <label>Paciente (nome ou Nº CAPO)
                          <input value={groupPatientQuery} onChange={(event) => {
                            setGroupPatientQuery(event.target.value)
                            setGroupPatientId('')
                            setGroupPatients([])
                          }} />
                        </label>
                        <button type="button" disabled={groupBookingBusy} onClick={() => void searchGroupPatients()}>Buscar</button>
                        {groupPatients.length > 0 && (
                          <label>Selecione o cadastro correto
                            <select value={groupPatientId} onChange={(event) => setGroupPatientId(event.target.value)}>
                              <option value="">Selecionar paciente</option>
                              {groupPatients.map((patient) => (
                                <option key={patient.patient_id} value={patient.patient_id}>
                                  {patient.full_name} · CAPO {patient.patient_number ?? '—'} · CMS {patient.cms ?? '—'}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <button type="button" disabled={!groupPatientId || groupBookingBusy}
                          onClick={() => void bookGroupPatient()}>
                          {groupBookingBusy ? 'Salvando…' : 'Confirmar vaga no grupo'}
                        </button>
                        <button type="button" onClick={() => setGroupBookingId('')}>Voltar</button>
                      </div>
                    )}
                  </article>
                )
              })}
              {groupBookingFeedback && <p role="status">{groupBookingFeedback}</p>}
              {groupRescheduleFeedback && <p role="status">{groupRescheduleFeedback}</p>}
              {previsitFeedback && <p role="status">{previsitFeedback}</p>}
            </section>
          )}
          {familyAgendaError && <p className="assistential-error" role="alert">Falha ao consultar familiares: {familyAgendaError}</p>}
          {psychologyGroupError && (
            <p role="alert">Não foi possível consultar os grupos: {psychologyGroupError}</p>
          )}

          {!professionalId && state.status === 'loading' && <p>Carregando agenda…</p>}
          {!professionalId && state.status === 'error' && (
            <div className="assistential-error" role="alert">
              <p>Não foi possível carregar a agenda: {state.error.message}</p>
              <button type="button" onClick={() => void load()}>
                Tentar novamente
              </button>
            </div>
          )}
          {!professionalId && scheduleGrid.status === 'error' &&
            (state.status === 'success' || state.status === 'empty') && (
              <section aria-label="Agendamentos disponíveis durante falha da grade">
                <p role="status">A consulta de horários livres e bloqueados está indisponível. Abaixo aparecem somente os agendamentos, sem indicação de disponibilidade.</p>
                <AgendaResults
                  appointments={calendarAppointments}
                  onOpenMonthly={openMonthlyAgenda}
                  startDate={startDate}
                  endDate={endDate}
                  view={view}
                  showSpecialty={shouldShowSpecialty}
                  onAttendance={canRegisterAttendance ? updateAttendance : undefined}
                  onCancel={prepareCancellation}
                  busyAppointmentId={busyAppointmentId}
                  previsitContacts={previsitContacts}
                />
              </section>
            )}
          {familyPsychologyCards.length > 0 && ((isProfessional && scheduleGrid.status !== 'success') || (familyRescheduleId && view !== 'day')) && (
            <section id="agenda-familiares-psicologia" aria-label="Atendimentos de familiares na agenda da Psicologia" className="agenda-schedule-form">
              <h3>Atendimentos de familiares — Psicologia</h3>
              <div className="assistential-table-wrap">
                <table className="assistential-table">
                  <thead><tr><th>Data e horário</th><th>Familiar atendido</th><th>Profissional</th><th>Situação</th>{!isProfessional && roleCodes.some((role) => ['administrador', 'administrativo_operacional'].includes(role)) && <th>Remanejamento</th>}</tr></thead>
                  <tbody>
                    {familyPsychologyCards.map((item) => (
                      <tr key={String(item.appointment_id)}>
                        <td>{formatDateTime(String(item.appointment_date))}</td>
                        <td>
                          <strong>{String(item.family_name ?? 'Familiar identificado')}</strong>
                          <small>Nº CAPO: {String(item.family_capo_number ?? 'Pendente')} · CMS: {String(item.family_cms ?? 'Não informado')}</small>
                          {item.source_patient_deceased === true && (
                            <small title="Informação reservada à equipe autorizada">
                              Paciente vinculado: {String(item.source_patient_name ?? 'Não informado')} · óbito em {String(item.source_patient_death_date ?? 'data não registrada').split('-').reverse().join('/')}
                            </small>
                          )}
                        </td>
                        <td>{String(item.professional_name ?? '—')}</td>
                        <td>{String(item.attendance_status ?? '—')}</td>
                        {!isProfessional && roleCodes.some((role) => ['administrador', 'administrativo_operacional'].includes(role)) && (
                          <td>
                            {['agendado', 'confirmado'].includes(String(item.attendance_status)) && (
                              <button type="button" disabled={familyRescheduleBusy} onClick={() => {
                                setFamilyRescheduleId(familyRescheduleId === String(item.appointment_id) ? '' : String(item.appointment_id))
                                setFamilyRescheduleSlots([])
                                setFamilyRescheduleStart('')
                              }}>Remarcar familiar</button>
                            )}
                            {familyRescheduleId === String(item.appointment_id) && (
                              <div className="agenda-form-grid">
                                <label>Nova data
                                  <CapoDateInput  value={familyRescheduleDate} onChange={(event) => void selectFamilyRescheduleDate(String(item.professional_id), event.target.value)} />
                                </label>
                                <label>Novo horário
                                  <select value={familyRescheduleStart} onChange={(event) => setFamilyRescheduleStart(event.target.value)}>
                                    <option value="">Selecionar horário</option>
                                    {familyRescheduleSlots.map((slot) => <option key={slot.slot_start} value={slot.slot_start}>{slot.slot_time}</option>)}
                                  </select>
                                </label>
                                <label>Motivo (opcional)
                                  <input value={familyRescheduleReason} maxLength={500} onChange={(event) => setFamilyRescheduleReason(event.target.value)} />
                                </label>
                                <button type="button" disabled={!familyRescheduleStart || familyRescheduleBusy} onClick={() => void applyFamilyReschedule(String(item.professional_id))}>Confirmar remarcação</button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {professionalId === 'a15e4860-82be-44cf-965c-2d76fb66c062' && !accessContext.is_homologation_account && (
            <SadJulianaAgendaPanel from={startDate} to={endDate} />
          )}
        </div>
      </div>
      {embeddedHome && isProfessional && (
        <aside className="agenda-home-side" aria-label="Indicadores da agenda">
          <ProfessionalDailyCancellations />
          <div className="agenda-home-summary" aria-label="Resumo rápido da agenda">
            <article><span>Agendados</span><strong>{periodScheduled ?? '—'}</strong></article>
            <article><span>Confirmados</span><strong>{periodConfirmed ?? '—'}</strong></article>
            <article><span>Faltosos</span><strong>{periodNoShows ?? '—'}</strong></article>
          </div>
          <Link className="agenda-home-indicator agenda-home-indicator--notifications" to="/notificacoes">
            <span>Notificações</span>
            <strong>{unreadNotifications ?? '—'}</strong>
            <small>Avisos não lidos</small>
          </Link>
          <article className="agenda-home-indicator agenda-home-indicator--no-shows">
            <span>Faltosos</span>
            <strong>{periodNoShows ?? '—'}</strong>
            <small>Encaminhados ao Administrativo</small>
          </article>
          <ProfessionalMonthlyCalendar />
        </aside>
      )}
    </section>
  )
}
