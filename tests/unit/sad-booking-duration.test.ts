import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')

describe('SAD — agenda de 30 minutos e tipos de consulta', () => {
  const base = read('supabase/migrations/20261209165000_sad_juliana_external_booking.sql')
  const returnSql = read('supabase/migrations/20261209203000_sad_external_confirmed_return_booking.sql')
  const page = read('src/features/agenda/SadPublicBooking.tsx')
  const edge = read('supabase/functions/sad-juliana-booking/index.ts')
  const calendar = read('src/features/agenda/SadMondayAgendaPicker.tsx')

  it('primeira consulta e retorno utilizam somente um bloco de 30 minutos', () => {
    const latest = read('supabase/migrations/20261209214500_sad_all_appointments_30_minutes.sql')
    expect(latest).toContain('v_minutes:=30')
    expect(latest).toContain("v_end:=p_start+interval '30 minutes'")
    expect(latest).toContain("v_slot.base_minutes<>30")
    expect(page).toContain('const eligibleSlots = slots.filter((slot) => slot.minutes === 30)')
    expect(page).toContain('Primeira consulta — 30 minutos (1 horário)')
    expect(page).toContain('Retorno — 30 minutos (1 horário)')
    expect(page).not.toContain('Primeira consulta — 60 minutos')
  })

  it('retorno externo ocupa apenas 30 min com atendimento anterior confirmado', () => {
    expect(page).toContain('book_return')
    expect(edge).toContain('sad_book_return_for_edge')
    expect(returnSql).toContain("v_previous.status<>'confirmado'")
    expect(returnSql).toContain('private.sad_resolve_receipt')
    expect(returnSql).toContain("p_start,'retorno','sad_externo'")
    expect(returnSql).toContain("interval '30 minutes'")
    expect(returnSql).toContain('REVOKE ALL ON FUNCTION public.sad_book_return_for_edge')
  })

  it('exibe apenas segundas-feiras selecionáveis e não cadastra pacientes CAPO', () => {
    expect(calendar).toContain('getUTCDay() === 1')
    expect(page).toContain('SadMondayAgendaPicker')
    expect(page).not.toContain('INSERT INTO public.patients')
    expect(returnSql).not.toContain('INSERT INTO public.patients')
  })
})
