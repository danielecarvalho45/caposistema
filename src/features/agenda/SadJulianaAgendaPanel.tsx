import { useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase/client'
import { getRpcService, type AvailableAppointmentSlot } from '../../lib/supabase/rpc'

const JULIANA = 'a15e4860-82be-44cf-965c-2d76fb66c062'
type SadItem = {
  id: string
  patient_name: string
  cms: string
  start: string
  end: string
  kind: string
  status: string
}
type RpcResult = { data: unknown; error: { message: string } | null }
type SadRpc = (name: string, args?: Record<string, unknown>) => Promise<RpcResult>
function time(value: string) {
  const d = new Date(value)
  return new Intl.DateTimeFormat('pt-BR', { timeZone:'America/Sao_Paulo',
    dateStyle:'short', timeStyle:'short' }).format(d)
}
function monday(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    && new Date(value+'T12:00:00Z').getUTCDay()===1
}
export function SadJulianaAgendaPanel({ from, to }: Readonly<{from: string; to: string}>) {
  const [items,setItems] = useState<SadItem[]>([])
  const [source,setSource] = useState('')
  const [date,setDate] = useState('')
  const [slots,setSlots] = useState<readonly AvailableAppointmentSlot[]>([])
  const [chosen,setChosen] = useState('')
  const [error,setError] = useState('')
  const [success,setSuccess] = useState('')
  const [busy,setBusy] = useState(false)
  const rpc = getSupabaseClient().rpc.bind(getSupabaseClient()) as unknown as SadRpc

  async function reload() {
    const {data,error:fail} = await rpc('get_sad_juliana_appointments_for_interface',
      {p_start_date:from,p_end_date:to})
    if (fail) throw Error(fail.message)
    setItems(Array.isArray(data) ? data as SadItem[] : [])
  }
  useEffect(()=>{
    let active=true
    void rpc('get_sad_juliana_appointments_for_interface',
      {p_start_date:from,p_end_date:to}).then(({data,error:fail})=>{
      if(!active)return
      if(fail) setError('Não foi possível consultar atendimentos SAD.')
      else {setItems(Array.isArray(data)?data as SadItem[]:[]);setError('')}
    }).catch(()=>{if(active)setError('Não foi possível consultar a agenda SAD.')})
    return()=>{active=false}
  },[from,to])

  useEffect(()=>{
    if(!monday(date)) {setSlots([]);setChosen('');return}
    let active=true
    setSlots([]);setChosen('')
    void getRpcService().getAvailableAppointmentSlots(JULIANA,date).then(result=>{
      if(!active)return
      if(result.status==='success')setSlots(result.data)
      else setError(result.status==='error'?result.error.message:'Não há vagas nessa data.')
    })
    return()=>{active=false}
  },[date])

  async function bookReturn() {
    if(!source||!chosen||busy)return
    setBusy(true);setError('');setSuccess('')
    try {
      const {error:fail}=await rpc('create_sad_juliana_return_for_interface',{
        p_source_id:source,p_start:chosen,
      })
      if(fail)throw Error(fail.message)
      setSuccess('Retorno SAD registrado na agenda oficial de Juliana.')
      setSource('');setDate('');setSlots([]);setChosen('')
      await reload()
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Falha ao registrar retorno.')
    }finally{setBusy(false)}
  }

  return <section className="agenda-schedule-form" aria-labelledby="sad-juliana-title">
    <h3 id="sad-juliana-title">Atendimentos externos SAD — Juliana</h3>
    <p>Registros separados dos pacientes CAPO. Os horários estão bloqueados na grade
      oficial, sem criar cadastro de paciente CAPO.</p>
    {error&&<p role="alert">{error}</p>}
    {success&&<p role="status">{success}</p>}
    {items.length===0?<p>Nenhum atendimento SAD localizado no período.</p>:
    <div className="assistential-table-wrap">
      <table className="assistential-table">
        <thead><tr><th>Data e horário</th><th>Paciente externo SAD</th><th>Tipo</th>
          <th>Situação</th><th>Ação</th></tr></thead>
        <tbody>{items.map(item=><tr key={item.id}>
          <td>{time(item.start)}</td>
          <td><strong>{item.patient_name}</strong><small>CMS: {item.cms} · SAD</small></td>
          <td>{item.kind==='retorno'?'Retorno':'Primeira consulta'}</td>
          <td>{item.status}</td>
          <td><button type="button" disabled={busy} onClick={()=>{
            setSource(item.id);setDate('');setChosen('');setError('');setSuccess('')
          }}>Agendar retorno</button></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {source&&<div className="agenda-form-grid">
      <h4>Retorno do paciente SAD</h4>
      <label>Próxima segunda-feira
        <input type="date" value={date} onChange={e=>setDate(e.target.value)}/>
      </label>
      {date&&!monday(date)&&<p role="alert">Retornos SAD são agendados somente às segundas-feiras.</p>}
      <label>Horários disponíveis (30 minutos)
        <select value={chosen} onChange={e=>setChosen(e.target.value)}
          disabled={!monday(date)||busy}>
          <option value="">Selecione uma vaga livre</option>
          {slots.filter(s=>s.duration_minutes===30).map(s=>
            <option key={s.slot_start} value={s.slot_start}>
              {time(s.slot_start)}–{time(s.slot_end)}
            </option>)}
        </select>
      </label>
      <button type="button" disabled={!chosen||busy}
        onClick={()=>void bookReturn()}>{busy?'Salvando…':'Confirmar retorno SAD'}</button>
      <button type="button" onClick={()=>setSource('')}>Fechar</button>
    </div>}
  </section>
}
