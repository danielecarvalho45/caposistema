import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const code = readFileSync(resolve(process.cwd(), 'src/features/dentistry/DentistryPage.tsx'), 'utf8')

describe('Odontologia — ação do gestor titular e abertura do documento', () => {
  it('informa andamento e falhas da geração sem retorno silencioso', () => {
    expect(code).toContain('Verificando encaminhamento e autorização para geração do PDF')
    expect(code).toContain('Não foi possível gerar o PDF:')
    expect(code).toContain('finally {\n      setBusy(false)')
    expect(code).toContain('Gerar PDF no modelo aprovado')
  })
  it('permite atualizar documento antigo apenas ao titular, com confirmação e preservação', () => {
    expect(code).toContain('Atualizar PDF para o modelo aprovado')
    expect(code).toContain('window.confirm(')
    expect(code).toContain('O PDF anterior será preservado')
    expect(code).toContain('if (!canGenerateAsTitular)')
  })
  it('preabre visualização antes das operações assíncronas e preserva botão de download', () => {
    const start = code.indexOf('async function openPdf(')
    const end = code.indexOf('const visibleReferrals = useMemo', start)
    const open = code.slice(start,end)
    expect(open.indexOf("window.open('about:blank', '_blank')")).toBeGreaterThan(0)
    expect(open.indexOf("window.open('about:blank', '_blank')"))
      .toBeLessThan(open.indexOf('await rpcService.getDentistryReferralDocumentForInterface'))
    expect(open).toContain("link.download")
    expect(open).toContain('setFeedback')
    expect(open).toContain('preview.close()')
  })
})
