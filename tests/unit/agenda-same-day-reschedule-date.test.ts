import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/features/agenda/AgendaPage.tsx'), 'utf8')

describe('Remarcação no mesmo dia — preserva data original da consulta', () => {
  it('abre remarcação por agenda e pré-consulta no dia original', () => {
    const start = source.indexOf('function preparePrevisitReschedule(')
    const end = source.indexOf('function prepareAdministrativeReturn(', start)
    const section = source.slice(start, end)
    expect(section).toContain("new Date(appointment.appointment_date).toLocaleDateString('en-CA'")
    expect(section).toContain("timeZone: 'America/Sao_Paulo'")
    expect(section).not.toContain('setRescheduleTargetDate(capoTodayIso())')
  })
  it('usa a data solicitada na navegação de remarcação e remanejamento', () => {
    expect(source).toContain('setRescheduleTargetDate(requestedSlotDate || capoTodayIso())')
    expect(source).toContain('setMovementKind(\'remanejamento\')')
    expect(source).toContain('setMovementKind(\'remarcacao\')')
  })
  it('continua consultando somente horários livres e exigindo seleção válida', () => {
    expect(source).toContain('.getAvailableAppointmentSlots(')
    expect(source).toContain('rescheduleSlots.some(')
    expect(source).toContain('validRescheduleSlotStart')
  })
})
