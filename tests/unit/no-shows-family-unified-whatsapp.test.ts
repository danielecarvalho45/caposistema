import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const board = read('src/features/no-shows/NoShowsPage.tsx')
const family = read('src/features/no-shows/FamilyNoShowsPanel.tsx')
const migration = read('supabase/migrations/20261214182000_family_no_show_unified_contact.sql')

describe('CAPO — familiares/cuidadores na fila geral de faltosos', () => {
  it('reúne as faltas familiares nas mesmas colunas do CAPO, sem painel paralelo', () => {
    expect(board).toContain('familyOccurrences.map(item => <FamilyNoShowsPanel')
    expect(board).toContain('occurrences.length + familyOccurrences.length')
    expect(board).not.toContain('!selectedId && canExecuteContact && <FamilyNoShowsPanel />')
  })
  it('abre WhatsApp diretamente para o telefone cadastrado do familiar e com assinatura do operador', () => {
    expect(family).toContain('item.family_phone')
    expect(family).toContain('openCapoWhatsAppTab(url)')
    expect(family).toContain('context.real_identity ?? context')
    expect(family).toContain('encodeURIComponent(message)')
    expect(family).toContain('apenas abrir a conversa não registra contato')
  })
  it('converte a data escolhida para ISO antes de consultar vagas do profissional', () => {
    expect(family).toContain('onChange={event => { setDate(event.target.value)')
    expect(family).not.toContain('onChange={next => { setDate(next)')
    expect(family).toContain('getAvailableAppointmentSlots(item.professional_id, date)')
  })
  it('preserva remarcação familiar transacional e falta original', () => {
    expect(family).toContain('contact_family_no_show_for_interface')
    expect(family).toContain('rebook_family_no_show_for_interface')
    expect(family).toContain('getAvailableAppointmentSlots(item.professional_id, date)')
    expect(migration).toContain('private.capo_assert_family_no_show_operator()')
    expect(migration).toContain("'family_phone',fm.phone")
    expect(migration).toContain('REVOKE ALL ON FUNCTION')
    expect(migration).not.toContain('UPDATE public.family_psychology_appointments')
  })
})
