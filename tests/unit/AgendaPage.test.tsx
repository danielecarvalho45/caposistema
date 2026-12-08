import type { ReactElement } from 'react'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgendaPage, HomeScheduleGrid } from '../../src/features/agenda/AgendaPage'
import type { AccessContext } from '../../src/types/access'
import type { AgendaAppointment } from '../../src/lib/supabase/rpc'

const accessContext: AccessContext = {
  user_account_id: 'account-id',
  username: 'profissional.capo',
  is_active: true,
  recovery_email: null,
  professional_id: 'professional-id',
  full_name: 'Profissional autorizado',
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
    full_name: 'Profissional autorizado',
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

const appointment: AgendaAppointment = {
  appointment_id: 'appointment-id',
  patient_id: 'patient-id',
  patient_name: 'Paciente autorizado',
  patient_number: 'CAPO-1',
  professional_id: 'professional-id',
  professional_name: 'Profissional autorizado',
  specialty_name: 'Psicologia',
  appointment_date: '2026-09-17T10:00:00-03:00',
  appointment_end: '2026-09-17T11:00:00-03:00',
  appointment_type: 'Retorno',
  attendance_status: 'agendado',
  general_notes: null,
  rescheduled_from_id: null,
  reschedule_reason: null,
  reschedule_origin: null,
}

function renderWithRouter(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('AgendaPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 8, 17, 10, 0, 0))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('exibe consulta original pendente de remanejamento em vermelho mesmo sem slots livres', () => {
    const affected = {
      request_id: 'request-id', appointment_id: 'appointment-id', professional_id: 'professional-id',
      professional_name: 'Profissional autorizado', patient_id: 'patient-id',
      patient_name: 'Paciente autorizado', kind: 'individual' as const,
      slot_date: '2027-01-11', original_start: '2027-01-11T11:00:00Z',
      original_end: '2027-01-11T12:00:00Z',
    }
    const onRemanejar = vi.fn()
    renderWithRouter(
      <HomeScheduleGrid slots={[]} appointments={[]} startDate="2027-01-11"
        endDate="2027-01-11" view="day" pendingRemanejamentos={[affected]}
        onRemanejarPending={onRemanejar} />,
    )
    expect(screen.getByText('Aguardando remanejamento')).toBeVisible()
    const row = screen.getByText('Aguardando remanejamento').closest('tr')
    expect(row).toHaveClass('agenda-remanejamento-pendente')
    expect(screen.getByRole('button', { name: 'Remanejar' })).toBeEnabled()
  })

  it('inclui na visão mensal a data bloqueada com remanejamento pendente', () => {
    renderWithRouter(
      <HomeScheduleGrid slots={[]} appointments={[]} startDate="2027-01-01"
        endDate="2027-01-31" view="month" pendingRemanejamentos={[{
          request_id: 'request-id', appointment_id: 'appointment-id',
          professional_id: 'professional-id', professional_name: 'Profissional autorizado',
          patient_id: 'patient-id', patient_name: 'Paciente autorizado',
          kind: 'individual', slot_date: '2027-01-11',
          original_start: '2027-01-11T11:00:00Z', original_end: '2027-01-11T12:00:00Z',
        }]} />,
    )
    expect(screen.getByText('Aguardando remanejamento')).toBeVisible()
    expect(screen.getByText('Paciente autorizado')).toBeVisible()
    expect(screen.queryByText('Nenhum dia de atendimento configurado neste período.')).not.toBeInTheDocument()
  })

  it('não exibe bloqueio na Minha Agenda da Assistência Social: bloqueio fica na configuração', async () => {
    const socialContext: AccessContext = {
      ...accessContext,
      function_title: 'Assistente Social',
      primary_specialty_name: 'Assistência Social',
      specialties: [{ specialty_id: 'social-id', specialty_name: 'Assistência Social', is_primary: true }],
    }
    renderWithRouter(<AgendaPage accessContext={socialContext}
      loadAgenda={vi.fn().mockResolvedValue({ status: 'empty' })} embeddedHome />)

    expect(screen.queryByRole('button', { name: 'Bloquear para Visita Domiciliar' }))
      .not.toBeInTheDocument()
    expect(await screen.findByText('Agendar Visita Domiciliar')).toBeVisible()
  })

  it('não mostra o botão de visita domiciliar na agenda de outras especialidades', async () => {
    renderWithRouter(<AgendaPage accessContext={{
      ...accessContext,
      primary_specialty_name: 'Psicologia',
      specialties: [{ specialty_id: 'psychology-id', specialty_name: 'Psicologia', is_primary: true }],
    }} loadAgenda={vi.fn().mockResolvedValue({ status: 'empty' })} embeddedHome />)
    expect(screen.queryByRole('button', { name: 'Bloquear para Visita Domiciliar' }))
      .not.toBeInTheDocument()
  })

  it('consulta os intervalos reais de dia, semana e mês', async () => {
    const loadAgenda = vi.fn().mockResolvedValue({ status: 'empty' })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    renderWithRouter(<AgendaPage accessContext={accessContext} loadAgenda={loadAgenda} />)

    await waitFor(() =>
      expect(loadAgenda).toHaveBeenLastCalledWith(
        '2026-09-17',
        '2026-09-17',
        'professional-id',
      ),
    )

    await user.click(screen.getByRole('tab', { name: 'Semana' }))
    await waitFor(() =>
      expect(loadAgenda).toHaveBeenLastCalledWith(
        '2026-09-14',
        '2026-09-20',
        'professional-id',
      ),
    )

    await user.click(screen.getByRole('tab', { name: 'Mês' }))
    await waitFor(() =>
      expect(loadAgenda).toHaveBeenLastCalledWith(
        '2026-09-01',
        '2026-09-30',
        'professional-id',
      ),
    )
  })

  it('mostra especialidades do paciente somente após a consulta autorizada', async () => {
    const loadAgenda = vi.fn().mockResolvedValue({ status: 'success', data: [appointment] })
    const loadPatientSpecialties = vi.fn().mockResolvedValue({
      status: 'success', data: [{ specialty_id: 'specialty-id', specialty_name: 'Psicologia' }],
    })
    renderWithRouter(<AgendaPage accessContext={accessContext} loadAgenda={loadAgenda} loadPatientSpecialties={loadPatientSpecialties} />)
    expect(await screen.findByText('Especialidades: Psicologia')).toBeVisible()
    expect(loadPatientSpecialties).toHaveBeenCalledWith('patient-id')
  })

  it('aceita o papel de Nutrição na agenda compartilhada do profissional', async () => {
    const loadAgenda = vi.fn().mockResolvedValue({
      status: 'success',
      data: [{ ...appointment, specialty_name: 'Nutrição' }],
    })
    const nutritionContext: AccessContext = {
      ...accessContext,
      professional_id: 'nutrition-professional-id',
      function_title: 'Nutricionista',
      primary_specialty_name: 'Nutrição',
      specialties: [
        { specialty_id: 'nutrition-id', specialty_name: 'Nutrição', is_primary: true },
      ],
      roles: [{ code: 'profissional', name: 'Profissional' }],
      primary_context: {
        ...accessContext.primary_context,
        code: 'profissional',
        name: 'Profissional',
      },
      real_identity: {
        ...accessContext.real_identity,
        professional_id: 'nutrition-professional-id',
        function_title: 'Nutricionista',
        roles: [{ code: 'profissional', name: 'Profissional' }],
        primary_context: {
          ...accessContext.primary_context,
          code: 'profissional',
          name: 'Profissional',
        },
      },
    }

    renderWithRouter(<AgendaPage accessContext={nutritionContext} loadAgenda={loadAgenda} />)

    expect(await screen.findByRole('heading', { name: 'Agenda' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Dia' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Semana' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Mês' })).toBeVisible()
    expect(screen.queryByRole('columnheader', { name: 'Especialidade' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(loadAgenda).toHaveBeenLastCalledWith(
        '2026-09-17',
        '2026-09-17',
        'nutrition-professional-id',
      ),
    )
  })

  it('mantém a visão geral quando o papel profissional é acumulado mas não é o contexto principal', async () => {
    const loadAgenda = vi.fn().mockResolvedValue({ status: 'empty' })
    const accumulatedContext: AccessContext = {
      ...accessContext,
      roles: [
        { code: 'administrador', name: 'Administrador' },
        { code: 'profissional', name: 'Profissional' },
      ],
      primary_context: {
        ...accessContext.primary_context,
        code: 'administrador',
        name: 'Administrador',
        source: 'configured',
        is_configured: true,
      },
    }

    renderWithRouter(<AgendaPage accessContext={accumulatedContext} loadAgenda={loadAgenda} />)

    expect(await screen.findByRole('heading', { name: 'Agenda Geral' })).toBeVisible()
    await waitFor(() =>
      expect(loadAgenda).toHaveBeenLastCalledWith(
        '2026-09-17',
        '2026-09-17',
        null,
      ),
    )
  })

  it('usa a visão geral de agenda para o Gestor sem executar presença ou falta profissional', async () => {
    const loadAgenda = vi.fn().mockResolvedValue({ status: 'success', data: [appointment] })
    const gestorContext: AccessContext = {
      ...accessContext,
      professional_id: null,
      full_name: 'Gestor titular',
      function_title: 'Administrador do Sistema',
      roles: [{ code: 'administrador', name: 'Administrador' }],
      primary_context: {
        ...accessContext.primary_context,
        code: 'administrador',
        name: 'Administrador',
      },
      real_identity: {
        ...accessContext.real_identity,
        professional_id: null,
        full_name: 'Gestor titular',
        function_title: 'Administrador do Sistema',
        roles: [{ code: 'administrador', name: 'Administrador' }],
        primary_context: {
          ...accessContext.primary_context,
          code: 'administrador',
          name: 'Administrador',
        },
      },
    }

    renderWithRouter(<AgendaPage accessContext={gestorContext} loadAgenda={loadAgenda} />)

    expect(await screen.findByRole('heading', { name: 'Agenda Geral' })).toBeVisible()
    expect(
      screen.queryByText('Operacional assistencial'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Dia' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Semana' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Mês' })).toBeVisible()
    expect(screen.queryByRole('button', { name: /Confirmar consulta/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Marcar falta/ })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(loadAgenda).toHaveBeenLastCalledWith(
        '2026-09-17',
        '2026-09-17',
        null,
      ),
    )
  })


  it('abre remarcação vinda da Home com tipo certo, sem efetivar movimentação', async () => {
    const manager: AccessContext = {
      ...accessContext, professional_id: null,
      roles: [{ code: 'administrador', name: 'Administrador' }],
      primary_context: { ...accessContext.primary_context, code: 'administrador', name: 'Administrador' },
    }
    const initial = { pathname: '/agenda', state: {
      origin: 'home_reschedule_appointment',
      appointmentId: 'appointment-id', patientId: 'patient-id',
      patientName: 'Paciente autorizado', professionalId: 'professional-id',
      slotDate: '2026-09-17',
    } }
    render(<MemoryRouter initialEntries={[initial]}>
      <AgendaPage accessContext={manager} loadAgenda={vi.fn().mockResolvedValue({ status: 'success', data: [appointment] })} />
    </MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Remarcação / Retorno' })).toBeVisible()
    expect(screen.getByLabelText(/Tipo de movimentação/)).toHaveValue('remarcacao')
    expect(screen.getByRole('button', { name: 'Aplicar remarcação' })).toBeDisabled()
  })

  it('abre cancelamento vindo da Home exigindo motivo e confirmação', async () => {
    const manager: AccessContext = {
      ...accessContext, professional_id: null,
      roles: [{ code: 'administrador', name: 'Administrador' }],
      primary_context: { ...accessContext.primary_context, code: 'administrador', name: 'Administrador' },
    }
    const initial = { pathname: '/agenda', state: {
      origin: 'home_cancel_appointment', appointmentId: 'appointment-id',
      professionalId: 'professional-id', slotDate: '2026-09-17',
    } }
    render(<MemoryRouter initialEntries={[initial]}>
      <AgendaPage accessContext={manager} loadAgenda={vi.fn().mockResolvedValue({ status: 'success', data: [appointment] })} />
    </MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Cancelar agendamento' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Confirmar cancelamento' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Manter agendamento' })).toBeEnabled()
  })

  it('apresenta os dados reais nas visualizações de dia, semana e mês', async () => {
    const loadAgenda = vi.fn().mockResolvedValue({
      status: 'success',
      data: [appointment],
    })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    renderWithRouter(<AgendaPage accessContext={accessContext} loadAgenda={loadAgenda} />)

    expect(await screen.findByText('Paciente autorizado')).toBeVisible()
    expect(screen.getByRole('table')).toBeVisible()

    await user.click(screen.getByRole('tab', { name: 'Semana' }))
    expect(await screen.findByLabelText('Agenda da semana')).toBeVisible()
    expect(screen.getByRole('heading', { name: /quinta-feira/i })).toBeVisible()
    expect(screen.getByText('Paciente autorizado')).toBeVisible()

    await user.click(screen.getByRole('tab', { name: 'Mês' }))
    expect(await screen.findByLabelText('Agenda do mês')).toBeVisible()
    const patientLink = screen.getByRole('button', { name: 'Paciente autorizado' })
    expect(patientLink).toBeVisible()
    await user.click(patientLink)
    expect(screen.getByRole('tab', { name: 'Dia' })).toHaveAttribute('aria-selected', 'true')
    expect(await screen.findByText('Paciente autorizado')).toBeVisible()
  })

  it('descarta uma resposta antiga depois de trocar o período', async () => {
    let resolveFirst: ((value: unknown) => void) | undefined
    const firstRequest = new Promise((resolve) => {
      resolveFirst = resolve
    })
    const loadAgenda = vi
      .fn()
      .mockReturnValueOnce(firstRequest)
      .mockResolvedValueOnce({ status: 'success', data: [appointment] })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    renderWithRouter(<AgendaPage accessContext={accessContext} loadAgenda={loadAgenda} />)
    await waitFor(() => expect(loadAgenda).toHaveBeenCalledOnce())

    await user.click(screen.getByRole('tab', { name: 'Semana' }))
    expect(await screen.findByText('Paciente autorizado')).toBeVisible()

    resolveFirst?.({
      status: 'success',
      data: [{ ...appointment, patient_name: 'Resposta antiga' }],
    })

    await waitFor(() =>
      expect(screen.queryByText('Resposta antiga')).not.toBeInTheDocument(),
    )
    expect(screen.getByText('Paciente autorizado')).toBeVisible()
  })
})
