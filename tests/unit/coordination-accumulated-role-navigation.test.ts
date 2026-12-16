import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const shell = read('src/components/shell/AppShell.tsx')
const coordination = read('src/features/coordination/CoordinationDashboard.tsx')
const agenda = read('src/features/agenda/AgendaPage.tsx')

describe('CAPO — papéis acumulados de médico e coordenador', () => {
  it('preserva os quatro caminhos gerenciais no menu acumulado sem trocar o login', () => {
    expect(shell).toContain("hasRole('coordenador') ? [")
    expect(shell).toContain("path: '/coordenacao/busca-ativa'")
    expect(shell).toContain("path: '/coordenacao/timeline'")
    expect(shell).toContain("path: '/coordenacao/auditoria'")
    expect(shell).toContain('...accumulatedCoordinationLinks')
  })
  it('abre Agenda Geral pela Coordenação sem perder a agenda médica no acesso normal', () => {
    expect(coordination).toContain("state={path === '/agenda' ? { origin: 'coordination_general_agenda' } : undefined}")
    expect(agenda).toContain("location.state?.origin === 'coordination_general_agenda'")
    expect(agenda).toContain("roleCodes.includes('coordenador')")
    expect(agenda).toContain('!coordinationGeneralAgenda')
  })
})
