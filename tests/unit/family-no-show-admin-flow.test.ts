import { describe,expect,it } from 'vitest'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
const read=(p:string)=>readFileSync(resolve(process.cwd(),p),'utf8')
describe('CAPO — remarcação administrativa de faltosos familiares para toda Psicologia',()=>{
 const sql=read('supabase/migrations/20261210170000_family_no_show_admin_rebooking.sql')
 const agenda=read('src/features/agenda/FamilyAgendaBookingPanel.tsx')
 const noShows=read('src/features/no-shows/NoShowsPage.tsx')
 const panel=read('src/features/no-shows/FamilyNoShowsPanel.tsx')
 it('registra automaticamente a falta e preserva o comparecimento verdadeiro',()=>{
  expect(sql).toContain("NEW.attendance_status='faltou'")
  expect(sql).toContain("v_old.attendance_status<>'faltou'")
  expect(sql).not.toContain("SET attendance_status='confirmado'")
  expect(sql).not.toContain("SET attendance_status='remarcado'")
 })
 it('usa a mesma agenda e profissional sem criar nova primeira consulta na fila',()=>{
  expect(sql).toContain('v_old.professional_id')
  expect(sql).toContain('public.get_available_appointment_slots')
  expect(sql).toContain('rescheduled_from_id,reschedule_reason')
  expect(sql).toContain('v_old.appointment_kind,v_old.return_from_id')
  expect(sql).toContain('scheduled_appointment_id=v_new')
 })
 it('separa o retorno por comparecimento do agendamento após falta',()=>{
  expect(agenda).toContain("const missedPrevious = status === 'faltou'")
  expect(agenda).toContain('Falta — remarcação administrativa')
  expect(agenda).toContain('Abrir Faltosos — Familiar/Cuidador')
  expect(agenda).toContain("const canReturn = ['confirmado', 'realizado'].includes(status)")
  expect(noShows).toContain('<FamilyNoShowsPanel />')
  expect(panel).toContain('rebook_family_no_show_for_interface')
 })
 it('mantém segurança e trilha de providência de faltosos',()=>{
  expect(sql).toContain('ENABLE ROW LEVEL SECURITY')
  expect(sql).toContain('private.capo_assert_family_no_show_operator()')
  expect(sql).toContain('public.capo_assert_patient_write_context(v_old.source_patient_id)')
  expect(sql).toContain('contacted_by=v_account')
  expect(sql).toContain('ON CONFLICT(appointment_id) DO NOTHING')
 })
})
