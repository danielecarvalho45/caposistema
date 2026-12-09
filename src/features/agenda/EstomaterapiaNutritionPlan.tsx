import { useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase/client'
import { buildEstomaterapiaNutritionPdf } from '../../lib/pdf/estomaterapia-nutrition-pdf'

const fields = [
  ['document_title', 'Título do plano'],
  ['breakfast', 'Café da manhã'],
  ['lunch', 'Almoço'],
  ['dessert_lunch', 'Sobremesa do almoço'],
  ['snack', 'Lanche da tarde'],
  ['dinner', 'Jantar'],
  ['dessert_dinner', 'Sobremesa do jantar'],
  ['hydration', 'Hidratação'],
  ['nutritional_supplement', 'Suplementação nutricional'],
  ['other_guidance', 'Outras orientações'],
  ['oncology_guidance', 'Orientações nutricionais específicas'],
  ['additional_notes', 'Observações complementares'],
] as const

type RecordData = Record<string, unknown>
type Plan = Record<string, string>
type Api = { data: unknown; error: { message: string } | null }
type Rpc = (name: string, args?: Record<string, unknown>) => Promise<Api>

function onlyPlan(input: unknown): Plan {
  const source = input && typeof input === 'object' && !Array.isArray(input)
    ? input as RecordData : {}
  return Object.fromEntries(fields.map(([key]) => [key,
    typeof source[key] === 'string' ? source[key] : ''])) as Plan
}

function filename(name: unknown): string {
  const clean = String(name || 'PACIENTE').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9 -]/g, '').trim().slice(0, 75) || 'PACIENTE'
  return 'PLANO ALIMENTAR - ' + clean + ' - ESTOMATERAPIA.pdf'
}

export function EstomaterapiaNutritionPlan({
  appointmentId, onClose,
}: Readonly<{appointmentId: string;onClose: () => void}>) {
  const [data, setData] = useState<RecordData | null>(null)
  const [plan, setPlan] = useState<Plan>({})
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const rpc = getSupabaseClient().rpc.bind(getSupabaseClient()) as unknown as Rpc

  useEffect(() => {
    let active = true
    setData(null)
    setSaved(false)
    setDirty(false)
    setError('')
    void rpc('get_estomaterapia_nutrition_for_interface', {
      p_appointment_id: appointmentId,
    }).then(({data: result, error: failure}) => {
      if (!active) return
      if (failure || !result || typeof result !== 'object') {
        setError(failure?.message || 'Plano não encontrado ou acesso não autorizado.')
        return
      }
      const record = result as RecordData
      setData(record)
      setPlan(onlyPlan(record.plan_snapshot))
      setSaved(Boolean(record.plan_updated_at))
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Falha ao carregar o plano.')
    })
    return () => {active = false}
  }, [appointmentId])

  async function save() {
    if (!data || busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      const result = await rpc('save_estomaterapia_nutrition_for_interface', {
        p_appointment_id: appointmentId,
        p_plan: plan,
      })
      if (result.error || !result.data || typeof result.data !== 'object') {
        throw Error(result.error?.message || 'O banco não confirmou o salvamento.')
      }
      const fresh = result.data as RecordData
      setData(fresh)
      setPlan(onlyPlan(fresh.plan_snapshot))
      setDirty(false)
      setSaved(true)
      setMessage('Plano alimentar Estomaterapia salvo no banco.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível salvar o plano.')
    } finally {
      setBusy(false)
    }
  }

  async function generate() {
    if (!data || !saved || dirty || busy) return
    setBusy(true); setError(''); setMessage('')
    try {
      // Revalidar a autorização e a última versão do plano antes de emitir.
      const response = await rpc('get_estomaterapia_nutrition_for_interface', {
        p_appointment_id: appointmentId,
      })
      if (response.error || !response.data || typeof response.data !== 'object') {
        throw Error(response.error?.message || 'Plano não localizado.')
      }
      const current = response.data as RecordData
      if (!current.plan_updated_at) throw Error('Salve o plano antes de gerar o PDF.')
      const blob = await buildEstomaterapiaNutritionPdf(current)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename(current.patient_name)
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      // Revogação após envio ao mecanismo de download do navegador.
      window.setTimeout(() => URL.revokeObjectURL(url), 2000)
      setMessage('PDF Estomaterapia gerado com a logo da Prefeitura. Guarde o arquivo em local autorizado.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao gerar o PDF.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="agenda-schedule-form" aria-labelledby="estoma-nutrition-title">
    <h4 id="estoma-nutrition-title">Plano Alimentar — Estomaterapia</h4>
    <p>Documento separado dos pacientes CAPO. PDF com somente a logo da Prefeitura de Pouso Alegre.</p>
    {error && <p role="alert">{error}</p>}
    {data && <>
      <p><strong>Paciente:</strong> {String(data.patient_name || '')}
        {' · '}<strong>CMS:</strong> {String(data.cms || '')}</p>
      <p><strong>Nutricionista:</strong> {String(data.author_name || '')}</p>
      <div className="agenda-form-grid">
        {fields.map(([key, label]) => <label key={key}>{label}
          <textarea rows={key === 'document_title' ? 2 : 3}
            value={plan[key] || ''} maxLength={12000} disabled={busy}
            onChange={event => {
              setPlan(previous => ({...previous, [key]: event.target.value}))
              setDirty(true)
              setMessage('')
            }} />
        </label>)}
      </div>
      <button type="button" disabled={busy || !dirty} onClick={() => void save()}>
        {busy ? 'Salvando…' : 'Salvar plano alimentar'}
      </button>
      <button type="button" disabled={busy || dirty || !saved} onClick={() => void generate()}>
        Gerar PDF Estomaterapia
      </button>
      {dirty && <p role="status">Alterações não salvas. Salve antes de gerar o PDF.</p>}
    </>}
    {message && <p role="status">{message}</p>}
    <button type="button" disabled={busy} onClick={onClose}>Fechar plano</button>
  </section>
}
