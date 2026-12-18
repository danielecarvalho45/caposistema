# CAPO — Quadro Vivo de Continuidade

Atualizado em 2026-09-16. Status técnico; não substitui homologação da responsável.

| Frente | Módulo | Status | Evidência física | Bloqueio / próxima ação |
|---|---|---|---|---|
| 1 | Acesso e roteamento | 🟢 PRONTA PARA HOMOLOGAÇÃO | Unitários, Playwright e screenshots | Homologar MFA/TOTP real |
| 2 | Estrutura visual global | 🟢 PRONTA PARA HOMOLOGAÇÃO | Shell, CSS e screenshots | Homologação visual |
| 3 | Painéis iniciais | 🟢 PRONTA PARA HOMOLOGAÇÃO | Home, contexto e aniversariantes | Homologar perfis |
| 4 | Agenda/agendamento | 🟡 EM TESTE | Leitura contratada; Agenda Geral do Gestor e Dia/Semana/Mês reais; testes internos concluídos | 🟡 Teste manual de navegação e dados reais pendente; writers de disponibilidade, agendamento, presença/falta, retorno, bloqueios e exceções sem contrato físico no workspace |
| 5 | Fila operacional | 🟢 PRONTA PARA HOMOLOGAÇÃO | RPC, fixture interna e estado vazio | Homologar conta AO |
| 6 | Faltosos | 🟢 PRONTA PARA HOMOLOGAÇÃO | Fluxo, estado vazio e screenshot | Homologar ocorrência real |
| 7 | Solicitações | 🟢 PRONTA PARA HOMOLOGAÇÃO | Formulário, estado vazio e testes | Homologar transições reais |
| 8 | Aniversariantes | 🟢 PRONTA PARA HOMOLOGAÇÃO | RPC sanitizada e screenshot | Homologar contextos reais |
| 9 | Encaminhamentos | 🟢 PRONTA PARA HOMOLOGAÇÃO | Estado vazio, fixture e screenshot | Homologar contas assistenciais |
| 10 | Área assistencial padrão | 🔴 BLOQUEADA PARCIALMENTE | React, loaders e testes internos | Conta profissional e dados reais |
| 11 | Médico Clínico | 🔴 BLOQUEADA PARCIALMENTE | Índice legado auditado | RPCs e documentação clínica |
| 12 | Nutrição | 🔴 BLOQUEADA PARCIALMENTE | Índice legado auditado | RPCs e documentação clínica |
| 13–18, 20 | Social, familiar, transporte, receita, odontologia, ciclos e relatórios | 🔴 BLOQUEADAS PARCIALMENTE | Módulos físicos; Odontologia integrada à rota central | Ciclos sem regra documentada de acesso; demais contratos específicos |
| 19 | Notificações | 🟡 EM TESTE | RPCs oficiais, central React, rota e menu integrados | Mapa contextual e automação de vaga pendentes |
| 21 | TI/Manutenção | 🟢 PRONTA PARA HOMOLOGAÇÃO | Seis RPCs, abas físicas e regressão | Conta administrador_tecnico |
| 22 | Integração Supabase | 🟡 EM TESTE | RPCs reais e HTTP 200 verificados | Auditar contratos clínicos |
| 23 | Testes automatizados | 🟢 PRONTA PARA HOMOLOGAÇÃO | 90 unitários, 6 Playwright, typecheck, lint e build | Regressão contínua |
| 25 | Integração central de rotas | 🟢 PRONTA PARA HOMOLOGAÇÃO | Registro único de rotas/permissões; Odontologia e Notificações conectadas | Integrar novas entregas somente com regra de acesso documentada |
| 24 | Homologação visual | 🟡 EM TESTE | Screenshots reais das telas autorizadas | Fila de homologação |

## 09/12/2026 — Manutenção SAD: classificação e reserva de 30/60 minutos

- **Solicitação:** a tela externa SAD deve distinguir primeira consulta (60 minutos, duas vagas consecutivas de 30) de retorno (30 minutos, uma vaga), usando a grade oficial de segunda-feira da nutricionista Juliana.
- **Conferência física Supabase:** agenda ativa de Juliana na segunda-feira com `appointment_duration_minutes=30`. Núcleo `private.sad_book_core` já valida duas vagas contíguas para primeira consulta e reserva um bloqueio de 60 minutos; os retornos ocupam um horário de 30 minutos na configuração atual.
- **Interface:** `SadPublicBooking.tsx` exibe escolha de tipo; filtra horários de acordo com duração; exige nome/CMS na primeira consulta e comprovante anterior/CMS no retorno; apresenta novo comprovante após confirmação. Preservada a agenda mensal de segundas e o degradê CAPO.
- **Backend:** migration `20261209203000_sad_external_confirmed_return_booking.sql` aplicada com `success=true`: nova RPC `sad_book_return_for_edge` valida token do parceiro, comprovante e CMS, exige atendimento anterior confirmado e concluído, impede retorno ativo duplicado e exige duração exata de 30 minutos. Sem inserir pacientes em `public.patients`. `anon` e `authenticated` sem EXECUTE, `service_role` autorizado.
- **Edge:** `sad-juliana-booking` versão 4 ACTIVE, novo comando `book_return`, mantendo CORS, validação de token, sigilo e bloqueios.
- **Testes:** `tests/unit/sad-booking-duration.test.ts` criado; contrato antigo atualizado. Testes automatizados/build não executados com sucesso neste atendimento; GitHub Actions permanece bloqueado por faturamento. Sem criação de pacientes, reservas ou uso de CMS real nos testes.
- **Status:** 🟢 alterações implementadas e auditadas em leitura; 🟡 publicação Cloudflare e homologação funcional de reserva/cancelamento/remarcação com conta autorizada pendentes. Não declarar homologado.

## 09/12/2026 — SAD: lista de pacientes por link e remarcação por linha

- **Escopo:** Administrativo do SAD utiliza o próprio link com token já incorporado ao endereço, sem nova senha, código ou pesquisa por comprovante. A página apresenta a listagem de agendamentos SAD futuros de Juliana, data/hora, nome, primeira consulta/retorno e situação, com ações diretas de **Remarcar** e **Cancelar**. A consulta é paginada por períodos de 60 dias (até 120 dias), limitada a 150 registros por período.
- **Isolamento:** lista restrita aos pacientes SAD da Juliana, não expõe CMS/comprovantes nem acessa `public.patients`. Atenção operacional: o link é uma credencial de acesso por posse; quem o receber verá os nomes. Compartilhar apenas com o SAD autorizado e revogar no Gestor CAPO quando necessário.
- **Implementação:** `SadPartnerAppointments.tsx` passou a substituir a pesquisa individual por recibo na tela pública; mantém agenda de segundas-feiras, vagas consultadas no Supabase, proteção contra duplicidade, primeira consulta de 60 minutos e retorno de 30 minutos, além de atualização automática.
- **Supabase:** migrations `20261209210000_sad_partner_list_and_remark_by_id.sql` e `20261209211000_sad_partner_cancel_by_id.sql` aplicadas com `success=true`. RPCs `sad_partner_appointments_for_edge`, `sad_partner_reschedule_by_id_for_edge`, `sad_partner_cancel_by_id_for_edge`; validação de token revogável e escopo de profissional; locks transacionais, histórico e bloqueios preservados. **Grants confirmados:** `anon=false`, `authenticated=false`, `service_role=true` para as três novas RPCs.
- **Edge Function:** `sad-juliana-booking` versão 7 ACTIVE, com ações `list`, `reschedule_by_id` e `cancel_by_id`; sem disponibilizar `service_role` no cliente.
- **Testes:** inspeção estática de caminhos e permissões executada; teste automatizado atualizado em `tests/unit/sad-partner-booking-management.test.ts`. Build, testes de UI no navegador e testes funcionais reais de remarcação/cancelamento **não executados nesta etapa**, não declarar homologado. Publicação da interface no Cloudflare ainda não verificada.

## 09/12/2026 — Faltosos SAD: roteamento administrativo separado da busca ativa CAPO

- **Decisão:** falta na segunda-feira de paciente SAD da Juliana não integra o fluxo geral de busca ativa do CAPO. É uma pendência administrativa do SAD, em registro privado isolado.
- **Registro de falta:** a ação interna `update_sad_juliana_status_for_interface(...,'faltou')` atualiza `private.sad_external_appointments`; trigger `trg_sad_absence_route` ativo insere idempotentemente uma pendência em `private.sad_absence_followups`. Trigger de auditoria `trg_sad_external_audit` foi preservado.
- **Encaminhamento:** a própria página do link autorizado apresenta seção `Faltosos SAD — providências do Administrativo`, lista pendentes com nome e data, e ações `Registrar contato` ou `Agendar novamente`. Não há senha/código extra nem inserção em `public.patients` ou fila de busca ativa CAPO.
- **Novo agendamento:** usa o núcleo `sad_book_core`, segue segundas-feiras, grade de 30 minutos, duração de 60 para primeira consulta/30 para retorno, trava transacional e bloqueios oficiais. Falta original permanece como `faltou` e pendência passa a `reagendado`. A marcação de contato modifica apenas a pendência administrativa; não afirma envio automático de mensagem.
- **Infra real:** migration `20261209212500_sad_absence_followup_routed_to_partner.sql` aplicada com `success=true`; Edge `sad-juliana-booking` versão 8 ACTIVE. RPCs `sad_absences_for_edge`, `sad_absence_contact_for_edge` e `sad_absence_rebook_for_edge` são `service_role` apenas (anon/authenticated EXECUTE=false). Nenhum paciente real foi criado para teste; contagem de faltosos no momento da auditoria: 0.
- **Teste e homologação:** testes de contrato adicionados (`tests/unit/sad-absence-routing.test.ts`); trigger/grants verificados no banco. Teste funcional real com marcação de falta, visibilidade no link, reagendamento e publicação Cloudflare ainda **pendente**. Nenhuma notificação WhatsApp/e-mail é enviada automaticamente nesta etapa.

## 09/12/2026 — Regra de duração SAD alterada: todas as consultas 30 minutos

- **Decisão vigente:** para Juliana/SAD às segundas-feiras, primeira consulta e retorno ocupam **um único horário oficial de 30 minutos**; a regra anterior de 60 minutos para primeira consulta está substituída. A grade oficial CAPO permanece a fonte dos horários disponíveis, sem alterar a duração de outras especialidades CAPO.
- **Backend:** migration `20261209214500_sad_all_appointments_30_minutes.sql` aplicada com sucesso ao Supabase. `private.sad_book_core` reserva exatamente 30 minutos para ambos os tipos, mantendo os locks contra duplicidade, bloqueios, vínculos, histórico e auditabilidade. Confirmação no banco: `v_minutes:=30` e `v_end:=p_start+interval '30 minutes'` presentes; EXECUTE de `anon` e `authenticated` continua negado.
- **Interface:** `SadPublicBooking.tsx`, `SadPartnerAppointments.tsx`, `SadAbsenceFollowups.tsx`, `SadJulianaAgendaPanel.tsx` e a tela de gestão legada `SadAppointmentManage.tsx` atualizadas para selecionar apenas um bloco de 30 minutos, com textos de 30 minutos nas duas modalidades. Inclui novos agendamentos, retornos, remarcações e reagendamento de faltosos.
- **Dados existentes:** consulta de contagem no início da mudança indicou 0 agendamentos SAD; não foi necessária migração de horários já reservados.
- **Testes:** contratos atualizados em `tests/unit/sad-booking-duration.test.ts` e `tests/unit/sad-external-booking-contract.test.ts`. Teste automatizado, build e homologação no link Cloudflare ainda não executados/verificados; não declarar interface publicada.

## 09/12/2026 — Regra visual do futuro PDF de Nutrição SAD

- **Solicitação:** para o PDF de Nutrição dos pacientes externos SAD da Juliana, remover integralmente o cabeçalho/timbre composto CAPO e apresentar **somente a logo oficial da Prefeitura de Pouso Alegre**, já usada na identidade documental do CAPO.
- **Escopo estrito:** manter intactos os PDFs atuais dos pacientes CAPO, o gerador `src/lib/pdf/nutrition-document-pdf.ts`, demais relatórios, agendas e permissões. NÃO aplicar substituição global do `capo-document-brand.ts`.
- **Verificação de código:** o PDF nutricional CAPO atual incorpora um JPEG composto (logo/timbre) por `getCapoDocumentLogoJpeg()` e texto adicional de cabeçalho. **Ainda não existe gerador de PDF nutricional SAD específico** no fluxo externo; logo municipal isolada precisa ser localizada/extraída do ativo oficial, sem usar o timbre CAPO inteiro. Não afirmar alteração implantada até gerar e conferir PDF SAD próprio.
- **Critérios de aceite:** apenas logo da Prefeitura no topo do PDF SAD; sem logo CAPO, sem título de cabeçalho CAPO; identificação do paciente SAD por nome/CMS e nutricionista; nenhuma referência a número CAPO; manter documento separado sem cadastrar pacientes externos em `public.patients`.

## 09/12/2026 — Nome correto do parceiro: Serviço de Estomaterapia

- **Correção solicitada:** parceiro externo da agenda da Juliana se chama **Serviço de Estomaterapia**, não SAD. O nome foi atualizado nas telas de agendamento, lista de pacientes, faltosos, contatos e mensagem de convite. O atendimento continua sendo Nutrição com Juliana, sem alterar profissional, horários e duração.
- **Novo endereço canônico:** `https://caposistema.pages.dev/agendamento-estomaterapia#<token-ativo>`. O antigo `/agendamento-sad#<mesmo-token>` permanece aceito como rota legada para evitar interrupções. O token HASH não foi alterado, revogado nem reemitido; não é recuperável em texto pelo banco. Para reutilizá-lo, alterar apenas o caminho do endereço guardado.
- **Backend:** migração `20261209180000_estomaterapia_partner_label.sql` aplicada; `private.sad_partner_links.partner_label` agora tem padrão `Serviço de Estomaterapia` e o registro ativo foi renomeado. Verificado em SQL que o vínculo ativo segue habilitado, não revogado, com hash do token preservado. Nomes internos de RPC/tabelas mantidos para não gerar regressões.
- **Segurança e escopo:** nenhuma mudança em agendamentos, RLS, bloqueios, auditoria, cadastros de pacientes, funções Edge ou duração de 30 minutos. A identidade visual CAPO na interface também foi preservada; PDF SAD segue regra independente já registrada.
- **Homologação:** código alterado na branch `main`; testes estáticos de contrato de rota/mensagem atualizados. Publicação Cloudflare e teste funcional dos dois caminhos ainda não confirmados nesta manutenção.

## 09/12/2026 — Correção cirúrgica: identificação de pacientes Estomaterapia e PDF pendente

- **Solicitação:** não exibir pacientes externos da Juliana como “SAD”, mas como **“Estomaterapia”**; manter a separação em relação aos pacientes CAPO. PDF de Nutrição Estomaterapia deve seguir padrão previamente aprovado, somente com logo isolada da Prefeitura (sem cabeçalho CAPO).
- **Aplicado no código:** etiquetas, títulos, confirmações e comprovante legados em `SadJulianaAgendaPanel.tsx` e `SadAppointmentManage.tsx` ajustados para Estomaterapia. Telas do link público/parceiro e cadastro do parceiro já haviam sido renomeados no bloco anterior. Nomes internos de componentes, RPC e tabelas continuam `sad_*` por compatibilidade; nunca usar como rótulo visível.
- **Banco:** migração `20261209181500_estomaterapia_appointment_display.sql` aplicada com sucesso: novos bloqueios administrativos externos serão descritos como `Estomaterapia — horário reservado; gestão pelo fluxo Estomaterapia`. Sem reescrever descrições de agendamentos históricos. Confirmado SQL: função atual contém novo rótulo e continua sem EXECUTE para `anon`/`authenticated`.
- **PDF:** gerador próprio do PDF Estomaterapia ainda **não implementado**; o módulo de Nutrição CAPO usa `public.patients` e timbre composto. Não alterar `nutrition-document-pdf.ts` globalmente nem declarar geração de PDF Estomaterapia operacional. Quando implementado, deverá usar nome/CMS externos e somente logo municipal isolada; preservar segurança e não migrar pacientes.
- **Verificação pendente:** build/testes automatizados e publicação da interface Cloudflare não confirmados nesta etapa.

## 09/12/2026 — Implementação isolada: PDF de Nutrição por origem do paciente

- **Regra:** paciente cadastrado no CAPO continua gerando PDF oficial pelo módulo Nutrição existente (`NutritionPage.tsx` → `buildNutritionDocumentPdf(officialDocument)`). Paciente externo da **Estomaterapia** é identificado pelo vínculo com `private.sad_external_appointments` / `private.sad_external_patients` e abre formulário/documento próprio na agenda interna da Juliana; jamais por comparação apenas do nome e sem criar `public.patients`.
- **Backend aplicado:** `20261209233000_estomaterapia_nutrition_isolated_plan.sql` com tabela privada `private.estomaterapia_nutrition_plans`, RLS, sem acesso direto `anon` ou `authenticated`, funções RPC autenticadas de consulta e salvamento (`get_estomaterapia_nutrition_for_interface`, `save_estomaterapia_nutrition_for_interface`), autorização restrita à identidade profissional ativa da Juliana e ao ambiente CAPO autorizado. Dados de plano alimentar separados por paciente externo, com identificação de autor da atualização.
- **Interface implementada:** `EstomaterapiaNutritionPlan.tsx`, aberta na agenda da Juliana via botão `Plano alimentar / PDF` em `SadJulianaAgendaPanel.tsx`; campos alimentares de digitação livre, salvamento explícito, sem emitir PDF enquanto alterações não estiverem salvas. A RPC devolve dados identificadores associados ao ID real do atendimento Estomaterapia.
- **PDF implementado:** `estomaterapia-nutrition-pdf.ts` reutiliza o compositor nutricional apenas por opção explícita. A logo isolada da Prefeitura é extraída **em memória** da região municipal (x=1010,y=0,w=438,h=194) de `src/assets/capo-timbre-oficial.png`, após validar resolução original 1448×231; sem cabeçalho/timbre CAPO e sem número CAPO. O modo CAPO, invocado sem opção, preserva o cabeçalho e a identificação originais. PDF Estomaterapia gerado para download local; **não há persistência do arquivo PDF no Storage** (apenas plano salvo no banco).
- **Verificação:** a migration foi aplicada (`success=true`); consultas físicas confirmaram RLS ativada e EXECUTE negado para `anon` em ambas RPCs. Testes de contrato adicionados em `tests/unit/estomaterapia-nutrition-routing.test.ts`, mas **não foram executados neste ambiente**, assim como build e ensaio navegador. A publicação Cloudflare e geração real do PDF ficam pendentes de conferência antes da homologação final.
- **Não alterados:** agenda, bloqueios, pacientes CAPO, vínculo familiar, PDF original CAPO, autenticação e Edge Function do link externo.

## 10/12/2026 — Correção cirúrgica geral: comparecimento x falta na Psicologia Familiar/Cuidador

- **Diagnóstico real sem alterações de pacientes:** Vinicius é familiar vinculado e não paciente CAPO, tem consultas anteriores confirmadas e uma consulta em 04/12 registrada `faltou`, sem próximo agendamento; a fila já estava em `scheduled`. O frontend anterior só permitia retorno a partir de `confirmado`/`realizado`, ficando sem caminho para remarcação administrativa depois da falta. Não há evidência de que o problema derive do fluxo externo Estomaterapia.
- **Regra mantida em todo CAPO:** paciente CAPO faltoso usa o fluxo geral existente `patient_no_show_followups`/remarcação administrativa, sem alterar rotinas de atendimento realizado. Familiares/cuidadores faltosos passam a ter fluxo equivalente na área **Faltosos**, **não** na primeira consulta nem no retorno por comparecimento. O profissional segue responsável pelo retorno de atendimento efetivamente confirmado/realizado; o administrativo remarca a falta no mesmo psicólogo da origem. O agendamento externo Estomaterapia conserva seu fluxo independente.
- **Backend aplicado**: `20261210170000_family_no_show_admin_rebooking.sql`, tabela privada `private.capo_family_no_show_followups` e trigger automático sobre consultas familiares com `attendance_status='faltou'`; backfill das faltas existentes sem modificar a tabela de consultas. RPCs autorizadas `get_family_no_shows_for_interface()`, `contact_family_no_show_for_interface(uuid,text)`, `rebook_family_no_show_for_interface(uuid,timestamptz)`. Remarcação valida sessão administrativa, contexto do paciente vinculado, familiar ainda vinculado, mesmo profissional, inexistência de retorno ativo posterior, vaga oficial e trava transacional; cria novo agendamento ligado à falta por `rescheduled_from_id`, preserva a falta e atualiza o vínculo da fila ao novo agendamento. Não altera status histórico para presença.
- **Frontend**: componente `FamilyNoShowsPanel.tsx` integrado à tela geral `NoShowsPage.tsx` para admin/AO, oferecendo registro de contato, consulta de vagas e remarcação. `FamilyAgendaBookingPanel.tsx` detecta `faltou`, informa o fluxo correto e encaminha à tela Faltosos, impedindo reintrodução na fila inicial. Compatível com qualquer psicólogo autorizado, não hardcoded para Scheilla.
- **Verificação SQL:** backfill encontrou 5 faltas familiares, incluindo Vinicius `pendente`; status da consulta original permaneceu `faltou`, nenhum futuro para ele foi criado; RLS habilitada e `anon` não pode executar a RPC de remarcação. Consulta apenas de leitura; nenhuma remarcação real foi disparada.
- **Testes:** `tests/unit/family-no-show-admin-flow.test.ts` criado. Execução automatizada, build frontend, validação em sessão autorizada e publicação Cloudflare ainda precisam ser confirmados; não declarar homologação funcional plena.

## 10/12/2026 — Auditoria de homologação de remarcação após falta (parcial)

- **Escopo:** fluxo geral de faltosos familiares na Psicologia, aplicado a qualquer profissional autorizado; CAPO padrão e Estomaterapia preservados.
- **Correção adicional durante a auditoria:** a RPC `get_family_agenda_booking_context_for_interface` selecionava atendimento histórico confirmado antes de falta posterior. Corrigida por `20261210174500_family_booking_context_latest_missed.sql`, migration aplicada `success=true` e contrato físico conferido; prioriza consulta agendada futura e, no restante, a ocorrência mais recente incluindo `faltou`.
- **Conferência real sem inserir/alterar registros:** 5 ocorrências familiares constam na tabela de faltosos. Durante a auditoria, Vinicius já estava `reagendado`; a consulta de falta de 04/12 permanece `faltou`. Há um novo atendimento **11/12/2026 às 08:10**, com Scheilla e `rescheduled_from_id` vinculado à consulta faltosa, em situação `agendado`. A auditoria não criou essa consulta.
- **Segurança:** RPC de remarcação continua sem EXECUTE para `anon`; RLS de followups ativada.
- **BLOQUEIO DE HOMOLOGAÇÃO PLENA:** GitHub Actions `npm run build` reportou `failure` em `main` no commit documental anterior `76579722`, após a manutenção `ea0405b6` e no ajuste `d47d69d2`. Logs de job indisponíveis (erro 404). Assim não é possível afirmar build aprovado ou frontend publicado/homologado. A validação do fluxo de remarcação no banco é positiva para o caso já existente, mas ainda falta build verde, ensaio funcional de interface autorizada e confirmação do deploy.
- **Preservação:** não alterar o retorno recém-criado, a falta original nem os dados de pacientes. Investigar e corrigir o build de forma estritamente cirúrgica antes da homologação total.

## 10/12/2026 — 🟢 HOMOLOGAÇÃO FUNCIONAL E ENCERRAMENTO: faltosos familiares

- **Declaração da responsável:** fluxo testado em uso real, aprovado e autorizado para homologação e fechamento em 10/12/2026.
- **Escopo encerrado:** correção cirúrgica transversal do fluxo de remarcação administrativa após falta de Familiar/Cuidador da Psicologia, inclusive na agenda mista de Scheilla. Comparecimento: retorno pelo profissional. Falta: tratamento pelo Administrativo na área Faltosos; não confirmar indevidamente presença e não reiniciar primeira consulta.
- **Verificações físicas já documentadas:** cinco faltas familiares no controle privado; Vinicius com falta original preservada e novo agendamento vinculado para 11/12/2026, 08:10, mesma profissional; regras de acesso e RLS preservadas. O usuário confirmou teste funcional e solicitou fechamento. **Não foram feitos novos agendamentos nem alterações de pacientes para este encerramento.**
- **Status:** 🟢 **HOMOLOGADO FUNCIONALMENTE PELA RESPONSÁVEL — MANUTENÇÃO ENCERRADA.** Não reabrir sem evidência de nova falha.
- **Ressalva técnica independente:** o GitHub Actions `npm run build` reportou falhas em execuções consultadas; isso não é comprovante de build/deploy aprovado. A pendência de CI deve ser tratada separadamente como manutenção de infraestrutura e **não invalidar nem reabrir automaticamente** o aceite funcional relatado pela responsável.

## 11/12/2026 — Manutenção cirúrgica: janela de continuidade da Scheilla não fecha após tentar remarcar

- **Relato:** Scheilla iniciou atendimento, tentou remarcação e a janela permanecia exibida após OK.
- **Diagnóstico em leitura:** código `AgendaPage.tsx` mantém a janela aberta quando a RPC de remarcação retorna erro; o fluxo de remarcação pressupõe retorno futuro preexistente. No banco, atendimento familiar da Scheilla às 08:10 em 11/12 consta `confirmado`, mas sem novo retorno posterior; portanto a tentativa de remarcar não tem consulta futura a alterar. Correlação plausível com o relato; sem reprodução do clique em sessão autenticada, não declarar causa definitiva.
- **Correção cirúrgica:** `AgendaPage.tsx` passa a exibir mensagem explícita quando não existe retorno futuro e sugere programar retorno por Semanal, Quinzenal ou Data específica. Botão **OK — Fechar janela** sempre disponível no diálogo de continuidade após a operação, inclusive em erro, vinculado ao `closeContinuity()` que limpa estados e oculta a janela. Solicitação administrativa bem-sucedida já fecha automaticamente, comportamento preservado.
- **Proteções:** não alterar confirmação de presença, consulta antiga, agendamento futuro, regras RPC, RLS, histórico ou fluxo de outras especialidades. Não disparado agendamento real.
- **Validação:** teste de contrato `tests/unit/scheilla-continuity-dialog-close.test.ts` incluído. Build, teste automatizado e publicação da interface ainda não confirmados. **Aguardando teste real e homologação da responsável** (quando ela disser homologar, registrar encerramento no Documento Base).

## 11/12/2026 — Correção pontual: CAPO Nutrição Juliana, urgência 14/12

- **Relato comprovado:** operação de agenda mostrou sucesso, mas não liberou agendamento CAPO. No Supabase havia `agenda_exceptions` `atendimento_extra` criado em 11/12 para 14/12/2026 **08h10–09h10**, sem novo agendamento CAPO. Causa: `get_available_appointment_slots` ocultava todas as segundas-feiras da Juliana por link Estomaterapia ativo; `private.sad_guard_capo_booking` vetava a inserção mesmo com exceção CAPO legítima. Mensagem de sucesso correspondia ao registro da abertura extraordinária, não ao agendamento.
- **Correção cirúrgica aplicada no banco:** `supabase/migrations/20261211163500_capo_juliana_monday_urgent_exception.sql` (aplicação confirmada `success=true`), com tabela privada, RLS e sem grants diretos, vinculando exclusivamente a exceção ID `d04084d4-a5ce-4a31-8841-9157c475e3c3`. Vagas internas de segunda somente dentro de exceção explicitamente reservada ao CAPO, com verificação contra agenda externa; trigger CAPO permite inserção apenas dentro dos limites da exceção, preservando regra de exclusividade para todas as demais segundas. Oferta externa exclui a janela CAPO para evitar dupla reserva.
- **Conferência SQL:** 1 exceção CAPO autorizada para a data; existe 1 agendamento CAPO anterior às 13h10 (preservado); 0 agendamentos externos da data no momento da verificação. `private.sad_available_slots` devolve apenas horários externos a partir de 13h40 (não inclui 08h10–09h10); verificadas as três RPCs/funções corrigidas e RLS sem SELECT para authenticated na alocação interna.
- **Não realizado:** nenhum novo agendamento de paciente foi inserido, pois a identidade do paciente urgente não foi informada; apenas liberada a janela previamente cadastrada. A primeira consulta de Nutrição continua obedecendo 60 minutos (dois blocos de 30); retorno, regra própria. A programação oficial exige sessão autenticada e contexto CAPO.
- **Teste contratual adicionado:** `tests/unit/capo-juliana-monday-urgent-exception.test.ts`. Build, deploy do frontend e teste em sessão autenticada ainda não confirmados. Aguardar teste real e comando "homologar" da responsável para registrar encerramento no Documento Base.

## 11/12/2026 — 🟢 HOMOLOGAÇÃO E ENCERRAMENTO: urgência Nutrição CAPO em 14/12

- **Aceite expresso da responsável:** “homologado e agendado”. Teste real realizado pela responsável com agendamento efetivado via sistema.
- **Escopo homologado:** liberação cirúrgica da janela CAPO excepcional em 14/12/2026, das 08h10 às 09h10, na agenda da nutricionista Juliana Teixeira Rios Camargo, mantendo reserva das demais vagas de segunda-feira para a Estomaterapia.
- **Resultado:** 🟢 **HOMOLOGADO FUNCIONALMENTE E AGENDADO — MANUTENÇÃO ENCERRADA**.
- **Proteções:** manter separação CAPO/Estomaterapia, horários previamente ocupados, duração de primeira consulta de Nutrição, RLS, auditoria e dados históricos. Nenhuma nova alteração técnica realizada neste encerramento.
- **Observação:** a aprovação funcional é declaração da responsável após teste no sistema; eventuais problemas de build/CI ou publicação não são certificados por este aceite e ficam em trilha técnica independente. Não reabrir esta manutenção sem nova falha comprovada.

## 11/12/2026 — Correção cirúrgica: Odontologia de Ilton invisível ao Administrativo

- **Relato:** as duas solicitações odontológicas emitidas por Ilton em 11/12 não apareciam em **Odontologia → Encaminhamentos recebidos**.
- **Causa física comprovada:** `get_dentistry_referrals_for_interface` filtrava, apenas para Administração, `r.document_pdf_path IS NOT NULL AND r.document_pdf_generated_at IS NOT NULL`. Os dois encaminhamentos reais estavam em `pending_approval`, com eventos `issued` válidos, mas sem PDF. Portanto não chegavam à consulta administrativa até o PDF ser gerado, apesar de já terem sido emitidos.
- **Correção de backend aplicada:** `20261211190500_dentistry_admin_show_pending_pdf.sql`, migration `success=true`. Administrador/AO passa a consultar imediatamente todas as solicitações odontológicas autorizadas no contexto, inclusive sem PDF, mantendo filtros de paciente, emissor, status, ambiente, sessão, termo e privilégio. A RPC `manage_dentistry_referral_for_interface` **continua exigindo o PDF** para ações `start` e `complete`; sem liberar processamento irregular.
- **Correção de interface:** `src/features/dentistry/DentistryPage.tsx` reconhece perfis administrativos acumulados (`accessContext.roles`, em vez de apenas `primary_context`), mostra pendência de PDF no item selecionado, desabilita iniciar quando `documentState.pdf_available=false` e informa que médico emissor deve gerar o PDF antes do processamento.
- **Verificação read-only após aplicação:** a condição antiga de filtragem de PDFs desapareceu da RPC de listagem; a guarda de PDF da RPC de processamento permaneceu; os dois encaminhamentos de Ilton continuam gravados e sem PDF, sem mudanças de situação. Nenhum agendamento ou dado clínico foi alterado.
- **Teste contratual:** `tests/unit/dentistry-admin-pending-pdf-visibility.test.ts` incluído. Não há comprovação de teste de interface em conta AO, build verde ou deploy. **Aguardando teste real e comando “homologar” para encerramento.**
- **Regra de homologação:** quando a responsável disser “homologar”, é declaração de teste já realizado e autorização para registrar **HOMOLOGADO E ENCERRADO** no Documento Base, sem pedir novo teste.

## 11/12/2026 — Continuidade da correção: erro de contrato em Odontologia recebido pelo Administrativo

- **Evidência da interface real:** após corrigir o filtro de PDF, a tela do Administrativo passou a mostrar **“Resposta inválida de get_dentistry_referrals_for_interface: event_id deve ser texto não vazio.”** e nenhuma solicitação, mesmo com filtro `pending_approval`.
- **Causa confirmada:** a RPC `get_dentistry_referrals_for_interface` construía `history` com `event_type,previous_status,new_status,detail,created_at,actor`. O parser em `src/lib/supabase/rpc.ts` exigia `event_id,event_type,from_status,to_status,detail,actor_name,actor_role,created_at`. Erro de contrato entre frontend e backend, **não falha do operador**.
- **Correção cirúrgica aplicada:** migration `supabase/migrations/20261211194500_dentistry_event_contract_admin_list.sql`, aplicada com `success=true` ao Supabase, passando a emitir `event_id` real, `from_status`, `to_status`, `actor_name` e `actor_role=null` sem alterar os eventos históricos, seus status ou os atendimentos. Mantido o ajuste anterior que lista encaminhamentos sem PDF e mantém a barreira de PDF para começar/concluir.
- **Conferência SQL read-only:** ambos os encaminhamentos de Ilton em 11/12 (`3e91d1c4...` e `48efc406...`) permanecem em `pending_approval`, `pdf=false`, com evento `issued` e `event_id`, `actor_name`, `from_status`, `to_status`, `actor_role` válidos no novo formato.
- **Status:** 🟡 correção backend aplicada e conferida tecnicamente. **Aguardando teste da tela autenticada e homologação expressa;** não afirmar que foi validada em produção pelo operador. Nenhuma solicitação ou dado de paciente modificado.

## 11/12/2026 — Gestor titular autorizado a gerar PDF de encaminhamento odontológico emitido pelo médico

- **Solicitação expressa:** permitir que a usuária `daniele`, papel `administrador` confirmado no Supabase, gere o PDF dos encaminhamentos odontológicos previamente emitidos pelo médico Ilton, sem adulterar autoria.
- **Correção cirúrgica aplicada no Supabase:** migration `supabase/migrations/20261211200500_dentistry_titular_pdf_generation.sql`, aplicação `success=true`. A RPC `register_dentistry_pdf_for_interface` e política de inserção em storage `private.capo_storage_document_access` permitem agora o papel **administrador**, além do médico efetivamente emissor; **não** liberam o perfil administrativo_operacional para geração. Preservados verificação de sessão, aceite do termo, profissional emissor autorizado, contexto do paciente, caminho `dentistry/<referral_uuid>/...`, extensão PDF, arquivo existente, status permitido e evento auditável `pdf_generated` com `actor_account_id` real. O responsável por gerar fica em `document_pdf_generated_by`.
- **CRM original do médico:** `get_dentistry_referral_document_for_interface` retorna `requesting_professional_registration` consultado no cadastro do **médico que criou o encaminhamento**, não do gestor. Em 11/12, o cadastro do Ilton continha `CRM-MG75071`.
- **Interface:** `src/features/dentistry/DentistryPage.tsx` oferece **“Gerar PDF como gestor titular”** em Odontologia → Encaminhamentos recebidos quando usuário possui papel administrador e backend autoriza gestão. A geração consulta documento e CRM oficiais; recusa novo arquivo se já houver PDF vinculado; mantém dados originais do encaminhamento e marca o PDF como gerado administrativamente por identidade real do gestor, sem simular emissão/assinatura médica. Médicos continuam podendo gerar os próprios PDFs.
- **Conferência técnica read-only:** permissão de administrador presente na função de registro, no storage e na RPC de documento; dois encaminhamentos odontológicos do Ilton continuam pendentes e ainda sem PDF, preservados; nenhuma situação foi alterada.
- **Teste contratual adicionado:** `tests/unit/dentistry-titular-pdf-permission.test.ts`. **Teste em sessão autenticada, build, deploy e homologação ainda pendentes**. Não encerrar até declaração “homologar”.
- **Alerta de governança:** a geração administrativa de PDF representa a reprodução documental de encaminhamento médico já emitido; **não é nova prescrição nem assinatura médica**, portanto deve manter nome e registro do médico emissor e identidade/auditoria do gerador.

## 11/12/2026 — PDF odontológico: usuária informa que não gera (pendência aberta)

- **Relato:** após habilitação do gestor titular e tentativa real, usuária informou “não gera”.
- **Inspeção read-only do Supabase:** ambas as solicitações odontológicas de Ilton, Jerusa e Rita, permanecem com `document_pdf_path=NULL`, `document_pdf_generated_at=NULL` e **zero objetos** no bucket `capo-documents` em `dentistry/<referral_id>/`. Não há evidência de geração/upload realizado em nenhuma dessas solicitações.
- **Revisão:** a permissão titular de registro e storage da migration `20261211200500_dentistry_titular_pdf_generation.sql` está aplicada. Foi identificado também erro de frontend no pós-sucesso: a UI colocava diretamente o resultado da RPC `register_dentistry_pdf_for_interface` no estado do documento; o JSON de registro não possui `pdf_available`, portanto, mesmo após sucesso, a UI continuaria mostrando “Gerar PDF” em vez de “Visualizar/Baixar”. Corrigido em `src/features/dentistry/DentistryPage.tsx`: reconsulta o documento para definir o estado correto, ou mostra estado confirmado localmente. **A causa da ausência de upload no caso atual não está comprovada**; pode envolver versão da interface, falha de upload, erro de sessão ou erro no cliente.
- **Publicação/CI:** workflow `Validate production build` no GitHub falhou para commits `8dc9470...` e `c3d0024...`. O histórico disponível não expôs logs de build (consulta de logs retornou 404). Sem comprovação de deploy atualizado da interface Cloudflare; portanto **não declarar problema resolvido em produção**. A implementação depende de CI/build e publicação confirmadas antes de revalidar funcionalmente o botão.
- **Segurança:** sem novas permissões amplas; não alterou documento, solicitação médica, nome do emissor, CRM, status, pacientes ou RLS. **Pendente** identificar erro exato de sessão/deploy, publicar frontend e testar upload/registro/visualização com conta de gestor titular; aguardar homologação da responsável.

## 11/12/2026 — Odontologia: clique em “Gerar PDF” sem resposta (investigação em curso)

- **Relato confirmado:** gestora titular clica em “Gerar PDF” e não ocorre ação visível.
- **Verificação de dados:** ambos os encaminhamentos de Ilton (Jerusa e Rita) continuam em `pending_approval`, com campos de PDF nulos e nenhum objeto no storage `capo-documents/dentistry/<id>/`. Não afirmar que PDF foi gerado.
- **Causa visual demonstrável no código:** `generatePdf` possuía `return` silencioso quando a guarda falhava, não envolvia o fluxo inteiro em `try/catch/finally`, e apresentava o estado de erro/progresso apenas no rodapé da página (fora do painel do botão). Essa implementação podia aparentar clique sem efeito tanto em exceção JavaScript como em feedback fora do campo de visão.
- **Mitigação no frontend (`604568d...`):** troca dos retornos silenciosos por feedback textual, indicação imediata “Verificando encaminhamento e autorização…”, captura de falhas inesperadas com `try/catch/finally`, estado `busy` restaurado e feedback `role=alert` dentro do painel do documento. Mantidos requisitos de autenticação/autorização e CRM médico.
- **Bloqueio operacional ainda vigente:** workflow GitHub `Validate production build` segue **falhando** (inclusive para commit `604568d...`). Não foi possível obter log/confirmar deploy Cloudflare; não declarar correção publicada ou funcionamento homologado. Exige diagnóstico da falha de build e confirmação de publicação no ambiente real. Teste em sessão autorizada ainda não executado.
- **Sem alterações nos encaminhamentos, nos objetos de storage, nas permissões do banco, no profissional emissor ou nos dados dos pacientes nesta etapa.**
- **Status:** 🔴 não resolvido em produção; intervenção de interface comprometida no GitHub e pendente de publicação/teste. Aguardar evidência de funcionamento e comando `homologar` para encerrar.

## 11/12/2026 — Correção solicitada: botão odontológico sem resposta e build bloqueado

- **Usuária solicitou “corrija”** para a pendência do botão de geração de PDF do gestor titular, que não executava ação aparente.
- **Código atualizado no main:** `src/features/dentistry/DentistryPage.tsx`, commit `604568d6294187d5e9b656ea7eb76d6550f2debf`. O fluxo `generatePdf` agora apresenta resposta imediata ao clique, trata ausência de privilégio e de serviço RPC sem retornos silenciosos, protege toda a operação com `try/catch/finally`, e informa erro ou sucesso dentro do painel do documento em `role=alert`. O comportamento anterior apresentava feedback apenas ao final da página e encerrava silenciosamente em situações não previstas.
- **CI instrumentado:** workflow `.github/workflows/validate-build.yml` atualizado, commit `116c1931fdc68ff372fae9b51156be14c5dfe710`, para capturar `npm ci` e `npm run build` em logs e enviar artefatos de diagnóstico mesmo em falha.
- **Bloqueio:** o novo workflow `48852424880` também terminou em `failure`, e o GitHub devolveu `steps:null`, `logs_url:null`, sem artifacts; tentativa de buscar os logs resultou `BlobNotFound 404`. Portanto a falha de CI **não foi identificada ou corrigida**, e não foi possível verificar publicação no Cloudflare. Não afirmar deploy, funcionamento ou homologação.
- **Supabase:** ambos encaminhamentos odontológicos de Ilton seguem sem PDF e sem objeto no storage no momento da última inspeção; não foram alterados por esta correção de código.
- **Pendência técnica prioritária:** inspecionar no GitHub Actions web o erro do run `48852424880` (etapa de setup/runner/npm/build), corrigir raiz, obter build verde, confirmar deploy Cloudflare e testar fluxo real do gestor titular. Acesso atual não permite essas verificações completas.
- **Status:** 🔴 **MANUTENÇÃO ABERTA — NÃO HOMOLOGADA**.

## 11/12/2026 — CI: diagnóstico adicional de falha anterior ao runner

- **Evidência obtida por API GitHub:** `GET /repos/danielecarvalho45/caposistema/actions/runs/48852424880/jobs` mostra o job `npm run build` com `runner_id=0`, `runner_name=""`, `steps=[]`; criação às `2026-12-11T18:54:27Z` e conclusão com falha às `18:54:29Z`. O workflow está `active`, mas não foi observado runner/nenhuma etapa executada.
- **Diagnóstico:** a execução falha **antes da compilação**, por impedimento no provisionamento/execução do GitHub Actions; sem evidência de erro de código TS, Vite ou `npm ci`. `fetch_workflow_job_logs` responde `BlobNotFound 404`; nenhum artifact foi gerado mesmo após instrumentação.
- **Próxima ação operacional necessária:** examinar o banner/erro da execução no GitHub Actions (permissões, limite/uso de Actions ou indisponibilidade do runner) e restabelecer a capacidade de iniciar jobs; depois executar build real e confirmar integração e deploy Cloudflare. Não modificar produção nem prometer deploy enquanto não houver runner.
- **Não homologado:** correções do botão PDF continuam no código, mas funcionalidade no site não foi validada.

## 11/12/2026 — Continuidade cirúrgica do PDF odontológico (gestor titular)

- **Demanda:** correção funcional do fluxo de documento dos encaminhamentos já existentes de Ilton, sem novo encaminhamento e sem alterar dados de pacientes.
- **Backend revisado:** `register_dentistry_pdf_for_interface` admite role `administrador`; `private.capo_storage_document_access` admite upload pelo administrador para encaminhamento médico válido e ativo; `get_dentistry_referral_document_for_interface` fornece registro do médico emissor. Contexto de paciente `capo_assert_patient_write_context` é isolamento de homologação e não exige reabertura de atendimento do paciente. Sem nova mudança de permissão, trigger ou RLS.
- **Frontend previamente corrigido:** `generatePdf` apresenta progresso, erro e resultado dentro do painel; guarda de função não permanece silenciosa; após registro, reconsulta PDF para alterar UI para visualizar/baixar.
- **Correção complementar no main (`0d6c8d00c378a3dab542329fb239e1e73faf1f5b`):** `openPdf` pré-abre a aba ainda dentro do clique, antes de consultas assíncronas, para evitar bloqueio pelo navegador; erro de pop-up informado; download pelo link temporário com `download`; execução envolvida em `try/catch/finally` para nunca deixar interface travada em `busy`. Teste contratual incluído `tests/unit/dentistry-pdf-visualization-regression.test.ts`.
- **Restrição diagnosticada:** GitHub Actions job `48852424880` falhou com `runner_id=0`, `steps=[]`, sem logs, antes de `npm ci` e `vite build`. **Importante:** GitHub Actions CI e Cloudflare Pages são serviços distintos; falha do CI **não comprova por si só** que o Cloudflare deixou de publicar. Não foi possível verificar release real do Cloudflare Pages com ferramentas atuais. Não afirmar bloqueio de deploy como fato confirmado, nem compilação verde.
- **Estado dos dados na última consulta:** solicitações de Jerusa e Rita seguem pendentes sem PDF vinculado; nenhum agendamento/encaminhamento médico foi recriado, editado ou cancelado.
- **Situação:** 🟡 correções backend e frontend no main; 🔴 **geração pelo gestor titular no site ainda não comprovada** por teste autenticado nem publicação verificada. Não homologar ou encerrar sem relato de sucesso.

## 11/12/2026 — Causa definitiva identificada: upload PDF odontológico rejeitado por permissão do helper RLS

- **Evidência real enviada pela gestora titular:** ao clicar **Gerar PDF como gestor titular**, interface apresentou `permission denied for function capo_storage_document_access` (print da página `Odontologia → Encaminhamentos recebidos`).
- **Causa confirmada no catálogo PostgreSQL:** `private.capo_storage_document_access(text,text)` estava com `proacl={postgres=X/postgres}`, `has_function_privilege('authenticated',...,'EXECUTE')=false`, embora a política ativa `storage.objects.capo_documents_authenticated_insert` invoque explicitamente `private.capo_storage_document_access(name,'insert')`. O `REVOKE ALL ... FROM PUBLIC,anon,authenticated` introduzido na migration `20261211200500_dentistry_titular_pdf_generation.sql` removeu a execução necessária à própria política RLS, bloqueando upload de PDF do gestor e possivelmente de outros módulos do bucket. **Regressão técnica da manutenção anterior, não erro do operador.**
- **Correção cirúrgica em produção:** migration `supabase/migrations/20261211213000_restore_storage_document_policy_execute.sql`, aplicada no Supabase com `success=true` e registrada no commit `28e748a27130b5fff8ea1b1c7fa1711d8d2fda8c`: `GRANT EXECUTE ON FUNCTION private.capo_storage_document_access(text,text) TO authenticated`. Não expor schema via RPC, não modificar função, lógica de autorização, RLS ou dados.
- **Conferência pós-correção:** `authenticated_execute=true`, `anon_execute=false`, `private_schema_access=true`, a política de inserção continua ativa; os dois encaminhamentos odontológicos do Ilton continuam com PDF pendente até a geração real pelo gestor. A autorização interna do helper limita o upload ao usuário/paciente/encaminhamento permitido.
- **Status:** 🟡 **CORREÇÃO TÉCNICA APLICADA; TESTE REAL DO PDF/UPLOAD PELO GESTOR TITULAR PENDENTE**. Quando a titular confirmar que gerou e baixou o documento e disser `homologar`, registrar HOMOLOGADO E ENCERRADO, sem novos testes repetitivos.

## 11/12/2026 — Correção cirúrgica do erro remanescente da Odontologia: evento `pdf_generated`

- **Relato:** gestora titular informou "odonto ainda com erro" após restauração do privilégio do helper de Storage.
- **Auditoria real de logs do Supabase em 11/12/2026 19:10:31 UTC:** o upload de arquivo PDF da paciente Jerusa foi bem-sucedido no bucket `capo-documents` (POST 200, `ObjectCreated:Post`), mas a RPC `register_dentistry_pdf_for_interface` retornou HTTP 400 / SQLSTATE 23514, erro `new row for relation "dentistry_referral_events" violates check constraint "dentistry_referral_events_type_check"`. A tentativa registra `event_type='pdf_generated'` que não era aceito pela constraint física (somente `issued,admin_started,admin_completed,admin_cancelled`). O registro do documento fez rollback; o PDF já enviado permaneceu no bucket, sem vínculo ao encaminhamento.
- **Correção aplicada diretamente no Supabase:** migration `supabase/migrations/20261211194000_allow_dentistry_pdf_generated_audit_event.sql` (commit `0b3da892337c3400b686e0656508ead1885b672f`), `success=true`. Ajustada **somente** a constraint `dentistry_referral_events_type_check` para admitir adicionalmente `pdf_generated`; demais quatro eventos mantidos, sem desativar trigger de auditoria, RLS ou regra de autorização.
- **Verificação após migração:** `pg_get_constraintdef` confirma os cinco eventos permitidos; trigger `trg_audit_dentistry_referral_events` permanece ativo. Os pedidos de Jerusa e Rita permanecem `pending_approval`, sem `document_pdf_path` vinculado; há **um arquivo órfão** da tentativa anterior da Jerusa no Storage e nenhum arquivo para Rita. Não excluir o arquivo ou efetivar vínculo diretamente sem a identidade/ação do gestor.
- **Estado:** 🟡 correção técnica efetuada; aguardando **teste real** do botão novamente em sessão gestora e confirmação de sucesso/baixar PDF. Não homologado.

## 11/12/2026 — Não conformidade: PDF odontológico atual não corresponde ao modelo aprovado

- **Relato expresso da gestora titular:** “o pdf aprovado de odontologia não foi esse”.
- **Auditoria das fontes:** `CAPO_MATRIZ_FUNCIONAL_DE_PERFIS_E_AUTOMACOES_2026-09-12.md`, seção 18.12, define que o documento do Dr. Ilton deve acompanhar o encaminhamento e estar disponível para Visualizar/Download no Administrativo. **Não contém o layout visual aprovado, nem o PDF/arte original.** O gerador atualmente instalado em `src/features/dentistry/DentistryPage.tsx` (`buildDentistryOfficialPdf`) constrói um PDF textual genérico contendo paciente/CMS/Nº CAPO/destino/motivo/médico/CRM/data e rodapé; não há evidência documental de que esse layout tenha sido aprovado.
- **Decisão de preservação:** não homologar nem substituir o modelo aprovado por documento genérico; não inventar timbre, campos, assinaturas ou disposição visual. Solicitar/relocalizar o **PDF ou imagem de referência efetivamente homologado** e adaptar o gerador somente depois de comparar fielmente o original. A titular pode gerar documentos operacionais após correção técnica, mas **o formato gerado não está aprovado para uso institucional**.
- **Estado:** 🔴 NÃO CONFORMIDADE VISUAL/DOCUMENTAL, manutenção aberta. Nenhuma alteração automática de encaminhamento ou documento nesta verificação.

## 11/12/2026 — VERDE: modelo do encaminhamento médico odontológico aprovado pela titular

- **Homologação expressa da titular:** após apresentação do modelo e esclarecimento de que os dados serão preenchidos automaticamente, a titular respondeu **VERDE**, aprovando o modelo documental proposto, com campo de **prioridade (Rotina/Urgente)** e campo de **assinatura do médico**.
- **Modelo aprovado:** timbre oficial do CAPO / Secretaria Municipal de Saúde de Pouso Alegre – MG; identificação do paciente (nome, data de nascimento, CNS/CMS e Nº CAPO); destino odontológico; data do encaminhamento; justificativa médica; procedimento ou avaliação solicitada; prioridade; observações disponíveis; médico solicitante identificado com nome e CRM; campo para assinatura/carimbo do médico.
- **Preenchimento:** automático e exclusivamente a partir dos registros existentes e autorizados no CAPO; não inventar dados médicos faltantes nem tratar geração administrativa como assinatura médica. Identificar separadamente o Gestor Titular que gerou o PDF e preservar a autoria médica.
- **Fluxo:** o Gestor Titular gera, visualiza e baixa o PDF a partir do encaminhamento existente, sem exigir nova emissão pelo médico e com documento vinculado ao paciente/encaminhamento e auditoria. Encaminhamentos já existentes, inclusive os do Ilton, devem usar o novo modelo após implementação.
- **Estado:** 🟢 **MODELO E REGRAS DOCUMENTAIS HOMOLOGADOS**. 🔴 **IMPLEMENTAÇÃO TÉCNICA DO GERADOR NESSE MODELO, EVENTUAL AJUSTE DE CAMPOS DE ORIGEM, PUBLICAÇÃO E TESTE REAL AINDA PENDENTES**. Não confundir homologação do modelo com homologação da geração em produção. Não reabrir campos já aprovados sem problema concreto.

## 11/12/2026 — Implementação do modelo aprovado: PDF encaminhamento médico Odontologia

- **Autorização e design homologados pela Titular (VERDE):** implementar modelo aprovado usando letras, timbre e configurações do próprio CAPO; não criar layout externo e não refazer os dois encaminhamentos já emitidos.
- **Código entregue no `main`:** `src/features/dentistry/DentistryPage.tsx`, commit `ebbe591498a2b248d0d2527b9a10002132f9a641`. O gerador `buildDentistryOfficialPdf` passa a usar `buildCapoDocumentPdf` com `reportLayout:true`, fonte Helvetica já adotada, cores/títulos CAPO, timbre institucional existente de `src/lib/pdf/capo-document-brand.ts`, rodapé auditável e paginação. Seções: identificação do paciente, destino, solicitação médica, justificativa, avaliação/procedimento, prioridade Rotina/Urgente, observações, médico/CRM e campo em branco de assinatura/carimbo. Distingue documento médico e geração pelo Gestor Titular sem forjar assinatura.
- **Dados automaticamente vinculados:** nome do paciente, CNS/CMS, Nº CAPO e justificativa são reutilizados do encaminhamento; `created_at` da solicitação original aparece no documento. RPC `public.get_dentistry_referral_document_for_interface(uuid)` ampliada de forma cirúrgica para retornar `patient_birth_date` e `original_referral_created_at`, sem alterar autenticação, escopo nem demais campos. Migration `supabase/migrations/20261211225000_dentistry_pdf_approved_patient_fields.sql`, commit `f5cd34c37de3f79ad79a4155c64dfef40bcde5b8`, aplicada no Supabase com `success=true`; consulta de função confirmou ambos os novos campos.
- **Não inventar informação clínica:** não existem colunas autônomas de procedimento, prioridade nem observações para encaminhamento odontológico em `public.referrals`; por isso documento exibe texto original integral no campo Justificativa, seção de procedimento remete à descrição original, prioridade ( ) Rotina ( ) Urgente **sem pré-marcar** e esclarece ausência de campo próprio, observações não atribuídas sem origem. Autoria médica preservada; a impressão não equivale a assinatura.
- **Teste de regressão documental no repositório:** `tests/unit/dentistry-approved-pdf-layout.test.ts` (commit `cedb850d21ffcd27a013bff0d12eda39ccd5aca5`) valida por contrato o uso do motor padrão CAPO, campos, preservação e identificação. **Não alegar que a suíte executou**, pois workflows GitHub Actions falhavam antes de disponibilizar runner.
- **Estado e cautela:** 🟢 implementação de código e atualização RPC realizadas; 🔴 publicação do frontend no Cloudflare **não confirmada**, geração/visualização/download no ambiente real **ainda não testados**. PDFs anteriores não são reemitidos ou substituídos automaticamente: se existir PDF vinculado antigo, preservar e decidir correção por processo auditável. Os encaminhamentos de Jerusa e Rita seguem sob preservação.
- **Manter aberta a manutenção** até versão nova publicada, PDF visualmente conferido e geração/homologação funcional do Gestor Titular.

## 11/12/2026 — Adaptação dos encaminhamentos odontológicos já existentes ao PDF aprovado

- **Solicitação da titular:** “agora adapta o pdf dos pacientes encaminhados para o modelo atual”. A alteração refere-se aos **encaminhamentos reais já existentes** do Dr. Ilton, sem recriar pedidos, editar justificativas médicas ou alterar status.
- **Situação real consultada no Supabase:** Jerusa Carla Alves Elias, `referral_id=3e91d1c4-70e3-4f65-8160-723e19ea6335`, estava `in_progress` e já tinha **PDF antigo vinculado** em `dentistry/3e91d1c4-70e3-4f65-8160-723e19ea6335/encaminhamento-odontologico-1797016635861.pdf` (duas versões presentes no storage); Rita Aparecida Vieira, `referral_id=48efc406-91f7-4c82-a049-fc232283d072`, `pending_approval`, **sem PDF vinculado ou salvo**. Terceiro registro de Odontologia pertence à **homologação simulada** de setembro; não modificar. O dado real de Jerusa já havia avançado de `pending_approval` para `in_progress` antes desta mudança: não reverter.
- **Correção no frontend, commit `9cca0b0b2d1399f70b7648bcdbf5440098971b1f`:** para qualquer encaminhamento real ainda ativo (`pending_approval` ou `in_progress`), Gestor Titular ganha botão **“Atualizar PDF para o modelo aprovado”** mesmo quando há PDF vinculado. Exibe confirmação expressa explicando preservação do anterior; se confirmado, gera documento novamente usando o modelo CAPO homologado já implementado, cria novo arquivo único, registra via RPC autorizada e atualiza botões Visualizar/Baixar para a nova versão. A quem não é Gestor Titular não concede reemissão de documento existente. Para Rita, botão de gerar PDF usa diretamente o modelo atual.
- **Backend em produção, commit `58071bb432c1f7e168fc3bc7e0fb24794fed90ce`:** `public.register_dentistry_pdf_for_interface(uuid,text)` alterada de modo cirúrgico para incluir no evento de auditoria `pdf_generated` o caminho anterior e o novo se houver reemissão; PDF anterior **não é apagado**. Migração `dentistry_pdf_revision_history` aplicada com sucesso; verificação SQL da função confirmou texto de auditoria da versão anterior.
- **Testes contratuais ajustados** para a interface atual e a confirmação de reemissão: `tests/unit/dentistry-pdf-visualization-regression.test.ts` e `tests/unit/dentistry-titular-pdf-permission.test.ts`, commits `6b90d9e1` e `97711bef`. Não foram executados localmente.
- **LIMITES IMPORTANTES:** o fluxo real de reemissão **ainda não foi executado em sessão autenticada da titular**, os PDFs antigos não foram alterados na base e não foi gerado/registrado novo PDF para Rita por esta intervenção. Publicação da nova interface no Cloudflare não foi confirmada. O CI GitHub Actions da alteração retornou `failure` sem iniciar runner, bloqueio independente ainda pendente. Não declarar adaptação concluída em produção nem homologada.
- **Status:** 🟡 implementação do fluxo de atualização auditável preparada no `main`, backend aplicado; 🔴 publicação e efetiva geração de nova versão dos PDFs pendentes.

## 11/12/2026 — Alteração VERDE vigente do PDF Odontologia: documento digital pronto, igual ao Transporte

- **Nova orientação expressa da Titular, prevalece sobre o modelo anterior:** “o pdf da odonto é um encaminhamento digital igual o do transporte, não precisar de carimbo e nem mesmo de opções ou lugares para escrever, ele é gerado e já encaminhado”.
- **Ajuste de escopo:** o documento odontológico deve ser totalmente preenchido pelos dados autorizados já existentes; **sem campo de assinatura/carimbo, sem checkbox Rotina/Urgente em branco, sem linhas ou espaços para preenchimento manual**, sem declarar assinatura digital inexistente. A geração administrativa mantém autoria do médico Ilton identificada pelo nome e CRM e identifica o agente gerador. O fluxo interno continua vinculado ao paciente/encaminhamento e visível no Administrativo, com Visualizar/Baixar; **não afirmar envio automático para a Secretaria ou WhatsApp/e-mail sem integração e comprovante de envio**, pois são sistemas externos.
- **Layout cirúrgico reutilizado:** novo `src/lib/pdf/capo-dentistry-referral-pdf.ts` (commit `289d8c3d`) derivado do motor institucional `src/lib/pdf/capo-transport-request-pdf.ts`, usando **mesmo timbre CAPO**, fontes Helvetica regular/negrito, paleta azul/verde, faixas de seção, campos organizados e rodapé com data e paginação. Inclui identificação do paciente, nascimento, CMS/CAPO, data de emissão original, protocolo/id, justificativa médica original, destino, médico e CRM, geração digital sem campos vazios.
- **Frontend** `src/features/dentistry/DentistryPage.tsx` integrado ao novo PDF no commit `b0e7883e`; `createReferral` passa, após sucesso no registro do médico, a **gerar e vincular automaticamente** PDF no mesmo fluxo, com recarga pelo id retornado e sem prometer arquivo caso falhe, commit `d93d7825`. Encaminhamento já consta da fila administrativa conforme backend. **Não equivale a remessa externa automática.** Para pedidos já registrados, Gestor Titular conserva botão de gerar/atualizar modelo com versões antigas preservadas e registro auditável.
- **Testes de contrato atualizados:** `tests/unit/dentistry-approved-pdf-layout.test.ts` e `tests/unit/dentistry-titular-pdf-permission.test.ts`, commits `69a3b540`, `c56ae0b6`. Não declarar suíte executada, pois GitHub Actions tem histórico de falha antes de iniciar runner.
- **Sem SQL nesta alteração** e nenhuma modificação feita aos dados de pacientes, encaminhamentos, PDFs históricos ou RLS. Não reabrir a regra do campo assinatura: a decisão mais recente elimina essa necessidade no modelo digital.
- **Status:** 🟢 implementação no branch main. 🔴 **publicação Cloudflare não confirmada, geração real automática, reemissão dos PDFs de Jerusa/Rita e download ainda não homologados**. Prosseguir até verificação, sem declarar envio externo que não ocorreu.

## 11/12/2026 — Correção de mensagem técnica exposta em Remanejamento de Agenda

- **Erro visto pela usuária na interface:** `Resposta inválida de get_agenda_remanejamento_pending_for_interface: RPC não cadastrada na camada CAPO.`
- **Causa verificada no `src/lib/supabase/rpc.ts`:** o método `getAgendaRemanejamentoPending` já invocava `execute` para esta operação, mas o `switch` em `createSupabaseTransport` não tinha o `case` correspondente, lançando `contractError` local antes de chamar o Supabase. O mesmo ocorreria com o detalhe `get_agenda_remanejamento_request_for_interface`.
- **Banco conferido:** as duas funções existem em `public`: `get_agenda_remanejamento_pending_for_interface(p_start_date date,p_end_date date,p_professional_id uuid)` e `get_agenda_remanejamento_request_for_interface(p_request_id uuid)`. Não é falta de migration, dados ou autorização comprovada.
- **Correção cirúrgica `src/lib/supabase/rpc.ts`:** acrescentadas as duas operações à lista do transporte Supabase com argumentos corretos e `p_professional_id = null` quando ausente. Commit `0902749990d24701ed458d89577f17f03fb2555f`. Sem alteração SQL, dados, agenda, RLS, autoria ou permissões.
- **Teste de regressão cadastral:** `tests/unit/agenda-remanejamento-rpc-registration.test.ts`. Ainda não há evidência de CI funcional/publicação no Cloudflare.
- **Estado:** 🟢 código corrigido no `main`. 🟡 publicação e confirmação do erro resolvido no site em produção **pendentes**.

## 14/12/2026 — Remarcação no mesmo dia: correção de data inicial na interface

- **Relato da Titular:** não consegue reagendar/remarcar consulta quando pretende apenas alterar o horário, sem mudar o dia.
- **Auditoria read-only:** função `public.reschedule_appointment_for_interface` existe no Supabase e está ligada a `createSupabaseTransport`; lista de vagas usa `get_available_appointment_slots` e valida sobreposição do paciente e profissional. A operação deve criar novo agendamento e marcar anterior `remarcado`, preservando rastreabilidade, ciclo, especialidade e autorizações.
- **Defeito reproduzível por inspeção do código:** em `src/features/agenda/AgendaPage.tsx`, `preparePrevisitReschedule` e a navegação `home_reschedule_appointment` e `agenda_block_remanejamento` inicializavam `rescheduleTargetDate` com `capoTodayIso()` independentemente da data original da consulta. Assim o seletor mostrava vagas de hoje mesmo quando operador queria apenas mudar o horário de outra data.
- **Correção cirúrgica na interface:** commit `70037cc67df6a9828925c49f7ad849be9e505965`. Abrindo remarcação a partir da agenda/pré-visita, a data inicial é calculada pela data original de `appointment.appointment_date` no fuso `America/Sao_Paulo`. Por links internos que já fornecem `requestedSlotDate`, agora esta data prevalece, mantendo hoje apenas como fallback. O campo de data continua editável; nenhuma vaga bloqueada será liberada artificialmente.
- **Teste estático de regressão:** `tests/unit/agenda-same-day-reschedule-date.test.ts`, commit da manutenção de 14/12. Teste ainda não executado via CI.
- **Estado:** 🟢 código alterado em `main`; 🟡 publicação Cloudflare/execução do fluxo pela gestora ainda não confirmada. Não afirmar que toda causa possível de remarcação foi eliminada; caso a operação falhe após escolher novo horário, consultar a mensagem e o log da RPC no instante da tentativa.
- **Escopo de segurança mantido:** sem SQL/DDL, alteração em agendamentos reais, flexibilização de RLS, mudança de regra de horário ou desvinculação do profissional.

## 14/12/2026 — Duas vagas extras CAPO para Juliana hoje, preservando SAD

- **Solicitação expressa:** abrir duas vagas em 14/12/2026 na agenda de Juliana Teixeira Rios Camargo, referindo-se ao intervalo a partir de 13:10 até 14:10; **13:10–13:40 já estava agendado**. Para preservar o agendamento e oferecer duas novas vagas de 30 minutos, foi comunicada à titular a janela de **13:40–14:40**, que resulta em início de vagas **13:40 e 14:10**, término às **14:10 e 14:40**, respectivamente.
- **Validação anterior à alteração:** ZERO conflitos em consultas CAPO ativas, consultas externas SAD, cancelamentos/bloqueios e bloqueios recorrentes no período de 13:40–14:40. Link externo SAD da profissional permanece ativo; não foi desabilitado. Configuração 30min e segunda-feira ativa.
- **Execução em Supabase de produção:** migration `supabase/migrations/20261214124500_juliana_two_capo_slots_20261214.sql`, commit `c62a6e1b87302ba252342485ca6139425a7f39df`, aplicada com `success=true`. Criada exceção `atendimento_extra` da agenda config `8a592d0f-a44c-4b55-b379-9b4fc86c2c77` para `2026-12-14` **13:40–14:40**, vinculada à tabela privada `private.capo_monday_capo_exception_allocations`. Não altera agenda semanal, disponibilidades de outras datas, SAD externo, dados de pacientes ou agendamentos existentes.
- **Conferência após gravação:** exceção de 13:40–14:40 existe, ativa e vinculada à Juliana na tabela de alocação CAPO; a consulta original das 13:10 continua agendada (1), as duas novas vagas não possuem agendamento registrado (0).
- **Estado:** 🟢 abertura pontual no banco confirmada; a disponibilidade visível na interface após atualização ainda depende de sessão autenticada da titular. Se não surgirem as vagas, investigar o seletor de vagas e a regra de priorização de múltiplas configurações de agenda na função `get_available_appointment_slots`, não alterar dados reais por suposição.

## 14/12/2026 — Download do PDF Odontologia pelo nome do paciente

- **Solicitação da titular:** no botão Baixar PDF, o encaminhamento odontológico deve ser salvo automaticamente com o nome do paciente, para fácil localização, como no fluxo do Transporte.
- **Causa observada:** `DentistryPage.tsx` usava apenas número CAPO/UUID no `link.download`, enquanto `createSignedUrl(...,{download:true})` não informava o nome ao Storage; navegadores podiam ignorar atributo `download` em URL de outra origem.
- **Correção entregue no `main`, commit `4b2c2c989d2f890c6f2b62521e8a956f5932d457`:** criada `dentistryDownloadFilename(referral)` com nome do paciente, transliteração de acentos e saneamento de caracteres. Passa o mesmo nome ao `createSignedUrl(path, 120, {download: filename})` e ao `link.download`; ex.: `encaminhamento-odontologico-Jerusa-Carla-Alves-Elias.pdf`. Usa UUID apenas como fallback quando nome não existe. Visualizar PDF permanece sem forçar download.
- **Sem alterações** no banco, PDFs já gerados, dados do paciente, identidade médica ou autorizações. Teste estático `tests/unit/dentistry-pdf-download-filename.test.ts` adicionado, sem execução CI confirmada.
- **Estado:** 🟢 código implementado. 🟡 publicação do frontend e comportamento do navegador no ambiente real pendentes de validação.

## 14/12/2026 — Correção da Fila de Faltosos para pacientes do Grupo de Arteterapia

- **Falha reportada:** “NÃO CONSIGO PELA FILA DE FALTOSOS MARCAR PACIENTES DO GRUPO DE ARTERAPIA”. A Fila de Faltosos em `src/features/no-shows/NoShowsPage.tsx` redirecionava indiscriminadamente ao fluxo individual `/agenda origin=no_show_reschedule` — que usa `reschedule_appointment_for_interface`, incompatível com sessões coletivas.
- **Confirmação técnica somente leitura:** existem **6 faltosos associados a `psychology_group_block_id`**, todos com acompanhamentos ainda abertos no instante da auditoria. A função coletiva `reschedule_psychology_group_participant_for_interface` já existia, mas marcava toda origem `manual`, sem disparar o fechamento da fila de faltosos.
- **Banco aplicado:** migração `supabase/migrations/20261214160000_group_no_show_rescheduling.sql`, commit `218a1ee3`. Acrescentada RPC `get_no_show_group_context_for_interface(uuid)` que identifica se o agendamento é coletivo apenas em contexto autorizado (Auth, Termo, Administrativo, visibilidade paciente). Remarcação de grupo passa a escrever `reschedule_origin='faltoso'` **somente quando `v_old.attendance_status='faltou'`**; assim a trigger `close_no_show_followup_after_reschedule` fecha ocorrência vinculada, registra histórico e envia notificação ao profissional **apenas depois da nova vaga confirmada na mesma transação**. Para outros estados mantém origem `manual`. Não cria paciente nem converte grupo em consulta individual.
- **Interface e transporte RPC:** `src/lib/supabase/rpc.ts` registra `getNoShowGroupContext` e `case get_no_show_group_context_for_interface` (commit `372a3224`). `src/features/no-shows/NoShowsPage.tsx` identifica automaticamente se a falta é de grupo e exibe **“Remarcar participante no grupo”**, com campo Nova data da sessão e Motivo opcional; exige sessão coletiva válida e vaga livre no backend. Caso a falta seja individual, mantém fluxo existente; se falhar a identificação, **não** abre remarcação individual por engano (commit `c65dff82`).
- **Teste de regressão estrutural** `tests/unit/no-shows-group-arteterapia-reschedule.test.ts`, commit subsequente. Não foi executada suíte de testes ou operação em paciente real neste momento.
- **Estado:** 🟢 migração aplicada e interface corrigida no `main`; 🟡 publicar no Cloudflare e realizar teste funcional com usuário autorizado, sem alterar os 6 faltosos até nova vaga ser confirmada. Não declarar produção homologada sem teste.


## 14/12/2026 — DESENHO FUNCIONAL REGISTRADO — Faltosos de Arteterapia (Scheilla)

**Origem:** relato da Titular e definição conjunta do fluxo neste chat. **Estado: desenho/documentação apenas; NÃO implementar, publicar, migrar nem alterar dados sem autorização expressa posterior.** Esta definição complementa a correção técnica incompleta acima; não equivale a homologação da interface.

### Fluxograma

```mermaid
flowchart TD
 A["Fila de Faltosos"] --> B["Abrir pendência do paciente"]
 B --> C["CAPO reconhece vínculo existente com Arteterapia"]
 C --> D["Reagendar: mostrar sessão oficial do grupo primeiro e horários livres da Scheilla no dia"]
 D --> E{"Providência escolhida"}
 E -->|"Nova sessão coletiva"| F["Selecionar data e horário oficial da Arteterapia com vaga"]
 E -->|"Atendimento individual solicitado"| G["Selecionar vaga individual livre da Scheilla"]
 E -->|"Encerramento formal no grupo"| H["Abrir fluxo formal de encerramento da participação em Arteterapia"]
 F --> I["Confirmar somente agendamento coletivo; preservar vínculo"]
 G --> J["Confirmar somente atendimento individual; preservar vínculo com Arteterapia"]
 H --> K["Concluir desligamento do grupo somente após formalização autorizada"]
 I --> L["Atualizar ocorrência de falta e histórico conforme providência confirmada"]
 J --> L
 K --> L
```

### Regras de negócio definidas pela Titular

1. O CAPO **já identifica** o paciente como participante de Arteterapia ao registrar a falta e ao abrir sua pendência. Reutilizar esse vínculo, sem reconstruir a identificação ou criar agendamento individual como substituição implícita.
2. Ao selecionar **Reagendar**, mostrar em primeiro lugar **o horário/sessão oficial da Arteterapia daquele paciente** e, na mesma visualização, **os outros horários livres do dia** da agenda da Scheilla, para permitir remanejamento. Datas, horários, capacidade, disponibilidade e bloqueios devem refletir agenda oficial, não valores fixos no frontend.
3. **Remarcar no grupo:** selecionar uma sessão coletiva válida com vaga, registrar somente a nova participação, preservar grupo e histórico. Não criar consulta individual.
4. **Agendamento individual solicitado:** selecionar um horário individual livre e criar **somente o agendamento individual escolhido**. O paciente **PERMANECE no grupo de Arteterapia**; o agendamento individual não substitui nem encerra o vínculo com o grupo, não apaga reservas e não agenda automaticamente próximo grupo.
5. **Retirada do grupo:** só pode ocorrer por **encerramento formal da participação na Arteterapia**, em fluxo próprio autorizado e auditável. Nunca inferir encerramento por pedido de atendimento individual, falta ou remarcação. O encerramento da participação no grupo não implica encerramento automático do acompanhamento geral CAPO.
6. Na Fila de Faltosos, cada opção registra somente sua providência efetiva, preservando falta original, histórico, vínculo do paciente, auditoria, permissões, RLS e notificações pertinentes. **Não encerrar pendência por mera abertura/seleção de horário**, mas somente após ação confirmada. Sem vaga ou com conflito, não criar reserva inválida.
7. Preservar todas as regras previamente homologadas da agenda mista Scheilla, Arteterapia, atendimentos individuais, familiares, bloqueios, grupo e demais profissionais. **Não modificar outros fluxos nem alterar banco/interface nesta etapa documental.**

### Critérios de aceite para eventual execução autorizada

- Faltoso de Arteterapia abre a sessão coletiva original/próximas sessões válidas **com data, hora e vagas reais**, junto aos horários individuais livres do dia; não abre automaticamente a agenda individual.
- Agendar nova sessão do grupo mantém modalidade grupo; agendar individual mantém o vínculo com grupo; desligamento só por encerramento formal.
- Registrar exclusivamente a opção escolhida, com confirmação efetiva, sem duplicar agendamentos nem fechar ocorrência prematuramente.
- Verificar bloqueios, capacidade, remanejamento e ausência de regressões em funções homologadas da Scheilla.

**Próximo passo:** aguardar conclusão dos relatos da Titular, diagnóstico somente leitura e autorização expressa de implementação. A regra funcional foi **registrada**, não aplicada ao CAPO ativo.



## 14/12/2026 — IMPLEMENTAÇÃO PARCIAL AUTORIZADA (VERDE) — Faltosos da Arteterapia / Scheilla

- **Autorização:** após aprovação do desenho registrado no bloco anterior, Titular determinou “VERDE IMPLANTAR”.
- **Interface no `main`:** `NoShowsPage.tsx` consulta o vínculo do grupo já identificado; carrega automaticamente a próxima sessão futura elegível do **mesmo grupo** (em até 42 dias); permite escolher outra data e exibe **horário coletivo, capacidade/ocupação/bloqueio** junto dos **horários individuais livres da Scheilla** na data escolhida. Exibe alternativas Remarcar no grupo, Agendar somente individual, Encerramento formal. Alterações commits `6440c9b2`, `2bc01416`, `714d292d`. `rpc.ts` adicionou o transporte de agendamento individual e tipou o indicador de bloqueio da sessão (commits `d392aa06` e `27d41c46`).
- **Remarcação coletiva:** permanece na RPC oficial existente, sem marcar atendimento individual. Migração `20261214174500_preserve_arteterapia_no_show_history.sql` aplicada com `success=true`: ausência original `faltou` permanece no histórico em vez de ser reclassificada como `remarcado`; nova reserva válida referencia a falta e aciona o fechamento transacional da pendência.
- **Agendamento individual solicitado:** migração `20261214173000_arteterapia_no_show_individual_preserve_group.sql` aplicada com `success=true`. Nova RPC autenticada e restrita ao administrador/Administrativo Operacional `book_arteterapia_no_show_individual_for_interface(uuid,timestamptz)`: exige falta real do grupo, pendência aberta, contexto de paciente e horário futuro; utiliza a **RPC oficial individual** `create_appointment_for_interface`, sem modificar vínculo do grupo nem presença histórica. Após inserir a vaga, liga `rescheduled_from_id` e `reschedule_origin='faltoso'` para acionar o encerramento administrativo transacional existente. Conferido em SQL que `anon` não executa a nova RPC.
- **Encerramento formal de participação:** a opção informativa está visível na interface e remete à área de Encerramentos, mas **não implementa desligamento automático do grupo**. A modelagem atual das participações usa `patient_appointments.psychology_group_block_id`; não foi localizada RPC própria que formalize desligamento específico do grupo mantendo o acompanhamento CAPO. Não presumir que o fluxo geral de Encerramentos resolve essa distinção. Uma implementação futura deste ato requer decisão específica e testes para preservar consultas agendadas e impedir nova recorrência indevida.
- **Testes:** contrato estático `tests/unit/no-shows-group-arteterapia-reschedule.test.ts` ampliado no commit `72c6be74`, **não executado**; consulta de definição/grants das duas RPCs feita no Supabase de produção e ambas foram encontradas. O GitHub Actions `npm run build` do commit `72c6be74` concluiu **failure**, logs indisponíveis (retorno BlobNotFound/404); não é possível afirmar build nem publicação do frontend. Nenhum agendamento de paciente real foi criado em teste e nenhuma confirmação na interface publicada ocorreu.
- **Estado real:** 🟢 regras documentadas e código enviado a `main`, migrações pontuais aplicadas; 🟡 **implantação operacional completa NÃO HOMOLOGADA**: verificar build/deploy, navegação real, horários, proteção de grupo, data e falta histórica em conta autorizada, corrigindo somente erros confirmados. **Não reabrir outras funcionalidades já homologadas**.



## 14/12/2026 — Correção pontual autorizada — Faltosos Familiar/Cuidador integrados ao CAPO

- **Relato e autorização:** Titular reiterou que Familiar/Cuidador não deve manter uma fila visual própria; a falta deve aparecer no fluxo normal da Fila de Faltosos, inclusive com WhatsApp para iniciar contato. Solicitou expressamente conferir Manual do fluxo de Faltosos e aplicar aos registros existentes.
- **Referência homologada:** Documento Mestre `CAPO_AUDITORIA_FINAL_DE_IMPLANTACAO_2026-09-25.md`, homologação de Faltosos/WhatsApp e remarcação em 02/12/2026; `CAPO_STATUS_CONTINUIDADE.md`, homologação de remarcação familiar em 10/12/2026. Preservar atendimento do familiar em `family_psychology_appointments` e ausência `faltou`; não converter o familiar em paciente CAPO nem alterar a regra de primeiro agendamento/retorno.
- **Diagnóstico:** o frontend `FamilyNoShowsPanel.tsx` era exibido como painel independente acima das colunas normais, com contato textual mas **sem botão WhatsApp**. Há 4 ocorrências familiares pendentes na tabela privada (leitura agrupada de 14/12); os 4 cadastros contêm telefone. A RPC de familiares já continha nome, profissional, data e status, mas não telefone.
- **Banco:** migration `20261214182000_family_no_show_unified_contact.sql` aplicada ao Supabase com `success=true`, acrescentando somente `family_phone` à RPC autorizada `get_family_no_shows_for_interface()`. A RPC continua exigindo `private.capo_assert_family_no_show_operator` e visibilidade autorizada por profissional e paciente de origem. Conferido `anon EXECUTE=false`, `authenticated EXECUTE=true` com autorização interna. **Nenhum registro real foi copiado, criado, apagado, migrado ou modificado.**
- **Interface:** `NoShowsPage.tsx` agrega as ocorrências familiares às colunas comuns "Ocorrências novas" e "Ocorrências pendentes", com contagem integrada; remove o painel separado do topo. `FamilyNoShowsPanel.tsx` reutilizado como cartão dentro da coluna, com botão WhatsApp para telefone **do familiar** (não do paciente vinculado), mensagem pré-preenchida e assinatura do usuário autenticado sem cargo Gestor/Titular, registro de contato após operação e remarcação pelo mesmo psicólogo e horários oficiais usando **as RPCs familiares já existentes**, mantendo falta e vínculos. Commits `ccf9d177` e `4503fe91`.
- **Teste:** criado contrato estático `tests/unit/no-shows-family-unified-whatsapp.test.ts` no commit `adf30acb`. Teste automatizado, build verde, deploy Cloudflare e homologação operacional **não confirmados**. Consulta GitHub Actions do commit de interface `4503fe91` retornou `failure`; motivo não comprovado. Necessário validar em sessão AO/administrador real a exibição na fila única, abertura do WhatsApp do próprio familiar, registro de contato, seleção de vaga, remarcação e encerramento efetivo da pendência **sem duplicidade e sem alteração da ausência original**.
- **Estado:** 🟢 código e ampliação restrita da RPC aplicados; 🟡 publicação e homologação da experiência em produção pendentes. Não declarar concluída operacionalmente antes do teste pela Titular.



## 14/12/2026 — CANCELAMENTO PELO LINK / ARTETERAPIA — ADEQUAÇÃO PONTUAL (HOMOLOGAÇÃO ABERTA)

**Relato da Titular:** cancelamento do participante de Arteterapia pelo link gerou notificação administrativa, porém “Agendar nova consulta” não permitia remarcação. Solicitada adequação do fluxo existente, preservando homologações.

**Causa confirmada no código:** `NotificationsPage.tsx` corretamente roteava `appointment_patient_reschedule` para `/agenda` com `origin='patient_link_cancellation'`; entretanto, `AgendaPage.tsx` sempre abria o formulário de agendamento individual, e `rebook_patient_link_cancellation_for_interface` utilizava `create_appointment_for_interface` com tipo original `grupo`, sem reservar `psychology_group_block_id` nem respeitar faixa coletiva. O fluxo não era compatível com cancelamento de sessão de grupo. Leitura de produção confirmou **1 cancelamento de grupo pelo link com notificação pendente**, sem dados pessoais expostos neste registro.

**Execução delimitada:**
1. `supabase/migrations/20261214191500_group_patient_link_cancellation_rebooking.sql`: criada RPC administrativa `rebook_group_patient_link_cancellation_for_interface(uuid,date)` que exige sessão/permissões/termo, consulta de grupo cancelada, decisão `nao_comparecera`, notificação ativa e mesmo grupo; impede agendamento sucessor duplicado, reutiliza `book_psychology_group_participant_for_interface` para capacidade, horário oficial, bloqueios, autorização e ciclo; vincula consulta original cancelada à nova e somente **depois** conclui notificação, em transação. Nunca reativa consulta cancelada nem cria agendamento individual. Aplicada ao Supabase com sucesso.
2. **Correção de contrato:** `supabase/migrations/20261214194000_group_link_notification_status_fix.sql` atualiza a RPC para usar `notifications.status='resolvido'` (valor aceito por CHECK, em vez de `resolvida`). Aplicada com sucesso.
3. `supabase/migrations/20261214192500_group_link_context_professional.sql`: campo `professional_id` acrescentado ao retorno protegido da RPC já existente `get_no_show_group_context_for_interface(uuid)`, sem remover campos usados em Faltosos; mantém `anon` sem EXECUTE e valida o contexto do profissional. Aplicada com sucesso.
4. `src/features/agenda/GroupLinkRebookingAction.tsx` (novo componente) e `src/features/agenda/AgendaPage.tsx` (integração restrita ao `origin='patient_link_cancellation'`) passam a reconhecer grupo antes de abrir formulário, apresentar sessão oficial e vagas reais daquele grupo com escolha de data, e confirmar somente a nova participação coletiva. Consultas individuais canceladas pelo link permanecem no fluxo original. `src/lib/supabase/rpc.ts` atualizado aditivamente para tipar `professional_id`.
5. Teste estático de contrato `tests/unit/group-patient-link-cancellation.test.ts` adicionado; **não executado** em suíte local. Consulta de controle da função/grants e amostra agregada efetuada, sem efetuar agendamento de paciente em produção.

**Proteção adicional aplicada:** migration `20261214200500_group_link_prevent_duplicate_participation.sql` reforça a RPC para recusar nova reserva do mesmo paciente na mesma sessão do grupo quando já existe participação ativa. Aplicada ao Supabase, validada por leitura da função e permissões (`anon EXECUTE=false`). Não houve escrita em agendamentos reais durante esta verificação. O workflow `Validate production build` do commit documental `5e27d5bf` também retornou `failure`; tentativa de obter log retornou 404 BlobNotFound, portanto causa permanece não determinada. Não declarar deploy.

**Estado:** 🟢 SQL aplicado, frontend versionado no `main`; 🟡 **build/deploy e teste funcional autenticado não comprovados**. GitHub Actions para commit `95bcd5be` retornou `failure` (causa não demonstrada); não considerar correção publicada nem homologada até confirmação. Conferir notificação existente, abertura do grupo, seleção de sessão válida, confirmação atômica, bloqueio/lotação, não duplicação, consulta cancelada preservada, notificação concluída apenas após nova vaga e ausência de regressão no link individual/familiar. Preservar os dados reais e o fluxo profissional da Scheilla.


## Regras

- Frentes independentes avançam simultaneamente.
- Bloqueio parcial não interrompe outras frentes.
- Núcleo compartilhado exige integração central.
- Não criar dados fictícios, mocks persistentes, bypass ou contratos clínicos por inferência.
- `PRONTA PARA HOMOLOGAÇÃO` não significa aprovada ou congelada.


## 15/12/2026 — Correção cirúrgica: mensagem ao solicitante na abertura de atendimento técnico

- **Relato:** ao iniciar chamado na Área Técnica, o operador não conseguia encaminhar sua mensagem ao solicitante.
- **Causa confirmada:** `TechnicalPage.tsx` enviava texto opcional ao iniciar, mas `process_technical_support_request_for_interface` não persistia `p_response` na ação `iniciar` e disparava uma notificação genérica, sem o texto informado.
- **Backend:** migration `20261215153000_technical_support_initial_message.sql` registrada no `main` e aplicada com sucesso ao Supabase oficial. No início do atendimento, `technical_response` passa a persistir a mensagem, quando fornecida, e a notificação direta ao solicitante inclui seu conteúdo. A RPC, papéis, histórico, demais ações e segurança permanecem preservados.
- **Interface:** `src/features/technical/TechnicalPage.tsx` exige mensagem de ao menos 3 caracteres antes de habilitar `Iniciar atendimento e enviar mensagem` e mantém a atualização e recarga do histórico após confirmação da RPC.
- **Verificação física:** função atual do banco contém as duas correções; `anon` não possui EXECUTE na RPC, `authenticated` preserva a chamada autorizada. Não foram criados chamados fictícios nem alterados dados de usuários para testes.
- **Pendência técnica:** build, ensaio autenticado de envio/recebimento da notificação e publicação Cloudflare não foram confirmados nesta intervenção. Não declarar homologação de produção até esses testes.


## 16/12/2026 — Correção cirúrgica: busca da agenda da psicóloga ao remarcar familiar faltoso

- **Relato:** fluxo Faltosos não conseguia consultar agenda profissional para remarcar Fabiana (Familiar/Cuidador).
- **Conferência física em leitura:** Fabiana Nunes de Rezende consta em `public.family_members`, com falta de Psicologia em 07/12/2026, profissional Jaqueline Valéria de Almeida, e acompanhamento familiar `contatado` ainda sem novo agendamento. Não consta como paciente em `public.patients`; portanto usar o fluxo já autorizado de faltosos familiares, sem cadastro duplicado.
- **Causa confirmada no código:** em `FamilyNoShowsPanel.tsx`, `CapoDateInput` entrega `event.target.value` em ISO, mas o handler fazia `setDate(next)` e armazenava o objeto de evento, quebrando a busca `getAvailableAppointmentSlots(professional_id,date)`.
- **Correção:** handler alterado para `setDate(event.target.value)`, limpando vagas, seleção e avisos anteriores quando a data muda. Não altera agenda, bloqueios, registros nem contratos do banco.
- **Teste de regressão:** teste estático de contrato adicionado em `tests/unit/no-shows-family-unified-whatsapp.test.ts` para impedir a reintrodução do handler incorreto. Execução do build/testes e publicação Cloudflare não verificadas nesta etapa.
- **Estado:** código registrado no `main`, não houve remarcação real nem modificação dos dados da Fabiana. Exige ensaio em sessão autorizada após publicação da versão corrigida.


## 16/12/2026 — Correção pontual de bloqueios no mesmo dia e horário

- **Regra solicitada:** quando um profissional precisar corrigir um bloqueio operacional previamente registrado na mesma data e faixa horária, a última alteração validamente registrada deve prevalecer, sem que o registro anterior impeça a correção.
- **Diagnóstico físico:** a função `public.create_agenda_period_for_interface` já substituía bloqueios gerais do tipo `bloqueio` por data, mas sua conferência de sobreposição rejeitava bloqueios operacionais preexistentes de tipos diferentes na mesma faixa exata.
- **Aplicação:** migration `supabase/migrations/20261216150000_agenda_exact_block_correction_latest_wins.sql` inserida no `main` e aplicada ao Supabase CAPO oficial com `success=true`. Confere coincidência exata de data, início e término para tipos `bloqueio`, `reuniao`, `atividade` e `relatorio`; desativa registros anteriores correspondentes (sem DELETE) antes de criar o último registro na mesma transação. Preserva exceções de almoço/café, bloqueios estruturais, vínculos de grupos e registros ligados a solicitações de remanejamento, que não podem ser descartados silenciosamente.
- **Verificação pós-migration:** definição ativa contém regra de exceção de sobreposição e desativação auditável; permissão EXECUTE para `anon` permanece negada. Nenhuma agenda, paciente ou bloqueio produtivo foi modificado em teste.
- **Limitação:** a substituição automática nova cobre coincidência exata de data e faixa horária; sobreposições parciais ou solicitações de remanejamento ativas exigem procedimento próprio para preservar compromissos e pendências. Testes funcionais autenticados, build e publicação Cloudflare não verificados nesta etapa.


## 16/12/2026 — Complemento: bloqueio corretivo com sobreposição parcial (imagem 18/12, 08h–12h)

- **Evidência do operador:** na tela de alteração temporária, início e fim em **18/12/2026, 08:00–12:00**, justificativa de correção, retorno `Existe outro bloqueio incompatível com o período em 18/12/2026. Nenhum dia foi gravado.`
- **Conferência física:** existem bloqueios pontuais ativos na manhã dessa data (por exemplo, reuniões 08h10–11h30 em agendas específicas). A correção anterior aceitava apenas coincidência exata, e por isso o erro persistia para uma sobreposição parcial.
- **Correção aplicada:** migration `supabase/migrations/20261216172000_agenda_overlap_operational_correction.sql` registrada no `main` e aplicada ao projeto CAPO Supabase (`success=true`). Na função `public.create_agenda_period_for_interface`, bloqueios operacionais pontuais `bloqueio`, `reuniao`, `atividade`, `relatorio` que se sobrepõem ao novo período podem ser substituídos atomicamente, com os anteriores desativados (sem DELETE). Preservam-se blocos de grupos, recorrentes e ligados a solicitações de remanejamento, e demais salvaguardas das consultas afetadas.
- **Pós-checagem de leitura:** nova condição de detecção e substituição presente no banco; total de bloqueios ativos permaneceu 118, sem alteração dos registros durante a aplicação; permissão `anon` para RPC continua negada.
- **Limitações de verificação:** não foi criado bloqueio real em nome do profissional; teste funcional autenticado e resultado específico após novo clique do operador ainda pendentes. Não houve nova publicação frontend, pois a correção é exclusivamente no backend.


## 16/12/2026 — Extensão de bloqueio operacional sem reabrir o período anterior

- **Determinação:** a necessidade de corrigir e estender o horário de bloqueio não pode ser barrada apenas porque já há um bloqueio na própria agenda; o CAPO deve privilegiar a correção operacional, sem perder proteções de dados e agendamentos.
- **Problema residual após correção de sobreposição:** ao substituir um bloqueio de 08h–11h por registro de extensão de 11h–12h, a regra anterior criava outro período, sem necessariamente consolidar a faixa bloqueada. Quando os intervalos se sobrepunham parcialmente, podia desativar o registro antigo e abrir involuntariamente uma parte antes bloqueada.
- **Correção:** migration `supabase/migrations/20261216184000_agenda_extend_operational_block_union.sql` salva no `main` e aplicada ao Supabase oficial. Antes da validação e gravação, a RPC `public.create_agenda_period_for_interface` amplia o período planejado para incluir o início mais antigo e o fim mais tardio de bloqueios pontuais ativos, contíguos ou sobrepostos, **do mesmo tipo** (`bloqueio`, `reuniao`, `atividade`, `relatorio`) na mesma data/configuração. A substituição é atômica e preserva o histórico anterior como inativo. Blocos vinculados a remanejamento ou grupo são excluídos da fusão e continuam protegidos.
- **Pós-checagem:** definição ativa contém a extensão por `least` e `greatest`; permissão `anon` à RPC permanece negada; contagem de bloqueios ativos antes/depois da migration permaneceu 118, sem alterações de agenda em produção durante o teste.
- **Estado:** backend corrigido; teste de agendamento/bloqueio real com usuário autenticado ainda não executado; não afirmar homologação operacional até confirmação. Interface não exigiu mudanças.


## 16/12/2026 — Ilton: acesso acumulado Médico Clínico / Coordenação

- **Relato:** conta de Ilton acumula Médico Clínico e Coordenador, porém o ambiente de Coordenação não estava funcionando adequadamente.
- **Verificação física do Supabase CAPO:** conta `ilton` ativa, vínculo profissional ativo e papéis `profissional` e `coordenador` atribuídos. Papel principal `profissional` preservado conforme modelo de conta única e funções acumuladas do Manual Base. Não foi alterada nenhuma permissão, senha, paciente ou dado.
- **Diagnóstico da interface:** a rota `/coordenacao` já tinha autorização por papel acumulado, mas no menu acumulado só havia link para o painel, sem os demais submódulos. No painel, `Agenda Geral` abria `/agenda` sem distinguir o fluxo gerencial, de modo que a conta com contexto principal profissional caía na agenda médica.
- **Correção no `main`:** `AppShell.tsx` apresenta painel, Busca Ativa, Timeline e Auditoria de Coordenação para quem já possui o papel de coordenador. `CoordinationDashboard.tsx` envia contexto explícito de origem ao abrir `Agenda Geral`; `AgendaPage.tsx` usa a visão geral apenas nessa navegação autorizada e mantém a agenda clínica no fluxo profissional comum. Não concede nem simula papéis; RBAC permanece do backend.
- **Regressão:** teste estático `tests/unit/coordination-accumulated-role-navigation.test.ts` registrado para os caminhos e a diferenciação da agenda. Arquivos do `main` relidos e conferidos. **Testes automatizados executados, build, deploy Cloudflare e validação no login real do Ilton: ainda não confirmados.**
- **Situação:** correção de navegação registrada, sem intervenção SQL. Se a tela ainda apresentar erro ao abrir `/coordenacao` após a publicação, colher a mensagem/status exato e rastrear a RPC correspondente; não inferir sucesso do carregamento da tela.


## 16/12/2026 — Auditoria interna de Coordenação conforme Manual Base (relatórios e todas as funções)

- **Fonte de regra:** `CAPO_MATRIZ_FUNCIONAL_DE_PERFIS_E_AUTOMACOES_2026-09-12.md`, especialmente §2 (conta única e funções acumuladas) e §§7.1–7.3 (painel, equipe, agendas, disponibilidade, faltosos, busca ativa, solicitações, gestão de agenda, relatórios por especialidade, timeline, auditoria, contingência, suporte).
- **Acesso em banco:** conta `ilton` ativa com papéis `profissional` (primário) e `coordenador` (acumulado); nenhuma alteração de Auth, papéis ou permissões. Em leitura: 13 profissionais ativos, 27 grades ativas, 2 decisões de equipe, nenhuma solicitação estrutural pendente/aprovada no momento da consulta, 23 acompanhamentos de faltosos não encerrados.
- **Verificação das RPCs:** consultadas definições, assinaturas e grants de `get_reports_dashboard_for_interface`, `get_coordinator_team_overview_for_interface`, `get_coordinator_agenda_overview_for_interface`, `get_agenda_schedule_grid_for_interface`, `get_agenda_change_requests_for_interface`, `decide_agenda_change_request_for_interface`, `get_coordination_team_decisions_for_interface`, `register_coordination_team_decision_for_interface`, `get_my_access_context`. A maioria das RPCs críticas confirma autorização `coordenador`, sessão/termo e `anon` sem EXECUTE; observação de segurança: `get_agenda_schedule_grid_for_interface` consta com EXECUTE concedido a `anon` mas seu corpo exige `auth.uid()` e termo. Requer auditoria de grants específica, sem tratar como prova de vazamento.
- **Correção de relatórios por acúmulo de funções:** `CoordinationDashboard.tsx` informa `origin: coordination_management_reports` ao navegar para `/relatorios`. `ReportsPage.tsx` inicia visão gerencial autorizada quando acessada a partir da Coordenação, mantendo seletor para relatórios da especialidade e acesso profissional original. Sem alteração de permissões ou SQL.
- **Complemento funcional de leitura:** `CoordinationDashboard.tsx` agora chama as RPCs oficiais `getCoordinatorAgendaOverview` e `getCoordinationTeamDecisions` para mostrar capacidade/ocupação/bloqueios/impactos da equipe e decisões de afastamentos/cobertura, sem inventar dados e sem mutações.
- **Testes:** auditoria estática interna no conteúdo físico do `main` repetida após os commits: **14 de 15** contratos verificados, **1 lacuna**. Teste de regressão de fonte registrado em `tests/unit/coordination-manual-audit.test.ts`, porém a suíte Vitest ainda **não foi executada**. A última execução GitHub Actions verificada para o conjunto anterior (`ad8aa5a`, execução `49865304026`) terminou com **falha** em `Validate production build`; não foi possível obter seu log por erro 404 no provedor. Para o commit recente ainda não havia workflow de push visível. Não alegar build aprovado.
- **Pendência documentada:** `Contingência Operacional` consta do Manual (§7.1), mas não existe módulo funcional próprio no `CoordinationDashboard` atual. Necessário mapear o escopo técnico homologado antes de criar nova função; não inventar atalhos ou processos.
- **Limites:** não foi possível executar interface real com sessão autenticada do Ilton, testar PDF baixado, clicar em aprovações, ou validar implantação Cloudflare. Nenhum dado operacional ou clínico foi alterado.
- **Estado:** código e teste estático registrados no `main`, auditoria interna de contratos parcialmente concluída; testes automatizados e homologação funcional ainda pendentes.


## 16/12/2026 — Diagnóstico GitHub Actions: falha pré-runner, não falha do build

- **Fonte:** GitHub Actions, `Validate production build`, execução `49866790173` / commit `466aaa1017c0169a14d88d654bb80c068f212f4c`.
- **Falha original:** job `npm run build` concluído em ~5 s, sem runner atribuído e com `steps=[]` (não houve checkout, `npm ci`, nem build).
- **Comparação:** última execução `success` obtida em 17/10/2026; nela havia `runner_name` identificado e todas as etapas concluídas. A lista do GitHub contém falhas contínuas até a presente data, antes dos ajustes recentes de Coordenação.
- **Reteste executado de fato:** solicitação de `rerun-failed-jobs` aceita pelo GitHub em 16/12/2026. Tentativa 2 da mesma execução: job `153679296563` falhou novamente em ~2 segundos, com `runner_id=0`, `runner_name='' ` e `steps=[]`. Nenhum teste de código foi executado.
- **Diagnóstico:** bloqueio/falha de atribuição de runner hospedado pelo GitHub, em fase anterior ao YAML de etapas. Não atribuir ao Vite/React/TypeScript ou ao código CAPO sem execução real. O workflow `.github/workflows/validate-build.yml` usa `ubuntu-latest` e padrão de job válido que já teve execução aprovada.
- **Dependência externa:** conta proprietária precisa consultar anotação do job no GitHub Actions e **Settings → Billing and licensing → Usage/Budgets** e eventuais notificações de restrição de Actions; se não houver motivo aparente, registrar chamado ao GitHub Support com IDs acima e horários UTC. Esta manutenção não tem permissão para alterar cobrança, política de runner ou desbloquear conta no provedor.
- **Estado honesto:** não resolvido no provedor, mas causa isolada; sem alterações de aplicativo ou Supabase nesta investigação. Correções de Coordenação aguardam validação de build quando runner voltar a iniciar.


## 16/12/2026 — Contingência Operacional da Coordenação restaurada conforme protótipo aprovado

- **Mapeamento documental concluído:** o Manual Base (§7.1) lista Contingência Operacional; o protótipo histórico `index(20260913-023800)_COORDENADOR_CORRIGIDO_2026-09-13.html`, preservado no `main`, define expressamente a contingência como **hub das rotinas administrativas/operacionais já autorizadas**, sem formulários duplicados ou concessão de novos papéis. Vínculos homologados: agendas da equipe, pacientes, filas/pendências, faltosos, busca ativa, solicitações, gestão de agenda e suporte.
- **Correção:** em `CoordinationDashboard.tsx` foi restaurado o bloco `Contingência Operacional`, com navegação para os mesmos módulos já existentes, `canAccessAppRoute` em cada link, contexto de Agenda Geral da Coordenação e âncora na gestão de agenda já existente no mesmo painel. Nenhuma rota, RPC, tabela, privilégio ou processo paralelo foi criado.
- **Regressão de contrato:** `tests/unit/coordination-manual-audit.test.ts` ganhou verificação das restrições e vínculos da contingência. Mudanças no GitHub `main` registradas.
- **Pendência remanescente:** teste Vitest real, `npm run build`, deploy Cloudflare e homologação com login do Ilton não foram executados; GitHub Actions segue falhando antes de provisionar runner, conforme diagnóstico precedente. Não declarar funcionalidade publicada/homologada.


## 18/12/2026 — Agenda contínua do Ilton em janeiro de 2027

- **Ocorrência:** usuário comunicou horários ausentes em janeiro, citando `07-01-2026`; considerando a referência futura, analisado `07/01/2027` (quinta-feira).
- **Causa comprovada em produção:** profissional `ilton` tem duas configurações de agenda ativas. A de terças/quartas (`02415df5-1564-4d09-bc20-c7211b851365`) já tinha `end_date IS NULL`. A de quintas/sextas (`70227829-59a3-4349-9939-b016b2640e49`) estava limitada a `end_date = '2026-12-31'`, o que eliminava o expediente regular a partir de janeiro/2027.
- **Correção cirúrgica executada no Supabase de produção:** na configuração de quinta/sexta exclusivamente, atualizar `end_date = NULL` (com `updated_at=now()`), sob guarda de ID do profissional, ID da configuração, data inicial, data final anterior e configuração ativa. Execução retornou uma única linha atualizada com `end_date = NULL`. Nenhuma duração, horário, dia semanal, bloqueio, exceção, agendamento, dado clínico ou RLS foi alterado.
- **Verificação pós-correção:** consulta ao banco para os dias úteis de 01–31/01/2027 confirmou terças/quartas e quintas/sextas cobertas pelas respectivas configurações; segundas permanecem sem expediente. Em 07/01/2027 há uma configuração ativa, sem bloqueio específico da data. Regras de feriados, ocupação, visualização, cache e disponibilidade real devem continuar sendo aplicadas pela interface; não houve teste com sessão do profissional.
- **Impacto:** não foi necessário alterar código React, alterar lógica de geração de vagas ou publicar novo commit de interface. Orientação de teste funcional: profissional consultar 07/01/2027 e demais quintas/sextas de janeiro no CAPO.


## 18/12/2026 — Exceção de agenda CAPO da Juliana em 21/12/2026

- **Solicitação:** liberar na **interface interna CAPO** as vagas de segunda-feira 21/12/2026 para agendamento pelo Administrativo, sem utilização do link externo Estomaterapia. A data e o canal foram confirmados pelo usuário após a distinção entre CAPO e SAD.
- **Causa:** regra intencional de exclusividade SAD às segundas-feiras da Juliana no núcleo `public.get_available_appointment_slots`; a função só admite a exceção interna quando existe vínculo em `private.capo_monday_capo_exception_allocations` com uma exceção `public.agenda_exceptions` ativa do tipo `atendimento_extra`.
- **Correção em produção:** transação com bloqueio advisory idêntico ao agendamento SAD por profissional/data. Para cada vaga efetivamente livre em `private.sad_available_slots`, criada exceção `atendimento_extra` vinculada à configuração de segunda-feira de Juliana e entrada correspondente na tabela privada de alocações CAPO. Cinco intervalos de 30 minutos transferidos para CAPO: 13h40–14h10, 15h10–15h40, 15h40–16h10, 16h30–17h00 e 17h00–17h30. Preservados três agendamentos ocupados em 13h10, 14h10 e 14h40 e intervalo 16h10–16h30. Não alteradas as regras permanentes de segunda-feira.
- **Verificação pós-correção:** leitura confirmou as cinco exceções e alocações ativas, sem duplicidade. Função SAD retornou zero vagas remanescentes na data, evitando publicação simultânea no link externo. Teste autenticado da interface CAPO ainda depende da usuária.
- **Segurança:** nenhuma sessão forjada, paciente criado, agendamento pré-existente alterado, RLS ou função modificada. A interface existente aplica as permissões e conflitos normais.


## 18/12/2026 — Liberação adicional de 13h10 da Juliana em 21/12/2026

- Solicitação de liberar exclusivamente a vaga de **13h10–13h40**, segunda-feira 21/12/2026, na agenda interna do CAPO.
- Consulta no Supabase identificou agendamento anterior das 13h10 agora com status `remarcado`; nenhuma reserva ativa CAPO/SAD no intervalo. A função `private.sad_available_slots` confirmou 13h10 disponível antes da mudança.
- Criada exceção ativa `atendimento_extra` para 13h10–13h40 em `public.agenda_exceptions` e correspondente alocação CAPO em `private.capo_monday_capo_exception_allocations`, seguindo o mecanismo de liberação de segundas da Juliana; exceção ID `fff92c17-c7e4-418e-9e5b-f348dfc9fd9f`.
- Verificação posterior confirmou exceção vinculada ativa, e vaga das 13h10 retirada da disponibilidade SAD para impedir dupla oferta. Nenhum agendamento, dado de paciente ou configuração permanente alterado; teste visual com a usuária pendente.


## 18/12/2026 — Agenda de janeiro de 2027 da Scheilla

- **Ocorrência:** horários da profissional Scheilla Maria Beraldo Nadalini (profissional `32b4efb3-b464-4abc-b810-2c4f2ebb74f4`) não localizados pela usuária na agenda de janeiro de 2027.
- **Auditoria no Supabase de produção:** duas agendas regulares ativas, terças-feiras `08:10–17:00`, duração 60 min, fim configurado `31/05/2027` (não contínuo), e sextas-feiras `08:10–17:10`, duração 60 min, sem fim. Segunda-feira está em configuração **inativa**; outras configurações inativas preservadas. Dias com calendário ativo em janeiro: 01, 05, 08, 12, 15, 19, 22, 26 e 29. Em 01/01 há bloqueio integral de ponto facultativo. Nenhuma consulta CAPO não cancelada/não remarcada foi localizada nesses dias durante a conferência.
- **Causa comprovada em 05/01/2027:** exceção ativa `alteracao_horario` das 08:10–09:00 (50 min), incompatível com agenda de 60 min; substituía toda a jornada e impedia produzir vaga individual. Exceção ID `8aaaba2c-4608-4ea1-80d6-c6643a8ecc29`.
- **Correção cirúrgica executada:** alterada apenas a classificação da exceção de `alteracao_horario` para `outro`, preservando janela e descrição originais e a configuração de jornada. Isso impede que o apontamento administrativo substitua a jornada completa. Verificação pós-escrita: nenhuma exceção ativa `alteracao_horario` para a data. Nenhum agendamento, paciente, intervalo recorrente, RLS ou configuração profissional alterado.
- **Pontos ainda a validar com profissional:** a disponibilidade em interface autenticada e a intenção do apontamento individual do dia 05/01. A agenda de terças ainda encerra em 31/05/2027, não foi prorrogada automaticamente nessa correção sem revalidar a regra de permanência da agenda. Verificar se a ausência de horários para os demais dias de janeiro decorre de filtragem de frontend ou RPC; não declarar a apresentação visual homologada apenas pela configuração.

- **Complemento da correção de continuidade:** após a auditoria, a configuração ativa das terças `7174bc50-7ccc-4efe-8044-bcfa6c63622f` teve exclusivamente `end_date` alterada de `2027-05-31` para `NULL`, conforme regra permanente das agendas contínuas. Verificação SQL retornou uma única linha com `end_date IS NULL`. A configuração ativa das sextas já tinha prazo indeterminado. Demais propriedades e bloqueios permanecem intocados.
