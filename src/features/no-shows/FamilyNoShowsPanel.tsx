import { useCallback, useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase/client'
import { getRpcService, type AvailableAppointmentSlot } from '../../lib/supabase/rpc'
import { CapoDateInput } from '../../components/inputs/CapoDateInput'

type Item = {
 appointment_id: string
 family_name: string
 professional_name: string
 professional_id: string
 appointment_date: string
 followup_status: 'pendente'|'contatado'
 contact_notes?: string|null
}
type RpcResponse = { data: unknown;error: {message:string}|null }
const rpc = getSupabaseClient().rpc.bind(getSupabaseClient()) as unknown as
  (name:string,args?:Record<string,unknown>)=>Promise<RpcResponse>
function dateTime(value: string) {
 return new Intl.DateTimeFormat('pt-BR',{
  timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',
  hour:'2-digit',minute:'2-digit',hour12:false,
 }).format(new Date(value))
}

/** Faltas familiares: painel administrativo próprio, sem misturar com a fila de pacientes CAPO. */
export function FamilyNoShowsPanel() {
 const [items,setItems]=useState<Item[]>([])
 const [selected,setSelected]=useState<Item|null>(null)
 const [date,setDate]=useState('')
 const [slots,setSlots]=useState<readonly AvailableAppointmentSlot[]>([])
 const [slot,setSlot]=useState('')
 const [notes,setNotes]=useState('')
 const [busy,setBusy]=useState(false)
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [feedback,setFeedback]=useState('')
 const load=useCallback(async()=>{
  const {data,error:failure}=await rpc('get_family_no_shows_for_interface')
  if(failure)throw Error(failure.message)
  setItems(Array.isArray(data)?data as Item[]:[])
 },[])
 useEffect(()=>{
  let active=true
  setLoading(true)
  void load().catch(reason=>{if(active)setError(reason instanceof Error?reason.message:'Falha ao consultar faltosos familiares.')})
   .finally(()=>{if(active)setLoading(false)})
  return()=>{active=false}
 },[load])
 async function refresh(){
  try{await load()}catch(reason){setError(reason instanceof Error?reason.message:'Falha ao atualizar.')}
 }
 async function contact(item:Item){
  if(busy||notes.trim().length<3)return
  setBusy(true);setError('');setFeedback('')
  try{
   const {data,error:failure}=await rpc('contact_family_no_show_for_interface',{
    p_appointment_id:item.appointment_id,p_notes:notes.trim(),
   })
   if(failure || (data as {success?:boolean}|null)?.success!==true)
    throw Error(failure?.message||'Contato não confirmado.')
   setFeedback('Contato administrativo registrado. A falta permanece no histórico.')
   setNotes('')
   await refresh()
  }catch(reason){setError(reason instanceof Error?reason.message:'Falha ao registrar contato.')}
  finally{setBusy(false)}
 }
 async function search(){
  if(!selected||!date||busy)return
  setBusy(true);setError('');setSlots([]);setSlot('')
  try{
   const result=await getRpcService().getAvailableAppointmentSlots(selected.professional_id,date)
   if(result.status==='error')throw result.error
   setSlots(result.status==='success'?result.data:[])
  }catch(reason){setError(reason instanceof Error?reason.message:'Falha ao consultar vagas.')}
  finally{setBusy(false)}
 }
 async function book(){
  if(!selected||!slot||busy)return
  if(!window.confirm('Remarcar '+selected.family_name+' com '+selected.professional_name+
     ' em '+dateTime(slot)+' e preservar a falta anterior?'))return
  setBusy(true);setError('');setFeedback('')
  try{
   const {data,error:failure}=await rpc('rebook_family_no_show_for_interface',{
    p_appointment_id:selected.appointment_id,p_new_slot_start:slot,
   })
   if(failure || (data as {success?:boolean}|null)?.success!==true)
    throw Error(failure?.message||'O banco não confirmou o agendamento.')
   setFeedback('Consulta familiar remarcada. Falta preservada; profissional e fila mantidos.')
   setSelected(null);setDate('');setSlots([]);setSlot('')
   await refresh()
  }catch(reason){setError(reason instanceof Error?reason.message:'Falha na remarcação.')}
  finally{setBusy(false)}
 }
 return <section className="no-show-reschedule" aria-labelledby="family-no-show-title">
  <h3 id="family-no-show-title">Faltosos — Familiar/Cuidador (Psicologia)</h3>
  <p>Remarcação exclusiva do Administrativo após falta; o profissional agenda o retorno quando há comparecimento. Atendimentos anteriores permanecem no histórico.</p>
  <button type="button" disabled={busy||loading} onClick={()=>void refresh()}>Atualizar faltas familiares</button>
  {error&&<p role="alert">{error}</p>}
  {feedback&&<p role="status">{feedback}</p>}
  {loading?<p>Consultando ocorrências familiares…</p>:items.length===0?
   <p>Nenhuma falta familiar pendente no contexto autorizado.</p>:
   <div className="no-shows-list">{items.map(item=><article key={item.appointment_id}>
    <strong>{item.family_name}</strong>
    <p>{item.professional_name} · {dateTime(item.appointment_date)} · {item.followup_status==='contatado'?'Contatado':'Pendente'}</p>
    {item.contact_notes&&<small>Providência: {item.contact_notes}</small>}
    <div className="no-show-reschedule">
     <button type="button" disabled={busy} onClick={()=>{
      setSelected(item);setNotes('');setDate('');setSlots([]);setSlot('');setError('')
     }}>Registrar contato / Remarcar</button>
    </div>
   </article>)}</div>}
  {selected&&<section className="no-show-reschedule" aria-label="Atendimento do faltoso familiar">
   <h4>{selected.family_name} — {selected.professional_name}</h4>
   <label>Resultado do contato administrativo
    <textarea value={notes} maxLength={500} rows={2} onChange={event=>setNotes(event.target.value)} />
   </label>
   <button type="button" disabled={busy||notes.trim().length<3}
    onClick={()=>void contact(selected)}>Registrar contato</button>
   <p>Remarcação com o mesmo psicólogo da falta, em vaga oficial disponível.</p>
   <label>Nova data <CapoDateInput value={date} onChange={event=>{
    setDate(event.target.value);setSlots([]);setSlot('')
   }}/></label>
   <button type="button" disabled={!date||busy} onClick={()=>void search()}>Consultar horários</button>
   {slots.length>0&&<label>Horário oficial
    <select value={slot} onChange={event=>setSlot(event.target.value)}>
     <option value="">Selecione</option>
     {slots.map(s=><option key={s.slot_start} value={s.slot_start}>{s.slot_time}</option>)}
    </select>
   </label>}
   <button type="button" disabled={!slot||busy} onClick={()=>void book()}>
    Confirmar remarcação após falta
   </button>
   <button type="button" disabled={busy} onClick={()=>{
    setSelected(null);setDate('');setSlots([]);setSlot('')
   }}>Fechar</button>
  </section>}
 </section>
}
