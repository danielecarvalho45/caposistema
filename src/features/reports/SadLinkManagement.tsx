import { useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase/client'

// O link é exibido uma única vez após sua emissão, nunca recuperado do banco.
type RpcResult = { data: unknown; error: { message: string } | null }
type SadRpc = (name: string, args?: Record<string, unknown>) => Promise<RpcResult>

export function SadLinkManagement() {
  const [active, setActive] = useState<boolean | null>(null)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const rpc = getSupabaseClient().rpc.bind(getSupabaseClient()) as unknown as SadRpc

  useEffect(() => {
    let mounted = true
    void rpc('sad_link_status_for_interface').then(({ data, error: fail }) => {
      if (!mounted) return
      if (fail) setError('Não foi possível verificar o status do link SAD.')
      else setActive(Boolean((data as { active?: boolean } | null)?.active))
    }).catch(() => { if (mounted) setError('Não foi possível verificar o link SAD.') })
    return () => { mounted = false }
  }, [])

  async function issue() {
    setBusy(true);setError('');setFeedback('')
    try {
      const { data, error: fail } = await rpc('issue_sad_juliana_link_for_interface')
      if (fail || typeof data !== 'string' || !/^[a-f0-9]{64}$/.test(data))
        throw Error(fail?.message || 'Token SAD não retornado.')
      setLink(`${window.location.origin}/agendamento-sad#${data}`)
      setActive(true)
      setFeedback('Link gerado. Copie e guarde o endereço agora; ele não poderá ser recuperado depois.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Não foi possível gerar o link.')
    } finally { setBusy(false) }
  }

  async function revoke() {
    if (!window.confirm('Revogar o link SAD atual? O estabelecimento perderá acesso a novos agendamentos.')) return
    setBusy(true);setError('');setFeedback('')
    try {
      const { error: fail } = await rpc('revoke_sad_juliana_link_for_interface')
      if (fail) throw Error(fail.message)
      setLink('')
      setActive(false)
      setFeedback('Link SAD revogado. Os agendamentos existentes permanecem preservados.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao revogar link SAD.')
    } finally { setBusy(false) }
  }

  return <section className="reports-card" aria-label="Link externo SAD para a nutricionista Juliana">
    <h3>Agendamento externo SAD — Nutrição / Juliana</h3>
    <p>Link permanente e revogável para o estabelecimento SAD, restrito a primeiras consultas
      nas segundas-feiras. Os retornos são agendados pela Juliana na agenda interna.</p>
    <p><strong>Estado:</strong> {active===null?'Consultando…':active?'Link ativo':'Sem link ativo'}</p>
    {active===false && <button type="button" disabled={busy} onClick={()=>void issue()}>
      {busy?'Gerando…':'Gerar link SAD'}
    </button>}
    {link && <div>
      <label>Endereço único do estabelecimento
        <input type="text" readOnly value={link} style={{width:'100%'}} />
      </label>
      <button type="button" onClick={()=>void navigator.clipboard.writeText(link)}>Copiar link</button>
    </div>}
    {active===true && <button type="button" disabled={busy} onClick={()=>void revoke()}>Revogar link SAD</button>}
    {error && <p role="alert">{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
  </section>
}
