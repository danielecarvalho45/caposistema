import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (file: string) => readFileSync(resolve(process.cwd(),file),'utf8')
const agenda = read('src/features/agenda/AgendaPage.tsx')
const component = read('src/features/agenda/GroupLinkRebookingAction.tsx')
const sql = read('supabase/migrations/20261214194000_group_link_notification_status_fix.sql')
const notifications = read('src/features/notifications/NotificationsPage.tsx')

describe('CAPO — remarcação pelo link de paciente de grupo', () => {
  it('encaminha a notificação existente à agenda e reconhece modalidade de grupo', () => {
    expect(notifications).toContain("origin: 'patient_link_cancellation'")
    expect(agenda).toContain('getNoShowGroupContext(id)')
    expect(agenda).toContain('<GroupLinkRebookingAction')
    expect(agenda).toContain('!patientLinkGroupContext.isGroup')
    expect(agenda).toContain("location.state?.origin !== 'patient_link_cancellation'")
  })
  it('consulta somente sessão do mesmo grupo e capacidade real', () => {
    expect(component).toContain('getPsychologyGroupSessions(')
    expect(component).toContain('s.group_id === context.group_id')
    expect(component).toContain('!s.blocked')
    expect(component).toContain('s.participants.filter(')
    expect(component).toContain('rebook_group_patient_link_cancellation_for_interface')
  })
  it('mantém cancelamento original, vincula nova participação e conclui notificação somente após vaga', () => {
    expect(sql).toContain("v_old.attendance_status<>'cancelado'")
    expect(sql).toContain("l.decision='nao_comparecera'")
    expect(sql).toContain('book_psychology_group_participant_for_interface(')
    expect(sql).toContain('v_old.psychology_group_block_id,p_new_date,v_old.patient_id')
    expect(sql).toContain("reschedule_origin='paciente_link'")
    expect(sql).toContain("SET status='resolvido'")
    expect(sql).not.toContain('UPDATE public.patient_appointments SET attendance_status')
    expect(sql).toContain('REVOKE ALL ON FUNCTION')
  })
})
