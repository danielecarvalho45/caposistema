import { useEffect, useState } from 'react'
import './sad-public.css'
import { SadMondayAgendaPicker } from './SadMondayAgendaPicker'

// O comprovante, CMS e token do estabelecimento são exigidos para toda operação.
const partnerToken = window.location.hash.replace(/^#/, '')
const endpoint = import.meta.env.VITE_SUPABASE_URL + '/functions/v1/sad-juliana-booking'
type Slot = { start: string; end: string; minutes: number }
type Booking = { appointment_id: string; patient_name: string; start: string; end: string;
  kind: string; status: string; can_manage: boolean }
export type NewSadReceipt = { code: string; cms: string }

function day(value: string) {
  const parts = new Intl.DateTimeFormat('en-US', {timeZone:'America/Sao_Paulo',
    year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value))
  const get=(field:string)=>parts.find(p=>p.type===field)?.value??''
  return get('year')+'-'+get('month')+'-'+get('day')
}
function today(offset=0){return day(new Date(Date.now()+offset*86400000).toISOString())}
function monday(value:string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(value+'T12:00:00Z').getUTCDay()===1
}
function dateTime(value:string) {
  return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',
    dateStyle:'short',timeStyle:'short'}).format(new Date(value))
}
function time(value:string) {
  return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',
    hour:'2-digit',minute:'2-digit'}).format(new Date(value))
}
async function request(action:string, args:Record<string,unknown>) {
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({token:partnerToken,action,...args}),cache:'no-store',
    referrerPolicy:'no-referrer'})
  const data=await response.json() as Record<string,unknown>
  if(!response.ok)throw Error(String(data.error??'Serviço indisponível.'))
  return data
}
export function SadAppointmentManage({latest}:{latest:NewSadReceipt|null}) {
  const [receipt,setReceipt]=useState('')
  const [cms,setCms]=useState('')
  const [details,setDetails]=useState<Booking|null>(null)
  const [newDay,setNewDay]=useState('')
  const [slots,setSlots]=useState<Slot[]>([])
  const [chosen,setChosen]=useState('')
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')

  useEffect(()=>{
    if(!latest)return
    setReceipt(latest.code);setCms(latest.cms);setDetails(null)
    setMessage('Guarde o código do comprovante; ele é necessário para consultar e alterar a reserva.')
    let active=true
    void request('status',{receipt:latest.code,cms:latest.cms})
      .then(data=>{if(active)setDetails(data as Booking)})
      .catch(()=>{if(active)setError('Reserva registrada. Use Consultar para atualizar a situação.')})
    return()=>{active=false}
  },[latest])

  useEffect(()=>{
    if(!details?.can_manage||!monday(newDay)||day(details.start)===newDay) {
      setSlots([]);setChosen('');return
    }
    let active=true
    setLoading(true);setSlots([]);setChosen('')
    void request('slots',{date:newDay}).then(data=>{
      if(active)setSlots(Array.isArray(data.slots)?data.slots as Slot[]:[])
    }).catch(reason=>{
      if(active)setError(reason instanceof Error?reason.message:'Erro ao consultar vagas.')
    }).finally(()=>{if(active)setLoading(false)})
    return()=>{active=false}
  },[newDay,details?.appointment_id,details?.can_manage])

  async function consult(){
    if(busy)return
    setBusy(true);setError('');setMessage('')
    try{
      const data=await request('status',{receipt,cms})
      setDetails(data as Booking);setNewDay('');setChosen('')
    }catch(reason){
      setDetails(null);setError(reason instanceof Error?reason.message:'Agendamento não localizado.')
    }finally{setBusy(false)}
  }
  async function cancel(){
    if(busy||!details?.can_manage||
      !window.confirm('Cancelar a consulta SAD e liberar o horário?'))return
    setBusy(true);setError('');setMessage('')
    try{
      await request('cancel',{receipt,cms})
      const data=await request('status',{receipt,cms})
      setDetails(data as Booking);setNewDay('');setChosen('')
      setMessage('Cancelamento confirmado na agenda oficial CAPO.')
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Não foi possível cancelar.')
    }finally{setBusy(false)}
  }
  async function reschedule(){
    if(busy||!details?.can_manage||!chosen||!monday(newDay)||
      newDay===day(details.start)||
      !window.confirm('Confirmar remarcação para '+dateTime(chosen)+'?'))return
    setBusy(true);setError('');setMessage('')
    try{
      await request('reschedule',{receipt,cms,start:chosen})
      const data=await request('status',{receipt,cms})
      setDetails(data as Booking);setNewDay('');setChosen('');setSlots([])
      setMessage('Remarcação registrada na agenda CAPO. Seu comprovante continua válido.')
    }catch(reason){
      setError(reason instanceof Error?reason.message:'Não foi possível remarcar.')
    }finally{setBusy(false)}
  }
  const allowed=slots.filter(slot=>details?.kind==='retorno'||slot.minutes===60||
    slots.some(next=>next.start===slot.end &&
      Date.parse(next.end)-Date.parse(slot.start)===60*60000))
  return <section className="sad-card sad-manage" aria-labelledby="sad-manage-title">
    <div className="sad-heading">
      <h2 id="sad-manage-title">Consultar, cancelar ou remarcar</h2>
      <p>Verifique se a consulta SAD foi realmente registrada na agenda oficial.</p>
    </div>
    <div className="sad-form">
      <label>Código do comprovante
        <input autoComplete="off" maxLength={48} value={receipt}
          placeholder="Código fornecido ao agendar" onChange={e=>{
            setReceipt(e.target.value.toLowerCase().replace(/[^0-9a-f]/g,''));setDetails(null)
          }}/>
      </label>
      <label>CMS do paciente
        <input autoComplete="off" inputMode="numeric" maxLength={20} value={cms}
          placeholder="CMS informado na reserva" onChange={e=>{
            setCms(e.target.value.replace(/\D/g,''));setDetails(null)
          }}/>
      </label>
      <button type="button" disabled={busy||!/^[a-f0-9]{48}$/.test(receipt)||!/^[0-9]{5,20}$/.test(cms)}
        onClick={()=>void consult()}>{busy?'Consultando…':'Consultar agendamento'}</button>
      {details&&<div className="sad-receipt-result" role="status">
        <h3>Comprovante de agendamento SAD</h3>
        <p><strong>Paciente:</strong> {details.patient_name}</p>
        <p><strong>Profissional:</strong> Juliana Teixeira Rios Camargo</p>
        <p><strong>Consulta:</strong> {dateTime(details.start)} às {time(details.end)}</p>
        <p><strong>Tipo:</strong> {details.kind==='retorno'?'Retorno':'Primeira consulta'}</p>
        <p><strong>Situação:</strong> {details.status==='agendado'?
          'AGENDADO — reserva efetivada no CAPO':details.status.toUpperCase()}</p>
        {details.can_manage&&<div className="sad-manage-actions">
          <button type="button" disabled={busy} onClick={()=>void cancel()}>
            Cancelar agendamento
          </button>
          <div className="sad-agenda-selection">
            <h3>Escolha outra segunda-feira</h3>
            <SadMondayAgendaPicker label="Agenda para remarcação da Juliana"
              value={newDay} min={today()} max={today(120)}
              excludeDate={day(details.start)} onChange={setNewDay}/>
          </div>
          {newDay&&!monday(newDay)&&<p className="sad-error">Escolha uma segunda-feira.</p>}
          {newDay===day(details.start)&&<p className="sad-error">Escolha outra data.</p>}
          {newDay&&monday(newDay)&&newDay!==day(details.start)&&
            <fieldset disabled={busy||loading}>
              <legend>Novos horários disponíveis ({details.kind==='retorno'?'30':'60'} minutos)</legend>
              <div className="sad-slots">
                {allowed.map(slot=><label key={slot.start}
                  className={chosen===slot.start?'sad-slot is-active':'sad-slot'}>
                  <input type="radio" name="new-sad-slot" checked={chosen===slot.start}
                    onChange={()=>setChosen(slot.start)}/>
                  {time(slot.start)} – {time(new Date(
                    Date.parse(slot.start)+(details.kind==='retorno'?slot.minutes:60)*60000).toISOString())}
                </label>)}
                {loading?<p>Consultando vagas…</p>:allowed.length===0&&<p>Sem vagas nesta data.</p>}
              </div>
            </fieldset>}
          <button type="button" disabled={!chosen||busy} onClick={()=>void reschedule()}>
            Confirmar remarcação
          </button>
        </div>}
      </div>}
      {message&&<p className="sad-success" role="status">{message}</p>}
      {error&&<p className="sad-error" role="alert">{error}</p>}
      <small>Para proteger os pacientes, não existe lista pública de agendamentos.
        Informe sempre o comprovante individual e o CMS.</small>
    </div>
  </section>
}
