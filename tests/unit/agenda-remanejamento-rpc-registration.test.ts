import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/lib/supabase/rpc.ts'), 'utf8')
const transport = source.slice(source.indexOf('export function createSupabaseTransport'))

describe('RPCs de consulta de remanejamento no transporte Supabase', () => {
  it('possui registro explícito para lista pendente', () => {
    expect(transport).toContain("case 'get_agenda_remanejamento_pending_for_interface':")
    expect(transport).toContain("p_start_date: String(args?.p_start_date ?? '')")
    expect(transport).toContain("p_end_date: String(args?.p_end_date ?? '')")
  })
  it('possui registro explícito para detalhe da solicitação', () => {
    expect(transport).toContain("case 'get_agenda_remanejamento_request_for_interface':")
    expect(transport).toContain("p_request_id: String(args?.p_request_id ?? '')")
  })
})
