import { useEffect, useState } from 'react'
import { SadMondayAgendaPicker } from './SadMondayAgendaPicker'
import './sad-public.css'

type Absence = {
  appointment_id: string
  patient_name: string
  start: string
  kind: 'primeira_consulta' | 'retorno'
  status: 'pendente' | 'contato_registrado' | 'reagendado'
}
type Slot = { start: string; end: string; minutes: number }
const token = window.location.hash.replace(/^#/, '')
const endpoint = import.meta.env.VITE_SUPABASE_URL + '/functions/v1/sad-juliana-booking'

function brazilDay(days = 0) {
  const date = new Date(Date.now() + days * 86400000)
  const parts = new Intl.DateTimeFormat('en-US', {timeZone:'America/Sao_Paulo',
    year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date)
  const get = (field: string) => parts.find(p => p.type === field)?.value ?? ''
  return get('year') + '-' + get('month') + '-' + get('day')
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone:'America/Sao_Paulo',
    day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'
  }).format(new Date(value))
}
function formatTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {timeZone:'America/Sao_Paulo',
    hour:'2-digit',minute:'2-digit'}).format(new Date(value))
}
async function requestSad(action: string, input: Record<string, unknown> = {}) {
  const response = await fetch(endpoint, {method:'POST',
    headers:{'Content-Type':'application/json'},cache:'no-store',referrerPolicy:'no-referrer',
    body:JSON.stringify({token,action,...input})})
  const result = await response.json() as Record<string, unknown>
  if (!response.ok) throw Error(String(result.error || 'Operação Serviço de Estomaterapia indisponível.'))
  return result
}

export function SadAbsenceFollowups() {
  const [items,setItems] = useState<Absence[]>([])
  const [selected,setSelected] = useState<Absence | null>(null)
  const [date,setDate] = useState('')
  const [slots,setSlots] = useState<Slot[]>([])
  const [chosen,setChosen] = useState('')
  const [busy,setBusy] = useState(false)
  const [loading,setLoading] = useState(true)
  const [slotsLoading,setSlotsLoading] = useState(false)
  const [error,setError] = useState('')
  const [message,setMessage] = useState('')
  const [revision,setRevision] = useState(0)

  useEffect(() => {
    if (!/^[a-f0-9]{64}$/.test(token)) {
      setLoading(false)
      return
    }
    let active = true
    async function reload() {
      if (document.visibilityState === 'hidden') return
      try {
        const result = await requestSad('absences')
        if (!active) return
        const list = Array.isArray(result.absences) ? result.absences as Absence[] : []
        setItems(list)
        setSelected(current => current && list.some(i => i.appointment_id===current.appointment_id && i.status==='pendente') ? current : null)
        setError('')
      } catch (reason) {
        if (active) {
          setItems([])
          setSelected(null)
          setError(reason instanceof Error ? reason.message : 'Não foi possível consultar faltosos do Serviço de Estomaterapia.')
        }
      } finally { if (active) setLoading(false) }
    }
    void reload()
    const timer = window.setInterval(() => { void reload() }, 30000)
    window.addEventListener('focus', reload)
    return () => { active = false;window.clearInterval(timer);window.removeEventListener('focus', reload) }
  }, [revision])

  useEffect(() => {
    if (!selected || !date) {setSlots([]);setChosen('');return}
    let active = true
    setSlots([])
    setChosen('')
    setSlotsLoading(true)
    void requestSad('slots',{date}).then(result => {
      if (active) setSlots(Array.isArray(result.slots) ? result.slots as Slot[] : [])
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Falha ao consultar vagas.')
    }).finally(() => { if (active) setSlotsLoading(false) })
    return () => { active = false }
  }, [selected?.appointment_id,date])

  const eligible = slots.filter(slot => slot.minutes === 30)

  async function contact(item: Absence) {
    if (busy || !window.confirm('Confirmar que o contato administrativo do Serviço de Estomaterapia com ' +
      item.patient_name + ' já foi realizado?')) return
    setBusy(true);setError('');setMessage('')
    try {
      await requestSad('absence_contact',{appointmentId:item.appointment_id})
      setMessage('Contato Serviço de Estomaterapia registrado para ' + item.patient_name + '.')
      setSelected(null)
    } catch(reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível registrar contato.')
    } finally {setBusy(false);setRevision(n=>n+1)}
  }

  async function rebook() {
    if (!selected || !chosen || busy || !window.confirm(
      'Agendar novamente ' + selected.patient_name + ' em ' + formatDate(chosen) + '?')) return
    const name = selected.patient_name
    setBusy(true);setError('');setMessage('')
    try {
      await requestSad('absence_rebook',{appointmentId:selected.appointment_id,start:chosen})
      setMessage('Novo agendamento Serviço de Estomaterapia confirmado para ' + name +
        '. A falta original permanece no histórico.')
      setSelected(null);setDate('');setSlots([]);setChosen('')
    } catch(reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível reagendar.')
      setChosen('');setSlots([])
    } finally {setBusy(false);setRevision(n=>n+1)}
  }

  const pending = items.filter(item => item.status==='pendente')
  return <section className="sad-card sad-manage" aria-labelledby="sad-absence-title">
    <div className="sad-heading">
      <h2 id="sad-absence-title">Faltosos do Serviço de Estomaterapia — providências do Administrativo</h2>
      <p>Faltas registradas pela Juliana. O contato e a busca pelo paciente cabem ao Serviço de Estomaterapia, não à busca ativa do CAPO.</p>
    </div>
    <div className="sad-partner-period">
      <strong>{pending.length} pendência(s) para o Serviço de Estomaterapia</strong>
      <button type="button" disabled={busy || loading} onClick={()=>setRevision(n=>n+1)}>Atualizar faltosos</button>
    </div>
    {message && <p className="sad-success" role="status">{message}</p>}
    {error && <p className="sad-error" role="alert">{error}</p>}
    {loading ? <p>Consultando faltosos do Serviço de Estomaterapia…</p> : pending.length===0 ?
      <p>Nenhum faltoso Serviço de Estomaterapia aguardando providência.</p> :
      <div className="sad-partner-table-wrap">
        <table className="sad-partner-table">
          <thead><tr><th>Consulta não realizada</th><th>Paciente Serviço de Estomaterapia</th><th>Tipo</th><th>Ação Serviço de Estomaterapia</th></tr></thead>
          <tbody>{pending.map(item => <tr key={item.appointment_id}>
            <td>{formatDate(item.start)}</td>
            <td><strong>{item.patient_name}</strong></td>
            <td>{item.kind==='retorno' ? 'Retorno · 30 min' : 'Primeira consulta · 30 min'}</td>
            <td><div className="sad-partner-row-actions">
              <button type="button" className="sad-partner-remarcar" disabled={busy} onClick={()=>{
                setSelected(item);setDate('');setSlots([]);setChosen('');setError('');setMessage('')
              }}>↻ Agendar novamente</button>
              <button type="button" className="sad-partner-cancel" disabled={busy}
                onClick={()=>void contact(item)}>Registrar contato</button>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>}
    {selected && <div className="sad-partner-edit">
      <h3>Novo agendamento Serviço de Estomaterapia: {selected.patient_name}</h3>
      <p>A falta anterior permanece registrada. Escolha uma nova segunda-feira.</p>
      <div className="sad-form">
        <SadMondayAgendaPicker label="Data para novo agendamento Serviço de Estomaterapia"
          value={date} min={brazilDay()} max={brazilDay(120)}
          onChange={value=>{setDate(value);setSlots([]);setChosen('')}} />
        {date && <fieldset disabled={slotsLoading || busy}>
          <legend>Horários livres (30 minutos)</legend>
          <div className="sad-slots">
            {slotsLoading ? <p>Consultando…</p> : eligible.length ? eligible.map(slot =>
              <label key={slot.start} className={chosen===slot.start?'sad-slot is-active':'sad-slot'}>
                <input type="radio" name="sad-absence-slot" checked={chosen===slot.start}
                  onChange={()=>setChosen(slot.start)} />
                {formatTime(slot.start)}–{formatTime(new Date(Date.parse(slot.start)+
                  30*60000).toISOString())}
              </label>) : <p>Não há vagas disponíveis nesta data.</p>}
          </div>
        </fieldset>}
        <div className="sad-partner-actions">
          <button type="button" disabled={busy || !chosen} onClick={()=>void rebook()}>
            {busy?'Salvando…':'Confirmar novo agendamento Serviço de Estomaterapia'}
          </button>
          <button type="button" className="sad-partner-close" disabled={busy}
            onClick={()=>{setSelected(null);setDate('');setSlots([]);setChosen('')}}>Fechar</button>
        </div>
      </div>
    </div>}
    <p className="sad-privacy">A área registra providências administrativas do Serviço de Estomaterapia.
      Nenhum paciente Serviço de Estomaterapia é transferido para a busca ativa ou para o cadastro de pacientes CAPO.</p>
  </section>
}
