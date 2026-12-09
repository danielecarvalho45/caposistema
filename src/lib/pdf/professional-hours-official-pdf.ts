import { CAPO_DOCUMENT_LOGO_HEIGHT, CAPO_DOCUMENT_LOGO_WIDTH, getCapoDocumentLogoJpeg } from './capo-document-brand'
import type { WeeklyScheduleRow } from '../../features/reports/professional-hours-pdf'

// Compositor isolado: segue diagramação de Transporte/Nutrição, sem tocar nos geradores homologados.
const INK='0.12 0.19 0.23'
const BLUE='0.85 0.93 0.98'
const GREEN='0.88 0.95 0.86'
const PALE='0.95 0.98 0.97'
const DARK_BLUE='0.14 0.34 0.51'
const DARK_GREEN='0.16 0.36 0.26'
const DAY=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado']
type Page={lines:string[]}
function latin(value:string):string {
  return Array.from(value).map(c=>c.charCodeAt(0)<=255?c:({
    '—':'-','–':'-','“':'"','”':'"','‘':"'",'’':"'",'•':'-',
  } as Record<string,string>)[c]??'?').join('')
}
function escapePdf(value:string):string {
  return latin(value).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)')
}
function raw(value:string):Uint8Array {
  return Uint8Array.from(Array.from(value).map(c=>c.charCodeAt(0)&255))
}
function concat(parts:readonly Uint8Array[]):Uint8Array {
  const result=new Uint8Array(parts.reduce((sum,b)=>sum+b.length,0))
  let offset=0
  parts.forEach(b=>{result.set(b,offset);offset+=b.length})
  return result
}
function approximateWidth(value:string,size:number,bold=false) {
  return Array.from(latin(value)).reduce((sum,c)=>sum+(
    c===' '?0.28:/[ilI1.,:;!]/.test(c)?0.27:/[MW@]/.test(c)?0.8:bold?0.57:0.52
  ),0)*size
}
function wrap(value:string,size=10,max=470,bold=false) {
  const result:string[]=[]
  let line=''
  for(const word of value.trim().split(/\s+/).filter(Boolean)){
    const candidate=line?line+' '+word:word
    if(line&&approximateWidth(candidate,size,bold)>max){result.push(line);line=word}
    else line=candidate
    while(line.length>1&&approximateWidth(line,size,bold)>max){
      let count=1
      while(count<line.length&&approximateWidth(line.slice(0,count+1),size,bold)<=max)count++
      result.push(line.slice(0,count));line=line.slice(count)
    }
  }
  if(line)result.push(line)
  return result.length?result:['Não informado']
}
function dt(value:string|null){
  if(!value)return 'sem data de encerramento'
  const [y,m,d]=value.slice(0,10).split('-')
  return y&&m&&d?d+'/'+m+'/'+y:value
}
function clock(value:string){return value.slice(0,5)}
export function buildProfessionalHoursOfficialPdf(
  referenceDate:string,
  schedules:readonly WeeklyScheduleRow[],
  issuer:string,
  role:string,
  issuedAt=new Date(),
):Blob{
  const pages:Page[]=[]
  let lines:string[]=[]
  let cursor=704
  function text(value:string,x:number,y:number,size=10.4,bold=false,color=INK) {
    lines.push('BT','/'+(bold?'F2':'F1')+' '+size+' Tf',color+' rg',
      '1 0 0 1 '+x.toFixed(1)+' '+y.toFixed(1)+' Tm',
      '('+escapePdf(value)+') Tj','ET')
  }
  function rect(x:number,top:number,w:number,h:number,color:string){
    lines.push('q',color+' rg',x+' '+(top-h).toFixed(1)+' '+w+' '+h+' re f','Q')
  }
  function center(value:string,y:number,size=12,bold=true,color=DARK_BLUE) {
    text(value,Math.max(50,(595-approximateWidth(value,size,bold))/2),y,size,bold,color)
  }
  function page(){
    if(lines.length)pages.push({lines})
    lines=[]
    const logoHeight=505*CAPO_DOCUMENT_LOGO_HEIGHT/CAPO_DOCUMENT_LOGO_WIDTH
    lines.push('q','505 0 0 '+logoHeight.toFixed(2)+' 45 748 cm','/Logo Do','Q',
      'q','1 1 1 rg','220 792 158 31 re f','Q',
      'BT','/F1 8 Tf','0 0.27 0.53 rg','241 810 Td',
      '(CENTRO DE APOIO AO) Tj','0 -11 Td','(PACIENTE ONCOLÓGICO) Tj','ET',
      '0.56 0.76 0.67 RG','1 w','45 743 m 550 743 l S')
    cursor=704
  }
  function need(height:number){if(cursor-height<70)page()}
  function paragraph(value:string,color=INK,size=10.4){
    const chunks=wrap(value,size,465)
    need(chunks.length*15+4)
    chunks.forEach(part=>{text(part,60,cursor,size,false,color);cursor-=15})
  }
  function labelRow(label:string,value:string){
    const chunks=wrap(value,10.4,332)
    const height=Math.max(28,chunks.length*15+12)
    need(height+4)
    rect(55,cursor+5,485,height,PALE)
    rect(55,cursor+5,129,height,BLUE)
    text(label,62,cursor-12,10.2,true,DARK_BLUE)
    chunks.forEach((part,i)=>text(part,192,cursor-12-i*15))
    lines.push('0.84 0.90 0.91 RG','0.4 w','55 '+(cursor-height+5).toFixed(1)+' m 540 '+(cursor-height+5).toFixed(1)+' l S')
    cursor-=height+4
  }
  function heading(value:string,green=false){
    need(47)
    cursor-=8
    rect(125,cursor+8,345,28,green?GREEN:BLUE)
    center(value,cursor-12,12.2,true,green?DARK_GREEN:DARK_BLUE)
    cursor-=39
  }
  page()
  rect(45,cursor+4,505,40,PALE)
  center('RELATÓRIO DE DIAS E HORÁRIOS DE ATENDIMENTO',cursor-23,13.2,true,DARK_BLUE)
  cursor-=58
  const year=referenceDate.slice(0,4)
  const month=referenceDate.slice(5,7)
  labelRow('Competência:',month+'/'+year)
  const sorted=[...schedules].sort((a,b)=>
    a.professional_name.localeCompare(b.professional_name,'pt-BR') ||
    a.start_time.localeCompare(b.start_time))
  const names=new Set(sorted.map(row=>row.professional_name))
  labelRow('Profissionais:',String(names.size))
  labelRow('Agendas vigentes:',String(sorted.length))
  cursor-=7
  if(sorted.length===0) {
    heading('PROGRAMAÇÃO SEMANAL',true)
    paragraph('Nenhuma configuração semanal vigente foi encontrada para a competência selecionada.')
  }
  let last=''
  for(const row of sorted){
    const different=row.professional_name!==last
    // A identificação do profissional e os primeiros campos nunca ficam isolados na página.
    need(different?154:122)
    if(different){
      heading(row.professional_name.toLocaleUpperCase('pt-BR'))
      labelRow('Especialidade:',row.specialty_names.join(', ')||'Não informada')
      last=row.professional_name
    }
    labelRow('Dias da semana:',row.weekdays.filter(d=>d>=0&&d<7).map(d=>DAY[d]).join(', ')||'Não informados')
    labelRow('Atendimento:',clock(row.start_time)+' às '+clock(row.end_time))
    labelRow('Duração da consulta:',row.duration_minutes+' minutos')
    const intervals=[...row.intervals].sort((a,b)=>a.weekday-b.weekday||a.start_time.localeCompare(b.start_time))
    if(intervals.length){
      for(const item of intervals){
        const label=item.type==='alimentacao'?'Alimentação / almoço':'Café / intervalo'
        const day=DAY[item.weekday]??'Dia não identificado'
        labelRow(label+':',day+' — '+clock(item.start_time)+' às '+clock(item.end_time))
      }
    }else labelRow('Intervalos:','Não cadastrados para esta configuração.')
    labelRow('Vigência:',dt(row.start_date)+' até '+dt(row.end_date))
    cursor-=10
  }
  need(72)
  heading('OBSERVAÇÕES',true)
  paragraph('Horários conforme a configuração semanal oficial do CAPO. Esta relação não representa vagas disponíveis. Bloqueios pontuais e consultas existentes permanecem respeitados.')
  cursor-=12
  paragraph('Emitido por: '+(issuer.trim()||'Usuário autorizado')+' — '+(role.trim()||'Gestão CAPO'),DARK_BLUE,9.5)
  pages.push({lines})
  const generated=issuedAt.toLocaleString('pt-BR',{
    timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',
    hour:'2-digit',minute:'2-digit',hour12:false,
  }).replace(',',' às')
  const logo=getCapoDocumentLogoJpeg()
  const ids=pages.map((_,i)=>6+i*2)
  const objects:Uint8Array[]=[
    raw('<< /Type /Catalog /Pages 2 0 R >>'),
    raw('<< /Type /Pages /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] /Count '+pages.length+' >>'),
    raw('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
    raw('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'),
    concat([
      raw('<< /Type /XObject /Subtype /Image /Width '+CAPO_DOCUMENT_LOGO_WIDTH+
        ' /Height '+CAPO_DOCUMENT_LOGO_HEIGHT+
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+logo.length+
        ' >>\nstream\n'),
      logo,raw('\nendstream'),
    ]),
  ]
  pages.forEach((p,index)=>{
    const footer=[
      'q','0.80 0.89 0.89 RG','0.5 w','55 45 m 540 45 l S','Q',
      'BT','/F1 8.5 Tf',DARK_BLUE+' rg','1 0 0 1 57 29 Tm',
      '('+escapePdf('Documento gerado em: '+generated)+') Tj','ET',
      'BT','/F1 8.5 Tf',DARK_BLUE+' rg','1 0 0 1 483 29 Tm',
      '('+escapePdf('Página '+(index+1)+' de '+pages.length)+') Tj','ET',
    ]
    const content=raw([...p.lines,...footer].join('\n')+'\n')
    const contentId=ids[index]+1
    objects.push(raw('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /ProcSet [/PDF /Text /ImageC] /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Logo 5 0 R >> >> /Contents '+contentId+' 0 R >>'))
    objects.push(concat([raw('<< /Length '+content.length+' >>\nstream\n'),content,raw('endstream')]))
  })
  const result:Uint8Array[]=[raw('%PDF-1.4\n')]
  const offsets=[0]
  let offset=result[0].length
  objects.forEach((obj,i)=>{
    offsets.push(offset)
    const segment=concat([raw((i+1)+' 0 obj\n'),obj,raw('\nendobj\n')])
    result.push(segment);offset+=segment.length
  })
  result.push(raw('xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n'+
    offsets.slice(1).map(pos=>String(pos).padStart(10,'0')+' 00000 n \n').join('')+
    'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+
    offset+'\n%%EOF\n'))
  return new Blob([concat(result)],{type:'application/pdf'})
}
