import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/features/dentistry/DentistryPage.tsx'), 'utf8')

describe('Encaminhamento médico para Odontologia — modelo aprovado CAPO', () => {
  const pdf = source.slice(
    source.indexOf('function buildDentistryOfficialPdf('),
    source.indexOf('export function DentistryPage'),
  )

  it('usa o gerador visual compartilhado com timbre, fonte e títulos do CAPO', () => {
    expect(pdf).toContain('buildCapoDocumentPdf(lines, {')
    expect(pdf).toContain('reportLayout: true')
    expect(pdf).toContain('fontSize: 10')
    expect(pdf).toContain('lineHeight: 15')
  })

  it('preenche paciente, data de nascimento, CNS, número CAPO e data original', () => {
    expect(pdf).toContain("'patient_birth_date'")
    expect(pdf).toContain("'original_referral_created_at'")
    expect(pdf).toContain('referral.patient_name')
    expect(pdf).toContain('referral.cms')
    expect(pdf).toContain('referral.patient_number')
    expect(pdf).toContain('dentistryDateTime(originalDate)')
  })

  it('preserva a descrição médica e mantém campos não registrados sem inferência clínica', () => {
    expect(pdf).toContain('referral.operational_reason.trim()')
    expect(pdf).toContain('( ) Rotina    ( ) Urgente')
    expect(pdf).toContain('Não consta prioridade em campo próprio')
    expect(pdf).toContain('Não há campo específico no registro.')
  })

  it('inclui médico, CRM, assinatura em branco e atribuição administrativa explícita', () => {
    expect(pdf).toContain('referral.requesting_professional_name')
    expect(pdf).toContain('professionalRegistration')
    expect(pdf).toContain('Assinatura e carimbo:')
    expect(pdf).toContain('A geração administrativa não substitui assinatura')
  })
})
