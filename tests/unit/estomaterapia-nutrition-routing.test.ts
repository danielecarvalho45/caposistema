import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')

describe('CAPO x Estomaterapia — emissão de PDF pelo vínculo do paciente', () => {
  const capo = read('src/features/nutrition/NutritionPage.tsx')
  const pdf = read('src/lib/pdf/nutrition-document-pdf.ts')
  const estoma = read('src/features/agenda/EstomaterapiaNutritionPlan.tsx')
  const estomaPdf = read('src/lib/pdf/estomaterapia-nutrition-pdf.ts')
  const agenda = read('src/features/agenda/SadJulianaAgendaPanel.tsx')
  const sql = read('supabase/migrations/20261209233000_estomaterapia_nutrition_isolated_plan.sql')

  it('não muda a emissão dos PDFs CAPO existentes', () => {
    expect(capo).toContain('buildNutritionDocumentPdf(officialDocument)')
    expect(pdf).toContain('municipalLogo?.bytes ?? getCapoDocumentLogoJpeg()')
    expect(pdf).toContain("municipalLogo ? '' :")
  })
  it('identifica Estomaterapia pelo atendimento externo e não por nome', () => {
    expect(sql).toContain('WHERE a.id=p_appointment_id')
    expect(sql).toContain('JOIN private.sad_external_patients')
    expect(sql).not.toContain('INSERT INTO public.patients')
    expect(agenda).toContain('appointmentId={pdfAppointment}')
  })
  it('usa somente a imagem municipal e suprime o cabeçalho CAPO no PDF Estomaterapia', () => {
    expect(estomaPdf).toContain('ctx.drawImage(image, 1010, 0, 438, 194')
    expect(estomaPdf).toContain('buildNutritionDocumentPdf(pdfData, await municipalLogo())')
    expect(estomaPdf).toContain("patient_number: ''")
    expect(estoma).toContain('Gerar PDF Estomaterapia')
  })
  it('protege o plano por autenticação, ambiente e profissional Juliana', () => {
    expect(sql).toContain('private.sad_assert_internal_access()')
    expect(sql).toContain('public.capo_effective_professional_id()')
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY')
    expect(sql).toContain('REVOKE ALL ON private.estomaterapia_nutrition_plans')
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.save_estomaterapia_nutrition_for_interface')
  })
})
