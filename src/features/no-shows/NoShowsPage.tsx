import { CapoDateInput } from '../../components/inputs/CapoDateInput'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  getRpcService,
  loadingState,
  type AsyncState,
  type NoShowContact,
  type NoShowContactInput,
  type NoShowContactRegistration,
  type NoShowFollowup,
  type AvailableAppointmentSlot,
} from '../../lib/supabase/rpc'
import type { AccessContext } from '../../types/access'
import { PatientWhatsAppButton } from '../../components/contact/PatientWhatsAppButton'
import './no-shows-page.css'
import { FamilyNoShowsPanel, type FamilyNoShowItem } from './FamilyNoShowsPanel'
import { getSupabaseClient } from '../../lib/supabase/client'

type NoShowsService = Pick<
  ReturnType<typeof getRpcService>,
  | 'getNoShowFollowups'
  | 'getNoShowContacts'
  | 'registerNoShowContact'
>

const defaultService = getRpcService()

const statusLabels: Readonly<Record<string, string>> = {
  pendente: 'Pendente',
  em_contato: 'Em contato',
  contatado: 'Contatado',
  nao_localizado: 'Não localizado',
  recusou: 'Recusou',
  remarcacao_solicitada: 'Remarcação solicitada',
  encerrado: 'Encerrado',
}

const noShowColumns = [
  { id: 'novas', title: 'Ocorrências novas', empty: 'Nenhuma ocorrência nova.' },
  { id: 'pendentes', title: 'Ocorrências pendentes', empty: 'Nenhuma ocorrência pendente.' },
  { id: 'encerradas', title: 'Ocorrências encerradas', empty: 'Nenhuma ocorrência encerrada.' },
] as const

function noShowColumn(status: string): typeof noShowColumns[number]['id'] {
  if (status === 'pendente') return 'novas'
  if (status === 'encerrado') return 'encerradas'
  return 'pendentes'
}

const methodLabels: Readonly<Record<string, string>> = {
  phone: 'Telefone',
  whatsapp: 'WhatsApp',
  in_person: 'Presencial',
  other: 'Outro',
}

function canManageNoShows(accessContext: AccessContext) {
  return accessContext.roles.some((role) =>
    ['administrador', 'coordenador', 'administrativo_operacional'].includes(
      role.code,
    ),
  )
}

function formatDate(value: string | null, includeTime = false) {
  if (!value) return 'Não informado'
  if (!includeTime && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-')
    return `${day}/${month}/${year}`
  }
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    ...(includeTime ? { timeStyle: 'short' as const } : {}),
  }).format(date)
}

function buildNoShowMessage(item: NoShowFollowup, context: AccessContext) {
  const identity = context.real_identity ?? context
  const name = identity.full_name?.trim() || context.username
  const title = identity.function_title?.trim()
  const isInternal = identity.roles.some((role) => role.code === 'administrador')
  const signature = [name, !isInternal && title && !/gestor|gestora|titular/i.test(title) ? title : null, 'Centro de Apoio ao Paciente Oncológico – CAPO.'].filter(Boolean).join('\n')
  const firstName = item.patient_name.trim().split(/\s+/)[0]
  const specialty = item.specialty_name ? ` de ${item.specialty_name}` : ''
  const professional = item.professional_name ? ` com o profissional ${item.professional_name}` : ''
  return `Olá, ${firstName}! Tudo bem? 🌻\n\nAqui é do Centro de Apoio ao Paciente Oncológico – CAPO.\n\nVerificamos que você não compareceu à consulta${specialty}${professional}, no dia ${formatDate(item.no_show_date)}.\n\nGostaríamos de saber se está tudo bem e se podemos remarcar sua consulta.\n\nAguardamos seu retorno.\n\nAtenciosamente,\n${signature}`
}

function stateError<T>(state: AsyncState<T>) {
  return state.status === 'error' ? state.error.message : null
}

export function NoShowsPage({
  accessContext,
  service = defaultService,
  initialContextId = null,
}: Readonly<{
  accessContext: AccessContext
  service?: NoShowsService
  initialContextId?: string | null
}>) {
  const [view, setView] = useState<
    'faltas' | 'contatos' | 'motivo' | 'remarcar'
  >('faltas')
  const [searchParams] = useSearchParams()
  const selectedId = searchParams.get('ocorrencia') || initialContextId
  const [hasMoreOccurrences, setHasMoreOccurrences] = useState(false)
  const [loadingMoreOccurrences, setLoadingMoreOccurrences] = useState(false)
  const [followups, setFollowups] =
    useState<AsyncState<readonly NoShowFollowup[]>>(loadingState)
  const [contacts, setContacts] = useState<
    AsyncState<readonly NoShowContact[]>
  >({ status: 'empty' })
  const [contactMethod, setContactMethod] = useState('phone')
  const [contactResult, setContactResult] = useState('')
  const [acceptedService, setAcceptedService] = useState('')
  const [nextAction, setNextAction] = useState('')
  const [notes, setNotes] = useState('')
  const [nextContactDate, setNextContactDate] = useState('')
  const [newStatus, setNewStatus] = useState('contatado')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [groupContext, setGroupContext] = useState<{
    appointmentId: string
    isGroup: boolean
    groupId: string | null
    loading: boolean
    error: string | null
  } | null>(null)
  const [groupTargetDate, setGroupTargetDate] = useState('')
  const [groupReason, setGroupReason] = useState('')
  const [groupChoice, setGroupChoice] = useState<'grupo' | 'individual' | 'encerramento'>('grupo')
  const [groupSessions, setGroupSessions] = useState<readonly {group_id: string; name: string; capacity: number; date: string; start: string; end: string; blocked?: boolean; participants: readonly {appointment_id: string; patient_id: string; attendance_status: string}[]}[]>([])
  const [groupSlots, setGroupSlots] = useState<readonly AvailableAppointmentSlot[]>([])
  const [groupAvailableLoading, setGroupAvailableLoading] = useState(false)
  const [groupAvailableError, setGroupAvailableError] = useState<string | null>(null)
  const [individualSlot, setIndividualSlot] = useState('')
  const [familyFollowups, setFamilyFollowups] = useState<readonly FamilyNoShowItem[]>([])
  const [familyLoading, setFamilyLoading] = useState(false)
  const [familyError, setFamilyError] = useState<string | null>(null)
  const authorized = canManageNoShows(accessContext)
  const canExecuteContact = accessContext.roles.some((role) =>
    ['administrador', 'administrativo_operacional', 'coordenador'].includes(role.code),
  )

  const loadFamilyFollowups = useCallback(async () => {
    setFamilyLoading(true)
    setFamilyError(null)
    try {
      const client = getSupabaseClient() as unknown as {
        rpc: (name: string) => Promise<{data: unknown; error: {message: string} | null}>
      }
      const result = await client.rpc('get_family_no_shows_for_interface')
      if (result.error) throw Error(result.error.message)
      setFamilyFollowups(Array.isArray(result.data) ? result.data as FamilyNoShowItem[] : [])
    } catch (reason) {
      setFamilyError(reason instanceof Error ? reason.message : 'Falha ao consultar faltosos familiares.')
    } finally {
      setFamilyLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!canExecuteContact) return
    void loadFamilyFollowups()
  }, [canExecuteContact, loadFamilyFollowups])

  const loadFollowups = useCallback(async () => {
    setFollowups(loadingState())
    const result = await service.getNoShowFollowups(null, 100, 0)
    setFollowups(result)
    setHasMoreOccurrences(result.status === 'success' && result.data.length === 100)
  }, [service])

  async function loadMoreFollowups() {
    if (loadingMoreOccurrences || followups.status !== 'success' || !hasMoreOccurrences) return
    setLoadingMoreOccurrences(true)
    const next = await service.getNoShowFollowups(null, 100, followups.data.length)
    if (next.status === 'success') {
      const existing = new Set(followups.data.map((item) => item.followup_id))
      const extra = next.data.filter((item) => !existing.has(item.followup_id))
      setFollowups({ status: 'success', data: [...followups.data, ...extra] })
      setHasMoreOccurrences(next.data.length === 100 && extra.length > 0)
    } else if (next.status === 'empty') {
      setHasMoreOccurrences(false)
    } else if (next.status === 'error') {
      setHasMoreOccurrences(false)
      setFeedback('Não foi possível carregar mais ocorrências: ' + next.error.message)
    }
    setLoadingMoreOccurrences(false)
  }

  const loadContacts = useCallback(
    async (followupId: string) => {
      setContacts(loadingState())
      setContacts(await service.getNoShowContacts(followupId))
    },
    [service],
  )

  useEffect(() => {
    if (!authorized) return
    let active = true
    void service
      .getNoShowFollowups(null, 100, 0)
      .then((state) => {
        if (!active) return
        setFollowups(state)
        setHasMoreOccurrences(state.status === 'success' && state.data.length === 100)
      })
    return () => {
      active = false
    }
  }, [authorized, service])

  useEffect(() => {
    if (!authorized || !selectedId) return
    let active = true
    void service
      .getNoShowContacts(selectedId)
      .then((state) => active && setContacts(state))
    return () => {
      active = false
    }
  }, [authorized, selectedId, service])

  const selected =
    followups.status === 'success'
      ? (followups.data.find((item) => item.followup_id === selectedId) ?? null)
      : null

  // Os links de notificações podem apontar para ocorrências fora do primeiro lote.
  // Carrega os lotes seguintes apenas até localizar a ocorrência solicitada.
  useEffect(() => {
    if (!authorized || !selectedId || followups.status !== 'success'
      || followups.data.some((item) => item.followup_id === selectedId)
      || !hasMoreOccurrences || loadingMoreOccurrences) return
    void loadMoreFollowups()
  }, [authorized, selectedId, followups, hasMoreOccurrences, loadingMoreOccurrences])

  useEffect(() => {
    if (!selected || !authorized) {
      setGroupContext(null)
      return
    }
    let active = true
    const appointmentId = selected.appointment_id
    setGroupContext({ appointmentId, isGroup: false, groupId: null, loading: true, error: null })
    setGroupTargetDate('')
    setGroupReason('')
    setGroupChoice('grupo')
    setIndividualSlot('')
    void getRpcService().getNoShowGroupContext(appointmentId).then((result) => {
      if (!active) return
      setGroupContext({
        appointmentId,
        isGroup: result.status === 'success' && result.data.is_group === true,
        groupId: result.status === 'success' ? result.data.group_id : null,
        loading: false,
        error: result.status === 'error' ? result.error.message
          : result.status !== 'success' ? 'Não foi possível identificar o tipo de consulta.' : null,
      })
    }).catch((error: unknown) => {
      if (active) setGroupContext({
        appointmentId, isGroup: false, groupId: null, loading: false,
        error: error instanceof Error ? error.message : 'Falha ao consultar o tipo de consulta.',
      })
    })
    return () => { active = false }
  }, [selected?.appointment_id, authorized])

  useEffect(() => {
    if (!selected || !groupContext?.isGroup || !groupContext.groupId ||
        groupContext.appointmentId !== selected.appointment_id || !groupTargetDate) {
      setGroupSessions([])
      setGroupSlots([])
      return
    }
    let active = true
    setGroupAvailableLoading(true)
    setGroupAvailableError(null)
    setGroupSessions([])
    setGroupSlots([])
    setIndividualSlot('')
    const rpc = getRpcService()
    void Promise.all([
      rpc.getPsychologyGroupSessions(selected.professional_id, groupTargetDate, groupTargetDate),
      rpc.getAvailableAppointmentSlots(selected.professional_id, groupTargetDate),
    ]).then(([sessions, slots]) => {
      if (!active) return
      if (sessions.status === 'error' || slots.status === 'error') {
        setGroupAvailableError(sessions.status === 'error' ? sessions.error.message
          : slots.status === 'error' ? slots.error.message : 'Falha na consulta de vagas.')
      } else {
        setGroupSessions(sessions.status === 'success' ? sessions.data.filter(item => item.group_id === groupContext.groupId) : [])
        setGroupSlots(slots.status === 'success' ? slots.data : [])
      }
    }).catch((error: unknown) => {
      if (active) setGroupAvailableError(error instanceof Error ? error.message : 'Falha ao consultar a agenda.')
    }).finally(() => { if (active) setGroupAvailableLoading(false) })
    return () => { active = false }
  }, [selected?.appointment_id, selected?.professional_id, groupContext?.groupId, groupContext?.isGroup, groupTargetDate])

  // Ao abrir a pendência, localizar a próxima sessão válida do grupo específico.
  // O Administrativo também pode escolher outra data para remanejamento.
  useEffect(() => {
    if (!selected || !groupContext?.isGroup || !groupContext.groupId ||
        groupContext.appointmentId !== selected.appointment_id) return
    let active = true
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
    const horizon = new Date(today + 'T12:00:00Z')
    horizon.setUTCDate(horizon.getUTCDate() + 42)
    void getRpcService().getPsychologyGroupSessions(
      selected.professional_id, today, horizon.toISOString().slice(0,10),
    ).then(result => {
      if (!active) return
      const upcoming = result.status === 'success'
        ? result.data.find(session => session.group_id === groupContext.groupId && !session.blocked && new Date(session.start).getTime() > Date.now() &&
            session.participants.filter(person => !['cancelado','remarcado'].includes(person.attendance_status)).length < session.capacity &&
            !session.participants.some(person => person.patient_id === selected.patient_id &&
              !['cancelado','remarcado','faltou'].includes(person.attendance_status)))
        : null
      setGroupTargetDate(current => current || upcoming?.date || today)
    }).catch(() => { if (active) setGroupTargetDate(current => current || today) })
    return () => { active = false }
  }, [selected?.appointment_id, selected?.professional_id, selected?.patient_id, groupContext?.groupId, groupContext?.isGroup])

  async function bookNoShowIndividual() {
    if (!selected || !groupContext?.isGroup || !individualSlot || busy || groupAvailableLoading || groupAvailableError) return
    if (!groupSlots.some(slot => slot.slot_start === individualSlot)) return
    setBusy(true)
    setFeedback('Confirmando somente o atendimento individual solicitado…')
    try {
      const result = await getRpcService().bookArteterapiaNoShowIndividual(selected.appointment_id, individualSlot)
      if (result.status !== 'success' || result.data.success !== true) {
        setFeedback(result.status === 'error' ? result.error.message : 'Não foi possível confirmar o atendimento individual.')
        return
      }
      setFeedback('Atendimento individual confirmado. O paciente permanece no grupo de Arteterapia; a falta anterior foi preservada no histórico.')
      setIndividualSlot('')
      await reloadSelected()
    } catch (cause) {
      setFeedback(cause instanceof Error ? cause.message : 'Falha inesperada no agendamento individual.')
    } finally {
      setBusy(false)
    }
  }

  async function rescheduleNoShowGroup() {
    if (!selected || !groupTargetDate || busy || groupAvailableLoading || !!groupAvailableError || !groupSessions.some(session => !session.blocked && session.participants.filter(p => !['cancelado','remarcado'].includes(p.attendance_status)).length < session.capacity) || groupContext?.appointmentId !== selected.appointment_id
        || !groupContext.isGroup || groupContext.loading || groupContext.error) return
    setBusy(true)
    setFeedback('Confirmando nova sessão do grupo…')
    try {
      const result = await getRpcService().reschedulePsychologyGroupParticipant(
        selected.appointment_id, groupTargetDate, groupReason.trim(),
      )
      if (result.status !== 'success' || result.data.success !== true) {
        setFeedback(result.status === 'error' ? result.error.message
          : 'Não foi possível confirmar vaga na sessão coletiva.')
        return
      }
      setFeedback('Participante remarcado para nova sessão do grupo. Falta anterior vinculada e ocorrência encerrada. Confira a nova data na agenda e avise o paciente.')
      setGroupTargetDate('')
      setGroupReason('')
      await reloadSelected()
    } catch (cause) {
      setFeedback(cause instanceof Error ? cause.message : 'Falha inesperada na remarcação do grupo.')
    } finally {
      setBusy(false)
    }
  }

  async function reloadSelected() {
    await loadFollowups()
    if (selectedId) await loadContacts(selectedId)
  }

  async function submitContact(event: FormEvent) {
    event.preventDefault()
    if (!selectedId || contactResult.trim().length < 2) {
      setFeedback(
        'Informe um resultado de contato com pelo menos 2 caracteres.',
      )
      return
    }

    const input: NoShowContactInput = {
      followupId: selectedId,
      contactMethod,
      contactResult: contactResult.trim(),
      acceptedService:
        acceptedService === '' ? null : acceptedService === 'sim',
      nextAction: nextAction.trim() || null,
      notes: notes.trim() || null,
      nextContactDate: nextContactDate || null,
      newStatus,
    }

    setBusy(true)
    setFeedback(null)
    const result: AsyncState<NoShowContactRegistration> =
      await service.registerNoShowContact(input)
    if (result.status !== 'success') {
      setFeedback(
        stateError(result) ?? 'Não foi possível registrar o acompanhamento.',
      )
      setBusy(false)
      return
    }

    setContactResult('')
    setNextAction('')
    setNotes('')
    setNextContactDate('')
    setFeedback('Contato e providência registrados no CAPO.')
    await reloadSelected()
    setBusy(false)
  }


  if (!authorized) {
    return (
      <section className="home-page" aria-labelledby="no-shows-blocked-title">
        <div className="home-ops">
          <p className="eyebrow">Faltosos</p>
          <h2 id="no-shows-blocked-title">Acompanhamento indisponível</h2>
          <p>
            O contexto atual não pode operar o fluxo administrativo de faltosos.
          </p>
        </div>
      </section>
    )
  }

  return (
    <section className="no-shows-page" aria-labelledby="no-shows-title">
      <header className="no-shows-header">
        <div>
          <p className="eyebrow">Atendimento e Acompanhamento</p>
          <h2 id="no-shows-title">{selectedId ? 'Acompanhamento de Faltosos' : 'Faltosos'}</h2>
          <p>
            Fluxo originado pela Falta registrada na agenda profissional. Não é
            Busca Ativa.
          </p>
        </div>
        <div className="no-shows-toolbar">
          {selectedId && <Link className="no-shows-back" to="/faltosos" state={{ contextId: null }}>
            Voltar para Faltosos
          </Link>}
          <button type="button" onClick={() => { void loadFollowups(); if (canExecuteContact) void loadFamilyFollowups() }}>
            Atualizar
          </button>
        </div>
      </header>

      {selectedId && <div className="no-shows-status-tabs" aria-label="Visões de faltosos">
        {[
          ['faltas', 'Acompanhar faltas'],
          ['contatos', 'Contatos'],
          ['motivo', 'Motivo / providência'],
          ['remarcar', 'Remanejamento / Remarcação'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => setView(value as typeof view)}
          >
            {label}
          </button>
        ))}
      </div>}

      {!selectedId && <div className="no-shows-board" aria-label="Ocorrências por etapa">
        {noShowColumns.map((column) => {
          const occurrences = followups.status === 'success'
            ? followups.data.filter((item) => noShowColumn(item.active_search_status) === column.id)
            : []
          const familyOccurrences = canExecuteContact ? familyFollowups.filter(item =>
            (item.followup_status === 'pendente' ? 'novas' : 'pendentes') === column.id) : []
          return (
            <article className="no-shows-card no-shows-column" key={column.id}>
              <h3>{column.title} <span className="no-shows-count">{occurrences.length + familyOccurrences.length}</span></h3>
              {(followups.status === 'loading' || familyLoading) && <p>Carregando faltosos…</p>}
              {familyError && <p role="alert">{familyError}</p>}
              {followups.status === 'error' && <p role="alert">Não foi possível carregar: {followups.error.message}</p>}
              {!familyLoading && familyOccurrences.length === 0 && (followups.status === 'empty' || (followups.status === 'success' && occurrences.length === 0)) && (
                <p className="no-shows-empty">{column.empty}</p>
              )}
              {familyOccurrences.map(item => <FamilyNoShowsPanel key={item.appointment_id}
                item={item} accessContext={accessContext} onRefresh={loadFamilyFollowups} />)}
              {occurrences.length > 0 && (
                <div className="no-shows-list">
                  {occurrences.map((item) => (
                    <Link key={item.followup_id}
                      to={`/faltosos?ocorrencia=${encodeURIComponent(item.followup_id)}`}
                      className="no-shows-occurrence-link">
                      <strong>{item.patient_name}</strong>
                      <span>{statusLabels[item.active_search_status] ?? item.active_search_status}</span>
                      <small>Falta em {formatDate(item.no_show_date)} · {item.professional_name ?? 'Profissional não informado'}</small>
                      <small>Falta registrada por: {item.no_show_registered_by_name ?? 'Autoria não identificada'}</small>
                    </Link>
                  ))}
                </div>
              )}
            </article>
          )
        })}
      </div>}

      {!selectedId && hasMoreOccurrences && followups.status === 'success' && (
        <button type="button" className="no-shows-load-more"
          disabled={loadingMoreOccurrences} onClick={() => void loadMoreFollowups()}>
          {loadingMoreOccurrences ? 'Carregando ocorrências…' : 'Carregar mais ocorrências'}
        </button>
      )}

      {selectedId && <div className="no-shows-layout">
        <article
          className="no-shows-card"
          aria-labelledby="no-show-detail-title"
        >
          <h3 id="no-show-detail-title">{{
            faltas: 'Acompanhamento',
            contatos: 'Contatos',
            motivo: 'Motivo / providência',
            remarcar: 'Remanejamento / Remarcação',
          }[view]}</h3>
          {!selected && (
            <p role="status">
              {followups.status === 'loading'
                ? 'Carregando acompanhamento…'
                : 'Ocorrência não encontrada nesta consulta. Volte para Faltosos e atualize a lista.'}
            </p>
          )}
          {selected && (
            <>
              <dl className="no-show-summary">
                <div>
                  <dt>Paciente</dt>
                  <dd>{selected.patient_name}</dd>
                </div>
                <div>
                  <dt>Nº CAPO</dt>
                  <dd>{selected.patient_number ?? 'Não informado'}</dd>
                </div>
                <div>
                  <dt>CMS</dt>
                  <dd>{selected.cms ?? 'Não informado'}</dd>
                </div>
                <div>
                  <dt>Data da falta</dt>
                  <dd>{formatDate(selected.no_show_date)}</dd>
                </div>
                <div>
                  <dt>Profissional da consulta</dt>
                  <dd>{selected.professional_name ?? 'Não informado'}</dd>
                </div>
                <div>
                  <dt>Especialidade</dt>
                  <dd>{selected.specialty_name ?? 'Não informada'}</dd>
                </div>
                <div>
                  <dt>Falta registrada por</dt>
                  <dd>{selected.no_show_registered_by_name ?? 'Autoria não identificada'}</dd>
                </div>
                <div>
                  <dt>Tentativas</dt>
                  <dd>{selected.contact_attempts}</dd>
                </div>
                <div>
                  <dt>Próximo contato</dt>
                  <dd>{formatDate(selected.next_contact_date)}</dd>
                </div>
                <div>
                  <dt>Situação</dt>
                  <dd>
                    {statusLabels[selected.active_search_status] ??
                      selected.active_search_status}
                  </dd>
                </div>
              </dl>

              {view === 'faltas' && (
                <p className="no-show-feedback">Selecione Contatos para registrar a comunicação, Motivo / providência para registrar o desfecho, ou Remanejamento / Remarcação para agendar.</p>
              )}

              {view === 'contatos' && canExecuteContact && (
                <PatientWhatsAppButton
                  patientId={selected.patient_id}
                  label="WhatsApp do paciente"
                  message={buildNoShowMessage(selected, accessContext)}
                />
              )}

              {canExecuteContact && (view === 'contatos' || view === 'motivo') && (
                selected.active_search_status === 'encerrado'
                  ? <p className="no-show-feedback">Acompanhamento encerrado. Os registros anteriores permanecem no histórico.</p>
                  : <form className="no-show-form" onSubmit={submitContact}>
                <h4>{view === 'contatos' ? 'Registrar contato' : 'Registrar motivo e providência'}</h4>
                <label>
                  Meio de contato
                  <select
                    value={contactMethod}
                    onChange={(event) => setContactMethod(event.target.value)}
                  >
                    {Object.entries(methodLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Resultado
                  <input
                    value={contactResult}
                    maxLength={500}
                    onChange={(event) => setContactResult(event.target.value)}
                  />
                </label>
                {view === 'contatos' && <label>
                  Aceitou o serviço
                  <select
                    value={acceptedService}
                    onChange={(event) => setAcceptedService(event.target.value)}
                  >
                    <option value="">Não informado</option>
                    <option value="sim">Sim</option>
                    <option value="nao">Não</option>
                  </select>
                </label>}
                <label>
                  Nova situação
                  <select
                    value={newStatus}
                    onChange={(event) => setNewStatus(event.target.value)}
                  >
                    {[
                      'em_contato',
                      'contatado',
                      'nao_localizado',
                      'recusou',
                      'encerrado',
                    ].map((status) => (
                      <option key={status} value={status}>
                        {statusLabels[status]}
                      </option>
                    ))}
                  </select>
                </label>
                {view === 'motivo' && <label>
                  Próximo contato
                  <CapoDateInput
                    
                    value={nextContactDate}
                    onChange={(event) => setNextContactDate(event.target.value)}
                  />
                </label>}
                {view === 'motivo' && <label className="span-all">
                  Próxima ação
                  <textarea
                    value={nextAction}
                    maxLength={500}
                    onChange={(event) => setNextAction(event.target.value)}
                  />
                </label>}
                {view === 'motivo' && <label className="span-all">
                  Observação administrativa
                  <textarea
                    value={notes}
                    maxLength={1000}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                </label>}
                <button type="submit" disabled={busy}>
                  {view === 'contatos' ? 'Registrar contato' : 'Registrar providência'}
                </button>
              </form>
              )}

              {view === 'remarcar' && <div className="no-show-reschedule">
                <h4>Remarcação</h4>
                {selected.active_search_status === 'encerrado' ? (
                  <p>Ocorrência encerrada. Consulte o histórico de remarcação.</p>
                ) : (
                  <>
                    {selected.rescheduling_requested && (
                      <p>Remarcação já solicitada. Abra a agenda do profissional para concluir.</p>
                    )}
                    {groupContext?.appointmentId !== selected.appointment_id || groupContext.loading ? (
                      <p role="status">Verificando se a falta pertence a atendimento individual ou grupo…</p>
                    ) : groupContext.error ? (
                      <p role="alert">Não foi possível verificar a modalidade do atendimento: {groupContext.error}</p>
                    ) : groupContext.isGroup ? (
                      <div className="no-show-form">
                        <p><strong>Arteterapia:</strong> paciente identificado no grupo. Escolha uma providência sem retirar automaticamente sua participação.</p>
                        <label>Dia para consultar a agenda
                          <CapoDateInput value={groupTargetDate} onChange={setGroupTargetDate} />
                        </label>
                        {groupAvailableLoading && <p role="status">Consultando horários oficiais da Scheilla…</p>}
                        {groupAvailableError && <p role="alert">Não foi possível consultar a agenda: {groupAvailableError}</p>}
                        <fieldset>
                          <legend>Providência para este paciente</legend>
                          <label><input type="radio" name="arteterapia-choice" checked={groupChoice === 'grupo'} onChange={() => setGroupChoice('grupo')} /> Remarcar no grupo</label>
                          <label><input type="radio" name="arteterapia-choice" checked={groupChoice === 'individual'} onChange={() => setGroupChoice('individual')} /> Agendar somente individual</label>
                          <label><input type="radio" name="arteterapia-choice" checked={groupChoice === 'encerramento'} onChange={() => setGroupChoice('encerramento')} /> Encerramento formal no grupo</label>
                        </fieldset>
                        <h5>Horário oficial da Arteterapia</h5>
                        {!groupAvailableLoading && groupTargetDate && groupSessions.length === 0 && !groupAvailableError && <p>Não há sessão deste grupo neste dia.</p>}
                        {groupSessions.map(session => {
                          const occupied = session.participants.filter(person => !['cancelado','remarcado'].includes(person.attendance_status)).length
                          return <p key={session.group_id + session.date}><strong>{session.name}</strong> — {new Date(session.start).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'})} às {new Date(session.end).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'})} — {occupied}/{session.capacity} vagas ocupadas {session.blocked ? '— bloqueada' : ''}</p>
                        })}
                        <h5>Horários individuais livres do mesmo dia</h5>
                        {!groupAvailableLoading && groupTargetDate && groupSlots.length === 0 && !groupAvailableError && <p>Nenhum horário individual livre neste dia.</p>}
                        {groupSlots.length > 0 && <p>{groupSlots.map(slot => new Date(slot.slot_start).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'})).join(' · ')}</p>}
                        {groupChoice === 'grupo' && <>
                          <label>Motivo (opcional)<input value={groupReason} maxLength={500} onChange={event => setGroupReason(event.target.value)} /></label>
                          <button type="button" disabled={busy || groupAvailableLoading || !!groupAvailableError || !groupTargetDate || !groupSessions.some(session => !session.blocked && session.participants.filter(p => !['cancelado','remarcado'].includes(p.attendance_status)).length < session.capacity)}
                            onClick={() => void rescheduleNoShowGroup()}>{busy ? 'Confirmando…' : 'Confirmar vaga na Arteterapia'}</button>
                        </>}
                        {groupChoice === 'individual' && <>
                          <p>Agendar somente este horário individual. O paciente permanece no grupo até encerramento formal.</p>
                          <label>Horário individual disponível
                            <select value={individualSlot} onChange={event => setIndividualSlot(event.target.value)}>
                              <option value="">Selecione um horário</option>
                              {groupSlots.map(slot => <option key={slot.slot_start} value={slot.slot_start}>{new Date(slot.slot_start).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'})}</option>)}
                            </select>
                          </label>
                          <button type="button" disabled={busy || groupAvailableLoading || !!groupAvailableError || !individualSlot}
                            onClick={() => void bookNoShowIndividual()}>{busy ? 'Confirmando…' : 'Confirmar somente agendamento individual'}</button>
                        </>}
                        {groupChoice === 'encerramento' && <p>A retirada do grupo exige encerramento formal autorizado. Esta tela não retira o paciente nem encerra seu acompanhamento. <Link to="/encerramentos">Abrir fluxo de encerramentos</Link>.</p>}
                        <p>A ocorrência só se encerra após confirmar a providência. A falta original permanece no histórico.</p>
                      </div>
                    ) : (
                      <Link
                        to="/agenda"
                        state={{
                          patientId: selected.patient_id,
                          patientName: selected.patient_name,
                          professionalId: selected.professional_id,
                          appointmentId: selected.appointment_id,
                          origin: 'no_show_reschedule',
                        }}
                      >
                        Agendar
                      </Link>
                    )}
                  </>
                )}
              </div>}
              {feedback && (
                <p className="no-show-feedback" role="status">
                  {feedback}
                </p>
              )}

              {(view === 'contatos' || view === 'motivo' || view === 'faltas') && <div className="no-show-history">
                <h4>Histórico de contatos</h4>
                {contacts.status === 'loading' && <p>Carregando histórico…</p>}
                {contacts.status === 'error' && (
                  <p role="alert">
                    Não foi possível carregar o histórico:{' '}
                    {contacts.error.message}
                  </p>
                )}
                {(contacts.status === 'empty' ||
                  (contacts.status === 'success' &&
                    contacts.data.length === 0)) && (
                  <p>Nenhum contato registrado.</p>
                )}
                {contacts.status === 'success' &&
                  contacts.data.map((contact) => (
                    <article key={contact.contact_id}>
                      <strong>
                        {methodLabels[contact.contact_method] ??
                          contact.contact_method}
                      </strong>
                      <span>{formatDate(contact.created_at, true)}</span>
                      <p>{contact.contact_result}</p>
                      <small>
                        Situação registrada:{' '}
                        {statusLabels[contact.resulting_status] ??
                          contact.resulting_status}
                      </small>
                      {contact.accepted_service !== null && (
                        <small>
                          Aceitou o serviço:{' '}
                          {contact.accepted_service ? 'Sim' : 'Não'}
                        </small>
                      )}
                      {contact.next_action && (
                        <small>Próxima ação: {contact.next_action}</small>
                      )}
                      {contact.next_contact_date && (
                        <small>
                          Próximo contato:{' '}
                          {formatDate(contact.next_contact_date)}
                        </small>
                      )}
                      {contact.notes && <p>{contact.notes}</p>}
                    </article>
                  ))}
              </div>}
            </>
          )}
        </article>
      </div>}
    </section>
  )
}
