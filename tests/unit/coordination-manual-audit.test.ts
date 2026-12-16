import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const dashboard = read('src/features/coordination/CoordinationDashboard.tsx')
const reports = read('src/features/reports/ReportsPage.tsx')
const shell = read('src/components/shell/AppShell.tsx')
const agenda = read('src/features/agenda/AgendaPage.tsx')
const access = read('src/app/route-access.ts')
const manual = read('CAPO_MATRIZ_FUNCIONAL_DE_PERFIS_E_AUTOMACOES_2026-09-12.md')

describe('CAPO — contrato funcional da Coordenação no Manual Base', () => {
  it('mantém papéis acumulados em conta única', () => {
    expect(manual).toContain('As demais funções acumuladas permanecem acessíveis')
    expect(shell).toContain('accumulatedCoordinationLinks')
    for (const route of ['/coordenacao', '/coordenacao/timeline', '/coordenacao/auditoria', '/coordenacao/busca-ativa']) {
      expect(access).toContain(`case '${route}':`)
    }
  })
  it('carrega equipe, agendas, capacidade, solicitações e decisões sem inventar dados', () => {
    for (const rpc of ['getCoordinatorTeamOverview', 'getAgendaScheduleGrid', 'getCoordinatorAgendaOverview', 'getAgendaChangeRequests', 'getCoordinationTeamDecisions']) {
      expect(dashboard).toContain(`rpc.${rpc}(`)
    }
    expect(dashboard).toContain('decideAgendaChangeRequest(requestId, action')
    expect(dashboard).toContain('configured_capacity')
    expect(dashboard).toContain('impact_count')
  })
  it('abre relatórios gerenciais da Coordenação sem remover relatórios profissionais', () => {
    expect(dashboard).toContain('coordination_management_reports')
    expect(reports).toContain("location.state?.origin !== 'coordination_management_reports'")
    expect(reports).toContain("setReportView('gerencial')")
    expect(reports).toContain("setReportView('especialidade')")
    expect(reports).toContain('setManagerSpecialty(event.target.value)')
  })
  it('diferencia Agenda Geral de Minha Agenda Médica', () => {
    expect(dashboard).toContain('coordination_general_agenda')
    expect(agenda).toContain('!coordinationGeneralAgenda')
  })
  it('restaura Contingência Operacional somente com rotinas autorizadas homologadas', () => {
    expect(dashboard).toContain('Contingência Operacional')
    expect(dashboard).toContain('canAccessAppRoute(accessContext, path)')
    expect(dashboard).toContain('href="#agenda-change-review-title"')
    expect(dashboard).toContain('coordination_general_agenda')
  })
  it('expõe todos os caminhos operacionais documentados existentes', () => {
    for (const route of ['/pacientes', '/agenda', '/fila', '/faltosos',
      '/coordenacao/busca-ativa', '/solicitacoes', '/encaminhamentos', '/relatorios',
      '/coordenacao/timeline', '/coordenacao/auditoria', '/notificacoes', '/suporte']) {
      expect(dashboard).toContain(`path: '${route}'`)
    }
  })
})
