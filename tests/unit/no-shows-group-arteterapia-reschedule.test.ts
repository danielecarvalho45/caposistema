import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const ui = read('src/features/no-shows/NoShowsPage.tsx')
const rpc = read('src/lib/supabase/rpc.ts')
const migration = read('supabase/migrations/20261214160000_group_no_show_rescheduling.sql')

describe('CAPO — Faltosos de Arteterapia e outros grupos', () => {
  it('identifica se a ocorrência é coletiva antes de abrir remarcação individual', () => {
    expect(ui).toContain('getNoShowGroupContext(appointmentId)')
    expect(ui).toContain('groupContext.isGroup ?')
    expect(ui).toContain('Confirmar vaga na Arteterapia')
    expect(ui).toContain("origin: 'no_show_reschedule'")
  })
  it('remarca pelo mesmo grupo e sem novo atendimento individual', () => {
    expect(ui).toContain('reschedulePsychologyGroupParticipant(')
    expect(ui).toContain('selected.appointment_id, groupTargetDate, groupReason.trim()')
    expect(rpc).toContain("operation: 'get_no_show_group_context_for_interface'")
    expect(rpc).toContain("case 'get_no_show_group_context_for_interface':")
  })
  it('oferece horários coletivos e individuais e mantém vínculo com grupo', () => {
    expect(ui).toContain('getPsychologyGroupSessions(')
    expect(ui).toContain('getAvailableAppointmentSlots(')
    expect(ui).toContain('Horário oficial da Arteterapia')
    expect(ui).toContain('Horários individuais livres do mesmo dia')
    expect(ui).toContain('bookArteterapiaNoShowIndividual(')
    expect(ui).toContain('O paciente permanece no grupo até encerramento formal.')
    expect(rpc).toContain("case 'book_arteterapia_no_show_individual_for_interface':")
    const individual = read('supabase/migrations/20261214173000_arteterapia_no_show_individual_preserve_group.sql')
    expect(individual).toContain("v_old.attendance_status<>'faltou'")
    expect(individual).toContain("reschedule_origin='faltoso'")
    expect(individual).not.toContain("psychology_group_block_id=NULL")
  })
  it('preserva falta histórica na remarcação coletiva', () => {
    const historic = read('supabase/migrations/20261214174500_preserve_arteterapia_no_show_history.sql')
    expect(historic).toContain("then 'faltou' else 'remarcado'")
  })
  it('registra origem faltoso apenas para falta real, preservando auditoria e autorização', () => {
    expect(migration).toContain("v_old.attendance_status='faltou' then 'faltoso'")
    expect(migration).toContain('public.capo_patient_visible_in_current_context')
    expect(migration).toContain("public.has_app_role('administrativo_operacional')")
    expect(migration).not.toContain('DELETE FROM public.patient_appointments')
  })
})
