import { buildCapoDocumentPdf } from '../../lib/pdf/capo-document-pdf'

export type WeeklyScheduleInterval = Readonly<{
  weekday: number
  start_time: string
  end_time: string
  type: string
}>

export type WeeklyScheduleRow = Readonly<{
  professional_name: string
  specialty_names: readonly string[]
  start_date: string
  end_date: string | null
  start_time: string
  end_time: string
  duration_minutes: number
  weekdays: readonly number[]
  intervals: readonly WeeklyScheduleInterval[]
}>

const dayLabels = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']

export function shortTime(value: string): string {
  return value.slice(0, 5)
}

export function dayNames(days: readonly number[]): string {
  return days.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
    .map((day) => dayLabels[day]).join(', ')
}

function displayDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : value
}

function wrap(text: string, width = 74): string[] {
  const lines: string[] = []
  let current = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (current && (current + ' ' + word).length > width) {
      lines.push(current)
      current = word
    } else current = current ? current + ' ' + word : word
  }
  if (current) lines.push(current)
  return lines
}

export function professionalHoursReportLines(referenceDate: string, schedules: readonly WeeklyScheduleRow[]): string[] {
  const sorted = [...schedules].sort((a, b) =>
    a.professional_name.localeCompare(b.professional_name, 'pt-BR') ||
    a.start_time.localeCompare(b.start_time))
  const names = new Set(sorted.map((row) => row.professional_name))
  const lines = [
    'Relação de Dias e Horários de Atendimento',
    `Referência: ${referenceDate.slice(5, 7)}/${referenceDate.slice(0, 4)}`,
    'Fonte: configuração semanal oficial das agendas do CAPO.',
    `Profissionais: ${names.size} | Configurações vigentes: ${sorted.length}`,
    '',
  ]
  if (sorted.length === 0) return [...lines, 'Nenhuma agenda semanal vigente para o mês de referência.']
  let previousName = ''
  for (const row of sorted) {
    if (row.professional_name !== previousName) {
      if (previousName) lines.push('')
      lines.push(...wrap(row.professional_name, 68))
      lines.push(...wrap(`Especialidade: ${row.specialty_names.join(', ') || 'Não informada'}`))
      previousName = row.professional_name
    }
    lines.push(...wrap(`Dias: ${dayNames(row.weekdays)}`))
    lines.push(`Atendimento: ${shortTime(row.start_time)} às ${shortTime(row.end_time)} | Consulta: ${row.duration_minutes} min`)
    const byDay = [...row.intervals].sort((a, b) =>
      a.weekday - b.weekday || a.start_time.localeCompare(b.start_time))
    if (byDay.length) {
      lines.push('Intervalos recorrentes:')
      for (const interval of byDay) {
        const label = interval.type === 'alimentacao' ? 'Alimentação' : 'Café/intervalo'
        lines.push(...wrap(`  ${dayLabels[interval.weekday] ?? 'Dia não informado'}: ${shortTime(interval.start_time)}–${shortTime(interval.end_time)} (${label})`))
      }
    } else lines.push('Intervalos: nenhum cadastrado nessa configuração.')
    lines.push(...wrap(`Vigência: ${displayDate(row.start_date)} até ${row.end_date ? displayDate(row.end_date) : 'sem data final'}.`))
  }
  lines.push('', 'Observação: períodos registrados não representam vagas livres.',
    'Bloqueios pontuais e consultas existentes continuam respeitados.')
  return lines
}

export function buildProfessionalHoursPdf(
  referenceDate: string,
  schedules: readonly WeeklyScheduleRow[],
  generatedBy: string,
  generatedByRole: string,
  generatedAt = new Date(),
): Blob {
  return buildCapoDocumentPdf(professionalHoursReportLines(referenceDate, schedules), {
    fontSize: 10,
    lineHeight: 16,
    linesPerPage: 36,
    reportLayout: true,
    generatedBy,
    generatedByRole,
    generatedAt,
  })
}
