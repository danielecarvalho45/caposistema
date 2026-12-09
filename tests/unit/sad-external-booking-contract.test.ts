import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = process.cwd()
const publicBooking = readFileSync(resolve(root,'src/features/agenda/SadPublicBooking.tsx'),'utf8')
const appProviders = readFileSync(resolve(root,'src/app/providers.tsx'),'utf8')
const partnerEdge = readFileSync(resolve(root,'supabase/functions/sad-juliana-booking/index.ts'),'utf8')
const internalPanel = readFileSync(resolve(root,'src/features/agenda/SadJulianaAgendaPanel.tsx'),'utf8')
const sql = readFileSync(resolve(root,'supabase/migrations/20261209165000_sad_juliana_external_booking.sql'),'utf8')

describe('Fluxo de agendamento externo SAD — isolamento e agenda CAPO',()=>{
  it('rota SAD tem página pública própria e não passa pelo login interno',()=>{
    expect(appProviders).toContain("window.location.pathname === '/agendamento-estomaterapia'")
    expect(appProviders).toContain("window.location.pathname === '/agendamento-sad'")
    expect(appProviders.indexOf("'/agendamento-estomaterapia'")).toBeLessThan(appProviders.indexOf('<AccessProvider>'))
  })
  it('token via fragmento e interface sem acesso a lista de pacientes CAPO',()=>{
    expect(publicBooking).toContain('window.location.hash')
    expect(publicBooking).not.toContain('getPatients')
    expect(publicBooking).not.toContain('patient_number')
    expect(publicBooking).toContain('/assets/capo-logo.jpg')
    expect(publicBooking).toContain('Primeira consulta — 30 minutos (1 horário)')
  })
  it('Edge mantém serviço privado, primeira consulta e retorno com comprovante',()=>{
    expect(partnerEdge).toContain('SERVICE_KEY')
    expect(partnerEdge).toContain('sad_book_for_edge')
    expect(partnerEdge).toContain('sad_book_return_for_edge')
    expect(partnerEdge).toContain('book_return')
    expect(partnerEdge).not.toContain('public.patients')
    expect(partnerEdge).toContain('Referrer-Policy')
  })
  it('retorno interno tem confirmação, cancelamento, falta e remarcação',()=>{
    expect(internalPanel).toContain('create_sad_juliana_return_for_interface')
    expect(internalPanel).toContain('update_sad_juliana_status_for_interface')
    expect(internalPanel).toContain('reschedule_sad_juliana_for_interface')
  })
  it('tabelas SAD são privadas, RLS e sem inserir pacientes CAPO',()=>{
    expect(sql).toContain('private.sad_external_patients')
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY')
    expect(sql).toContain('private.sad_external_appointments')
    expect(sql).not.toContain('INSERT INTO public.patients')
    expect(sql).toContain('pg_advisory_xact_lock')
  })
})
