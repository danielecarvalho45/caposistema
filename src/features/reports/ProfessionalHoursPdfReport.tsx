import { useState } from 'react'
import { getRpcService } from '../../lib/supabase/rpc'
import type { AccessContext } from '../../types/access'
import {
  buildProfessionalHoursPdf,
  type WeeklyScheduleRow,
} from './professional-hours-pdf'

function currentMonth() {
  const now = new Date()
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit',
  }).formatToParts(now)
  const year = parts.find((item) => item.type === 'year')?.value ?? '2026'
  const month = parts.find((item) => item.type === 'month')?.value ?? '01'
  return `${year}-${month}`
}

export function ProfessionalHoursPdfReport({
  accessContext,
}: Readonly<{ accessContext: AccessContext }>) {
  const [referenceMonth, setReferenceMonth] = useState(currentMonth)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  async function generate() {
    if (busy || !/^\d{4}-\d{2}$/.test(referenceMonth)) return
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      const result = await getRpcService().getProfessionalWeeklyScheduleReport(referenceMonth + '-01')
      if (result.status !== 'success' || !result.data ||
          typeof result.data !== 'object' || Array.isArray(result.data)) {
        throw new Error(result.status === 'error'
          ? result.error.message : 'Não foi possível obter as configurações de agenda.')
      }
      const data = result.data as Record<string, unknown>
      if (!Array.isArray(data.schedules)) throw new Error('Resposta de agenda incompatível.')
      const schedules = data.schedules as WeeklyScheduleRow[]
      const author = accessContext.real_identity.full_name?.trim()
        || accessContext.full_name?.trim() || accessContext.username
      const role = accessContext.function_title?.trim()
        || accessContext.primary_context.name?.trim() || 'Gestão CAPO'
      const pdf = buildProfessionalHoursPdf(referenceMonth + '-01', schedules, author, role)
      const url = URL.createObjectURL(pdf)
      const link = document.createElement('a')
      link.href = url
      link.download = `CAPO-horarios-profissionais-${referenceMonth}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setFeedback(`PDF gerado com ${new Set(schedules.map((row) => row.professional_name)).size} profissionais e ${schedules.length} configurações vigentes.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível gerar o PDF.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="reports-card reports-professional-hours" aria-labelledby="professional-hours-title">
      <div>
        <p className="eyebrow">Agenda oficial — relatório administrativo</p>
        <h3 id="professional-hours-title">Dias e horários dos profissionais</h3>
        <p>Relação das agendas semanais vigentes, especialidades e intervalos de café/alimentação.
          Documento A4 com o timbre e o rodapé oficial do CAPO.</p>
      </div>
      <div className="reports-export-actions">
        <label>
          Mês de referência
          <input type="month" value={referenceMonth}
            onChange={(event) => setReferenceMonth(event.target.value)} />
        </label>
        <button type="button" onClick={() => void generate()}
          disabled={busy || !/^\d{4}-\d{2}$/.test(referenceMonth)}>
          {busy ? 'Gerando PDF…' : 'Gerar PDF'}
        </button>
      </div>
      {feedback && <p role="status">{feedback}</p>}
      {error && <p role="alert">{error}</p>}
      <small>Os horários representam a grade semanal cadastrada, não as vagas livres.
        Consultas e bloqueios pontuais não são modificados.</small>
    </section>
  )
}
