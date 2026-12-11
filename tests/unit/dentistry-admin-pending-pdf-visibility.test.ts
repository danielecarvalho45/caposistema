import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const sql = read('supabase/migrations/20261211190500_dentistry_admin_show_pending_pdf.sql')
const ui = read('src/features/dentistry/DentistryPage.tsx')
const writer = read('supabase/migrations/20260926220000_require_dentistry_pdf_before_admin_processing.sql')

describe('CAPO — recebimento odontológico não depende do PDF', () => {
  it('mostra pendências administrativas imediatamente após emissão', () => {
    expect(sql).toContain("v_is_admin")
    expect(sql).not.toContain("and r.document_pdf_path is not null")
    expect(sql).not.toContain("and r.document_pdf_generated_at is not null")
  })
  it('não relaxa a guarda de PDF para começar o processamento', () => {
    expect(writer).toContain("and (v_referral.document_pdf_path is null or v_referral.document_pdf_generated_at is null)")
    expect(ui).toContain("PDF oficial pendente")
    expect(ui).toContain("documentState?.pdf_available === false")
  })
  it('reconhece os papéis administrativos acumulados no perfil atual', () => {
    expect(ui).toContain("const isAdministrativeContext = accessContext.roles.some")
    expect(ui).toContain("Boolean(backendAccess?.can_manage)")
  })
})
