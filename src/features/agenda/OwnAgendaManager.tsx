import { CapoTimeInput } from '../../components/inputs/CapoTimeInput'
import { CapoDateInput } from '../../components/inputs/CapoDateInput'
import { useEffect, useMemo, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase/client'
import { CapoIcon, type CapoIconName } from '../../components/icons/CapoIcon'
import {
  getRpcService,
  type AsyncState,
} from '../../lib/supabase/rpc'
import { PatientWhatsAppButton } from '../../components/contact/PatientWhatsAppButton'
import { movementWhatsAppMessage } from './appointment-communication'
import { useAccessFlow } from '../access/access-context'
import { SocialHomeVisits } from './SocialHomeVisits'
import { resolveProfessionalScreenKind } from '../professional/professional-screen'

type Row = Readonly<Record<string, unknown>>

function validTime24(value: string) {
  return /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value)
}

function record(value: unknown): Row | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Row
    : null
}

function rows(value: unknown, key: string): readonly Row[] {
  const source = record(value)
  const list = source?.[key]
  return Array.isArray(list)
    ? list.filter((item): item is Row => record(item) !== null)
    : []
}

function stringValue(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function booleanValue(value: unknown) {
  return value === true
}

function numberValue(value: unknown, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function weekdayValues(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is number => typeof item === 'number' && item >= 0 && item <= 6)
    : []
}

function timeHHMM(value: unknown) {
  const text = stringValue(value)
  return /^\d{2}:\d{2}/.test(text) ? text.slice(0, 5) : text
}

function dateRangeIncludesSelectedWeekdays(
  startDate: string,
  endDate: string,
  weekdays: readonly number[],
) {
  if (!startDate || !endDate || weekdays.length === 0) return true

  const start = new Date(`${startDate}T12:00:00`)
  const end = new Date(`${endDate}T12:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return false

  const selected = new Set(weekdays)
  const covered = new Set<number>()
  const cursor = new Date(start)
  while (cursor <= end && covered.size < selected.size) {
    const weekday = cursor.getDay()
    if (selected.has(weekday)) covered.add(weekday)
    cursor.setDate(cursor.getDate() + 1)
  }

  return weekdays.every((weekday) => covered.has(weekday))
}

function weekdaySummary(value: unknown) {
  const labels: Readonly<Record<number, string>> = {
    0: 'Dom',
    1: 'Seg',
    2: 'Ter',
    3: 'Qua',
    4: 'Qui',
    5: 'Sex',
    6: 'Sáb',
  }
  return weekdayValues(value).map((weekday) => labels[weekday]).join(', ')
}

type Props = Readonly<{
  professionalId: string
  title?: string
  intro?: string
  allowEmergencySlot?: boolean
  allowStructuralEdit?: boolean
  enablePsychologyGroup?: boolean
  enableSocialHomeVisits?: boolean
}>

type PendingConfirmation = Readonly<{
  overlap: boolean
  affected: boolean
  conflict: boolean
}>

const weekdayLabels: Readonly<Record<number, string>> = {
  0: 'Domingo',
  1: 'Segunda',
  2: 'Terça',
  3: 'Quarta',
  4: 'Quinta',
  5: 'Sexta',
  6: 'Sábado',
}

const recurringAgendaTypes = [
  { value: 'intervalo', label: 'Intervalo / Café' },
  { value: 'alimentacao', label: 'Almoço' },
  { value: 'estudo_caso', label: 'Estudo de caso' },
  { value: 'atendimento_online', label: 'Atendimentos online' },
  { value: 'rotina_administrativa', label: 'Rotinas administrativas' },
] as const

type RecurringAgendaType = (typeof recurringAgendaTypes)[number]['value']

function recurringAgendaTypeLabel(value: unknown) {
  return recurringAgendaTypes.find((item) => item.value === value)?.label ?? stringValue(value)
}

const managementActions = [
  {
    value: 'horario_provisorio',
    icon: 'clock',
    label: 'Alterar horário do dia',
    description: 'Mudar temporariamente os horários nas datas selecionadas, sem alterar o padrão semanal.',
  },
  {
    value: 'bloqueio',
    icon: 'block',
    label: 'Bloquear período',
    description: 'Fechar um intervalo específico da agenda.',
  },
  {
    value: 'alimentacao',
    icon: 'meal',
    label: 'Almoço',
    description: 'Reservar temporariamente o horário de alimentação.',
  },
  {
    value: 'intervalo',
    icon: 'coffee',
    label: 'Café / Intervalo',
    description: 'Reservar um intervalo temporário.',
  },
  {
    value: 'reuniao',
    icon: 'people',
    label: 'Reunião',
    description: 'Bloquear horário para reunião.',
  },
  {
    value: 'atividade',
    icon: 'clipboard',
    label: 'Atividade interna',
    description: 'Reservar período para atividade interna.',
  },
  {
    value: 'relatorio',
    icon: 'chart',
    label: 'Relatório',
    description: 'Reservar período para elaboração de relatório.',
  },
  {
    value: 'excecao',
    icon: 'calendar',
    label: 'Exceção de data',
    description: 'Abrir uma data extra de atendimento, sem alterar o padrão semanal.',
  },
  {
    value: 'urgencia',
    icon: 'medical',
    label: 'Horário de urgência',
    description: 'Abrir excepcionalmente um horário adicional para atendimento de urgência.',
  },
] as const satisfies readonly { value: string; icon: CapoIconName; label: string; description: string }[]

export function OwnAgendaManager({
  professionalId,
  title = 'Gerenciar minha agenda',
  intro = 'Você pode flexibilizar temporariamente sua própria agenda sem depender do Administrativo: ajustar café/almoço, reunião, atividade interna, relatório, bloquear períodos e alterar provisoriamente o horário em uma data específica. Alterações permanentes de jornada, turno, carga ou horário seguem Coordenação → anuência → efetivação administrativa.',
  allowEmergencySlot = false,
  allowStructuralEdit = false,
  enablePsychologyGroup = false,
  enableSocialHomeVisits = false,
}: Props) {
  const { accessContext } = useAccessFlow()
  const rpc = useMemo(() => getRpcService(), [])
  const socialHomeVisitsEligible = enableSocialHomeVisits || (
    accessContext?.professional_id === professionalId &&
    resolveProfessionalScreenKind(accessContext) === 'assistencia_social'
  )
  const [configuration, setConfiguration] = useState<AsyncState<unknown> | null>(null)
  const [, setConfigId] = useState('')
  const [entryType, setEntryType] = useState('')
  const [showVisitBlocking, setShowVisitBlocking] = useState(false)
  useEffect(() => {
    setShowVisitBlocking(false)
  }, [professionalId])

  const [date, setDate] = useState('')
  const [dateEnd, setDateEnd] = useState('')
  const [affectedRanges, setAffectedRanges] = useState<readonly { date: string; config_id: string; count: number; start_time: string; end_time: string; appointment_ids?: readonly string[] }[]>([])
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [includeCoffee,setIncludeCoffee] = useState(false)
  const [includeLunch,setIncludeLunch] = useState(false)
  const [coffeeStart,setCoffeeStart] = useState('')
  const [coffeeEnd,setCoffeeEnd] = useState('')
  const [lunchStart,setLunchStart] = useState('')
  const [lunchEnd,setLunchEnd] = useState('')
  const temporaryWithBreaks = entryType === 'horario_provisorio' || entryType === 'excecao'
  const [description, setDescription] = useState('')
  const [rescheduleInstructions, setRescheduleInstructions] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [needsRemanejamento, setNeedsRemanejamento] = useState(false)
  const [affectedAppointments, setAffectedAppointments] = useState<readonly Row[]>([])
  const [affectedLoading, setAffectedLoading] = useState(false)
  const [remanejamentoId, setRemanejamentoId] = useState('')
  const [remanejamentoDate, setRemanejamentoDate] = useState('')
  const [remanejamentoStart, setRemanejamentoStart] = useState('')
  const [remanejamentoReason, setRemanejamentoReason] = useState('')
  const [remanejamentoSlots, setRemanejamentoSlots] = useState<readonly Row[]>([])
  const [remanejamentoBusy, setRemanejamentoBusy] = useState(false)
  const [remanejamentoContact, setRemanejamentoContact] = useState<Readonly<{
    patientId: string
    patientName: string
    oldStart: string
    newStart: string
    careLocation: string
    professionalName: string
    specialtyName: string
  }> | null>(null)
  const [busy, setBusy] = useState(false)
  const [, setPendingConfirmation] =
    useState<PendingConfirmation | null>(null)
  const [structuralConfigId, setStructuralConfigId] = useState('')
  const [structuralExpectedUpdatedAt, setStructuralExpectedUpdatedAt] = useState('')
  const [structuralStartDate, setStructuralStartDate] = useState('')
  const [structuralEndDate, setStructuralEndDate] = useState('')
  const [structuralUnlimited, setStructuralUnlimited] = useState(true)
  const [structuralStartTime, setStructuralStartTime] = useState('')
  const [structuralEndTime, setStructuralEndTime] = useState('')
  const [structuralDuration, setStructuralDuration] = useState('')
  const [structuralWeekdays, setStructuralWeekdays] = useState<number[]>([])
  const [structuralNotes, setStructuralNotes] = useState('')
  const [structuralJustification, setStructuralJustification] = useState('')
  const [structuralFeedback, setStructuralFeedback] = useState<string | null>(null)
  const [structuralBusy, setStructuralBusy] = useState(false)
  const [recurringType, setRecurringType] = useState<RecurringAgendaType>('intervalo')
  const [intervalViewWeekday, setIntervalViewWeekday] = useState('')
  const [recurringStartTime, setRecurringStartTime] = useState('')
  const [recurringEndTime, setRecurringEndTime] = useState('')
  const [recurringWeekdays, setRecurringWeekdays] = useState<number[]>([])
  const [recurringDescription, setRecurringDescription] = useState('')
  const [recurringFeedback, setRecurringFeedback] = useState<string | null>(null)
  const [recurringBusy, setRecurringBusy] = useState(false)
  const [groupContext, setGroupContext] = useState<AsyncState<unknown> | null>(null)
  const [groupMode, setGroupMode] = useState<'individual' | 'mista' | 'grupo'>('individual')
  const [groupName, setGroupName] = useState('')
  const [groupCapacity, setGroupCapacity] = useState('8')
  const [groupStartTime, setGroupStartTime] = useState('')
  const [groupEndTime, setGroupEndTime] = useState('')
  const [groupWeekdays, setGroupWeekdays] = useState<number[]>([])
  const [groupBusy, setGroupBusy] = useState(false)
  const [groupFeedback, setGroupFeedback] = useState<string | null>(null)

  const groups = groupContext?.status === 'success' ? rows(groupContext.data, 'groups') : []
  const psychologyEligible = enablePsychologyGroup || (groupContext?.status === 'success' && record(groupContext.data)?.eligible === true)

  const configurations =
    configuration?.status === 'success'
      ? rows(configuration.data, 'configurations')
      : []

  // Padrões desativados continuam no histórico, mas não são opções de trabalho.
  const activeConfigurations = configurations.filter((item) => booleanValue(item.is_active))

  const selectedStructuralConfiguration = activeConfigurations.find(
    (item) => stringValue(item.config_id) === structuralConfigId,
  )

  const recurringIntervals = selectedStructuralConfiguration
    ? rows(selectedStructuralConfiguration, 'blocks').filter((item) => {
        const weekday = item.weekday
        return (
          booleanValue(item.is_active) &&
          typeof weekday === 'number' &&
          weekday >= 0 &&
          weekday <= 6 &&
          !stringValue(item.specific_date) &&
          recurringAgendaTypes.some((type) => type.value === stringValue(item.block_type))
        )
      })
    : []

  useEffect(() => {
    let active = true
    setConfiguration({ status: 'loading' })
    void rpc.getAgendaConfiguration(professionalId).then((result) => {
      if (!active) return
      setConfiguration(result)
      if (result.status === 'success') {
        const list = rows(result.data, 'configurations')
        const activeConfig = list.find((item) => booleanValue(item.is_active))
        if (activeConfig) {
          const activeId = stringValue(activeConfig.config_id)
          setConfigId(activeId)
          setStructuralConfigId(activeId)
          setStructuralExpectedUpdatedAt(stringValue(activeConfig.updated_at))
          setStructuralStartDate(stringValue(activeConfig.start_date))
          setStructuralEndDate(stringValue(activeConfig.end_date))
          setStructuralUnlimited(!stringValue(activeConfig.end_date))
          setStructuralStartTime(timeHHMM(activeConfig.start_time))
          setStructuralEndTime(timeHHMM(activeConfig.end_time))
          setStructuralDuration(String(numberValue(activeConfig.appointment_duration_minutes, 0) || ''))
          setStructuralWeekdays([...weekdayValues(activeConfig.weekdays)])
          setStructuralNotes(stringValue(activeConfig.notes))
        } else if (allowStructuralEdit) {
          const today = new Date()
          const local = [
            today.getFullYear(),
            String(today.getMonth() + 1).padStart(2, '0'),
            String(today.getDate()).padStart(2, '0'),
          ].join('-')
          setStructuralConfigId('')
          setStructuralExpectedUpdatedAt('')
          setStructuralStartDate(local)
          setStructuralEndDate('')
          setStructuralUnlimited(true)
          setStructuralStartTime('')
          setStructuralEndTime('')
          setStructuralDuration('')
          setStructuralWeekdays([])
          setStructuralNotes('')
        }
      }
    })
    return () => {
      active = false
    }
  }, [allowStructuralEdit, professionalId, rpc])

  useEffect(() => {
    if (!allowStructuralEdit) return
    let active = true
    setGroupContext({ status: 'loading' })
    void rpc.getPsychologyGroupSchedule(professionalId).then((result) => {
      if (active) setGroupContext(result)
    })
    return () => { active = false }
  }, [allowStructuralEdit, professionalId, rpc])

  function validateGroupConfiguration(weekdays: readonly number[]) {
    if (groupMode === 'individual') return ''
    if (
      groupWeekdays.length === 0 ||
      groupWeekdays.some((day) => !weekdays.includes(day)) ||
      groupName.trim().length < 3 || groupName.trim().length > 120 ||
      !validTime24(groupStartTime) || !validTime24(groupEndTime) ||
      groupEndTime <= groupStartTime ||
      groupStartTime < structuralStartTime || groupEndTime > structuralEndTime ||
      !Number.isInteger(Number(groupCapacity)) ||
      Number(groupCapacity) < 1 || Number(groupCapacity) > 100
    ) {
      return 'Informe nome (mínimo 3 letras), vagas, dias e horários do grupo em HH:MM dentro do turno semanal.'
    }
    if (groupMode === 'grupo' && (groupStartTime !== structuralStartTime || groupEndTime !== structuralEndTime)) {
      return 'No modo exclusivamente em grupo, o período deve cobrir todo o turno do padrão.'
    }
    return ''
  }

  async function saveGroupSchedule(savedConfigId?: string, savedWeekdays?: readonly number[]) {
    const targetId = savedConfigId || structuralConfigId
    const weekdays = savedWeekdays || structuralWeekdays
    if (!targetId || (!savedConfigId && !activeConfigurations.some((item) => stringValue(item.config_id) === targetId))) {
      setGroupFeedback('Salve o padrão semanal para habilitar a terapia em grupo.')
      return false
    }
    if (groupMode === 'individual') return true
    const validation = validateGroupConfiguration(weekdays)
    if (validation) {
      setGroupFeedback(validation)
      return false
    }
    setGroupBusy(true)
    setGroupFeedback(null)
    try {
      const response = await rpc.createPsychologyGroupSchedule({
        configId: targetId, weekdays: [...groupWeekdays],
        startTime: groupStartTime, endTime: groupEndTime,
        name: groupName.trim(), capacity: Number(groupCapacity), mode: groupMode,
      })
      const payload = response.status === 'success' ? record(response.data) : null
      if (response.status !== 'success' || payload?.success !== true) {
        setGroupFeedback(response.status === 'error' ? response.error.message : stringValue(payload?.message) || 'O banco não confirmou a criação do grupo.')
        return false
      }
      setGroupFeedback('Período coletivo registrado na agenda oficial, com vagas configuradas.')
      setGroupName('')
      setGroupWeekdays([])
      const refreshed = await rpc.getPsychologyGroupSchedule(professionalId)
      setGroupContext(refreshed)
      await refreshConfigurationAfterRecurringChange(targetId)
      return true
    } finally {
      setGroupBusy(false)
    }
  }

  function resetForm() {
    setEntryType('')
    setDate('')
    setDateEnd('')
    setAffectedRanges([])
    setStartTime('')
    setEndTime('')
    setIncludeCoffee(false);setIncludeLunch(false);setCoffeeStart('');setCoffeeEnd('');setLunchStart('');setLunchEnd('')
    setDescription('')
    setRescheduleInstructions('')
    setPendingConfirmation(null)
    setAffectedAppointments([])
    setNeedsRemanejamento(false)
  }

  async function refreshAffectedAppointments(ranges = affectedRanges) {
    if (!startTime || !endTime || ranges.length === 0) return
    setAffectedLoading(true)
    const results = await Promise.all(ranges.map((item) =>
      rpc.getAgendaBlockAffected(item.config_id, item.date, timeHHMM(item.start_time), timeHHMM(item.end_time))))
    const problems = results.filter((result) => result.status === 'error')
    if (problems.length > 0) {
      setFeedback('Bloqueio não aplicado: falha ao consultar todas as consultas atingidas. Confira a agenda oficial.')
      setAffectedLoading(false)
      return
    }
    const unique = new Map<string, Row>()
    for (const [index,result] of results.entries()) {
      if (result.status !== 'success') continue
      const allowedIds = ranges[index]?.appointment_ids
      for (const appointment of result.data) {
        const id = stringValue(appointment.appointment_id)
        if (id && (!allowedIds || allowedIds.includes(id))) unique.set(id, appointment)
      }
    }
    setAffectedAppointments([...unique.values()])
    setAffectedLoading(false)
  }

  async function loadRemanejamentoSlots(targetDate: string) {
    setRemanejamentoDate(targetDate)
    setRemanejamentoStart('')
    setRemanejamentoSlots([])
    if (!targetDate) return
    const result = await rpc.getAvailableAppointmentSlots(professionalId, targetDate)
    if (result.status === 'success') {
      setRemanejamentoSlots(result.data as readonly Row[])
    } else if (result.status === 'error') {
      setFeedback(result.error.message)
    }
  }

  async function applyRemanejamento() {
    const appointment = affectedAppointments.find((item) => stringValue(item.appointment_id) === remanejamentoId)
    const kind = stringValue(appointment?.appointment_kind)
    if (!appointment || remanejamentoBusy || !allowStructuralEdit ||
        (kind === 'grupo' ? !remanejamentoDate : !remanejamentoStart)) return
    setRemanejamentoBusy(true)
    const result = kind === 'grupo'
      ? await rpc.reschedulePsychologyGroupParticipant(remanejamentoId, remanejamentoDate, remanejamentoReason)
      : kind === 'familiar'
        ? await rpc.rescheduleFamilyPsychologyAppointment(remanejamentoId, professionalId, remanejamentoStart, remanejamentoReason)
        : await rpc.rescheduleAppointment({
          appointmentId: remanejamentoId,
          newProfessionalId: professionalId,
          newSlotStart: remanejamentoStart,
          reason: remanejamentoReason,
          origin: 'bloqueio_agenda',
          newNotes: '',
        })
    if (result.status === 'success') {
      const response = record(result.data)
      const newId = stringValue(response?.new_appointment_id)
      const locationResult = newId ? await rpc.getAppointmentCareLocation(newId) : null
      const location = locationResult?.status === 'success' ? record(locationResult.data) : null
      const careLocation = stringValue(location?.care_location).trim()
      const noticeProfessionalName = stringValue(appointment.professional_name)
        || (accessContext?.professional_id === professionalId ? accessContext.full_name?.trim() || '' : '')
      const noticeSpecialtyName = stringValue(appointment.specialty_name)
        || (accessContext?.professional_id === professionalId
          ? accessContext.specialties?.find((entry) => entry.is_primary)?.specialty_name
            || accessContext.specialties?.[0]?.specialty_name || '' : '')
      const canPrepareNotice = (kind === 'paciente' || kind === 'grupo')
        && Boolean(careLocation && noticeProfessionalName && noticeSpecialtyName)
      setRemanejamentoContact(canPrepareNotice ? {
        patientId: stringValue(appointment.person_id),
        patientName: stringValue(appointment.person_name),
        oldStart: stringValue(appointment.appointment_date),
        newStart: kind === 'grupo' ? stringValue(response?.new_appointment_start) : remanejamentoStart,
        careLocation,
        professionalName: noticeProfessionalName,
        specialtyName: noticeSpecialtyName,
      } : null)
      setFeedback((kind === 'paciente' || kind === 'grupo') && !canPrepareNotice
        ? 'Consulta remarcada e histórico preservado. Aviso pendente: confirme o local, nome do profissional e especialidade antes de enviar.'
        : 'Consulta remarcada e histórico preservado. Confira as demais pendências antes de bloquear.')
      setRemanejamentoId('')
      setRemanejamentoStart('')
      setRemanejamentoSlots([])
      await refreshAffectedAppointments()
    } else if (result.status === 'error') {
      setFeedback(result.error.message)
    }
    setRemanejamentoBusy(false)
  }

  function startNewStructuralConfiguration() {
    const today = new Date()
    const local = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-')
    setStructuralConfigId('')
    setStructuralExpectedUpdatedAt('')
    setStructuralStartDate(local)
    setStructuralEndDate('')
    setStructuralUnlimited(true)
    setStructuralStartTime('')
    setStructuralEndTime('')
    setStructuralDuration('')
    setStructuralWeekdays([])
    setStructuralNotes('')
    setStructuralJustification('')
    setRecurringWeekdays([])
    setRecurringStartTime('')
    setRecurringEndTime('')
    setRecurringDescription('')
    setRecurringFeedback(null)
    setStructuralFeedback(null)
  }

  function selectStructuralConfiguration(id: string) {
    if (!id) {
      startNewStructuralConfiguration()
      return
    }
    setStructuralConfigId(id)
    setStructuralFeedback(null)
    const selected = activeConfigurations.find((item) => stringValue(item.config_id) === id)
    if (!selected) {
      setStructuralExpectedUpdatedAt('')
      return
    }
    setStructuralExpectedUpdatedAt(stringValue(selected.updated_at))
    setStructuralStartDate(stringValue(selected.start_date))
    setStructuralEndDate(stringValue(selected.end_date))
    setStructuralUnlimited(!stringValue(selected.end_date))
    setStructuralStartTime(timeHHMM(selected.start_time))
    setStructuralEndTime(timeHHMM(selected.end_time))
    setStructuralDuration(String(numberValue(selected.appointment_duration_minutes, 0) || ''))
    setStructuralWeekdays([...weekdayValues(selected.weekdays)])
    setStructuralNotes(stringValue(selected.notes))
    setRecurringWeekdays([])
    setRecurringFeedback(null)
  }

  function toggleStructuralWeekday(weekday: number, checked: boolean) {
    setStructuralWeekdays((current) =>
      checked
        ? [...new Set([...current, weekday])].sort((a, b) => a - b)
        : current.filter((item) => item !== weekday),
    )
  }

  function toggleRecurringWeekday(weekday: number, checked: boolean) {
    setRecurringWeekdays((current) =>
      checked
        ? [...new Set([...current, weekday])].sort((a, b) => a - b)
        : current.filter((item) => item !== weekday),
    )
  }

  async function refreshConfigurationAfterRecurringChange(preferredId?: string) {
    const refreshed = await rpc.getAgendaConfiguration(professionalId)
    setConfiguration(refreshed)
    if (refreshed.status !== 'success') return
    const list = rows(refreshed.data, 'configurations')
    const selected =
      list.find((item) => stringValue(item.config_id) === (preferredId || structuralConfigId)) ??
      list.find((item) => booleanValue(item.is_active))
    if (!selected) return
    setStructuralConfigId(stringValue(selected.config_id))
    setStructuralExpectedUpdatedAt(stringValue(selected.updated_at))
  }

  async function saveRecurringInterval() {
    if (
      recurringBusy ||
      !structuralConfigId ||
      recurringWeekdays.length === 0 ||
      !validTime24(recurringStartTime) ||
      !validTime24(recurringEndTime) ||
      recurringEndTime <= recurringStartTime
    ) {
      setRecurringFeedback('Selecione os dias e informe um intervalo de horário válido.')
      return
    }

    if (recurringWeekdays.some((weekday) => !structuralWeekdays.includes(weekday))) {
      setRecurringFeedback('O intervalo só pode ser aplicado aos dias ativos da agenda.')
      return
    }

    // Orienta sem duplicar o bloqueio existente; a validação canônica permanece no banco.
    const overlap = recurringIntervals.find((item) =>
      recurringWeekdays.includes(numberValue(item.weekday, -1)) &&
      timeHHMM(item.start_time) < recurringEndTime &&
      timeHHMM(item.end_time) > recurringStartTime)
    if (overlap) {
      setRecurringFeedback(
        `Já existe ${recurringAgendaTypeLabel(overlap.block_type)} em ${weekdayLabels[numberValue(overlap.weekday, -1)] ?? 'dia'} (${timeHHMM(overlap.start_time)}–${timeHHMM(overlap.end_time)}). Selecione outro horário ou consulte o intervalo existente; nenhum bloqueio duplicado foi criado.`,
      )
      return
    }

    setRecurringBusy(true)
    setRecurringFeedback(null)
    const result = await rpc.saveAgendaRecurringInterval({
      agendaConfigId: structuralConfigId,
      weekdays: recurringWeekdays,
      startTime: recurringStartTime,
      endTime: recurringEndTime,
      blockType: recurringType,
      description: recurringDescription.trim() || null,
    })

    if (result.status === 'error') {
      setRecurringFeedback(result.error.message)
      setRecurringBusy(false)
      return
    }

    const payload = record(result.data)
    if (payload?.success === false) {
      setRecurringFeedback(
        stringValue(payload.message) || 'O intervalo semanal não foi registrado.',
      )
      setRecurringBusy(false)
      return
    }

    setRecurringFeedback('Intervalo semanal aplicado à configuração-base.')
    setRecurringStartTime('')
    setRecurringEndTime('')
    setRecurringWeekdays([])
    setRecurringDescription('')
    await refreshConfigurationAfterRecurringChange()
    setRecurringBusy(false)
  }

  async function removeRecurringInterval(blockId: string) {
    if (!blockId || recurringBusy) return
    if (!window.confirm('Remover este intervalo semanal recorrente? A alteração afetará as próximas ocorrências desse dia.')) return
    setRecurringBusy(true)
    setRecurringFeedback(null)
    const result = await rpc.setAgendaRecurringIntervalStatus(blockId, false)
    if (result.status === 'error') {
      setRecurringFeedback(result.error.message)
      setRecurringBusy(false)
      return
    }
    setRecurringFeedback('Intervalo semanal removido da grade ativa.')
    await refreshConfigurationAfterRecurringChange()
    setRecurringBusy(false)
  }

  async function deactivateSelectedStructuralConfiguration() {
    if (
      structuralBusy ||
      !structuralConfigId ||
      !structuralExpectedUpdatedAt
    ) {
      setStructuralFeedback('Selecione o padrão semanal que deseja desativar.')
      return
    }

    if (structuralJustification.trim().length < 5) {
      setStructuralFeedback('Informe a justificativa antes de desativar o padrão selecionado.')
      return
    }

    const today = new Date()
    const effectiveDate = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-')

    setStructuralBusy(true)
    setStructuralFeedback(null)
    const result = await rpc.setAgendaConfigurationStatus({
      configId: structuralConfigId,
      isActive: false,
      effectiveDate,
      justification: structuralJustification.trim(),
      expectedUpdatedAt: structuralExpectedUpdatedAt,
    })

    if (result.status === 'error') {
      setStructuralFeedback(result.error.message)
      setStructuralBusy(false)
      return
    }

    const payload = record(result.data)
    if (payload?.success === false) {
      setStructuralFeedback(
        stringValue(payload.message) ||
          'O padrão não foi desativado porque existem atendimentos que precisam ser tratados.',
      )
      setStructuralBusy(false)
      return
    }

    const refreshed = await rpc.getAgendaConfiguration(professionalId)
    setConfiguration(refreshed)
    setStructuralJustification('')
    if (refreshed.status === 'success') {
      const nextActive = rows(refreshed.data, 'configurations').find(
        (item) => booleanValue(item.is_active),
      )
      if (nextActive) {
        selectStructuralConfiguration(stringValue(nextActive.config_id))
        setConfigId(stringValue(nextActive.config_id))
      } else {
        startNewStructuralConfiguration()
        setConfigId('')
      }
    }
    setStructuralFeedback('Padrão semanal desativado sem alterar os demais padrões.')
    setStructuralBusy(false)
  }

  async function saveStructuralConfiguration() {
    if (
      !structuralUnlimited && structuralEndDate &&
      !dateRangeIncludesSelectedWeekdays(
        structuralStartDate,
        structuralEndDate,
        structuralWeekdays,
      )
    ) {
      setStructuralFeedback(
        'A vigência informada não alcança todos os dias da semana selecionados. Ajuste o fim da vigência ou os dias marcados.',
      )
      return
    }

    if (
      structuralBusy ||
      !structuralStartDate ||
      !validTime24(structuralStartTime) ||
      !validTime24(structuralEndTime) ||
      structuralEndTime <= structuralStartTime ||
      Number(structuralDuration) <= 0 ||
      structuralWeekdays.length === 0
    ) {
      setStructuralFeedback('Informe vigência, dias da semana, horários válidos em 24h (HH:MM) e duração.')
      return
    }

    // Quando Psicologia estiver no modo misto/coletivo, o mesmo comando salva o
    // padrão e registra o grupo, sem exigir um segundo botão escondido.
    if (psychologyEligible && groupMode !== 'individual') {
      const validation = validateGroupConfiguration(structuralWeekdays)
      if (validation) {
        setStructuralFeedback(validation)
        setGroupFeedback(validation)
        return
      }
    }

    setStructuralBusy(true)
    setStructuralFeedback(null)
    const result = await rpc.saveAgendaConfiguration({
      configId: structuralConfigId || null,
      professionalId,
      startDate: structuralStartDate,
      endDate: structuralUnlimited ? null : structuralEndDate || null,
      startTime: structuralStartTime,
      endTime: structuralEndTime,
      durationMinutes: Number(structuralDuration),
      weekdays: structuralWeekdays,
      notes: structuralNotes.trim() || null,
      expectedUpdatedAt: structuralConfigId ? structuralExpectedUpdatedAt || null : null,
      justification: structuralJustification.trim() || null,
    })

    if (result.status === 'error') {
      setStructuralFeedback(result.error.message)
      setStructuralBusy(false)
      return
    }

    const payload = record(result.data)
    if (payload?.success === false) {
      setStructuralFeedback(
        stringValue(payload.message) ||
          'A alteração não foi aplicada porque existem atendimentos que precisam ser tratados antes.',
      )
      setStructuralBusy(false)
      return
    }

    const savedConfigId = stringValue(payload?.config_id) || structuralConfigId
    setStructuralFeedback(
      structuralConfigId
        ? 'Padrão semanal atualizado sem alterar os demais dias.'
        : 'Novo padrão semanal adicionado sem alterar os padrões já existentes.',
    )
    setStructuralJustification('')
    const refreshed = await rpc.getAgendaConfiguration(professionalId)
    setConfiguration(refreshed)
    if (refreshed.status === 'success') {
      const refreshedConfigurations = rows(refreshed.data, 'configurations')
      const savedConfig =
        refreshedConfigurations.find(
          (item) => stringValue(item.config_id) === savedConfigId,
        ) ??
        refreshedConfigurations.find((item) => booleanValue(item.is_active))
      if (savedConfig) {
        const id = stringValue(savedConfig.config_id)
        setConfigId(id)
        setStructuralConfigId(id)
        setStructuralExpectedUpdatedAt(stringValue(savedConfig.updated_at))
        setStructuralStartDate(stringValue(savedConfig.start_date))
        setStructuralEndDate(stringValue(savedConfig.end_date))
        setStructuralUnlimited(!stringValue(savedConfig.end_date))
        setStructuralStartTime(timeHHMM(savedConfig.start_time))
        setStructuralEndTime(timeHHMM(savedConfig.end_time))
        setStructuralDuration(String(numberValue(savedConfig.appointment_duration_minutes, 0) || ''))
        setStructuralWeekdays([...weekdayValues(savedConfig.weekdays)])
        setStructuralNotes(stringValue(savedConfig.notes))
      }
    }
    if (psychologyEligible && groupMode !== 'individual') {
      if (!savedConfigId) {
        setStructuralFeedback('Padrão salvo, mas o banco não informou qual configuração recebeu os horários. O grupo não foi gravado.')
      } else {
        const groupSaved = await saveGroupSchedule(savedConfigId, structuralWeekdays)
        setStructuralFeedback(groupSaved
          ? 'Padrão semanal e período coletivo salvos. Confira o grupo na agenda oficial.'
          : 'Padrão semanal salvo, mas o período coletivo NÃO foi criado. Confira a mensagem do grupo e corrija antes de agendar pacientes.')
      }
    }
    setStructuralBusy(false)
  }

  async function submit() {
    if (!entryType || !date || !dateEnd || dateEnd < date ||
      !validTime24(startTime) || !validTime24(endTime) ||
      endTime <= startTime || busy) {
      setFeedback('Selecione uma ação, a data inicial e final e horários válidos de 24 horas.')
      return
    }
    if (temporaryWithBreaks && (
      (includeCoffee && (!validTime24(coffeeStart) || !validTime24(coffeeEnd) || coffeeStart<startTime || coffeeEnd>endTime || coffeeEnd<=coffeeStart)) ||
      (includeLunch && (!validTime24(lunchStart) || !validTime24(lunchEnd) || lunchStart<startTime || lunchEnd>endTime || lunchEnd<=lunchStart)) ||
      (includeCoffee && includeLunch && coffeeStart<lunchEnd && coffeeEnd>lunchStart)
    )) {setFeedback('Informe intervalos válidos dentro do novo período, sem sobreposição.');return}
    // Visita Domiciliar tem fluxo independente. Não aceitar rótulo ambíguo no bloqueio comum.
    if (socialHomeVisitsEligible && /visita\\s+domiciliar/i.test(
      description.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
    )) {
      setFeedback('Para Visita Domiciliar, utilize o botão próprio. Bloqueios comuns permanecem separados.')
      return
    }
    if (description.trim().length < 5) {
      setFeedback('Informe a justificativa operacional com pelo menos cinco caracteres.')
      return
    }

    setBusy(true)
    setFeedback(null)
    setPendingConfirmation(null)
    setNeedsRemanejamento(false)
    setAffectedAppointments([])
    setAffectedRanges([])
    try {
      // RPC transacional: preflight de TODAS as datas; rollback completo em falha.
      const client = getSupabaseClient() as unknown as {rpc:(name:string,args:Record<string,unknown>)=>Promise<{data:unknown,error:{message:string}|null}>}
      const { data, error } = temporaryWithBreaks ? await client.rpc('capo_save_temporary_agenda_with_breaks',{
        p_professional_id:professionalId,p_start_date:date,p_end_date:dateEnd,p_start_time:startTime,p_end_time:endTime,
        p_entry_type:entryType,p_description:description.trim(),
        p_coffee_start:includeCoffee?coffeeStart:null,p_coffee_end:includeCoffee?coffeeEnd:null,
        p_lunch_start:includeLunch?lunchStart:null,p_lunch_end:includeLunch?lunchEnd:null,
      }) : await getSupabaseClient().rpc('create_agenda_period_for_interface', {
        p_professional_id: professionalId,
        p_start_date: date,
        p_end_date: dateEnd,
        p_start_time: startTime,
        p_end_time: endTime,
        p_entry_type: entryType,
        p_description: description.trim(),
        p_reschedule_instructions: rescheduleInstructions.trim() || null,
      })
      if (error) {
        setFeedback(`Alteração não aplicada: ${error.message}`)
        return
      }
      const response = record(data)
      if (response?.success !== true) {
        setFeedback(stringValue(response?.message) || 'Nenhuma alteração foi gravada.')
        if (response?.requires_remanejamento === true) {
          setNeedsRemanejamento(true)
          const ranges = rows(response, 'affected_dates')
            .map((item) => ({
              date: stringValue(item.date),
              config_id: stringValue(item.config_id),
              count: numberValue(item.count),
              start_time: stringValue(item.start_time),
              end_time: stringValue(item.end_time),
              appointment_ids: Array.isArray(item.appointment_ids) ? item.appointment_ids.map(stringValue) : undefined,
            })).filter((item) => item.date && item.config_id && item.start_time && item.end_time)
          setAffectedRanges(ranges)
          await refreshAffectedAppointments(ranges)
        }
        return
      }
      const count = numberValue(response.created_count)
      resetForm()
      setFeedback(`${count} alteração(ões) registrada(s) somente nos dias e horários vigentes do profissional. Dias sem atendimento foram ignorados.${stringValue(response.remanejamento_request_id) ? ' Bloqueio imediato confirmado; solicitação de remanejamento enviada ao Administrativo Operacional. As consultas originais permanecem aguardando providência.' : ''}`)
      const refreshed = await rpc.getAgendaConfiguration(professionalId)
      setConfiguration(refreshed)
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Não foi possível concluir a alteração.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="agenda-own-management" aria-labelledby="own-agenda-title">
      <h3 id="own-agenda-title">{title}</h3>
      <p>{intro}</p>

      {configuration?.status === 'loading' && <p>Carregando configuração da agenda…</p>}
      {configuration?.status === 'error' && (
        <p role="alert">{configuration.error.message}</p>
      )}
      {configuration?.status === 'empty' && (
        <p>Nenhuma configuração de agenda foi encontrada.</p>
      )}

      {allowStructuralEdit && configuration?.status === 'success' && (
        <section className="agenda-structural-editor" aria-labelledby="agenda-structural-title">
          <div className="agenda-structural-heading">
            <div>
              <p className="eyebrow">Gestor / Titular</p>
              <h4 id="agenda-structural-title">Configuração semanal permanente</h4>
              <p>Crie ou edite um padrão independente de dias, horário, duração do atendimento e vigência.</p>
            </div>
          </div>

          {psychologyEligible && (
            <label>
              Tipo de agenda — Psicologia
              <select value={groupMode} onChange={(event) => {
                const mode = event.target.value as 'individual' | 'mista' | 'grupo'
                setGroupMode(mode)
                setGroupFeedback(null)
                if (mode === 'grupo') {
                  setGroupStartTime(structuralStartTime)
                  setGroupEndTime(structuralEndTime)
                }
              }}>
                <option value="individual">Individual</option>
                <option value="mista">Mista — individual e grupo</option>
                <option value="grupo">Somente grupo</option>
              </select>
              {groupMode !== 'individual' && <small>Configure separadamente os horários individuais e o período do grupo, com a quantidade máxima de vagas.</small>}
            </label>
          )}
          {enablePsychologyGroup && groupContext?.status === 'error' && (
            <p role="alert">Não foi possível consultar os grupos de Psicologia: {groupContext.error.message}</p>
          )}

          <div className="agenda-structural-pattern-picker">
            <label>
              Consultar intervalos do dia
              <select value={intervalViewWeekday} onChange={(event) => {
                const day = Number(event.target.value)
                setIntervalViewWeekday(event.target.value)
                if (event.target.value === '') return
                const matching = activeConfigurations
                  .filter((item) => weekdayValues(item.weekdays).includes(day))
                  .sort((a, b) => stringValue(b.start_date).localeCompare(stringValue(a.start_date)))[0]
                if (matching) selectStructuralConfiguration(stringValue(matching.config_id))
              }}>
                <option value="">Escolha um dia da semana</option>
                {Object.entries(weekdayLabels).map(([day, label]) =>
                  <option key={day} value={day}>{label}</option>)}
              </select>
              <small>Mostra o padrão ativo e seus intervalos. Pode selecionar vários dias ao criar um novo intervalo.</small>
            </label>
            <label>
              Padrão semanal
              <select
                value={structuralConfigId}
                onChange={(event) => selectStructuralConfiguration(event.target.value)}
              >
                <option value="">Adicionar novo padrão semanal</option>
                {activeConfigurations.map((item) => (
                  <option key={stringValue(item.config_id)} value={stringValue(item.config_id)}>
                    {weekdaySummary(item.weekdays) || 'Sem dias'} · {timeHHMM(item.start_time)}–{timeHHMM(item.end_time)}
                    {' · Ativo'}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={startNewStructuralConfiguration}
              disabled={structuralBusy}
            >
              Novo padrão semanal
            </button>
          </div>
          {selectedStructuralConfiguration && <p className="agenda-structural-hint" role="status">
            Padrão selecionado: {weekdaySummary(selectedStructuralConfiguration.weekdays)} ·
            {' '}{timeHHMM(selectedStructuralConfiguration.start_time)}–{timeHHMM(selectedStructuralConfiguration.end_time)}.
            {' '}Intervalos registrados: {recurringIntervals.length}.
            {recurringIntervals.some((item) => item.block_type === 'alimentacao')
              ? ' Almoço já cadastrado neste padrão; não é necessário criar outro.'
              : ''}
          </p>}
          <p className="agenda-structural-hint">
            Selecione um padrão existente para alterar somente aquele grupo de dias.
            Use “Novo padrão semanal” para criar outro horário sem apagar os anteriores.
            A duração do atendimento é manual e pertence ao padrão selecionado.
          </p>

          <div className="agenda-structural-grid">
            <label className="agenda-structural-unlimited">
              <input type="checkbox" checked={structuralUnlimited} onChange={(event) => {
                setStructuralUnlimited(event.target.checked)
                if (event.target.checked) setStructuralEndDate('')
              }} />
              Agenda recorrente sem prazo de término (início automático no cadastro)
            </label>
            {!structuralUnlimited && <><label>
              Início da vigência
              <CapoDateInput  value={structuralStartDate} onChange={(event) => setStructuralStartDate(event.target.value)} />
            </label>
            <label>
              Fim da vigência
              <CapoDateInput
                
                min={structuralStartDate || undefined}
                value={structuralEndDate}
                onChange={(event) => setStructuralEndDate(event.target.value)}
              />
            </label></>}
            <label>
              {groupMode === 'mista' && psychologyEligible ? 'Turno completo — início' : 'Horário inicial'}
              <CapoTimeInput value={structuralStartTime} onChange={(event) => { setStructuralStartTime(event.target.value); if (groupMode === 'grupo') setGroupStartTime(event.target.value) }} />
            </label>
            <label>
              {groupMode === 'mista' && psychologyEligible ? 'Turno completo — fim' : 'Horário final'}
              <CapoTimeInput value={structuralEndTime} onChange={(event) => { setStructuralEndTime(event.target.value); if (groupMode === 'grupo') setGroupEndTime(event.target.value) }} />
            </label>
            <label>
              {groupMode === 'mista' && psychologyEligible ? 'Consultas individuais — duração (minutos)' : 'Duração do atendimento (minutos)'}
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                placeholder="Informe o tempo"
                value={structuralDuration}
                onChange={(event) => setStructuralDuration(event.target.value)}
              />
            </label>
          </div>

          {psychologyEligible && groupMode !== 'individual' && (
            <section className="agenda-psychology-group-config" aria-label="Configuração do período coletivo">
              {groupMode === 'mista' && (
                <p className="agenda-structural-hint">Atendimentos individuais ficam disponíveis no turno informado, exceto no período reservado para o grupo. Exemplo: turno 08:10–17:00, grupo 15:00–17:00 → individuais até 15:00.</p>
              )}
              <h5>Atendimento em grupo — período e vagas</h5>
              <div className="agenda-structural-grid">
                <label>Nome do grupo
                  <input value={groupName} maxLength={120} onChange={(event) => setGroupName(event.target.value)} placeholder="Nome da terapia em grupo" />
                </label>
                <label>Quantidade de vagas
                  <input type="number" min="1" max="100" step="1" value={groupCapacity} onChange={(event) => setGroupCapacity(event.target.value)} />
                </label>
                <label>Grupo — horário inicial
                  <CapoTimeInput value={groupStartTime} disabled={groupMode === 'grupo'} onChange={(event) => setGroupStartTime(event.target.value)} />
                </label>
                <label>Grupo — horário final
                  <CapoTimeInput value={groupEndTime} disabled={groupMode === 'grupo'} onChange={(event) => setGroupEndTime(event.target.value)} />
                </label>
              </div>
              <small>O grupo ocupa um período único; os pacientes são agendados individualmente até a capacidade indicada, na agenda oficial.</small>
            </section>
          )}

          <fieldset className="agenda-structural-weekdays">
            <legend>Dias da semana</legend>
            {[
              [1, 'Segunda'],
              [2, 'Terça'],
              [3, 'Quarta'],
              [4, 'Quinta'],
              [5, 'Sexta'],
              [6, 'Sábado'],
              [0, 'Domingo'],
            ].map(([weekday, label]) => (
              <label key={weekday}>
                <input
                  type="checkbox"
                  checked={structuralWeekdays.includes(Number(weekday))}
                  onChange={(event) => toggleStructuralWeekday(Number(weekday), event.target.checked)}
                />
                {label}
              </label>
            ))}
          </fieldset>

          <section className="agenda-recurring-intervals" aria-labelledby="agenda-recurring-title">
            <div className="agenda-recurring-heading">
              <div>
                <h5 id="agenda-recurring-title">Intervalos semanais recorrentes</h5>
                <p>
                  Defina Intervalo / Café, Almoço, Estudo de caso, Atendimentos online
                  ou Rotinas administrativas para um, vários ou todos os dias ativos
                  do padrão selecionado. Cada intervalo mantém seu próprio início e fim.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecurringWeekdays([...structuralWeekdays])}
                disabled={structuralWeekdays.length === 0 || recurringBusy}
              >
                Usar todos os dias ativos
              </button>
            </div>

            <div className="agenda-recurring-grid">
              <label>
                Tipo
                <select
                  value={recurringType}
                  onChange={(event) => setRecurringType(event.target.value as RecurringAgendaType)}
                >
                  {recurringAgendaTypes.map((type) => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </label>
              <label>
                Início
                <CapoTimeInput value={recurringStartTime} onChange={(event) => setRecurringStartTime(event.target.value)} />
              </label>
              <label>
                Fim
                <CapoTimeInput value={recurringEndTime} onChange={(event) => setRecurringEndTime(event.target.value)} />
              </label>
            </div>

            <fieldset className="agenda-structural-weekdays">
              <legend>Aplicar nos dias</legend>
              {[
                [1, 'Segunda'],
                [2, 'Terça'],
                [3, 'Quarta'],
                [4, 'Quinta'],
                [5, 'Sexta'],
                [6, 'Sábado'],
                [0, 'Domingo'],
              ].map(([weekday, label]) => {
                const day = Number(weekday)
                const active = structuralWeekdays.includes(day)
                return (
                  <label key={day}>
                    <input
                      type="checkbox"
                      checked={recurringWeekdays.includes(day)}
                      disabled={!active || recurringBusy}
                      onChange={(event) => toggleRecurringWeekday(day, event.target.checked)}
                    />
                    {label}
                  </label>
                )
              })}
            </fieldset>

            <label>
              Observação do intervalo
              <input value={recurringDescription} onChange={(event) => setRecurringDescription(event.target.value)} />
            </label>

            <button
              type="button"
              className="agenda-structural-save"
              disabled={recurringBusy || !structuralConfigId}
              onClick={() => void saveRecurringInterval()}
            >
              {recurringBusy ? 'Salvando…' : 'Adicionar intervalo semanal'}
            </button>

            {!structuralConfigId && (
              <p className="agenda-structural-hint">
                Salve primeiro este padrão semanal para depois adicionar Café,
                Almoço, Estudo de caso, Atendimentos online ou Rotinas administrativas.
              </p>
            )}

            {recurringIntervals.length > 0 && (
              <div className="agenda-recurring-list" aria-label="Intervalos semanais ativos">
                <strong>Intervalos ativos</strong>
                {recurringIntervals.map((item) => {
                  const weekday = numberValue(item.weekday, -1)
                  const blockId = stringValue(item.id)
                  return (
                    <div className="agenda-recurring-row" key={blockId}>
                      <span>{weekdayLabels[weekday] ?? 'Dia'} · {timeHHMM(item.start_time)}–{timeHHMM(item.end_time)}</span>
                      <small>{recurringAgendaTypeLabel(item.block_type)}</small>
                      {stringValue(item.description) && <small title="Motivo registrado">Motivo: {stringValue(item.description)}</small>}
                      <button type="button" disabled={recurringBusy} onClick={() => void removeRecurringInterval(blockId)} aria-label={`Remover intervalo ${recurringAgendaTypeLabel(item.block_type)} de ${weekdayLabels[weekday] ?? 'dia'} às ${timeHHMM(item.start_time)}`}>
                        Remover
                      </button>
                    </div>
                  )
                })}
              </div>
            )}

            {recurringFeedback && <p role="status">{recurringFeedback}</p>}
          </section>

          {psychologyEligible && (
            <section className="agenda-recurring-intervals" aria-labelledby="agenda-psychology-group-title">
              <div className="agenda-recurring-heading">
                <div>
                  <h5 id="agenda-psychology-group-title">Modalidade de atendimento — Psicologia</h5>
                  <p>Para criar uma agenda mista, selecione os dias do turno e os dias do grupo, preencha nome e vagas, depois clique em “Salvar padrão e período coletivo”.</p>
                </div>
              </div>
              {groupMode !== 'individual' && (
                <>
                  <fieldset className="agenda-structural-weekdays">
                    <legend>Dias do grupo dentro deste padrão</legend>
                    {[
                      [1, 'Segunda'], [2, 'Terça'], [3, 'Quarta'], [4, 'Quinta'],
                      [5, 'Sexta'], [6, 'Sábado'], [0, 'Domingo'],
                    ].map(([weekday, label]) => (
                      <label key={weekday}>
                        <input type="checkbox" checked={groupWeekdays.includes(Number(weekday))}
                          disabled={!structuralWeekdays.includes(Number(weekday)) || groupBusy}
                          onChange={(event) => setGroupWeekdays((current) => event.target.checked
                            ? [...current, Number(weekday)] : current.filter((day) => day !== Number(weekday)))} />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                  <button type="button" className="agenda-structural-save" disabled={groupBusy || structuralBusy || !structuralConfigId}
                    onClick={() => void saveGroupSchedule()}>
                    {groupBusy ? 'Salvando…' : 'Adicionar período coletivo ao padrão existente'}
                  </button>
                  {!structuralConfigId && <p className="agenda-structural-hint">Para um padrão novo, use o botão final “Salvar padrão e período coletivo”: ele registra os dois de uma vez.</p>}
                  <p className="agenda-structural-hint">O período coletivo ocupa a agenda oficial e impede consultas individuais simultâneas. Após salvar, inclua participantes pela agenda do profissional.</p>
                </>
              )}
              {groups.filter((item) => stringValue(item.config_id) === structuralConfigId).length > 0 && (
                <div className="agenda-recurring-list">
                  <strong>Grupos configurados neste padrão</strong>
                  {groups.filter((item) => stringValue(item.config_id) === structuralConfigId).map((item) => (
                    <p key={stringValue(item.id)}>
                      {stringValue(item.group_name)} · {weekdayLabels[numberValue(item.weekday, -1)] ?? 'Dia'} · {timeHHMM(item.start_time)}–{timeHHMM(item.end_time)} · {numberValue(item.capacity)} vagas
                    </p>
                  ))}
                </div>
              )}
              {groupFeedback && <p role="status">{groupFeedback}</p>}
            </section>
          )}

          <label>
            Observação da configuração
            <textarea rows={2} value={structuralNotes} onChange={(event) => setStructuralNotes(event.target.value)} />
          </label>

          <label>
            Justificativa, quando necessária
            <textarea rows={2} value={structuralJustification} onChange={(event) => setStructuralJustification(event.target.value)} />
          </label>

          <div className="agenda-structural-pattern-picker">
            <button type="button" className="agenda-structural-save" disabled={structuralBusy} onClick={() => void saveStructuralConfiguration()}>
              {structuralBusy ? 'Salvando…' : psychologyEligible && groupMode !== 'individual' ? 'Salvar padrão e período coletivo' : structuralConfigId ? 'Salvar alterações deste padrão' : 'Salvar novo padrão semanal'}
            </button>
            {structuralConfigId && (
              <button type="button" disabled={structuralBusy} onClick={() => void deactivateSelectedStructuralConfiguration()}>
                Desativar padrão selecionado
              </button>
            )}
          </div>
          {structuralFeedback && <p role="status">{structuralFeedback}</p>}
        </section>
      )}

      {configuration?.status === 'success' && activeConfigurations.length === 0 && (
        <p className="agenda-own-warning" role="alert">
          Este contexto profissional não possui configuração de agenda ativa disponível.
          Os ajustes temporários só podem ser registrados depois que existir uma agenda configurada para este profissional.
        </p>
      )}

      <section className="agenda-pointual-actions" aria-labelledby="agenda-pointual-actions-title">
        <div className="agenda-operation-heading">
          <h4 id="agenda-pointual-actions-title">Ajustes por período de datas</h4>
          <p>Selecione uma ação, informe data inicial e final e o horário. O sistema respeita somente os dias de atendimento e mantém o padrão semanal.</p>
        </div>
        <div className="agenda-own-action-grid" aria-label="Ações temporárias da própria agenda">
          {managementActions
            .filter((action) => action.value !== 'urgencia' || allowEmergencySlot)
            .map((action) => (
              <button
                key={action.value}
                type="button"
                className="agenda-own-action-card"
                aria-label={action.label}
                title={action.description}
                aria-pressed={entryType === action.value}
                disabled={activeConfigurations.length === 0 || busy}
                onClick={() => {
                  setEntryType(action.value)
                  setShowVisitBlocking(false)
                  setPendingConfirmation(null)
                  setFeedback(null)
                }}
              >
                <span className="agenda-own-action-icon"><CapoIcon name={action.icon} size={20} /></span>
                <strong>{action.label}</strong>
              </button>
            ))}
          {socialHomeVisitsEligible && (
            <button
              type="button"
              className="agenda-own-action-card"
              aria-label="Bloquear para Visita Domiciliar"
              title="Reservar um período exclusivo para Visita Domiciliar na agenda da Assistência Social"
              aria-pressed={showVisitBlocking}
              aria-expanded={showVisitBlocking}
              aria-controls="configuracao-bloqueio-domiciliar"
              disabled={activeConfigurations.length === 0 || busy}
              onClick={() => {
                setShowVisitBlocking((current) => !current)
                setEntryType('')
                setPendingConfirmation(null)
                setFeedback(null)
              }}
            >
              <span className="agenda-own-action-icon"><CapoIcon name="calendar" size={20} /></span>
              <strong>Bloquear para Visita Domiciliar</strong>
            </button>
          )}
        </div>
        {showVisitBlocking && socialHomeVisitsEligible && (
          <div id="configuracao-bloqueio-domiciliar" className="agenda-own-visit-configuration">
            <SocialHomeVisits professionalId={professionalId} mode="configure" />
          </div>
        )}
      </section>

      {activeConfigurations.length > 0 && !showVisitBlocking && (
        <>
          <p className="agenda-contract-note">
            {managementActions.find((action) => action.value === entryType)?.label ??
              'Selecione uma ação acima.'} — a grade vigente será identificada automaticamente.
            Somente os dias e horários em que o profissional atende serão considerados.
          </p>
          <label>
            Data inicial
            <CapoDateInput value={date} onChange={(event) => {
              const next = event.target.value
              setDate(next)
              if (!dateEnd || dateEnd < next) setDateEnd(next)
            }} />
          </label>
          <label>
            Data final
            <CapoDateInput value={dateEnd} min={date || undefined}
              onChange={(event) => setDateEnd(event.target.value)} />
          </label>
          <label>
            Horário inicial da alteração
            <CapoTimeInput value={startTime} onChange={(event) => setStartTime(event.target.value)} />
          </label>
          <label>
            Horário final da alteração
            <CapoTimeInput value={endTime} onChange={(event) => setEndTime(event.target.value)} />
          </label>
          {temporaryWithBreaks && <section aria-label="Intervalos opcionais" style={{display:'grid',gap:'.75rem'}}>
            <small>Intervalos opcionais — clique para incluir ou substituir o horário do dia.</small>
            <div style={{display:'flex',gap:'.75rem',flexWrap:'wrap'}}>
              <button type="button" aria-expanded={includeCoffee} className="agenda-slot-schedule-button" style={{background:'#eee3d8',color:'#57473a',borderRadius:12,padding:12,boxShadow:'0 3px 6px #0002'}} onClick={()=>setIncludeCoffee(v=>!v)}><CapoIcon name="coffee"/> Café {includeCoffee?'−':'+'}</button>
              <button type="button" aria-expanded={includeLunch} className="agenda-slot-schedule-button" style={{background:'#f5ebce',color:'#57473a',borderRadius:12,padding:12,boxShadow:'0 3px 6px #0002'}} onClick={()=>setIncludeLunch(v=>!v)}><CapoIcon name="meal"/> Almoço {includeLunch?'−':'+'}</button>
            </div>
            {includeCoffee && <div className="agenda-form-grid"><label>Início do café<CapoTimeInput value={coffeeStart} onChange={e=>setCoffeeStart(e.target.value)}/></label><label>Fim do café<CapoTimeInput value={coffeeEnd} onChange={e=>setCoffeeEnd(e.target.value)}/></label></div>}
            {includeLunch && <div className="agenda-form-grid"><label>Início do almoço<CapoTimeInput value={lunchStart} onChange={e=>setLunchStart(e.target.value)}/></label><label>Fim do almoço<CapoTimeInput value={lunchEnd} onChange={e=>setLunchEnd(e.target.value)}/></label></div>}
            <small>Sem seleção, nenhum intervalo novo será exigido; os intervalos existentes permanecem.</small>
          </section>}
          <label>
            Justificativa operacional
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              minLength={5}
              maxLength={800}
              rows={3}
            />
          </label>

          {entryType !== 'excecao' && entryType !== 'horario_provisorio' && entryType !== 'urgencia' && (
            <label>
              Orientação de remanejamento, se houver paciente afetado
              <textarea
                value={rescheduleInstructions}
                onChange={(event) => setRescheduleInstructions(event.target.value)}
                maxLength={800}
                rows={3}
              />
            </label>
          )}

          {feedback && <p role="status">{feedback}</p>}
          {needsRemanejamento && (
            <section aria-label="Consultas atingidas pelo bloqueio">
              <strong>Consultas que precisam ser remanejadas</strong>
              {affectedLoading && <p>Consultando agendamentos reais...</p>}
              {!affectedLoading && affectedAppointments.length === 0 && (
                <p>Não há consultas na lista atual. Consulte a agenda e tente validar novamente o bloqueio.</p>
              )}
              <ul>
                {affectedAppointments.map((item) => {
                  const id = stringValue(item.appointment_id)
                  const selected = remanejamentoId === id
                  return (
                    <li key={id}>
                      {stringValue(item.person_name)} · {stringValue(item.appointment_kind) === 'familiar' ? 'Familiar/Cuidador · ' : stringValue(item.appointment_kind) === 'grupo' ? 'Psicologia em grupo · ' : ''}
                      {new Date(stringValue(item.appointment_date)).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                      {allowStructuralEdit && (
                        <button type="button" disabled={remanejamentoBusy} onClick={() => {
                          setRemanejamentoId(selected ? '' : id)
                          setRemanejamentoSlots([])
                          setRemanejamentoStart('')
                          setRemanejamentoDate('')
                        }}>
                          {selected ? 'Fechar remanejamento' : 'Remanejar esta consulta'}
                        </button>
                      )}
                      {selected && allowStructuralEdit && (
                        <div className="agenda-form-grid">
                          <label>Nova data
                            <CapoDateInput value={remanejamentoDate} onChange={(event) => {
                              if (stringValue(item.appointment_kind) === 'grupo') {
                                setRemanejamentoDate(event.target.value)
                                setRemanejamentoStart('')
                                setRemanejamentoSlots([])
                              } else {
                                void loadRemanejamentoSlots(event.target.value)
                              }
                            }} />
                          </label>
                          {stringValue(item.appointment_kind) === 'grupo'
                            ? <p>Grupo de Psicologia: selecione outra data semanal válida do mesmo grupo. O banco verificará o bloqueio da sessão e realizará o remanejamento.</p>
                            : <label>Horário livre
                                <select value={remanejamentoStart} onChange={(event) => setRemanejamentoStart(event.target.value)}>
                                  <option value="">Selecionar horário</option>
                                  {remanejamentoSlots.map((slot) => <option key={stringValue(slot.slot_start)} value={stringValue(slot.slot_start)}>{stringValue(slot.slot_time)}</option>)}
                                </select>
                              </label>}
                          <label>Motivo (opcional)
                            <input value={remanejamentoReason} maxLength={500} onChange={(event) => setRemanejamentoReason(event.target.value)} />
                          </label>
                          <button type="button" disabled={!(stringValue(item.appointment_kind) === 'grupo' ? remanejamentoDate : remanejamentoStart) || remanejamentoBusy} onClick={() => void applyRemanejamento()}>
                            Confirmar remarcação
                          </button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
              {!allowStructuralEdit && <p>Solicite ao Administrativo o remanejamento individual das consultas indicadas.</p>}
              <a href="/agenda" className="agenda-slot-schedule-button">Abrir agenda oficial</a>
              <button type="button" disabled={affectedLoading} onClick={() => void refreshAffectedAppointments()}>Atualizar pendências</button>
            </section>
          )}
          {remanejamentoContact && (
            <p>
              <PatientWhatsAppButton
                patientId={remanejamentoContact.patientId}
                label="💬 WhatsApp de remanejamento"
                message={movementWhatsAppMessage('remanejamento', {
                  ...remanejamentoContact,
                  senderName: accessContext?.real_identity.full_name?.trim() || 'Equipe CAPO',
                  senderTitle: accessContext?.real_identity.function_title?.trim() || 'CAPO',
                })}
              />
            </p>
          )}

          <button type="button" disabled={busy || !entryType}
            onClick={() => void submit()}>
            {busy ? 'Verificando todas as datas…' : 'Registrar alteração temporária'}
          </button>
        </>
      )}
    </section>
  )
}
