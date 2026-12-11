import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
const agenda = readFileSync(resolve(process.cwd(), 'src/features/agenda/AgendaPage.tsx'),'utf8')

describe('CAPO — diálogo de continuidade Psicologia após iniciar atendimento', () => {
  it('oferece fechamento mesmo se não existir retorno futuro para remarcar', () => {
    expect(agenda).toContain('OK — Fechar janela')
    expect(agenda).toContain('onClick={closeContinuity}')
    expect(agenda).toContain("setReturnPeriodDialog(false)")
    expect(agenda).toContain("setPendingIndividualReturn(null)")
  })
  it('não confunde pedido de remarcação sem retorno futuro com atendimento não confirmado', () => {
    expect(agenda).toContain('Não existe retorno futuro para remarcar.')
    expect(agenda).toContain('a presença já registrada permanece preservada')
  })
  it('preserva encaminhamento administrativo para remarcação já solicitada', () => {
    expect(agenda).toContain("if (result.status === 'requested')")
    expect(agenda).toContain("setReturnPeriodDialog(false)")
    expect(agenda).toContain('Solicitação de remarcação enviada ao Administrativo.')
  })
})
