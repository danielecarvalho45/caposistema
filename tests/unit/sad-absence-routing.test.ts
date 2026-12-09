import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(process.cwd(),path),'utf8')
describe('Faltosos de segunda-feira SAD não integram busca ativa CAPO', () => {
  const sql = read('supabase/migrations/20261209212500_sad_absence_followup_routed_to_partner.sql')
  const edge = read('supabase/functions/sad-juliana-booking/index.ts')
  const list = read('src/features/agenda/SadAbsenceFollowups.tsx')
  const publicPage = read('src/features/agenda/SadPublicBooking.tsx')

  it('gera pendência SAD no momento de registro de falta, sem CAPO', () => {
    expect(sql).toContain("NEW.status='faltou'")
    expect(sql).toContain('AFTER UPDATE OF status ON private.sad_external_appointments')
    expect(sql).toContain('private.sad_absence_followups')
    expect(sql).not.toContain('INSERT INTO public.patients')
    expect(sql).not.toContain('INSERT INTO public.active_search')
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY')
  })
  it('direciona equipe SAD a lista administrativa com nome e data sem CMS', () => {
    expect(sql).toContain('private.sad_assert_external_service')
    expect(sql).toContain('sad_absences_for_edge')
    expect(sql).not.toContain("'cms',")
    expect(list).toContain("requestSad('absences')")
    expect(list).toContain('Registrar contato')
    expect(publicPage).toContain('<SadAbsenceFollowups />')
  })
  it('reagendamento usa vaga oficial 30/60, preserva falta original e impede duplicidade', () => {
    expect(sql).toContain('sad_absence_rebook_for_edge')
    expect(sql).toContain('private.sad_book_core')
    expect(sql).toContain("status='reagendado'")
    expect(sql).toContain('FOR UPDATE')
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.sad_absence_rebook_for_edge')
    expect(edge).toContain('"absence_rebook"')
    expect(list).toContain('Agendar novamente')
  })
})
