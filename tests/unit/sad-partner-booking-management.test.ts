import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = process.cwd()
const file = (path: string) => readFileSync(resolve(root, path), 'utf8')

describe('SAD — comprovante, consulta, cancelamento e remarcação externos', () => {
  const migration = file('supabase/migrations/20261209200000_sad_partner_manage_receipt.sql')
  const edge = file('supabase/functions/sad-juliana-booking/index.ts')
  const page = file('src/features/agenda/SadPublicBooking.tsx')
  const management = file('src/features/agenda/SadAppointmentManage.tsx')

  it('não disponibiliza enumeração de pacientes nem concede RPC externa ao anon', () => {
    expect(migration).toContain('private.sad_booking_receipts')
    expect(migration).toContain('receipt_hash')
    expect(migration).toContain('REVOKE ALL ON FUNCTION public.sad_appointment_status_for_edge')
    expect(migration).toContain('TO service_role')
    expect(migration).not.toContain('INSERT INTO public.patients')
    expect(management).not.toContain('search_patients_for_interface')
  })
  it('consulta um agendamento apenas com link, comprovante e CMS', () => {
    expect(migration).toContain('private.sad_resolve_receipt')
    expect(migration).toContain('p_receipt')
    expect(migration).toContain('p_cms')
    expect(edge).toContain('sad_appointment_status_for_edge')
    expect(management).toContain("request('status',{receipt,cms})")
  })
  it('mantém histórico e garante que remarcação ocupe outra segunda-feira', () => {
    expect(migration).toContain('v_new_day=v_old_day')
    expect(migration).toContain('private.sad_book_core')
    expect(migration).toContain("status='remarcado'")
    expect(migration).toContain('rescheduled_from_id')
    expect(migration).toContain('pg_advisory_xact_lock')
    expect(migration).toContain('sad_booking_receipts SET appointment_id=')
    expect(edge).toContain('sad_reschedule_for_edge')
  })
  it('cancela somente consultas futuras e desativa o bloqueio após mudar status', () => {
    expect(migration).toContain("v_old.status<>'agendado' OR v_old.start_at<=now()")
    expect(migration).toContain("status='cancelado'")
    expect(migration).toContain('UPDATE public.agenda_blocks SET is_active=false')
    expect(edge).toContain('sad_cancel_for_edge')
  })
  it('exibe código e acesso às ações na página pública institucional', () => {
    expect(page).toContain('<SadAppointmentManage latest={receipt}')
    expect(page).toContain('Copiar código do comprovante')
    expect(page).toContain('/assets/capo-logo.jpg')
    expect(management).toContain('Consultar agendamento')
    expect(management).toContain('Cancelar agendamento')
    expect(management).toContain('Confirmar remarcação')
  })
})
