import { useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase/client'
import type { AvailableAppointmentSlot } from '../../lib/supabase/rpc'
import { EstomaterapiaNutritionPlan } from './EstomaterapiaNutritionPlan'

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
  const [mode,setMode] = useState<'return'|'reschedule'>('return')
  const [reason,setReason] = useState('')
  const [date,setDate] = useState('')
  const [slots,setSlots] = useState<readonly AvailableAppointmentSlot[]>([])
  const [chosen,setChosen] = useState('')
  const [error,setError] = useState('')
  const [success,setSuccess] = useState('')
  const [busy,setBusy] = useState(false)
  const [pdfAppointment,setPdfAppointment] = useState('')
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
      if(fail) setError('Não foi possível consultar atendimentos Estomaterapia.')
      else {setItems(Array.isArray(data)?data as SadItem[]:[]);setError('')}
    }).catch(()=>{if(active)setError('Não foi possível consultar a agenda Estomaterapia.')})
    return()=>{active=false}
  },[from,to])

  useEffect(()=>{
    if(!monday(date)) {setSlots([]);setChosen('');return}
    let active=true
    setSlots([]);setChosen('')
    void rpc('get_sad_juliana_available_slots_for_interface',{p_date:date})
      .then(({data,error:fail})=>{
        if(!active)return
        if(fail)setError(fail.message)
        else setSlots(Array.isArray(data)?data as AvailableAppointmentSlot[]:[])
      }).catch(()=>{if(active)setError('Falha ao consultar vagas Estomaterapia.')})
    return()=>{active=false}
  },[date])

  async function changeStatus(id: string, status: 'confirmado'|'faltou'|'cancelado') {
    if(busy)return
    if(status==='cancelado' && !window.confirm('Cancelar este agendamento Estomaterapia e liberar o horário?'))return
    setBusy(true);setError('');setSuccess('')
    try {
      const {error:fail}=await rpc('update_sad_juliana_status_for_interface',
        {p_id:id,p_status:status})
      if(fail)throw Error(fail.message)
      setSuccess(status==='faltou'
        ? 'Falta Estomaterapia registrada e encaminhada às pendências do Administrativo do Estomaterapia, sem busca ativa CAPO.'
        : 'Situação Estomaterapia atualizada: '+status+'.')
      await reload()
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Falha ao alterar situação Estomaterapia.')
    }finally{setBusy(false)}
  }

  const selectedItem=items.find(item=>item.id===source)
  const selectableSlots=slots.filter(slot=>slot.duration_minutes===30)

  async function bookReturn() {
    if(!source||!chosen||busy||(mode==='reschedule'&&reason.trim().length<3))return
    setBusy(true);setError('');setSuccess('')
    try {
      const action=mode==='return'?'create_sad_juliana_return_for_interface':'reschedule_sad_juliana_for_interface'
      const args=mode==='return'
        ? {p_source_id:source,p_start:chosen}
        : {p_id:source,p_start:chosen,p_reason:reason.trim()}
      const {error:fail}=await rpc(action,args)
      if(fail)throw Error(fail.message)
      setSuccess(mode==='return'?'Retorno Estomaterapia registrado na agenda oficial de Juliana.':'Agendamento Estomaterapia remarcado; histórico preservado.')
      setSource('');setDate('');setSlots([]);setChosen('');setReason('')
      await reload()
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Falha ao registrar atendimento Estomaterapia.')
    }finally{setBusy(false)}
  }

  return <section className="agenda-schedule-form" aria-labelledby="sad-juliana-title">
    <h3 id="sad-juliana-title">Atendimentos externos Estomaterapia — Juliana</h3>
    <p>Registros separados dos pacientes CAPO. Os horários estão bloqueados na grade
      oficial, sem criar cadastro de paciente CAPO.</p>
    {error&&<p role="alert">{error}</p>}
    {success&&<p role="status">{success}</p>}
    {items.length===0?<p>Nenhum atendimento Estomaterapia localizado no período.</p>:
    <div className="assistential-table-wrap">
      <table className="assistential-table">
        <thead><tr><th>Data e horário</th><th>Paciente — Estomaterapia</th><th>Tipo</th>
          <th>Situação</th><th>Ação</th></tr></thead>
        <tbody>{items.map(item=><tr key={item.id}>
          <td>{time(item.start)}</td>
          <td><strong>{item.patient_name}</strong><small>CMS: {item.cms} · Estomaterapia</small></td>
          <td>{item.kind==='retorno'?'Retorno':'Primeira consulta'}</td>
          <td>{item.status}</td>
          <td>
            {item.status==='agendado'&&<>
              <button type="button" disabled={busy}
                onClick={()=>void changeStatus(item.id,'confirmado')}>Confirmar atendimento</button>
              <button type="button" disabled={busy}
                onClick={()=>void changeStatus(item.id,'faltou')}>Registrar falta</button>
              <button type="button" disabled={busy}
                onClick={()=>void changeStatus(item.id,'cancelado')}>Cancelar</button>
            </>}
            {item.status==='confirmado'&&<button type="button" disabled={busy} onClick={()=>{
              setMode('return');setSource(item.id);setDate('');setChosen('');setError('');setSuccess('')
            }}>Agendar retorno</button>}
            {['agendado','confirmado'].includes(item.status)&&
              <button type="button" disabled={busy} onClick={()=>{
                setMode('reschedule');setSource(item.id);setDate('');setChosen('');setReason('');setError('');setSuccess('')
              }}>Remarcar</button>}
            <button type="button" disabled={busy}
              onClick={()=>setPdfAppointment(item.id)}>Plano alimentar / PDF</button>
          </td>
        </tr>)}</tbody>
      </table>
    </div>}
    {pdfAppointment && <EstomaterapiaNutritionPlan
      appointmentId={pdfAppointment} onClose={()=>setPdfAppointment('')} />}
    {source&&<div className="agenda-form-grid">
      <h4>{mode==='return'?'Retorno do paciente Estomaterapia':'Remarcação de consulta Estomaterapia'}</h4>
      <label>Próxima segunda-feira
        <input type="date" value={date} onChange={e=>setDate(e.target.value)}/>
      </label>
      {date&&!monday(date)&&<p role="alert">Atendimentos Estomaterapia são agendados somente às segundas-feiras.</p>}
      <label>Horários disponíveis (30 minutos)
        <select value={chosen} onChange={e=>setChosen(e.target.value)}
          disabled={!monday(date)||busy}>
          <option value="">Selecione uma vaga livre</option>
          {selectableSlots.map(s=>
            <option key={s.slot_start} value={s.slot_start}>
              {time(s.slot_start)}–{time(s.slot_end)}
            </option>)}
        </select>
      </label>
      {mode==='reschedule'&&<label>Motivo da remarcação
        <input type="text" value={reason} maxLength={500}
          onChange={e=>setReason(e.target.value)}/>
      </label>}
      <button type="button" disabled={!chosen||busy||(mode==='reschedule'&&reason.trim().length<3)}
        onClick={()=>void bookReturn()}>{busy?'Salvando…':mode==='return'?'Confirmar retorno Estomaterapia':'Confirmar remarcação Estomaterapia'}</button>
      <button type="button" onClick={()=>setSource('')}>Fechar</button>
    </div>}
  </section>
}
