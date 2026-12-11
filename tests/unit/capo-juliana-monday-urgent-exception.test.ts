import {describe,it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
const sql=readFileSync(resolve(process.cwd(),'supabase/migrations/20261211163500_capo_juliana_monday_urgent_exception.sql'),'utf8')
describe('CAPO — exceção urgente Juliana 14/12 sem afetar Estomaterapia',()=>{
 it('permite apenas a exceção expressamente cadastrada no CAPO',()=>{
  expect(sql).toContain("e.exception_date='2026-12-14'::date")
  expect(sql).toContain("e.start_time='08:10'::time AND e.end_time='09:10'::time")
  expect(sql).toContain('private.capo_monday_capo_exception_allocations')
  expect(sql).toContain('v.slot_local_end::time<=ae.end_time')
 })
 it('respeita bloqueios e compromissos reais de ambas as agendas',()=>{
  expect(sql).toContain('sa.start_at<v.slot_end_tz AND sa.end_at>v.slot_start_tz')
  expect(sql).toContain('g.start_local::time<ae.end_time AND g.end_local::time>ae.start_time')
  expect(sql).toContain("ae.is_active AND ae.exception_type='atendimento_extra'")
  expect(sql).toContain("a.start_at<coalesce(NEW.appointment_end,NEW.appointment_date+interval '30 min')")
 })
 it('protege a tabela interna e mantém os fluxos anteriores',()=>{
  expect(sql).toContain('ENABLE ROW LEVEL SECURITY')
  expect(sql).toContain('REVOKE ALL ON private.capo_monday_capo_exception_allocations FROM PUBLIC,anon,authenticated')
  expect(sql).not.toContain('DELETE FROM public.patient_appointments')
  expect(sql).not.toContain('UPDATE public.patient_appointments')
 })
})
