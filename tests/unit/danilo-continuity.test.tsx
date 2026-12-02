import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AgendaPage } from '../../src/features/agenda/AgendaPage'
import type { AccessContext } from '../../src/types/access'

const rpc = vi.hoisted(() => ({
  continuity: vi.fn(),
  updateAppointmentAttendance: vi.fn(),
  getSchedulingCatalog: vi.fn(),
  getAgendaScheduleGrid: vi.fn(),
  getAppointmentPrevisitContacts: vi.fn(),
  registerAppointmentPrevisitContact: vi.fn(),
  getPatientContact: vi.fn(),
  getReschedulableAppointments: vi.fn(),
  getAvailableAppointmentSlots: vi.fn(),
  getPatientForEdit: vi.fn(),
  getPatientAppointmentHistory: vi.fn(),
}))

vi.mock('../../src/lib/supabase/client', () => ({
  getSupabaseClient: () => ({ rpc: async (name: string, args: unknown) => {
    if (name === 'capo_danilo_individual_continuity' || name === 'capo_scheilla_individual_continuity') {
      return rpc.continuity(name, args)
    }
    return { data: [], error: null }
  } }),
}))

vi.mock('../../src/lib/supabase/rpc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/lib/supabase/rpc')>()),
  getRpcService: () => rpc,
}))

const patientAppointment = {
  appointment_id: 'appointment-1',
  patient_id: 'patient-1',
  patient_name: 'Paciente da consulta',
  patient_number: 'CAPO-1',
  professional_id: 'professional-1',
  professional_name: 'Profissional CAPO',
  specialty_name: 'Psicologia',
  appointment_date: '2026-11-04T09:00:00-03:00',
  appointment_end: '2026-11-04T10:00:00-03:00',
  appointment_type: 'primeiro_capo',
  attendance_status: 'agendado',
  general_notes: null,
  rescheduled_from_id: null,
  reschedule_reason: null,
  reschedule_origin: null,
} as const

const danilo = '050e2fc4-f71b-4364-b887-e12c979d5f6f'
const simulated = '8d6cd14a-37fc-4d56-9aa7-71ffada2e3e8'
const sheila = '32b4efb3-b464-4abc-b810-2c4f2ebb74f4'
const psychologist2 = 'dc47611e-9612-4240-a6c0-111d22c27ad3'
const nextVisit = { appointment_id: 'next-visit', appointment_date: '2026-11-11T12:00:00Z' }

beforeEach(() => {
  vi.resetAllMocks()
  vi.setSystemTime(new Date('2026-11-04T12:30:00Z'))
  rpc.getSchedulingCatalog.mockResolvedValue({ status: 'success', data: [] })
  rpc.getAgendaScheduleGrid.mockResolvedValue({ status: 'success', data: [] })
  rpc.getAppointmentPrevisitContacts.mockResolvedValue({ status: 'success', data: { items: [] } })
  rpc.updateAppointmentAttendance.mockResolvedValue({ status: 'success', data: {} })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function openAgenda(professional = danilo, kind = 'primeiro_capo', isTest = false) {
  const access = {
    professional_id: professional,
    primary_specialty_name: professional === danilo || professional === simulated ? 'Fisioterapia' : 'Psicologia',
    primary_context: { code: 'profissional' },
    roles: [{ code: 'profissional', name: 'Profissional' }],
    is_homologation_account: isTest,
    homologation_context: isTest ? { enabled: true, professional_id: professional } : null,
  } as unknown as AccessContext
  const appointment = { ...patientAppointment, professional_id: professional, appointment_type: kind }
  rpc.getAgendaScheduleGrid.mockResolvedValue({ status: 'success', data: [{
    ...appointment, slot_date: '2026-11-04', weekday: 3, duration_minutes: 60,
    slot_status: 'agendado', slot_start: appointment.appointment_date, slot_end: appointment.appointment_end,
    block_type: null,
  }] })
  let present = false
  const loadAgenda = async () => ({
    status: 'success' as const,
    data: [{ ...appointment, attendance_status: present ? 'confirmado' : appointment.attendance_status }],
  })
  rpc.updateAppointmentAttendance.mockImplementation(async ({ action }) => {
    present = action === 'confirmado'
    return { status: 'success', data: {} }
  })
  render(<MemoryRouter>
    <Routes>
      <Route path="/" element={<AgendaPage accessContext={access} loadAgenda={loadAgenda}
        loadPatientSpecialties={async () => ({ status: 'success', data: [] })} />} />
      <Route path="/encerramentos" element={<h1>Encerramentos CAPO</h1>} />
    </Routes>
  </MemoryRouter>)
  return userEvent.setup()
}

function reply(result: object) {
  rpc.continuity.mockResolvedValueOnce({ data: result, error: null })
}

async function confirmAttendance(user: ReturnType<typeof userEvent.setup>) {
  const buttons = await screen.findAllByRole('button', { name: /Iniciar atendimento/ })
  await user.click(buttons[0])
  return within(await screen.findByRole('dialog', { name: 'Continuidade do atendimento' }))
}

it.each([7, 14])('seleciona frequência de %s dias na primeira consulta e fecha OK sem escrita', async (days) => {
  reply({ status: 'choose_interval' })
  reply({ status: 'scheduled', interval_days: days, ...nextVisit })
  const user = openAgenda()
  const dialog = await confirmAttendance(user)
  expect(dialog.getAllByRole('button').map(button => button.textContent)).toEqual([
    '↻ Semanal', '↻ Quinzenal', '▦ Data específica', '■ Encerramento',
  ])
  await user.click(dialog.getByRole('button', { name: days === 7 ? /Semanal/ : /Quinzenal/ }))
  expect(await dialog.findByText('Próximo retorno agendado.')).toBeVisible()
  expect(dialog.getByText(/11\/11\/2026.*09:00/)).toBeVisible()
  expect(dialog.getAllByRole('button').map(button => button.textContent)).toEqual([
    '✓ OK', '↻ Remarcar', '⇄ Alterar frequência', '■ Encerramento',
  ])
  expect(rpc.continuity).toHaveBeenLastCalledWith('capo_danilo_individual_continuity', {
    p_appointment_id: 'appointment-1', p_interval_days: days,
    p_specific_start: null, p_request_reschedule: false,
  })
  await user.click(dialog.getByRole('button', { name: /OK/ }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(rpc.continuity).toHaveBeenCalledTimes(2)
  expect(rpc.updateAppointmentAttendance).toHaveBeenCalledTimes(1)
})

it.each([7, 14])('usa frequência salva de %s dias no Manuteste e altera preservando o retorno', async (days) => {
  const newDays = days === 7 ? 14 : 7
  reply({ status: 'scheduled', interval_days: days, ...nextVisit })
  reply({ status: 'existing', interval_days: newDays, ...nextVisit })
  const user = openAgenda(simulated, 'retorno', true)
  const dialog = await confirmAttendance(user)
  expect(rpc.continuity).toHaveBeenLastCalledWith('capo_danilo_individual_continuity',
    expect.objectContaining({ p_interval_days: null }))
  await user.click(dialog.getByRole('button', { name: /Alterar frequência/ }))
  expect(await dialog.findByText('Retorno já programado.')).toBeVisible()
  expect(rpc.continuity).toHaveBeenLastCalledWith('capo_danilo_individual_continuity',
    expect.objectContaining({ p_interval_days: newDays }))
  expect(dialog.getByText(/11\/11\/2026.*09:00/)).toBeVisible()
})

it('consulta horários oficiais para o retorno antigo e não infere frequência', async () => {
  reply({ status: 'choose_interval' })
  reply({ status: 'scheduled', ...nextVisit })
  const start = '2026-11-11T12:00:00Z'
  rpc.getAvailableAppointmentSlots.mockResolvedValue({ status: 'success', data: [{ slot_start: start }] })
  const user = openAgenda(danilo, 'retorno')
  const dialog = await confirmAttendance(user)
  await user.click(dialog.getByRole('button', { name: /Data específica/ }))
  const date = dialog.getByLabelText('Data do retorno')
  await user.type(date, '11/11/2026')
  expect(await dialog.findByRole('option', { name: '09:00' })).toBeVisible()
  expect(rpc.getAvailableAppointmentSlots).toHaveBeenLastCalledWith(danilo, '2026-11-11')
  await user.selectOptions(dialog.getByLabelText('Horário disponível'), start)
  await user.click(dialog.getByRole('button', { name: 'Confirmar retorno' }))
  expect(await dialog.findByText('Próximo retorno agendado.')).toBeVisible()
  expect(rpc.continuity).toHaveBeenLastCalledWith('capo_danilo_individual_continuity',
    expect.objectContaining({ p_interval_days: null, p_specific_start: start }))
})

it('oferece alternativa de data diante de horário indisponível e abre o encerramento oficial', async () => {
  reply({ status: 'unavailable', interval_days: 14 })
  const user = openAgenda(danilo, 'retorno')
  const dialog = await confirmAttendance(user)
  expect(dialog.getByText('Horário indisponível. Escolha uma data específica.')).toBeVisible()
  await user.click(dialog.getByRole('button', { name: /Data específica/ }))
  expect(dialog.getByLabelText('Data do retorno')).toBeVisible()
  await user.click(dialog.getByRole('button', { name: /Encerramento/ }))
  expect(await screen.findByRole('heading', { name: 'Encerramentos CAPO' })).toBeVisible()
  expect(rpc.continuity).toHaveBeenCalledTimes(1)
})

it('solicita remarcação administrativa para o retorno existente sem informar uma nova data', async () => {
  reply({ status: 'existing', interval_days: 7, ...nextVisit })
  reply({ status: 'requested', interval_days: 7, ...nextVisit })
  const user = openAgenda(danilo, 'retorno')
  const dialog = await confirmAttendance(user)
  await user.click(dialog.getByRole('button', { name: /Remarcar/ }))
  expect(await screen.findByText(/Solicitação de remarcação enviada ao Administrativo/)).toBeVisible()
  expect(rpc.continuity).toHaveBeenLastCalledWith('capo_danilo_individual_continuity',
    expect.objectContaining({ p_request_reschedule: true, p_specific_start: null }))
})

it('registra falta sem chamar continuidade', async () => {
  const user = openAgenda()
  await user.click((await screen.findAllByRole('button', { name: /Falta/i }))[0])
  await waitFor(() => expect(rpc.updateAppointmentAttendance).toHaveBeenCalledWith(
    expect.objectContaining({ action: 'faltou' }),
  ))
  expect(rpc.continuity).not.toHaveBeenCalled()
})

it.each([sheila, psychologist2])('mantém o contrato de Psicologia para %s', async (professional) => {
  reply({ status: 'choose_interval' })
  const user = openAgenda(professional)
  await confirmAttendance(user)
  expect(rpc.continuity).toHaveBeenCalledWith('capo_scheilla_individual_continuity', expect.anything())
})

it.each([[simulated, false], [danilo, true], ['outro-profissional', false]])(
  'não ativa continuidade em perfil e contexto incompatíveis (%s, %s)', async (professional, isTest) => {
    const user = openAgenda(professional, 'retorno', isTest)
    await user.click((await screen.findAllByRole('button', { name: /Iniciar atendimento/ }))[0])
    await waitFor(() => expect(rpc.updateAppointmentAttendance).toHaveBeenCalledTimes(1))
    expect(rpc.continuity).not.toHaveBeenCalled()
  },
)

it('reconsulta a frequência e reutiliza a reserva depois de reabrir a agenda', async () => {
  reply({ status: 'existing', interval_days: 14, ...nextVisit })
  let user = openAgenda(danilo, 'retorno')
  let dialog = await confirmAttendance(user)
  expect(dialog.getByText(/Quinzenal/)).toBeVisible()
  cleanup()

  reply({ status: 'existing', interval_days: 14, ...nextVisit })
  user = openAgenda(danilo, 'retorno')
  dialog = await confirmAttendance(user)
  expect(dialog.getByText(/Quinzenal/)).toBeVisible()
  expect(dialog.getByText('Retorno já programado.')).toBeVisible()
  expect(rpc.continuity).toHaveBeenCalledTimes(2)
  for (const [, args] of rpc.continuity.mock.calls) {
    expect(args).toMatchObject({ p_interval_days: null, p_specific_start: null, p_request_reschedule: false })
  }
})

it('encaminha remarcação de retorno preexistente de paciente sem frequência', async () => {
  reply({ status: 'choose_interval', ...nextVisit })
  reply({ status: 'requested', ...nextVisit })
  const user = openAgenda(danilo, 'retorno')
  const dialog = await confirmAttendance(user)
  await user.click(dialog.getByRole('button', { name: /Data específica/ }))
  expect(dialog.getByText(/Já existe um retorno/)).toBeVisible()
  expect(dialog.queryByLabelText('Horário disponível')).not.toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: 'Solicitar remarcação ao Administrativo' }))
  expect(await screen.findByText(/Solicitação de remarcação enviada ao Administrativo/)).toBeVisible()
  expect(rpc.continuity).toHaveBeenLastCalledWith('capo_danilo_individual_continuity',
    expect.objectContaining({ p_request_reschedule: true, p_interval_days: null }))
})
