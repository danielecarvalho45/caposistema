import { useEffect, useState } from 'react'
import { getSupabaseClient } from '../../lib/supabase/client'

// O segredo do link existe apenas na emissão corrente; o banco mantém somente hash.
type RpcResult = { data: unknown; error: { message: string } | null }
type SadRpc = (name: string, args?: Record<string, unknown>) => Promise<RpcResult>
type Contacts = {
  scheduler_name: string
  coordinator_name: string
  phone_1: string
  phone_2: string
  email_1: string
  email_2: string
}
const emptyContacts: Contacts = {
  scheduler_name: '', coordinator_name: '',
  phone_1: '', phone_2: '', email_1: '', email_2: '',
}

function phoneValue(value: string): string {
  const digits = value.replace(/\D/g, '')
  return digits && !digits.startsWith('55') ? '55' + digits : digits
}

export function sadInviteMessage(contacts: Contacts, link: string) {
  return [
    'Olá!',
    '',
    'O CAPO — Centro de Apoio ao Paciente Oncológico de Pouso Alegre/MG disponibiliza o acesso exclusivo para agendamentos de Nutrição do Serviço de Estomaterapia.',
    '',
    'Nutricionista: Juliana Teixeira Rios Camargo.',
    'Dias autorizados: segundas-feiras, conforme disponibilidade da agenda oficial CAPO.',
    `Responsável pelos agendamentos do Serviço de Estomaterapia: ${contacts.scheduler_name.trim()}.`,
    `Coordenadora do Serviço de Estomaterapia: ${contacts.coordinator_name.trim()}.`,
    '',
    'Acesso ao agendamento externo:',
    link,
    '',
    'Para agendar, informe o nome completo e o CMS do paciente e escolha um horário livre. Os pacientes do Serviço de Estomaterapia não são cadastrados como pacientes CAPO.',
    'O endereço é exclusivo do estabelecimento. Não encaminhe a pessoas não autorizadas. Em caso de mudança da equipe, solicite a revogação à gestão CAPO.',
    '',
    'Secretaria Municipal de Saúde de Pouso Alegre – MG.',
    'Juntos construindo um mundo melhor.',
  ].join('\n')
}

export function SadLinkManagement() {
  const [active, setActive] = useState<boolean | null>(null)
  const [contacts, setContacts] = useState<Contacts>(emptyContacts)
  const [saved, setSaved] = useState(false)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const rpc = getSupabaseClient().rpc.bind(getSupabaseClient()) as unknown as SadRpc

  useEffect(() => {
    let mounted = true
    void Promise.all([
      rpc('sad_link_status_for_interface'),
      rpc('get_sad_partner_contacts_for_interface'),
    ]).then(([status, details]) => {
      if (!mounted) return
      if (status.error || details.error) {
        setError('Não foi possível consultar o link ou o cadastro do Serviço de Estomaterapia.')
        return
      }
      setActive(Boolean((status.data as { active?: boolean } | null)?.active))
      if (details.data && typeof details.data === 'object' && !Array.isArray(details.data)) {
        const values = details.data as Record<string, unknown>
        setContacts({
          scheduler_name: String(values.scheduler_name ?? ''),
          coordinator_name: String(values.coordinator_name ?? ''),
          phone_1: String(values.phone_1 ?? ''),
          phone_2: String(values.phone_2 ?? ''),
          email_1: String(values.email_1 ?? ''),
          email_2: String(values.email_2 ?? ''),
        })
        setSaved(Boolean(values.scheduler_name && values.coordinator_name))
      }
    }).catch(() => { if (mounted) setError('Falha ao carregar o cadastro do Serviço de Estomaterapia.') })
    return () => { mounted = false }
  }, [])

  function edit(field: keyof Contacts, value: string) {
    setContacts(previous => ({ ...previous, [field]: value }))
    setSaved(false)
    setFeedback('')
  }

  async function saveContacts() {
    const scheduler = contacts.scheduler_name.trim()
    const coordinator = contacts.coordinator_name.trim()
    const p1 = phoneValue(contacts.phone_1)
    const p2 = phoneValue(contacts.phone_2)
    const e1 = contacts.email_1.trim().toLowerCase()
    const e2 = contacts.email_2.trim().toLowerCase()
    if (scheduler.length < 3 || coordinator.length < 3) {
      setError('Informe o responsável pelos agendamentos e a coordenadora do Serviço de Estomaterapia.')
      return
    }
    if (!p1 && !p2 && !e1 && !e2) {
      setError('Cadastre pelo menos um telefone ou e-mail.')
      return
    }
    setBusy(true); setError(''); setFeedback('')
    try {
      const { error: fail } = await rpc('save_sad_partner_contacts_for_interface', {
        p_scheduler_name: scheduler,
        p_coordinator_name: coordinator,
        p_phone_1: p1, p_phone_2: p2,
        p_email_1: e1, p_email_2: e2,
      })
      if (fail) throw Error(fail.message)
      setContacts({ scheduler_name: scheduler, coordinator_name: coordinator,
        phone_1: p1, phone_2: p2, email_1: e1, email_2: e2 })
      setSaved(true)
      setFeedback('Contatos e responsáveis do Serviço de Estomaterapia salvos.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao salvar contatos Serviço de Estomaterapia.')
    } finally { setBusy(false) }
  }

  async function issue() {
    if (!saved) {
      setError('Primeiro salve o cadastro dos contatos e responsáveis do Serviço de Estomaterapia.')
      return
    }
    setBusy(true); setError(''); setFeedback('')
    try {
      const { data, error: fail } = await rpc('issue_sad_juliana_link_for_interface')
      if (fail || typeof data !== 'string' || !/^[a-f0-9]{64}$/.test(data))
        throw Error(fail?.message || 'O link do Serviço de Estomaterapia não foi gerado.')
      setLink(`${window.location.origin}/agendamento-estomaterapia#${data}`)
      setActive(true)
      setFeedback('Link gerado. Use os botões de WhatsApp/e-mail ou copie o endereço nesta sessão.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao gerar link do Serviço de Estomaterapia.')
    } finally { setBusy(false) }
  }

  async function revoke() {
    if (!window.confirm('Revogar o link do Serviço de Estomaterapia atual? O estabelecimento perderá acesso a novos agendamentos.')) return
    setBusy(true); setError(''); setFeedback('')
    try {
      const { error: fail } = await rpc('revoke_sad_juliana_link_for_interface')
      if (fail) throw Error(fail.message)
      setLink(''); setActive(false)
      setFeedback('Link revogado. Os agendamentos existentes permanecem preservados.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Falha ao revogar link do Serviço de Estomaterapia.')
    } finally { setBusy(false) }
  }

  const message = link ? sadInviteMessage(contacts, link) : ''
  const hasRecipients = [contacts.phone_1, contacts.phone_2, contacts.email_1, contacts.email_2]
    .some(value => Boolean(value.trim()))

  function whatsapp(phone: string) {
    const target = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
    window.open(target, '_blank', 'noopener,noreferrer')
  }

  function email(destination: string) {
    const subject = 'CAPO — Acesso ao agendamento externo Serviço de Estomaterapia | Nutrição'
    const target = `mailto:${encodeURIComponent(destination)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`
    window.location.href = target
  }

  return <section className="reports-card" aria-label="Gerenciamento do link de agendamento externo Serviço de Estomaterapia">
    <h3>Agendamento externo — Serviço de Estomaterapia — Nutrição / Juliana</h3>
    <p>Cadastre os responsáveis e até dois números de WhatsApp e dois e-mails.
      Gere o link permanente, copie-o e abra a mensagem pronta para cada destinatário.</p>
    <p><strong>Estado do link:</strong> {active===null?'Consultando…':active?'Ativo':'Sem link ativo'}</p>
    <div className="reports-filters">
      <label>Profissional responsável pelos agendamentos do Serviço de Estomaterapia *
        <input value={contacts.scheduler_name} maxLength={160}
          placeholder="Nome completo" onChange={event=>edit('scheduler_name',event.target.value)} />
      </label>
      <label>Coordenadora do Serviço de Estomaterapia *
        <input value={contacts.coordinator_name} maxLength={160}
          placeholder="Nome completo" onChange={event=>edit('coordinator_name',event.target.value)} />
      </label>
      <label>WhatsApp 1
        <input type="tel" value={contacts.phone_1} maxLength={19}
          placeholder="DDD + telefone" onChange={event=>edit('phone_1',event.target.value)} />
      </label>
      <label>WhatsApp 2
        <input type="tel" value={contacts.phone_2} maxLength={19}
          placeholder="DDD + telefone" onChange={event=>edit('phone_2',event.target.value)} />
      </label>
      <label>E-mail 1
        <input type="email" value={contacts.email_1} maxLength={254}
          placeholder="contato@exemplo.com" onChange={event=>edit('email_1',event.target.value)} />
      </label>
      <label>E-mail 2
        <input type="email" value={contacts.email_2} maxLength={254}
          placeholder="coordenacao@exemplo.com" onChange={event=>edit('email_2',event.target.value)} />
      </label>
    </div>
    <div className="reports-export-actions">
      <button type="button" disabled={busy} onClick={()=>void saveContacts()}>
        {busy?'Salvando…':'Salvar responsáveis e contatos'}
      </button>
      {active===false && <button type="button" disabled={busy || !saved || !hasRecipients}
        onClick={()=>void issue()}>{busy?'Gerando…':'Gerar link do Serviço de Estomaterapia'}</button>}
      {active===true && <button type="button" disabled={busy}
        onClick={()=>void revoke()}>Revogar link do Serviço de Estomaterapia</button>}
    </div>
    {link && <div className="reports-card">
      <h4>Compartilhar link com o Serviço de Estomaterapia</h4>
      <p>Link exclusivo gerado nesta sessão. Os botões abrem o WhatsApp ou e-mail com a
        mensagem preenchida; confira o destinatário e confirme o envio no aplicativo.</p>
      <label>Link de agendamento do Serviço de Estomaterapia
        <input type="text" readOnly value={link} style={{width:'100%'}} />
      </label>
      <div className="reports-export-actions">
        <button type="button" onClick={()=>void navigator.clipboard.writeText(link)}>Copiar link</button>
        <button type="button" onClick={()=>void navigator.clipboard.writeText(message)}>Copiar mensagem</button>
        {contacts.phone_1 && <button type="button" onClick={()=>whatsapp(contacts.phone_1)}>
          WhatsApp 1</button>}
        {contacts.phone_2 && <button type="button" onClick={()=>whatsapp(contacts.phone_2)}>
          WhatsApp 2</button>}
        {contacts.email_1 && <button type="button" onClick={()=>email(contacts.email_1)}>
          E-mail 1</button>}
        {contacts.email_2 && <button type="button" onClick={()=>email(contacts.email_2)}>
          E-mail 2</button>}
      </div>
      <details>
        <summary>Visualizar mensagem pronta</summary>
        <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{message}</pre>
      </details>
    </div>}
    {active===true && !link && <p role="status">
      O link atual está ativo, mas seu endereço secreto não é recuperável.
      Caso precise reenviar e não tenha guardado o endereço, revogue-o e gere outro.
    </p>}
    {error && <p role="alert">{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
  </section>
}
