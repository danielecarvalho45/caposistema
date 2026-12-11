import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
const read = (path: string) => readFileSync(resolve(process.cwd(),path),'utf8')
const sql = read('supabase/migrations/20261211200500_dentistry_titular_pdf_generation.sql')
const ui = read('src/features/dentistry/DentistryPage.tsx')
describe('PDF odontológico por gestor titular sem alterar autoria médica', () => {
  it('autoriza apenas administrador ou médico emissor e preserva auditoria', () => {
    expect(sql).toContain("v_is_titular := public.has_app_role('administrador')")
    expect(sql).toContain('v_referral.requesting_professional_id<>v_professional_id')
    expect(sql).toContain('document_pdf_generated_by=v_account_id')
    expect(sql).toContain("'pdf_generated'")
    expect(sql).not.toContain("public.has_app_role('administrativo_operacional')\n            or (")
  })
  it('permite upload restrito no storage e fornece CRM do médico do encaminhamento', () => {
    expect(sql).toContain("public.has_app_role('administrador')")
    expect(sql).toContain("public.is_authorized_external_dentistry_issuer(r.requesting_professional_id)")
    expect(sql).toContain("'requesting_professional_registration'")
    expect(sql).toContain("public.capo_patient_visible_in_current_context(r.patient_id)")
  })
  it('identifica quem gerou documento e não finge assinatura médica', () => {
    expect(ui).toContain('Gerar PDF como gestor titular')
    expect(ui).toContain('CRM do médico emissor:')
    expect(ui).toContain('A geração administrativa não altera a autoria ou a indicação médica.')
    expect(ui).toContain("documentField(document, 'requesting_professional_registration')")
  })
})
