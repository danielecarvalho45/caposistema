import { describe, expect, it } from 'vitest'
import { sadInviteMessage } from '../../src/features/reports/SadLinkManagement'

describe('Mensagem institucional de compartilhamento SAD', () => {
  const contacts = {
    scheduler_name: 'Responsável Fictício',
    coordinator_name: 'Coordenadora Fictícia',
    phone_1: '5535999999999',
    phone_2: '5535888888888',
    email_1: 'contato@example.org',
    email_2: 'coordenacao@example.org',
  }
  it('identifica profissional que agenda, coordenadora e nutricionista Juliana', () => {
    const message = sadInviteMessage(contacts,'https://caposistema.pages.dev/agendamento-estomaterapia#token-de-teste')
    expect(message).toContain('Responsável Fictício')
    expect(message).toContain('Coordenadora Fictícia')
    expect(message).toContain('Juliana Teixeira Rios Camargo')
    expect(message).toContain('Serviço de Estomaterapia')
    expect(message).toContain('segunda')
  })
  it('preserva a identidade oficial e link de acesso à Estomaterapia na mensagem', () => {
    const link='https://caposistema.pages.dev/agendamento-estomaterapia#token-de-teste'
    const message = sadInviteMessage(contacts,link)
    expect(message).toContain('Centro de Apoio ao Paciente Oncológico')
    expect(message).toContain('Secretaria Municipal de Saúde')
    expect(message).toContain(link)
    expect(message).not.toContain('5535999999999')
  })
})
