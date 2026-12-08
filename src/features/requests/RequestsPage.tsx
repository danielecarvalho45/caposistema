import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { AccessContext } from '../../types/access'
import {
  getRpcService,
  type AdministrativeRequest,
  type AdministrativeRequestEvent,
  type AsyncState,
} from '../../lib/supabase/rpc'
import './requests-page.css'

type Service = Pick<
  ReturnType<typeof getRpcService>,
  | 'getAdministrativeRequests'
  | 'getAdministrativeRequestEvents'
  | 'createAdministrativeRequest'
  | 'updateAdministrativeRequest'
  | 'getFamilyPsychologyRequestContext'
  | 'addFamilyToWaitingList'
> & {
  getAgendaRemanejamentoRequest?: ReturnType<typeof getRpcService>['getAgendaRemanejamentoRequest']
}

type RemanejamentoItem = {
  appointment_id: string
  kind: 'individual' | 'grupo' | 'familiar'
  patient_id: string | null
  professional_id: string
  name: string
  original_start: string
  original_end: string
  resolved: boolean
}
type RemanejamentoDetail = {
  is_agenda_remanejamento_request: boolean
  items: RemanejamentoItem[]
  blocks: { block_id: string; date: string; start_time: string; end_time: string; type: string; reason: string | null }[]
}

type Props = Readonly<{
  accessContext: AccessContext
  service?: Service
  initialContextId?: string | null
}>

const statusLabels: Record<string, string> = {
  pending: 'Recebida',
  in_progress: 'Em atendimento',
  returned: 'Devolvida',
  completed: 'Concluída',
  refused: 'Recusada',
  cancelled: 'Cancelada',
}

const eventLabels: Record<string, string> = {
  created: 'Solicitação criada',
  started: 'Atendimento iniciado',
  providence_recorded: 'Providência registrada',
  returned: 'Devolvida para complemento',
  resubmitted: 'Complementada e reenviada',
  completed: 'Concluída',
  refused: 'Recusada',
  cancelled: 'Cancelada',
}

function errorMessage<T>(state: AsyncState<T>) {
  return state.status === 'error' ? state.error.message : null
}

function canAccessRequests(accessContext: AccessContext) {
  return (
    (Boolean(accessContext.professional_id) && accessContext.roles.some((role) =>
      role.code === 'profissional',
    )) ||
    accessContext.roles.some((role) =>
      ['administrador', 'coordenador', 'administrativo_operacional'].includes(
        role.code,
      ),
    )
  )
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value))
}

export function RequestsPage({
  accessContext,
  service = getRpcService(),
  initialContextId = null,
}: Props) {
  const location = useLocation()
  const navigate = useNavigate()
  const [view, setView] = useState('recebidas')
  const [status, setStatus] = useState<string>('pending')
  const [items, setItems] = useState<readonly AdministrativeRequest[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(initialContextId)
  const [events, setEvents] = useState<readonly AdministrativeRequestEvent[]>(
    [],
  )
  const [loading, setLoading] = useState(true)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [response, setResponse] = useState('')
  const [responseRequired, setResponseRequired] = useState(false)
  const [counterReference, setCounterReference] = useState('')
  const [newSubject, setNewSubject] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newPatientId, setNewPatientId] = useState<string | null>(null)
  const [newPatientName, setNewPatientName] = useState('')
  const [remanejamento, setRemanejamento] = useState<RemanejamentoDetail | null>(null)
  const [remanejamentoLoading, setRemanejamentoLoading] = useState(false)
  const [remanejamentoError, setRemanejamentoError] = useState<string | null>(null)
  const [familyRequestContext, setFamilyRequestContext] =
    useState<Record<string, unknown> | null>(null)
  const [familyPriority, setFamilyPriority] = useState(3)
  const [familyQueueNotes, setFamilyQueueNotes] = useState('')
  const selected = items.find((item) => item.request_id === selectedId) ?? null
  const authorized = canAccessRequests(accessContext)
  const roleCodes = useMemo(
    () => accessContext.roles.map((role) => role.code),
    [accessContext.roles],
  )
  // O backend autoriza ações administrativas apenas ao Gestor ou AO.
  // Coordenação consulta e acompanha, mas não executa essas mutações.
  const canManage = roleCodes.some((role) =>
    ['administrador', 'administrativo_operacional'].includes(role),
  )
  const canCreateProfessionalRequest =
    Boolean(accessContext.professional_id) && roleCodes.includes('profissional')
  const isRequester =
    selected?.requesting_professional_id === accessContext.professional_id

  const loadItems = useCallback(async () => {
    setLoading(true)
    const result = await service.getAdministrativeRequests(
      status || null,
      100,
      0,
    )
    if (result.status === 'success') {
      setItems(result.data)
      setSelectedId((current) =>
        current && result.data.some((item) => item.request_id === current)
          ? current
          : null,
      )
    } else if (result.status === 'empty') {
      setItems([])
      setSelectedId(null)
    } else {
      setFeedback(errorMessage(result))
    }
    setLoading(false)
    return result
  }, [service, status])

  const loadEvents = useCallback(
    async (requestId: string) => {
      setHistoryLoading(true)
      const result = await service.getAdministrativeRequestEvents(
        requestId,
        100,
        0,
      )
      setEvents(result.status === 'success' ? result.data : [])
      if (result.status === 'error') setFeedback(result.error.message)
      setHistoryLoading(false)
      return result
    },
    [service],
  )

  useEffect(() => {
    const stateValue =
      location.state && typeof location.state === 'object'
        ? location.state as Record<string, unknown>
        : null
    const targetRequestId = typeof stateValue?.requestId === 'string' ? stateValue.requestId : ''
    if (!targetRequestId) return
    if (stateValue?.requestStatus === 'in_progress') {
      setStatus('in_progress')
      setView('atendimento')
    } else {
      setStatus('pending')
      setView('recebidas')
    }
    setSelectedId(targetRequestId)
  }, [location.state])

  useEffect(() => {
    const stateValue =
      location.state && typeof location.state === 'object'
        ? location.state as Record<string, unknown>
        : null
    const patientId =
      typeof stateValue?.patientId === 'string' ? stateValue.patientId : ''
    const patientName =
      typeof stateValue?.patientName === 'string' ? stateValue.patientName : ''
    if (!patientId || !canCreateProfessionalRequest) return
    setNewPatientId(patientId)
    setNewPatientName(patientName)
    setView('nova')
  }, [canCreateProfessionalRequest, location.state])

  useEffect(() => {
    if (!authorized) return
    let active = true
    void service
      .getAdministrativeRequests(status || null, 100, 0)
      .then((result) => {
        if (!active) return
        if (result.status === 'success') {
          setItems(result.data)
          setSelectedId((current) => current && result.data.some((item) => item.request_id === current) ? current : null)
        }
        else if (result.status === 'empty') setItems([])
        else setFeedback(errorMessage(result))
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [authorized, service, status])
  const loadRemanejamento = useCallback(async (requestId: string) => {
    if (!service.getAgendaRemanejamentoRequest) {
      setRemanejamento(null)
      return
    }
    setRemanejamentoLoading(true)
    setRemanejamentoError(null)
    const result = await service.getAgendaRemanejamentoRequest(requestId)
    if (result.status === 'success' && result.data &&
      typeof result.data === 'object' && !Array.isArray(result.data)) {
      const data = result.data as Record<string, unknown>
      setRemanejamento(data.is_agenda_remanejamento_request === true
        ? data as RemanejamentoDetail : null)
    } else {
      setRemanejamento(null)
      if (result.status === 'error') setRemanejamentoError(result.error.message)
    }
    setRemanejamentoLoading(false)
  }, [service])

  useEffect(() => {
    if (!authorized || !selectedId || !canManage) {
      setRemanejamento(null)
      return
    }
    let active = true
    // A leitura é revalidada por perfil e ambiente também no Supabase.
    void (async () => {
      if (active) await loadRemanejamento(selectedId)
    })()
    return () => { active = false }
  }, [authorized, canManage, selectedId, loadRemanejamento])

  useEffect(() => {
    if (!authorized || !selectedId) {
      setFamilyRequestContext(null)
      return
    }
    let active = true
    void service.getFamilyPsychologyRequestContext(selectedId).then((result) => {
      if (!active) return
      if (
        result.status === 'success' &&
        result.data &&
        typeof result.data === 'object' &&
        !Array.isArray(result.data)
      ) {
        const data = result.data as Record<string, unknown>
        setFamilyRequestContext(
          data.is_family_psychology_request === true ? data : null,
        )
      } else {
        setFamilyRequestContext(null)
      }
    })
    return () => {
      active = false
    }
  }, [authorized, selectedId, service])

  useEffect(() => {
    if (!authorized || !selectedId) return
    let active = true
    void service
      .getAdministrativeRequestEvents(selectedId, 100, 0)
      .then((result) => {
        if (!active) return
        setEvents(result.status === 'success' ? result.data : [])
        if (result.status === 'error') setFeedback(result.error.message)
        setHistoryLoading(false)
      })
    return () => {
      active = false
    }
  }, [authorized, service, selectedId])

  async function act(action: string) {
    if (!selected || busy) return
    const needsText = action !== 'start' && action !== 'complete'
    if (needsText && response.trim().length < 5) {
      setResponseRequired(true)
      setFeedback(
        'Informe uma providência ou justificativa com pelo menos 5 caracteres.',
      )
      return
    }
    setResponseRequired(false)
    setBusy(true)
    const result = await service.updateAdministrativeRequest(
      selected.request_id,
      action,
      response.trim() || null,
      counterReference.trim() || null,
    )
    if (result.status === 'success') {
      const updatedId = selected.request_id
      const list = await loadItems()
      const history = await loadEvents(updatedId)
      if (canManage) await loadRemanejamento(updatedId)
      if (list.status === 'error' || history.status === 'error') {
        setFeedback('A atualização foi confirmada, mas a consulta atualizada falhou.')
      } else {
        setResponse('')
        setCounterReference('')
        setFeedback(action === 'complete' ? 'Solicitação concluída. O solicitante será notificado e a conclusão foi registrada no histórico.' : 'Solicitação atualizada e registrada no histórico.')
      }
    } else {
      setFeedback(
        errorMessage(result) ?? 'Não foi possível atualizar a solicitação.',
      )
    }
    setBusy(false)
  }

  async function addFamilyRequestToQueue() {
    if (!selected || !familyRequestContext || busy) return
    const familyLinkId =
      typeof familyRequestContext.family_link_id === 'string'
        ? familyRequestContext.family_link_id
        : ''
    if (!familyLinkId) {
      setFeedback('O vínculo familiar da solicitação não foi localizado.')
      return
    }
    setBusy(true)
    const result = await service.addFamilyToWaitingList(
      familyLinkId,
      familyPriority,
      familyQueueNotes.trim() || null,
    )
    if (result.status === 'success') {
      setFamilyQueueNotes('')
      setFeedback('Familiar incluído na fila de Psicologia.')
      const refreshed = await service.getFamilyPsychologyRequestContext(
        selected.request_id,
      )
      if (
        refreshed.status === 'success' &&
        refreshed.data &&
        typeof refreshed.data === 'object' &&
        !Array.isArray(refreshed.data)
      ) {
        setFamilyRequestContext(refreshed.data as Record<string, unknown>)
      }
    } else {
      setFeedback(
        result.status === 'error'
          ? result.error.message
          : 'O banco não confirmou a inclusão na fila.',
      )
    }
    setBusy(false)
  }

  async function createRequest() {
    if (busy) return
    if (newSubject.trim().length < 3 || newDescription.trim().length < 5) {
      setFeedback(
        'Informe assunto e descrição válidos para enviar a solicitação.',
      )
      return
    }
    setBusy(true)
    const result = await service.createAdministrativeRequest(
      newPatientId,
      newSubject.trim(),
      newDescription.trim(),
    )
    if (result.status === 'success') {
      const list = await loadItems()
      if (list.status === 'success' && list.data.some((item) => item.request_id === result.data.request_id)) {
        setNewSubject('')
        setNewDescription('')
        setSelectedId(result.data.request_id)
        setHistoryLoading(true)
        setFeedback('Solicitação enviada ao Administrativo Operacional.')
      } else {
        setFeedback(list.status === 'error' ? `Solicitação registrada, mas a recarga falhou: ${list.error.message}` : 'Solicitação registrada, mas ainda não apareceu na lista retornada pelo banco.')
      }
    } else {
      setFeedback(
        errorMessage(result) ?? 'Não foi possível criar a solicitação.',
      )
    }
    setBusy(false)
  }

  const open =
    selected && !['completed', 'refused', 'cancelled'].includes(selected.status)

  if (!authorized) {
    return (
      <section className="home-page" aria-labelledby="requests-blocked-title">
        <div className="home-ops">
          <p className="eyebrow">Solicitações</p>
          <h2 id="requests-blocked-title">Solicitações indisponíveis</h2>
          <p>
            O contexto atual não possui autorização para consultar esta área.
          </p>
        </div>
      </section>
    )
  }

  return (
    <section className="requests-page" aria-labelledby="requests-title">
      <header className="requests-header">
        <div>
          <p className="eyebrow">Atendimento e Acompanhamento</p>
          <h2 id="requests-title">Solicitações</h2>
          <p>Receber, executar, encaminhar e concluir providências administrativas.</p>
        </div>
        <label>
          Situação
          <select
            value={status}
            onChange={(event) => {
              setLoading(true)
              setSelectedId(null)
              setEvents([])
              setStatus(event.target.value)
            }}
          >
            <option value="">Todas</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </header>

      <nav className="requests-status-tabs" aria-label="Visões de solicitações">
        {[
          ['recebidas', 'Recebidas', 'pending'],
          ['atendimento', 'Aceitas / Em atendimento', 'in_progress'],
          ['concluidas', 'Concluídas', 'completed'],
          ['devolvidas', 'Devolvidas / pendentes', 'returned'],
        ].map(([value, label, nextStatus]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => {
              setView(value)
              setLoading(true)
              setSelectedId(null)
              setEvents([])
              setStatus(nextStatus)
            }}
          >
            {label}
          </button>
        ))}
      </nav>

      {feedback && (
        <p className="requests-feedback" role="status">
          {feedback}
        </p>
      )}
      {canCreateProfessionalRequest && (
        <article className="requests-card request-create">
          <h3>Nova solicitação geral</h3>
          <p>
            Solicitações vinculadas a um atendimento continuam sendo abertas no
            respectivo atendimento.
          </p>
          <label>
            Assunto
            <input
              value={newSubject}
              onChange={(event) => setNewSubject(event.target.value)}
              maxLength={150}
            />
          </label>
          <label>
            Descrição
            <textarea
              value={newDescription}
              onChange={(event) => setNewDescription(event.target.value)}
              maxLength={1000}
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => void createRequest()}
          >
            Enviar solicitação
          </button>
        </article>
      )}
      <div className="requests-layout">
        <article className="requests-card">
          <h3>
            Solicitações {loading ? '— carregando…' : `— ${items.length}`}
          </h3>
          {!loading && items.length === 0 && (
            <p>Nenhuma solicitação encontrada.</p>
          )}
          <div className="requests-list">
            {items.map((item) => (
              <button
                type="button"
                key={item.request_id}
                className={
                  item.request_id === selectedId ? 'is-selected' : undefined
                }
                onClick={() => {
                  setHistoryLoading(true)
                  setEvents([])
                  setSelectedId(item.request_id)
                  setFeedback(null)
                }}
              >
                <strong>{item.subject}</strong>
                <span>{item.patient_name ?? 'Sem paciente vinculado'}</span>
                <small>
                  {statusLabels[item.status] ?? item.status} ·{' '}
                  {dateTime(item.updated_at)}
                </small>
              </button>
            ))}
          </div>
        </article>

        <article className="requests-card requests-detail">
          {!selected ? (
            <p>
              Selecione uma solicitação para consultar o detalhe e o histórico.
            </p>
          ) : (
            <>
              <h3>{selected.subject}</h3>
              <dl className="request-summary">
                <div>
                  <dt>Situação</dt>
                  <dd>{statusLabels[selected.status] ?? selected.status}</dd>
                </div>
                <div>
                  <dt>Solicitante</dt>
                  <dd>{selected.requesting_professional_name}</dd>
                </div>
                <div>
                  <dt>Paciente</dt>
                  <dd>{selected.patient_name ?? 'Não vinculado'}</dd>
                </div>
                {selected.patient_number && (
                  <div>
                    <dt>Nº CAPO</dt>
                    <dd>{selected.patient_number}</dd>
                  </div>
                )}
                {selected.cms && (
                  <div>
                    <dt>CMS</dt>
                    <dd>{selected.cms}</dd>
                  </div>
                )}
                <div>
                  <dt>Recebida</dt>
                  <dd>{dateTime(selected.created_at)}</dd>
                </div>
              </dl>
              <section className="request-description">
                <h4>Descrição</h4>
                <p>{selected.description}</p>
              </section>
              {remanejamentoLoading && <p role="status">Consultando remanejamentos vinculados…</p>}
              {remanejamentoError && <p role="alert">{remanejamentoError}</p>}
              {remanejamento?.is_agenda_remanejamento_request && (
                <section className="request-description" aria-label="Remanejamento de consultas por bloqueio">
                  <h4>Consultas atingidas pelo bloqueio</h4>
                  <p>O bloqueio permanece ativo. As consultas originais não foram canceladas automaticamente.</p>
                  <p>
                    {remanejamento.items.filter((item) => item.resolved).length} de {remanejamento.items.length} consultas resolvidas.
                  </p>
                  {remanejamento.blocks.map((block) => (
                    <p key={block.block_id}>
                      {block.date.split('-').reverse().join('/')} · {block.start_time.slice(0,5)}–{block.end_time.slice(0,5)} · {block.type}
                    </p>
                  ))}
                  {remanejamento.items.map((item) => (
                    <div key={item.appointment_id} className="request-remanejamento-item"
                      style={{ borderLeft: item.resolved ? '4px solid #2b8654' : '4px solid #c82935', padding: '0.65rem', marginBottom: '0.5rem' }}>
                      <strong>{item.name}</strong>
                      <p>{item.kind === 'familiar' ? 'Familiar/cuidador' : item.kind === 'grupo' ? 'Grupo de Psicologia' : 'Consulta individual'} · {dateTime(item.original_start)}</p>
                      <p style={{ color: item.resolved ? '#236b42' : '#ab1e2d' }}>
                        {item.resolved ? 'Resolvida' : 'Aguardando remanejamento'}
                      </p>
                      {!item.resolved && canManage && (
                        <button type="button" onClick={() => {
                          navigate('/agenda', {
                            state: {
                              origin: item.kind === 'familiar'
                                ? 'home_family_reschedule_appointment'
                                : 'agenda_block_remanejamento',
                              appointmentId: item.appointment_id,
                              patientId: item.patient_id,
                              patientName: item.name,
                              professionalId: item.professional_id,
                              slotDate: new Intl.DateTimeFormat('sv-SE', {
                                timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
                              }).format(new Date(item.original_start)),
                              originalStart: item.original_start,
                              returnRequestId: selected.request_id,
                              returnRequestStatus: selected.status,
                              groupParticipant: item.kind === 'grupo',
                            },
                          })
                        }}>Remanejar</button>
                      )}
                    </div>
                  ))}
                  <button type="button" onClick={() => void loadRemanejamento(selected.request_id)}
                    disabled={remanejamentoLoading}>Atualizar situação pelo banco</button>
                  {remanejamento.items.some((item) => !item.resolved) &&
                    <p role="status">Concluir ficará bloqueado no banco até que todas as consultas estejam resolvidas.</p>}
                </section>
              )}
              {familyRequestContext && (
                <section className="request-description" aria-labelledby="family-psychology-request-title">
                  <h4 id="family-psychology-request-title">Organização da Psicologia do familiar</h4>
                  <p>
                    Familiar: <strong>{String(familyRequestContext.family_name ?? 'Familiar')}</strong>
                    {' · '}paciente vinculado: {String(familyRequestContext.source_patient_name ?? 'não informado')}
                  </p>
                  {familyRequestContext.active_waiting_list_id ? (
                    <p>O familiar já possui entrada ativa na Fila de Familiares.</p>
                  ) : canManage ? (
                    <>
                      <label>
                        Prioridade
                        <select
                          value={familyPriority}
                          onChange={(event) => setFamilyPriority(Number(event.target.value))}
                        >
                          <option value={1}>1 — maior prioridade</option>
                          <option value={2}>2</option>
                          <option value={3}>3 — padrão</option>
                          <option value={4}>4</option>
                          <option value={5}>5 — menor prioridade</option>
                        </select>
                      </label>
                      <label>
                        Observação da fila
                        <textarea
                          value={familyQueueNotes}
                          onChange={(event) => setFamilyQueueNotes(event.target.value)}
                          maxLength={500}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void addFamilyRequestToQueue()}
                      >
                        Incluir familiar na Fila de Psicologia
                      </button>
                    </>
                  ) : (
                    <p>Coordenação: contexto disponível para supervisão; inclusão na fila permanece com o Administrativo.</p>
                  )}
                </section>
              )}

              {selected.administrative_response && (
                <section className="request-description">
                  <h4>Último retorno</h4>
                  <p>{selected.administrative_response}</p>
                </section>
              )}

              {open && (canManage || isRequester) && (
                <div className="request-actions">
                  <label>
                    {canManage ? 'Providência, feedback ou justificativa (opcional para concluir)' : 'Providência, feedback ou justificativa'}
                    <textarea
                      value={response}
                      onChange={(event) => {
                        setResponse(event.target.value)
                        if (event.target.value.trim().length >= 5) setResponseRequired(false)
                      }}
                      aria-invalid={responseRequired && response.trim().length < 5}
                      aria-describedby="request-response-hint"
                      maxLength={1000}
                    />
                  </label>
                  <p id="request-response-hint" role={responseRequired ? 'alert' : undefined}>
                    {responseRequired && response.trim().length < 5
                      ? 'Informe pelo menos 5 caracteres para executar a ação.'
                      : 'Para concluir, o texto é opcional. Para registrar providência, devolver, recusar, complementar ou cancelar, informe o motivo ou providência (mínimo 5 caracteres).'}
                  </p>
                  {canManage && (
                    <label>
                      Contrarreferência (opcional)
                      <textarea
                        value={counterReference}
                        onChange={(event) =>
                          setCounterReference(event.target.value)
                        }
                        maxLength={1000}
                      />
                    </label>
                  )}
                  <div>
                    {canManage && selected.status === 'pending' && (
                      <button disabled={busy} onClick={() => void act('start')}>
                        Aceitar / iniciar
                      </button>
                    )}
                    {canManage &&
                      ['pending', 'in_progress'].includes(selected.status) && (
                        <button
                          disabled={busy}
                          onClick={() => void act('record')}
                        >
                          Registrar providência
                        </button>
                      )}
                    {canManage &&
                      ['pending', 'in_progress'].includes(selected.status) && (
                        <button
                          disabled={busy}
                          onClick={() => void act('complete')}
                          disabled={busy || Boolean(remanejamento?.is_agenda_remanejamento_request &&
                            remanejamento.items.some((item) => !item.resolved))}
                        >
                          Concluir
                        </button>
                      )}
                    {canManage &&
                      ['pending', 'in_progress'].includes(selected.status) && (
                        <button
                          disabled={busy}
                          onClick={() => void act('return')}
                        >
                          Devolver
                        </button>
                      )}
                    {canManage &&
                      ['pending', 'in_progress'].includes(selected.status) && (
                        <button
                          disabled={busy}
                          onClick={() => void act('refuse')}
                        >
                          Recusar
                        </button>
                      )}
                    {isRequester && selected.status === 'returned' && (
                      <button
                        disabled={busy}
                        onClick={() => void act('resubmit')}
                      >
                        Complementar e reenviar
                      </button>
                    )}
                    {(canManage ||
                      (isRequester &&
                        ['pending', 'returned'].includes(selected.status))) && (
                      <button
                        disabled={busy}
                        onClick={() => void act('cancel')}
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </div>
              )}

              <section className="request-history">
                <h4>Histórico</h4>
                {historyLoading && <p>Carregando histórico…</p>}
                {!historyLoading && events.length === 0 && (
                  <p>Nenhum evento registrado.</p>
                )}
                {events.map((event) => (
                  <article key={event.event_id}>
                    <strong>
                      {eventLabels[event.event_type] ?? event.event_type}
                    </strong>
                    <span>
                      {event.actor_name} · {dateTime(event.created_at)}
                    </span>
                    {event.detail && <p>{event.detail}</p>}
                    {event.counter_reference && (
                      <small>
                        Contrarreferência: {event.counter_reference}
                      </small>
                    )}
                  </article>
                ))}
              </section>
            </>
          )}
        </article>
      </div>
    </section>
  )
}
