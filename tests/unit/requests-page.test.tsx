import type { ReactElement } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RequestsPage } from '../../src/features/requests/RequestsPage'
import { SupabaseOperationError } from '../../src/lib/supabase/errors'
import type { AccessContext } from '../../src/types/access'

const professionalContext: AccessContext = {
  user_account_id: 'account-id',
  username: 'profissional.capo',
  is_active: true,
  recovery_email: null,
  professional_id: 'professional-id',
  full_name: 'Profissional real',
  function_title: 'Psicóloga',
  professional_registration: null,
  administrative_responsibility: null,
  first_access_completed: true,
  must_change_password: false,
  roles: [{ code: 'profissional', name: 'Profissional' }],
  capabilities: [],
  primary_context: {
    role_id: 'role-id',
    code: 'profissional',
    name: 'Profissional',
    source: 'single_role',
    is_configured: false,
    requires_configuration: false,
  },
  is_homologation_account: false,
  real_identity: {
    professional_id: 'professional-id',
    full_name: 'Profissional real',
    function_title: 'Psicóloga',
    roles: [{ code: 'profissional', name: 'Profissional' }],
    primary_context: {
      role_id: 'role-id',
      code: 'profissional',
      name: 'Profissional',
      source: 'single_role',
      is_configured: false,
      requires_configuration: false,
    },
  },
  homologation_context: null,
}

function requestService(result: object) {
  return {
    getAdministrativeRequests: vi.fn().mockResolvedValue(result),
    getAdministrativeRequestEvents: vi
      .fn()
      .mockResolvedValue({ status: 'empty' }),
    createAdministrativeRequest: vi.fn().mockResolvedValue({ status: 'empty' }),
    updateAdministrativeRequest: vi.fn().mockResolvedValue({ status: 'empty' }),
    getFamilyPsychologyRequestContext: vi.fn().mockResolvedValue({ status: 'empty' }),
    addFamilyToWaitingList: vi.fn().mockResolvedValue({ status: 'empty' }),
  }
}

afterEach(cleanup)

function renderWithRouter(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('RequestsPage', () => {
  it('preserva os rótulos e visões do index administrativo', async () => {
    const service = requestService({ status: 'empty' })

    renderWithRouter(
      <RequestsPage accessContext={professionalContext} service={service} />,
    )

    expect(await screen.findByRole('heading', { name: 'Solicitações' })).toBeVisible()
    expect(
      screen.getByText(
        'Receber, executar, encaminhar e concluir providências administrativas.',
      ),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Recebidas' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Recebidas' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: 'Situação' })).toHaveValue('pending')
    expect(service.getAdministrativeRequests).toHaveBeenCalledWith('pending', 100, 0)
    expect(
      screen.getByRole('button', { name: 'Aceitas / Em atendimento' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Concluídas' })).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Devolvidas / pendentes' }),
    ).toBeVisible()
  })

  it('exibe o estado vazio retornado pelo contrato', async () => {
    const service = requestService({ status: 'empty' })

    renderWithRouter(
      <RequestsPage accessContext={professionalContext} service={service} />,
    )

    expect(
      await screen.findByText('Nenhuma solicitação encontrada.'),
    ).toBeVisible()
  })

  it('exibe erro sanitizado ao falhar a leitura', async () => {
    const service = requestService({
      status: 'error',
      error: new SupabaseOperationError({
        operation: 'get_administrative_requests',
        kind: 'network',
        message: 'Não foi possível consultar solicitações.',
      }),
    })

    renderWithRouter(
      <RequestsPage accessContext={professionalContext} service={service} />,
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Não foi possível consultar solicitações.',
    )
  })

  it('cria uma solicitação pela operação injetada e recarrega a lista', async () => {
    const user = userEvent.setup()
    const service = requestService({ status: 'empty' })
    service.getAdministrativeRequests
      .mockResolvedValueOnce({ status: 'empty' })
      .mockResolvedValue({
        status: 'success',
        data: [{
          request_id: 'request-id', patient_id: null, patient_name: null,
          patient_number: null, cms: null, requesting_professional_id: 'professional-id',
          requesting_professional_name: 'Profissional autorizado', subject: 'Apoio administrativo',
          description: 'Providência administrativa necessária', status: 'pending',
          administrative_response: null, counter_reference: null,
          created_at: '2026-09-17T12:00:00Z', updated_at: '2026-09-17T12:00:00Z',
          completed_at: null, cancelled_at: null, total_count: 1,
        }],
      })
    service.createAdministrativeRequest.mockResolvedValue({
      status: 'success',
      data: {
        success: true,
        request_id: 'request-id',
        patient_id: null,
        requesting_professional_id: 'professional-id',
        status: 'pending',
        created_at: '2026-09-17T12:00:00Z',
      },
    })

    renderWithRouter(
      <RequestsPage accessContext={professionalContext} service={service} />,
    )

    await screen.findByText('Nenhuma solicitação encontrada.')
    await user.type(screen.getByLabelText('Assunto'), 'Apoio administrativo')
    await user.type(
      screen.getByLabelText('Descrição'),
      'Providência administrativa necessária',
    )
    await user.click(screen.getByRole('button', { name: 'Enviar solicitação' }))

    expect(service.createAdministrativeRequest).toHaveBeenCalledWith(
      null,
      'Apoio administrativo',
      'Providência administrativa necessária',
    )
    expect(
      await screen.findByText(
        'Solicitação enviada ao Administrativo Operacional.',
      ),
    ).toBeVisible()
    expect(service.getAdministrativeRequests).toHaveBeenCalledTimes(2)
  })

  it('não confirma na interface uma solicitação ausente após a recarga', async () => {
    const user = userEvent.setup()
    const service = requestService({ status: 'empty' })
    service.createAdministrativeRequest.mockResolvedValue({
      status: 'success',
      data: { request_id: 'request-id' },
    })
    renderWithRouter(<RequestsPage accessContext={professionalContext} service={service} />)
    await screen.findByText('Nenhuma solicitação encontrada.')
    await user.type(screen.getByLabelText('Assunto'), 'Apoio administrativo')
    await user.type(screen.getByLabelText('Descrição'), 'Providência administrativa necessária')
    await user.click(screen.getByRole('button', { name: 'Enviar solicitação' }))
    expect(await screen.findByRole('status')).toHaveTextContent('ainda não apareceu na lista retornada pelo banco')
  })

  it('não oferece ações operacionais ao coordenador que a RPC proíbe', async () => {
    const user = userEvent.setup()
    const coordinator: AccessContext = {
      ...professionalContext,
      professional_id: null,
      roles: [{ code: 'coordenador', name: 'Coordenador' }],
      primary_context: { ...professionalContext.primary_context, code: 'coordenador', name: 'Coordenação' },
    }
    const request = {
      request_id: 'request-id', patient_id: null, patient_name: null,
      patient_number: null, cms: null, requesting_professional_id: 'another-professional',
      requesting_professional_name: 'Profissional autorizado',
      subject: 'Solicitação operacional', description: 'Pedido de providência', status: 'pending',
      administrative_response: null, counter_reference: null,
      created_at: '2026-10-01T12:00:00Z', updated_at: '2026-10-01T12:00:00Z',
      completed_at: null, cancelled_at: null, total_count: 1,
    }
    const service = requestService({ status: 'success', data: [request] })
    renderWithRouter(<RequestsPage accessContext={coordinator} service={service} />)
    await user.click(await screen.findByText('Solicitação operacional'))
    expect(screen.queryByRole('button', { name: 'Concluir' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aceitar / iniciar' })).not.toBeInTheDocument()
  })

  it('permite concluir sem justificativa, mantendo o histórico e a notificação do fluxo', async () => {
    const user = userEvent.setup()
    const gestorContext: AccessContext = {
      ...professionalContext,
      professional_id: null,
      roles: [{ code: 'administrador', name: 'Administrador' }],
      primary_context: {
        ...professionalContext.primary_context, code: 'administrador', name: 'Administrador',
      },
    }
    const pending = {
      request_id: 'request-completion', patient_id: null, patient_name: null,
      patient_number: null, cms: null, requesting_professional_id: 'professional-id',
      requesting_professional_name: 'Profissional solicitante',
      subject: 'Providência concluída', description: 'Solicitação operacional em execução.',
      status: 'in_progress', administrative_response: null, counter_reference: null,
      created_at: '2026-12-07T12:00:00Z', updated_at: '2026-12-07T12:00:00Z',
      completed_at: null, cancelled_at: null, total_count: 1,
    }
    const service = requestService({ status: 'success', data: [pending] })
    service.updateAdministrativeRequest.mockResolvedValue({
      status: 'success', data: { request_id: 'request-completion', status: 'completed' },
    })
    renderWithRouter(<RequestsPage accessContext={gestorContext} service={service} />)
    await user.click(await screen.findByText('Providência concluída'))
    await user.click(screen.getByRole('button', { name: 'Concluir' }))
    expect(service.updateAdministrativeRequest).toHaveBeenCalledWith(
      'request-completion', 'complete', null, null,
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Solicitação concluída')
  })

  it('mostra os remanejamentos reais da solicitação e impede conclusão prematura', async () => {
    const user = userEvent.setup()
    const gestorContext: AccessContext = {
      ...professionalContext,
      professional_id: null,
      roles: [{ code: 'administrador', name: 'Administrador' }],
      primary_context: { ...professionalContext.primary_context, code: 'administrador', name: 'Administrador' },
    }
    const request = {
      request_id: 'request-block', patient_id: null, patient_name: null, patient_number: null, cms: null,
      requesting_professional_id: 'professional-id', requesting_professional_name: 'Profissional autorizado',
      subject: 'Remanejamento de agenda', description: 'Bloqueio de agenda com consulta atingida.',
      status: 'pending', administrative_response: null, counter_reference: null,
      created_at: '2026-12-08T12:00:00Z', updated_at: '2026-12-08T12:00:00Z',
      completed_at: null, cancelled_at: null, total_count: 1,
    }
    const service = Object.assign(requestService({ status: 'success', data: [request] }), {
      getAgendaRemanejamentoRequest: vi.fn().mockResolvedValue({
        status: 'success',
        data: {
          is_agenda_remanejamento_request: true,
          blocks: [{ block_id: 'block-id', date: '2027-01-11', start_time: '08:00:00', end_time: '09:00:00', type: 'bloqueio', reason: 'Reunião' }],
          items: [{ appointment_id: 'appointment-id', kind: 'individual', patient_id: 'patient-id',
            name: 'Paciente autorizado', professional_id: 'professional-id',
            original_start: '2027-01-11T11:00:00Z', original_end: '2027-01-11T12:00:00Z',
            resolved: false }],
        },
      }),
    })
    renderWithRouter(<RequestsPage accessContext={gestorContext} service={service} />)
    await user.click(await screen.findByText('Remanejamento de agenda'))
    expect(await screen.findByText('Aguardando remanejamento')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Remanejar' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Concluir' })).toBeDisabled()
    expect(service.getAgendaRemanejamentoRequest).toHaveBeenCalledWith('request-block')
  })

  it('encaminha Recusar ao backend como refuse e só confirma após recarga', async () => {
    const user = userEvent.setup()
    const gestorContext: AccessContext = {
      ...professionalContext,
      professional_id: null,
      roles: [{ code: 'administrador', name: 'Administrador' }],
      primary_context: {
        ...professionalContext.primary_context,
        code: 'administrador',
        name: 'Administrador',
      },
    }
    const pending = {
      request_id: 'agenda-request-id', patient_id: null, patient_name: null,
      patient_number: null, cms: null, requesting_professional_id: 'professional-id',
      requesting_professional_name: 'Assistência Social',
      subject: 'Bloqueio de agenda — Afastamento aprovado',
      description: 'Providenciar bloqueio.', status: 'pending',
      administrative_response: null, counter_reference: null,
      created_at: '2026-10-01T12:00:00Z', updated_at: '2026-10-01T12:00:00Z',
      completed_at: null, cancelled_at: null, total_count: 1,
    }
    const refused = { ...pending, status: 'refused', administrative_response: 'Não autorizado pelo Titular.' }
    const service = requestService({ status: 'success', data: [pending] })
    service.getAdministrativeRequests
      .mockResolvedValueOnce({ status: 'success', data: [pending] })
      .mockResolvedValue({ status: 'success', data: [refused] })
    service.updateAdministrativeRequest.mockResolvedValue({
      status: 'success',
      data: { request_id: 'agenda-request-id', status: 'refused' },
    })

    renderWithRouter(<RequestsPage accessContext={gestorContext} service={service} />)
    await screen.findByText('Bloqueio de agenda — Afastamento aprovado')
    await user.click(screen.getByText('Bloqueio de agenda — Afastamento aprovado'))
    await user.type(screen.getByLabelText(/Providência, feedback ou justificativa/), 'Não autorizado pelo Titular.')
    await user.click(screen.getByRole('button', { name: 'Recusar' }))

    expect(service.updateAdministrativeRequest).toHaveBeenCalledWith(
      'agenda-request-id',
      'refuse',
      'Não autorizado pelo Titular.',
      null,
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Solicitação atualizada e registrada no histórico.')
  })

})
