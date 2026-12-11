import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8')
const pdf = read('src/lib/pdf/capo-dentistry-referral-pdf.ts')
const transport = read('src/lib/pdf/capo-transport-request-pdf.ts')
const ui = read('src/features/dentistry/DentistryPage.tsx')

describe('Odontologia — encaminhamento digital pronto para encaminhamento, padrão Transporte CAPO', () => {
  it('reusa o timbre, fontes e identidade visual do Transporte', () => {
    for (const token of ['getCapoDocumentLogoJpeg', 'Helvetica-Bold', 'Helvetica',
      'darkBlue', 'heading(', 'field(', 'Página ', 'CENTRO DE APOIO AO']) {
      expect(pdf).toContain(token)
      expect(transport).toContain(token)
    }
    expect(ui).toContain("from '../../lib/pdf/capo-dentistry-referral-pdf'")
  })

  it('não exige assinatura, carimbo, marcações ou espaços para preenchimento', () => {
    expect(pdf).not.toMatch(/Assinatura e carimbo:|\( \) Rotina|\( \) Urgente|_{5,}/)
    expect(pdf).toContain('ENCAMINHAMENTO MÉDICO PARA ODONTOLOGIA')
    expect(pdf).toContain('IDENTIFICAÇÃO E EMISSÃO DIGITAL')
  })

  it('traz somente dados cadastrados, autoria médica e identificação do gerador', () => {
    for (const field of ['patientName', 'birthDate', 'cms', 'capoNumber',
      'originalReferralDate', 'referralReason', 'requestingPhysician',
      'physicianRegistration', 'generatedBy', 'referralId']) {
      expect(pdf).toContain('data.' + field)
    }
    expect(pdf).toContain('Não constitui assinatura médica digital.')
  })

  it('emite automaticamente o PDF depois de registrar pedido médico, sem alterar autoria', () => {
    expect(ui).toContain('await generatePdf(issued)')
    expect(ui).toContain('setSelectedReferralId(createdReferralId)')
    expect(ui).toContain('getDentistryReferralsForInterface(null, 50, 0)')
    expect(ui).toContain('registerDentistryPdfForInterface')
  })
})
