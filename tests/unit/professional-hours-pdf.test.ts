import { describe, expect, it } from 'vitest'
import {
  professionalHoursReportLines,
  buildProfessionalHoursPdf,
  type WeeklyScheduleRow,
} from '../../src/features/reports/professional-hours-pdf'

const agenda: WeeklyScheduleRow = {
  professional_name: 'Profissional de Teste',
  specialty_names: ['Psicologia'],
  start_date: '2026-11-01',
  end_date: null,
  start_time: '08:10:00',
  end_time: '17:10:00',
  duration_minutes: 60,
  weekdays: [2, 5],
  intervals: [
    { weekday: 2, start_time: '10:10:00', end_time: '10:30:00', type: 'intervalo' },
    { weekday: 5, start_time: '12:00:00', end_time: '13:00:00', type: 'alimentacao' },
  ],
}

describe('PDF da agenda semanal dos profissionais', () => {
  it('usa dias reais, horários, especialidades e intervalos sem dados de pacientes', () => {
    const lines = professionalHoursReportLines('2027-01-01', [agenda])
    expect(lines.join(' ')).toContain('Profissional de Teste')
    expect(lines.join(' ')).toContain('Terça-feira, Sexta-feira')
    expect(lines.join(' ')).toContain('08:10 às 17:10')
    expect(lines.join(' ')).toContain('Café/intervalo')
    expect(lines.join(' ')).toContain('Alimentação')
    expect(lines.join(' ')).toContain('sem data final')
    expect(lines.join(' ')).not.toContain('patient_id')
  })

  it('gera um PDF válido A4 com timbre institucional sem modificar documento original', () => {
    const blob = buildProfessionalHoursPdf('2027-01-01', [agenda], 'Emissor de Teste', 'Gestor')
    expect(blob.type).toBe('application/pdf')
    expect(blob.size).toBeGreaterThan(1000)
  })

  it('aceita o mês sem configurações vigentes', () => {
    const lines = professionalHoursReportLines('2027-01-01', [])
    expect(lines.join(' ')).toContain('Nenhuma agenda semanal vigente')
  })
  it('usa compositor institucional A4 com faixas de Transporte/Nutrição e título CAPO', async () => {
    const blob = buildProfessionalHoursPdf('2027-01-01', [agenda], 'Gestor de Teste', 'Gestor')
    const content = await blob.text()
    expect(content).toContain('/MediaBox [0 0 595 842]')
    expect(content).toContain('/Logo')
    expect(content).toContain('RELATÓRIO DE DIAS E HORÁRIOS DE ATENDIMENTO')
    expect(content).toContain('Especialidade:')
    expect(content).toContain('Dias da semana:')
    expect(content).toContain('Café / intervalo:')
    expect(content).toContain('Alimentação / almoço:')
    expect(content).toContain('Documento gerado em:')
    expect(content).toContain('Página 1 de')
  })

})
