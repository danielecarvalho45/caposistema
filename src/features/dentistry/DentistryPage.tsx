import { useEffect, useMemo, useState } from 'react'
import {
  getRpcService,
  type AsyncState,
  type DentistryAccessContext,
  type DentistryPatient,
  type DentistryReferral,
} from '../../lib/supabase/rpc'
import type { AccessContext } from '../../types/access'
import { getSupabaseClient } from '../../lib/supabase/client'
import { buildCapoDocumentPdf } from '../../lib/pdf/capo-document-pdf'
import './dentistry-page.css'

const DENTISTRY_CAPABILITY = 'emitir_encaminhamento_odontologico_externo'

const statusLabels: Record<string, string> = {
  pending_approval: 'Aguardando aprovação',
  in_progress: 'Em atendimento',
  completed: 'Concluído',
  cancelled: 'Cancelado',
}

const actionLabels: Record<string, string> = {
  start: 'Iniciar atendimento',
  complete: 'Concluir atendimento',
  cancel: 'Cancelar encaminhamento',
}

export type DentistryService = Pick<
  ReturnType<typeof getRpcService>,
  | 'getDentistryAccessContextForInterface'
  | 'searchDentistryPatientsForInterface'
  | 'createDentistryReferralForInterface'
  | 'getDentistryReferralsForInterface'
  | 'manageDentistryReferralForInterface'
> &
  Partial<
    Pick<
      ReturnType<typeof getRpcService>,
      | 'registerDentistryPdfForInterface'
      | 'getDentistryReferralDocumentForInterface'
    >
  >

type Props = Readonly<{
  accessContext: AccessContext
  service?: DentistryService
}>

function errorMessage<T>(state: AsyncState<T>) {
  return state.status === 'error' ? state.error.message : null
}

type DentistryDocumentState = Readonly<Record<string, unknown>>

function documentField(record: DentistryDocumentState | null, key: string) {
  const value = record?.[key]
  return typeof value === 'string' && value.trim() ? value : null
}

function dentistryPdfWrap(value: string, width = 88) {
  const output: string[] = []
  for (const paragraph of value.replace(/\r/g, '').split('\n')) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean)
    if (!words.length) {
      output.push('')
      continue
    }
    let line = ''
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (next.length > width) {
        if (line) output.push(line)
        line = word
      } else {
        line = next
      }
    }
    if (line) output.push(line)
  }
  return output
}

function dentistryDateTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Não informada'
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  })
}

function buildDentistryOfficialPdf(
  referral: DentistryReferral,
  document: DentistryDocumentState,
  professionalRegistration: string,
  generatedByName: string,
  administrativeGeneration: boolean,
) {
  const generatedAt = new Date()
  const birthDate = documentField(document, 'patient_birth_date') ?? 'Não informada'
  const originalDate = documentField(document, 'original_referral_created_at')
    ?? referral.created_at
  const description = referral.operational_reason.trim()
  const lines = [
    'ENCAMINHAMENTO MÉDICO PARA ODONTOLOGIA',
    '',
    'IDENTIFICAÇÃO DO PACIENTE',
    `Nome completo: ${referral.patient_name}`,
    `Data de nascimento: ${birthDate}`,
    `Cartão Nacional de Saúde (CNS/CMS): ${referral.cms ?? 'Não informado'}`,
    `Nº CAPO: ${referral.patient_number ?? 'Não informado'}`,
    '',
    'DESTINO',
    'Odontologia - Secretaria Municipal de Saúde de Pouso Alegre - MG',
    '',
    'SOLICITAÇÃO MÉDICA',
    'Encaminho o(a) paciente acima identificado(a) para avaliação odontológica',
    'e condutas pertinentes, conforme avaliação do serviço de destino.',
    `Data do encaminhamento original: ${dentistryDateTime(originalDate)}`,
    '',
    'JUSTIFICATIVA DO ENCAMINHAMENTO',
    description,
    '',
    'PROCEDIMENTO OU AVALIAÇÃO SOLICITADA',
    'Conforme descrição original acima. Não há campo específico no registro.',
    '',
    'PRIORIDADE',
    '( ) Rotina    ( ) Urgente',
    'Não consta prioridade em campo próprio no encaminhamento original.',
    '',
    'OBSERVAÇÕES COMPLEMENTARES',
    'Não registradas separadamente no encaminhamento original.',
    '',
    'MÉDICO SOLICITANTE',
    `Nome: ${referral.requesting_professional_name}`,
    `CRM: ${professionalRegistration}`,
    '',
    'Assinatura e carimbo: _______________________________________',
    '',
    ...(administrativeGeneration ? [
      'IDENTIFICAÇÃO DA GERAÇÃO ADMINISTRATIVA',
      `Documento gerado por: ${generatedByName}`,
      'A geração administrativa não substitui assinatura nem altera autoria médica.',
      '',
    ] : []),
    'Documento emitido a partir das informações originais registradas no CAPO.',
  ].flatMap((line) => dentistryPdfWrap(line, 78))

  // O layout oficial compartilhado aplica o timbre CAPO, a paleta azul,
  // tipografia Helvetica, títulos destacados, paginação e rodapé auditável.
  return buildCapoDocumentPdf(lines, {
    fontSize: 10,
    lineHeight: 15,
    linesPerPage: 34,
    reportLayout: true,
    generatedBy: generatedByName,
    generatedByRole: administrativeGeneration
      ? 'Gestor titular - geração administrativa'
      : 'Médico solicitante',
    generatedAt,
  })
}

export function DentistryPage({ accessContext, service }: Props) {
  const rpcService = useMemo(() => service ?? getRpcService(), [service])
  const [backendAccess, setBackendAccess] =
    useState<DentistryAccessContext | null>(null)
  const [patients, setPatients] = useState<readonly DentistryPatient[]>([])
  const [referrals, setReferrals] = useState<readonly DentistryReferral[]>([])
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    null,
  )
  const [patientQuery, setPatientQuery] = useState('')
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [searching, setSearching] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedReferralId, setSelectedReferralId] = useState<string | null>(
    null,
  )
  const [administrativeResponse, setAdministrativeResponse] = useState('')
  const [documentState, setDocumentState] = useState<DentistryDocumentState | null>(null)
  const [documentLoading, setDocumentLoading] = useState(false)

  const selectedPatient = patients.find(
    (patient) => patient.patient_id === selectedPatientId,
  )
  const selectedReferral =
    referrals.find((referral) => referral.referral_id === selectedReferralId) ??
    referrals[0] ??
    null

  const localCapabilityAuthorized =
    accessContext.capabilities.includes(DENTISTRY_CAPABILITY)
  const isClinicalContext = accessContext.primary_context.code === 'profissional'
  // Perfis acumulados devem preservar as funcionalidades autorizadas pelo backend.
  // O contexto principal pode ser de Coordenação mesmo quando há papel Administrativo.
  const isAdministrativeContext = accessContext.roles.some((role) =>
    ['administrador', 'administrativo_operacional'].includes(role.code),
  )
  const canIssue =
    isClinicalContext &&
    Boolean(backendAccess?.can_issue) &&
    localCapabilityAuthorized
  const canManage =
    isAdministrativeContext &&
    Boolean(backendAccess?.can_manage)
  const canGenerateAsTitular =
    accessContext.roles.some((role) => role.code === 'administrador') &&
    Boolean(backendAccess?.can_manage)
  const authorized = backendAccess
    ? canIssue || canManage
    : loading && (isClinicalContext ? localCapabilityAuthorized : isAdministrativeContext)

  const loadReferrals = async () => {
    const result = await rpcService.getDentistryReferralsForInterface(
      statusFilter === 'all' ? null : statusFilter,
      50,
      0,
    )
    if (result.status === 'success') {
      setReferrals(result.data)
      setSelectedReferralId((current) =>
        current && result.data.some((item) => item.referral_id === current)
          ? current
          : (result.data[0]?.referral_id ?? null),
      )
    } else if (result.status === 'empty') {
      setReferrals([])
      setSelectedReferralId(null)
    } else {
      setFeedback(
        errorMessage(result) ?? 'Não foi possível carregar histórico.',
      )
    }
  }

  useEffect(() => {
    let active = true
    void rpcService.getDentistryAccessContextForInterface().then((result) => {
      if (!active) return
      if (result.status === 'success') {
        setBackendAccess(result.data)
        setFeedback(null)
      } else if (result.status === 'error') {
        setFeedback(result.error.message)
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [rpcService])

  useEffect(() => {
    if (!canIssue && !canManage) return
    let active = true
    void rpcService
      .getDentistryReferralsForInterface(
        statusFilter === 'all' ? null : statusFilter,
        50,
        0,
      )
      .then((result) => {
        if (!active) return
        if (result.status === 'success') {
          setReferrals(result.data)
          setSelectedReferralId((current) =>
            current && result.data.some((item) => item.referral_id === current)
              ? current
              : (result.data[0]?.referral_id ?? null),
          )
        } else if (result.status === 'empty') {
          setReferrals([])
          setSelectedReferralId(null)
        } else if (result.status === 'error') {
          setFeedback(result.error.message)
        }
      })
    return () => {
      active = false
    }
  }, [canIssue, canManage, rpcService, statusFilter])

  useEffect(() => {
    if (!selectedReferral || !rpcService.getDentistryReferralDocumentForInterface) {
      setDocumentState(null)
      return
    }
    let active = true
    setDocumentLoading(true)
    void rpcService
      .getDentistryReferralDocumentForInterface(selectedReferral.referral_id)
      .then((result) => {
        if (!active) return
        setDocumentState(result.status === 'success' ? result.data as DentistryDocumentState : null)
        if (result.status === 'error') setFeedback(result.error.message)
        setDocumentLoading(false)
      })
    return () => {
      active = false
    }
  }, [rpcService, selectedReferral])

  async function searchPatients() {
    if (patientQuery.trim().length < 2) {
      setFeedback('Informe ao menos 2 caracteres para buscar o paciente.')
      return
    }
    setSearching(true)
    setFeedback(null)
    const result = await rpcService.searchDentistryPatientsForInterface(
      patientQuery.trim(),
      10,
      0,
    )
    if (result.status === 'success') {
      setPatients(result.data)
      setSelectedPatientId(null)
      if (result.data.length === 0) {
        setFeedback('Nenhum paciente encontrado para este critério.')
      }
    } else if (result.status === 'error') {
      setFeedback(result.error.message)
    }
    setSearching(false)
  }

  async function createReferral() {
    if (!selectedPatientId || reason.trim().length < 5) {
      setFeedback(
        'Selecione o paciente e informe um motivo operacional válido.',
      )
      return
    }
    setSubmitting(true)
    setFeedback(null)
    const result = await rpcService.createDentistryReferralForInterface(
      selectedPatientId,
      reason.trim(),
    )
    if (result.status === 'success') {
      setPatients([])
      setSelectedPatientId(null)
      setPatientQuery('')
      setReason('')
      setFeedback(
        'Encaminhamento odontológico registrado. Gere o PDF oficial antes da etapa administrativa.',
      )
      await loadReferrals()
    } else {
      setFeedback(
        errorMessage(result) ?? 'Não foi possível criar o encaminhamento.',
      )
    }
    setSubmitting(false)
  }

  async function act(referral: DentistryReferral, action: string) {
    if (busy) return
    const response = administrativeResponse.trim()
    if ((action === 'complete' || action === 'cancel') && response.length < 5) {
      setFeedback('Conclusão ou cancelamento exige informação administrativa com pelo menos 5 caracteres.')
      return
    }
    setBusy(true)
    setFeedback(null)
    const result = await rpcService.manageDentistryReferralForInterface(
      referral.referral_id,
      action,
      response || null,
    )
    if (result.status === 'success') {
      setFeedback('Atualização do encaminhamento registrada com sucesso.')
      setAdministrativeResponse('')
      await loadReferrals()
    } else {
      setFeedback(
        errorMessage(result) ?? 'Não foi possível atualizar o encaminhamento.',
      )
    }
    setBusy(false)
  }

  async function generatePdf(referral: DentistryReferral) {
    const isOwnMedicalReferral = canIssue &&
      backendAccess?.professional_id === referral.requesting_professional_id
    if (busy) {
      setFeedback('Há uma operação de documento em andamento.')
      return
    }
    if (!isOwnMedicalReferral && !canGenerateAsTitular) {
      setFeedback('Seu perfil não possui autorização para gerar este documento.')
      return
    }
    if (!rpcService.registerDentistryPdfForInterface ||
      !rpcService.getDentistryReferralDocumentForInterface) {
      setFeedback('Serviço de documentos indisponível nesta versão do CAPO.')
      return
    }

    setBusy(true)
    setFeedback('Verificando encaminhamento e autorização para geração do PDF…')
    try {
    const documentResult = await rpcService.getDentistryReferralDocumentForInterface(referral.referral_id)
    if (documentResult.status !== 'success') {
      setFeedback(documentResult.status === 'error'
        ? documentResult.error.message : 'Não foi possível validar o documento do encaminhamento.')
      return
    }
    const document = documentResult.data as DentistryDocumentState
    if (document.pdf_available === true) {
      if (!canGenerateAsTitular) {
        setFeedback('Já existe PDF oficial vinculado. Utilize Visualizar PDF ou Baixar PDF.')
        setDocumentState(document)
        return
      }
      const confirmed = window.confirm(
        'Atualizar o encaminhamento odontológico para o modelo CAPO aprovado? ' +
        'O PDF anterior será preservado no histórico do armazenamento. ' +
        'A autoria e a justificativa médica não serão modificadas.',
      )
      if (!confirmed) {
        setFeedback('Atualização do PDF cancelada. Documento anterior preservado.')
        return
      }
    }
    const issuerRegistration = documentField(document, 'requesting_professional_registration')
    if (!issuerRegistration) {
      setFeedback('CRM do médico emissor não localizado. Documento não gerado.')
      return
    }
    const generatorName = accessContext.real_identity.full_name?.trim()
      || accessContext.full_name?.trim() || accessContext.username
    const blob = buildDentistryOfficialPdf(
      referral,
      document,
      issuerRegistration,
      generatorName,
      !isOwnMedicalReferral,
    )
    const storagePath =
      `dentistry/${referral.referral_id}/encaminhamento-odontologico-${Date.now()}.pdf`

    setFeedback('Gerando e registrando PDF odontológico oficial…')
    const { error: uploadError } = await getSupabaseClient()
      .storage.from('capo-documents')
      .upload(storagePath, blob, { contentType: 'application/pdf', upsert: false })

    if (uploadError) {
      setFeedback(uploadError.message)
      return
    }

    const result = await rpcService.registerDentistryPdfForInterface(
      referral.referral_id,
      storagePath,
    )
    if (result.status === 'success') {
      // O retorno da RPC de gravação não inclui pdf_available.
      // Reconsultar o estado documental, em vez de deixar o botão de geração
      // exposto como se o arquivo não tivesse sido criado.
      const verified = await rpcService.getDentistryReferralDocumentForInterface(referral.referral_id)
      if (verified.status === 'success') {
        setDocumentState(verified.data as DentistryDocumentState)
      } else {
        setDocumentState({
          document_pdf_path: storagePath,
          document_pdf_generated_at: new Date().toISOString(),
          pdf_available: true,
        })
      }
      setFeedback('PDF odontológico oficial gerado e vinculado ao encaminhamento. Use Visualizar PDF ou Baixar PDF.')
      await loadReferrals()
    } else {
      setFeedback(
        result.status === 'error'
          ? result.error.message
          : 'O banco não confirmou o documento odontológico.',
      )
    }
    } catch (cause) {
      setFeedback(cause instanceof Error
        ? `Não foi possível gerar o PDF: ${cause.message}`
        : 'Ocorreu uma falha inesperada ao gerar o PDF odontológico.')
    } finally {
      setBusy(false)
    }
  }

  async function openPdf(referral: DentistryReferral, download: boolean) {
    if (busy) {
      setFeedback('Há uma operação de documento em andamento.')
      return
    }
    if (!rpcService.getDentistryReferralDocumentForInterface) {
      setFeedback('Serviço de documentos indisponível nesta versão do CAPO.')
      return
    }

    // Abrir a janela ainda durante o clique. Se a janela for aberta só após
    // aguardar as chamadas ao Supabase, muitos navegadores bloqueiam a ação.
    const preview = download ? null : window.open('about:blank', '_blank')
    if (preview) preview.opener = null
    setBusy(true)
    setFeedback(download ? 'Preparando o download do PDF odontológico…' : 'Abrindo documento odontológico…')
    try {
      const result = await rpcService.getDentistryReferralDocumentForInterface(referral.referral_id)
      if (result.status !== 'success') {
        throw new Error(result.status === 'error' ? result.error.message : 'Documento odontológico não localizado.')
      }
      const path = documentField(result.data as DentistryDocumentState, 'document_pdf_path')
      if (!path) throw new Error('O PDF odontológico oficial ainda não foi gerado.')

      const { data, error } = await getSupabaseClient()
        .storage.from('capo-documents')
        .createSignedUrl(path, 120, download ? { download: true } : undefined)
      if (error || !data?.signedUrl) {
        throw new Error(error?.message ?? 'Não foi possível acessar o PDF odontológico.')
      }

      if (download) {
        const link = document.createElement('a')
        link.href = data.signedUrl
        link.download = `encaminhamento-odontologico-${referral.patient_number || referral.referral_id}.pdf`
        document.body.appendChild(link)
        link.click()
        link.remove()
        setFeedback('Download do encaminhamento odontológico solicitado.')
      } else if (preview && !preview.closed) {
        preview.location.replace(data.signedUrl)
        setFeedback('Documento odontológico aberto em nova aba.')
      } else {
        // O navegador pode bloquear janelas mesmo com abertura antecipada.
        // Oferecer opção visível de acesso sem descartar o link temporário.
        setFeedback('O navegador bloqueou a nova aba. Permita pop-ups para o CAPO e clique em Visualizar PDF novamente.')
      }
    } catch (cause) {
      if (preview && !preview.closed) preview.close()
      setFeedback(cause instanceof Error ? cause.message : 'Falha ao abrir o documento odontológico.')
    } finally {
      setBusy(false)
    }
  }

  const visibleReferrals = useMemo(
    () =>
      referrals.filter(
        (referral) =>
          statusFilter === 'all' || referral.status === statusFilter,
      ),
    [referrals, statusFilter],
  )

  if (loading && !backendAccess && !localCapabilityAuthorized) {
    return (
      <section className="home-page" aria-labelledby="dentistry-loading-title">
        <div className="home-ops">
          <p className="eyebrow">Odontologia</p>
          <h1 id="dentistry-loading-title">
            Carregando contexto odontológico…
          </h1>
          <p>Validando autorização do contexto atual.</p>
        </div>
      </section>
    )
  }

  if (!authorized) {
    return (
      <section className="home-page" aria-labelledby="dentistry-blocked-title">
        <div className="home-ops">
          <p className="eyebrow">Odontologia</p>
          <h1 id="dentistry-blocked-title">Odontologia indisponível</h1>
          <p>
            {feedback ??
              (isClinicalContext
                ? 'O contexto atual não possui autorização para emitir encaminhamento odontológico externo.'
                : 'O contexto atual não possui autorização para a etapa administrativa de Odontologia.')}
          </p>
        </div>
      </section>
    )
  }

  return (
    <section className="dentistry-page" aria-labelledby="dentistry-title">
      <header className="home-welcome">
        <p className="eyebrow">{isClinicalContext ? 'Atuação médica' : 'Providência administrativa'}</p>
        <h1 id="dentistry-title">
          {isClinicalContext ? 'Encaminhamento odontológico externo' : 'Odontologia — Encaminhamentos recebidos'}
        </h1>
        <p>
          {isClinicalContext
            ? 'Preencha o encaminhamento, gere o PDF oficial e acompanhe o histórico da sua emissão.'
            : 'Receba o encaminhamento odontológico assim que emitido. Encaminhamentos sem PDF ficam visíveis como pendentes de documento e não podem ser iniciados até a geração do PDF oficial.'}
          {isClinicalContext && backendAccess?.professional_name
            ? ` Emissor atual: ${backendAccess.professional_name}.`
            : ''}
        </p>
      </header>

      <div className="dentistry-layout">
        {canIssue && <div className="dentistry-panel">
          <h2>Nova emissão</h2>
          <label htmlFor="dentistry-patient-search">Buscar paciente</label>
          <div className="dentistry-search">
            <input
              id="dentistry-patient-search"
              value={patientQuery}
              onChange={(event) => setPatientQuery(event.target.value)}
              placeholder="Nome, Nº CAPO ou CMS"
              aria-label="Buscar paciente"
            />
            <button
              type="button"
              onClick={() => void searchPatients()}
              disabled={searching}
            >
              {searching ? 'Buscando…' : 'Buscar paciente'}
            </button>
          </div>
          {patients.length > 0 && (
            <ul className="dentistry-results">
              {patients.map((patient) => (
                <li key={patient.patient_id}>
                  <button
                    type="button"
                    aria-label={patient.full_name}
                    onClick={() => setSelectedPatientId(patient.patient_id)}
                    className={
                      selectedPatientId === patient.patient_id ? 'is-selected' : ''
                    }
                  >
                    {patient.full_name} ·{' '}
                    {patient.patient_number ?? 'Nº CAPO não informado'} ·{' '}
                    {patient.cms ?? 'CMS não informado'}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {selectedPatient && (
            <div className="dentistry-form">
              <p>
                <strong>Paciente selecionado:</strong>{' '}
                {selectedPatient.full_name}
              </p>
              <label htmlFor="dentistry-reason">Motivo operacional</label>
              <textarea
                id="dentistry-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={4}
                aria-label="Motivo operacional"
              />
              <button
                type="button"
                onClick={() => void createReferral()}
                disabled={submitting}
              >
                {submitting ? 'Emitindo…' : 'Emitir encaminhamento'}
              </button>
            </div>
          )}
        </div>}

        <div className="dentistry-panel">
          <h2>{isClinicalContext ? 'Histórico' : 'Encaminhamentos recebidos'}</h2>
          <label htmlFor="dentistry-status">Status</label>
          <select
            id="dentistry-status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">Todos</option>
            <option value="pending_approval">Aguardando aprovação</option>
            <option value="in_progress">Em atendimento</option>
            <option value="completed">Concluído</option>
            <option value="cancelled">Cancelado</option>
          </select>

          {canManage && (
            <label htmlFor="dentistry-admin-response">
              Providência / informação administrativa
              <textarea
                id="dentistry-admin-response"
                value={administrativeResponse}
                onChange={(event) => setAdministrativeResponse(event.target.value)}
                rows={3}
                maxLength={1000}
                placeholder="Obrigatória para concluir ou cancelar."
              />
            </label>
          )}

          {visibleReferrals.length === 0 ? (
            <p>Nenhum encaminhamento odontológico externo foi encontrado.</p>
          ) : (
            <ul className="dentistry-list">
              {visibleReferrals.map((referral) => (
                <li key={referral.referral_id} className="dentistry-item">
                  <button
                    type="button"
                    onClick={() => setSelectedReferralId(referral.referral_id)}
                  >
                    {referral.patient_name}
                  </button>
                  <p>
                    <strong>Status:</strong>{' '}
                    {statusLabels[referral.status] ?? referral.status}
                  </p>
                  <p>
                    <strong>Destino:</strong>{' '}
                    {referral.destination ?? 'Destino institucional CAPO'}
                  </p>
                  <p>
                    <strong>Emissor:</strong>{' '}
                    {referral.requesting_professional_name}
                  </p>
                  <p>
                    <strong>Motivo:</strong> {referral.operational_reason}
                  </p>
                  {canManage && documentState && selectedReferral?.referral_id === referral.referral_id && documentState.pdf_available !== true &&
                    <p role="status">PDF oficial pendente — solicite ao médico emissor antes de iniciar o processamento.</p>}
                  {canManage && (
                    <div className="dentistry-actions">
                      {referral.status === 'pending_approval' && (
                        <button type="button"
                          disabled={busy || (selectedReferral?.referral_id === referral.referral_id && documentState?.pdf_available === false)}
                          title={selectedReferral?.referral_id === referral.referral_id && documentState?.pdf_available === false ? 'Aguardando PDF oficial emitido pelo médico' : undefined}
                          onClick={() => void act(referral, 'start')}>
                          {actionLabels.start}
                        </button>
                      )}
                      {referral.status === 'in_progress' && (
                        <button
                          type="button"
                          onClick={() => void act(referral, 'complete')}
                        >
                          {actionLabels.complete}
                        </button>
                      )}
                      {['pending_approval', 'in_progress'].includes(
                        referral.status,
                      ) && (
                        <button
                          type="button"
                          onClick={() => void act(referral, 'cancel')}
                        >
                          {actionLabels.cancel}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {selectedReferral && (
          <div className="dentistry-panel dentistry-history-panel">
            <h3>Documento odontológico oficial</h3>
            {documentLoading ? (
              <p>Consultando documento…</p>
            ) : documentState?.pdf_available === true ? (
              <div className="dentistry-actions">
                <button type="button" disabled={busy} onClick={() => void openPdf(selectedReferral, false)}>
                  Visualizar PDF
                </button>
                <button type="button" disabled={busy} onClick={() => void openPdf(selectedReferral, true)}>
                  Baixar PDF
                </button>
                {canGenerateAsTitular &&
                  ['pending_approval', 'in_progress'].includes(selectedReferral.status) && (
                    <button type="button" disabled={busy} onClick={() => void generatePdf(selectedReferral)}>
                      Atualizar PDF para o modelo aprovado
                    </button>
                  )}
              </div>
            ) : (canGenerateAsTitular || (canIssue &&
              backendAccess?.professional_id === selectedReferral.requesting_professional_id)) &&
              ['pending_approval', 'in_progress'].includes(selectedReferral.status) ? (
              <button type="button" disabled={busy || documentLoading} onClick={() => void generatePdf(selectedReferral)}>
                {canGenerateAsTitular && !canIssue ? 'Gerar PDF no modelo aprovado' : 'Gerar PDF oficial'}
              </button>
            ) : (
              <p>PDF oficial ainda não disponível para este encaminhamento.</p>
            )}
            {feedback && <p className="dentistry-feedback" role="alert" aria-live="polite">{feedback}</p>}
            <h3>Histórico do encaminhamento</h3>
            {selectedReferral.history.length === 0 ? (
              <p>Nenhum evento registrado.</p>
            ) : (
              <ul className="dentistry-history-list">
                {selectedReferral.history.map((event) => (
                  <li key={event.event_id}>
                    <strong>{event.actor_name}</strong> · {event.created_at}
                    <div>{event.detail ?? event.event_type}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {feedback && <p className="dentistry-feedback" role="status">{feedback}</p>}
    </section>
  )
}
