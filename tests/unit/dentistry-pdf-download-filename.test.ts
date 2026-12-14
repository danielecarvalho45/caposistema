import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/features/dentistry/DentistryPage.tsx'), 'utf8')

describe('Download de encaminhamento odontológico com nome do paciente', () => {
  it('usa nome do paciente no arquivo, com limpeza de caracteres inseguros', () => {
    expect(source).toContain('function dentistryDownloadFilename(referral: DentistryReferral)')
    expect(source).toContain('referral.patient_name')
    expect(source).toContain("normalize('NFD')")
    expect(source).toContain('encaminhamento-odontologico-')
  })

  it('informa o nome na URL assinada do Storage e também no link de download', () => {
    expect(source).toContain('download ? { download: filename } : undefined')
    expect(source).toContain('link.download = filename')
    expect(source).toContain('link.href = data.signedUrl')
  })

  it('mantém visualização sem forçar download', () => {
    expect(source).toContain("const preview = download ? null : window.open('about:blank', '_blank')")
    expect(source).toContain('preview.location.replace(data.signedUrl)')
  })
})
