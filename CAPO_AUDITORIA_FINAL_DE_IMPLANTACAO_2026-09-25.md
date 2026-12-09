## 09/12/2026 — CONTINUIDADE SAD — Consulta, comprovante, cancelamento e remarcação externa

**Solicitação da Titular:** pelo link exclusivo do estabelecimento SAD, seu responsável pelos agendamentos deve poder **visualizar se a consulta foi realmente agendada**, **cancelá-la quando necessário** ou **remarcá-la para outra segunda-feira**. Preservar identidade visual do CAPO e horários reais da nutricionista Juliana, sem incorporar pacientes SAD à base CAPO.

**Implementação transacional Supabase:** migration `supabase/migrations/20261209200000_sad_partner_manage_receipt.sql` (commit `86e06627c32a5cb2771cb8a721d7d345d8320d83`) aplicada no projeto `fftebavlhbfcrvrtnrld` com resultado `success=true`. Adicionadas a `private.sad_external_appointments` a referência histórica `rescheduled_from_id` e a origem exclusiva `sad_externo_remanejamento`, preservando registros anteriores. Criada `private.sad_booking_receipts` com RLS e somente hash SHA-256 do código de 24 bytes (48 dígitos hexadecimais), sem acesso direto anon/authenticated. `public.sad_book_for_edge` passa a devolver o **código de comprovante apenas após criação da consulta real**. A consulta `public.sad_appointment_status_for_edge` verifica token do estabelecimento ativo + comprovante individual + CMS, retornando só o registro correspondente e situação real `agendado/confirmado/cancelado/remarcado/faltou`. `public.sad_cancel_for_edge` permite cancelar **somente consulta futura agendada**; muda status para cancelado e desativa bloco SAD, liberando vaga, sob advisory lock e auditoria. `public.sad_reschedule_for_edge` exige **outra segunda-feira**, futura, nos 120 dias de horizonte; calcula vagas da agenda oficial com duração de 60 min para primeira consulta ou 30 min para retorno; cria nova reserva via `private.sad_book_core` antes de marcar a anterior como remarcada e desativar seu bloco; move o mesmo código de comprovante para o novo agendamento e registra `rescheduled_from_id`. A transação preserva a reserva antiga se a nova falhar. Duas datas são travadas em ordem determinística, evitando duplas reservas. O histórico de `private.sad_external_audit` permanece ativo. **Nenhuma gravação em `public.patients`**.

**Segurança:** o token permanente do SAD (somente hash no banco) continua sendo necessário para cada operação externa, além de comprovante individual e CMS, evitando pesquisa aberta por CMS/nome e exposição dos demais pacientes. Funções com acesso aos dados SAD continuam limitadas a `service_role`; confirmado no Supabase que `anon` e `authenticated` não têm EXECUTE em `sad_appointment_status_for_edge`, `sad_cancel_for_edge`, `sad_reschedule_for_edge` ou `sad_book_for_edge`.

**Edge Function:** `supabase/functions/sad-juliana-booking/index.ts`, commits `cae61b5f72e1cbd396992778a04989f38032803f`, `f4e439f33ce798f77f4210e84c756aa93718629d`, implantada versão **3 ACTIVE** no Supabase. Além de `slots/book`, aceita `status/cancel/reschedule`, valida tipos e comprimento de comprovante/CMS/data; esconde detalhes internos dos erros; CORS de origens CAPO e cabeçalhos de não-cache preservados. JWT público desabilitado apenas no Edge, com controle próprio do token e chamadas SQL por papel service_role.

**Interface:** `src/features/agenda/SadAppointmentManage.tsx` (commit `5fcca17c1eefc0b0218bfaf93a9bcc1aeaeab60b`), incluída na página `src/features/agenda/SadPublicBooking.tsx` (commit `72c62bfe23c029828f23d01805a63a1c41e014ef`), permite digitar comprovante e CMS, consultar situação com nome, data/hora e tipo, cancelar com confirmação ou selecionar outra segunda-feira e vaga livre para remarcação; utiliza a mesma identidade visual `sad-public.css` (commit `26a3a077d956dda81204e8fbd8944f1a213ee998`). Após criar o agendamento, apresenta código único e botão **Copiar código**, e consulta automaticamente sua situação na sessão atual. Um comprovante antigo não é recuperável publicamente; deve ser guardado no momento da reserva. O estabelecimento **não vê lista geral de pacientes**.

**Teste versionado:** `tests/unit/sad-partner-booking-management.test.ts` (commit `9ca85a404ea4929c8a3a1634b7d67c35f57d707d`) cobre contratos de consulta individual, restrições de acesso, histórico, bloqueio de duplicidade, cancelamento e botões. **Testes automatizados não foram executados com sucesso neste atendimento**, pois o repositório apresentou falhas anteriores de build no GitHub Actions e a rede do container local não conseguiu acessar o GitHub. Não foi criado comprovante real nem usado CMS verdadeiro durante a manutenção; teste completo end-to-end depende de emissão segura de link pelo Gestor, publicação Cloudflare e homologação com conta autorizada. **Não declarar a funcionalidade pronta para uso no site sem validação.**

**Status:** 🟢 banco instalado, Edge v3 ACTIVE, alterações da interface versionadas na `main`; 🟡 build/CI, publicação Cloudflare, testes com reserva real e aprovação final pendentes.

---

## 09/12/2026 — Correção visual cirúrgica do relatório PDF de horários

**Relato:** a Titular apontou que o PDF "Dias e horários dos profissionais" não estava no padrão solicitado (o mesmo padrão institucional dos PDFs de Transporte e Nutrição).

**Conferência da fonte:** o relatório anterior em `src/features/reports/professional-hours-pdf.ts` reutilizava `buildCapoDocumentPdf` com `reportLayout:true`, que aplica apenas uma listagem textual linear. Os modelos homologados possuem compositor próprio, papel A4, timbre oficial via `getCapoDocumentLogoJpeg`, faixas suaves em azul/verde, campos destacados, margens fixas e rodapé/paginação. Foram consultados `src/lib/pdf/capo-transport-request-pdf.ts`, `src/lib/pdf/nutrition-document-pdf.ts` e `src/lib/pdf/capo-document-pdf.ts`.

**Correção específica:** novo arquivo `src/lib/pdf/professional-hours-official-pdf.ts` (commit `3c013eda18072b0628a33d33fa1930fccaac66fc`) implementa compositor institucional isolado com timbre e faixas da paleta de Transporte/Nutrição, páginas A4, cabeçalho repetido, título, competência, quantitativo, agrupamento por profissional, especialidade, dias, horários, duração, café/alimentação, vigência, observações, autoria e rodapé com data/hora/página. Controle de quebra de página. Alterada apenas a chamada em `src/features/reports/professional-hours-pdf.ts`, commits `2cfb9cb12e361cd2619402d00dc1601d12ce6a93` e `58530a91a496a4b46dc96d37258e254286b65c62`; serviço de consulta/RPC e assinaturas de `buildProfessionalHoursPdf` preservados. **Não houve modificação** nos geradores compartilhados, de Transporte, Nutrição, em agendas, banco ou segurança.

**Prevenção de regressão:** `tests/unit/professional-hours-pdf.test.ts` ampliado (commit `79e7a91bd1a19f6efbc04247e64ec42d5615b651`) para conferir estrutura A4, timbre, título, faixas de conteúdo, intervalos e paginação do PDF resultante.

**Status/evidência:** 🟢 correção de código versionada em `main`; 🟡 execução integral dos testes, build, deploy Cloudflare e homologação visual por emissão real não comprovados. Até conferir download no navegador com o mesmo mês de referência, não declarar que a versão corrigida está online.

---

## 09/12/2026 — Manutenção cirúrgica: botão Gerar PDF do relatório de horários CAPO

**Ocorrência:** Titular informa que não consegue gerar PDF em `Relatórios Gerenciais → Dias e horários dos profissionais`.

**Diagnóstico em código real:** `src/features/reports/ProfessionalHoursPdfReport.tsx` chama corretamente `getRpcService().getProfessionalWeeklyScheduleReport(referenceMonth+'-01')`; o serviço consta no objeto `createRpcService` em `src/lib/supabase/rpc.ts`, mas o `switch` do transportador `createSupabaseTransport` **não continha** o caso `get_professional_weekly_schedule_report_for_interface`. Assim, o serviço retornava erro interno de contrato `RPC não cadastrada na camada CAPO.`, antes de chegar ao Supabase e à geração do PDF. Não é falha dos horários nem de marcação de consultas.

**Correção localizada:** incluído exclusivamente no `switch` do transporte de `src/lib/supabase/rpc.ts` o caso da RPC com parâmetro `p_reference_date`, preservando as assinaturas, demais RPCs, RLS, auditoria, todas as agendas e as rotinas homologadas de PDF de Transporte/Nutrição. Commit `b5fc8a186a167b4985254d56a42ee61c98c0ee6a`.

**Prevenção de regressão:** acrescido teste em `tests/unit/supabase-rpc.test.ts` que simula o cliente Supabase, chama `getProfessionalWeeklyScheduleReport('2027-01-01')` e exige o encaminhamento da RPC, dos argumentos e a resposta de sucesso. Commit `29342141bf2bbff143c224655542a5969f8ad914`.

**Verificação física:** função `public.get_professional_weekly_schedule_report_for_interface(date)` está presente no projeto Supabase oficial; `anon` sem `EXECUTE`; `authenticated` com `EXECUTE`, condicionado ao controle de papéis na própria função. Nenhuma migração ou alteração de dados de pacientes/agendas foi realizada para este conserto.

**Limites:** GitHub Actions `npm run build` voltou a mostrar `failure` nos commits desta manutenção, assim como em commits anteriores. Não há confirmação de deploy Cloudflare da nova `main` nem de execução autenticada do botão em navegador. **Correção no código realizada; homologação e disponibilidade online ainda pendentes.** Não afirmar que o PDF já baixou no ambiente publicado sem evidência.

---

## 09/12/2026 — VERDE COMPLEMENTAR — Contatos SAD, responsável e coordenadora, distribuição do link

**Solicitação aprovada como continuação da implementação SAD:** Titular quer um local no CAPO para cadastrar **até dois telefones, dois e-mails, nome do profissional responsável pelos agendamentos e nome da coordenadora do SAD**, gerar o link de agendamento externo e abri-lo diretamente nos WhatsApps/e-mails cadastrados com mensagem institucional previamente elaborada. Manter identidade e logotipo oficial do CAPO, Nutrição/Juliana, agenda oficial e isolamento de pacientes.

**Implementação Supabase**: migration `supabase/migrations/20261209195000_sad_partner_contacts.sql`, commit `f36ea26793829f278ad0c4331faa3ca72a5977b1`, aplicada com nome `sad_partner_contacts_20261209` e resultado `success=true`. Nova tabela `private.sad_partner_contacts` (RLS habilitada, sem acesso direto anon/authenticated) vinculada ao profissional da agenda SAD; armazena nomes do responsável e da coordenadora, dois telefones de WhatsApp em formato internacional brasileiro, até dois e-mails, autoria e data de atualização. Novas RPCs `public.get_sad_partner_contacts_for_interface()` e `public.save_sad_partner_contacts_for_interface(p_scheduler_name,p_coordinator_name,p_phone_1,p_phone_2,p_email_1,p_email_2)` com `SECURITY DEFINER`, validação de sessão/termo/ambiente via `private.sad_assert_internal_access` e autorização somente para o Gestor/Titular; valida nomes obrigatórios e ao menos um canal de contato. Não armazena a chave de acesso do link.

**Frontend**: atualização do painel existente `src/features/reports/SadLinkManagement.tsx`, commit `b482646f06c662bfc0b82d788eb67eb00fdbf168`. Formulário no Gestor/Relatórios Gerenciais para nomes, dois telefones e dois e-mails; salvar antes de gerar link. Após geração, exibir endereço exclusivo só naquela sessão e opções `Copiar link`, `Copiar mensagem`, `WhatsApp 1`, `WhatsApp 2`, `E-mail 1`, `E-mail 2`, e prévia do texto. A mensagem predefinida identifica CAPO, a nutricionista Juliana, SAD, dias autorizados, responsável pelos agendamentos, coordenadora, instrução para informar nome e CMS e link externo. Os atalhos WhatsApp usam `wa.me` e e-mail usa `mailto:`, ambos com destinatário e texto pré-preenchidos; **envio não é automático**: a pessoa usuária confere e confirma no aplicativo de destino. Não promete entrega, não usa chave de serviços externos, nem permite acessar dados clínicos. A geração e revogação segura do token SAD permanecem sob Gestor autenticado.

**Teste versionado:** `tests/unit/sad-invite-message.test.ts`, commit `37413903de560572c46e5e2f57eb3e2035b2e539`, contém casos para nomes de responsáveis e texto institucional. **A execução do teste e o build final não foram comprovados**, e a publicação Cloudflare, integração real de WhatsApp/e-mail e homologação operacional da Titular ainda aguardam verificação. Nenhum telefone, e-mail ou nome real foi criado na implantação.

**Status:** 🟢 Backend aplicado; 🟢 interface e mensagem pronta versionadas na main; 🟡 validação de CI/build/deploy e testes funcionais pendentes. Não declarar que mensagem foi enviada nem que link efetivamente compartilhado sem confirmação humana no WhatsApp/e-mail.

---

## 09/12/2026 — VERDE — Agendamento externo SAD da Nutrição, Juliana (implementação com validação operacional pendente)

**Autorização:** a Titular aprovou “VERDE” o protótipo visual e funcional do link externo SAD, com identidade oficial do CAPO. O estabelecimento terá link de alta entropia sem expiração automática, revogável pelo Gestor, para agendar primeiras consultas de pacientes externos SAD exclusivamente na segunda-feira da nutricionista Juliana Teixeira Rios Camargo. Identificação solicitada: nome e CMS, **sem criação de paciente em `public.patients` ou número CAPO**. Juliana poderá agendar retorno, confirmar atendimento, registrar falta, cancelar e remarcar com histórico, pela interface interna; paciente externo não pode consultar agenda interna ou ver pacientes de terceiros.

**Estado real da agenda conferido antes da implantação:** segunda-feira ativa, tarde 13h10–17h30, intervalo 16h10–16h30, base 30 minutos. Regra vigente da Nutrição: **primeira consulta 60 minutos consecutivos; retorno 30 minutos**. A manhã de segunda consta como dia da configuração, porém `agenda_weekdays.is_active=false`; não disponibilizá-la. Há agendamentos CAPO previamente existentes em segundas-feiras futuras (14/12/2026: 1; 21/12/2026: 4; 04/01/2027: 1; 18/01/2027: 1; 01/02/2027: 1); **não cancelados, excluídos ou remanejados**. SAD consulta ocupação real; enquanto link SAD ativo, CAPO não oferece novas vagas de segunda-feira, com guard adicional de concorrência no banco, mantendo atualizações dos agendamentos antigos. Após revogação do link, a exclusividade de novos slots CAPO cessa, sem liberar slots SAD ainda ocupados.

**Supabase instalado (migrations aplicadas com retorno `success=true`):**
- `20261209165000_sad_juliana_external_booking.sql`: `private.sad_partner_links`, `private.sad_external_patients`, `private.sad_external_appointments`, RLS, revogação de acesso direto, hashes SHA-256 do token, funções públicas de gestão autorizada, RPCs service_role de consulta/reserva, rotina transacional com bloqueio de agenda `agenda_blocks`, advisory lock e gatilhos de proteção nas agendas individuais/familiares. Commit `2dab20b798d46cd02691b08b8d96c6cd77cf7af7` (atualização pós-criação); aplicada com nome `sad_juliana_external_booking_20261209`.
- `20261209172000_sad_juliana_followup_status.sql`: retorno vinculado, marcação de presença/falta, cancelamento com liberação de bloco, remarcação histórica e motivo, seguindo permissões do CAPO. Commit `61b26ccbbc9e728e50e85605ebf7a608b7e13eab`.
- `20261209175500_sad_monday_exclusive.sql`: segunda-feira exclusiva para SAD **somente enquanto link ativo**, mantendo marcações anteriores, e RPC autenticada para Juliana consultar vagas SAD. Commit `55c30ca1da31e13541e84b6b81a34b28e0cfc836`.
- `20261209180000_sad_hide_mondays_from_capo_slots.sql`: alteração cirúrgica, com hash anterior do contrato, da RPC canônica de vagas para ocultar segundas-feiras de Juliana das novas marcações CAPO enquanto parceria ativa. Commit `2de08317894088c9483cc5f8d6e81ed54a179c83`.
- `20261209183000_sad_environment_isolation.sql`: autorização por contexto/ambiente efetivo; gestão do link somente administradores, demais ações internas limitadas à equipe autorizada e Juliana. Commit `94de6e2042a34853ad37d3608bce1bf6488c4d17`.
- `20261209184500_sad_external_dedup_limit.sql`: deduplicação por CMS/primeira consulta e limite antiabuso 50 novos agendamentos por hora, sem afetar retorno interno. Commit `34223c2bedafb03a611c6a25757d3908dd459a61`.
- `20261209185500_sad_edge_jwt_claims_compat.sql`: serviço externo autorizado somente com JWT role `service_role`, compatibilidade de formatos de claims. Commit `9604f974fc3205e2dd6fb73e963fc63882a54ff0`.
- `20261209191500_sad_internal_first_reschedule.sql`: permite remarcação interna da primeira consulta sem confundir com novo primeiro agendamento pelo parceiro, preservando validação de vagas e duplicidade externa. Commit `69c422f3b5784d332605ac7801496e5ef8731c8d`.
- `20261209193000_sad_private_audit.sql`: auditoria privada dos agendamentos SAD sem replicar nomes/CMS na trilha. Commit `8fecabd08b7a84be6287176cd6d43cd83ca756c4`.

**Edge Function:** `supabase/functions/sad-juliana-booking/index.ts`, Supabase `sad-juliana-booking` versão 2 ACTIVE, `verify_jwt=false` para permitir estabelecimento sem login, mas operações de banco somente via cliente com service role do servidor e token 256 bits revogável; aceita `slots` e `book`; CORS restrito aos domínios CAPO conhecidos, sem cache ou referrer, dados mínimos, sem listar pacientes; commit `07cce82196fc52af7c610cc89e839e0198e67863`.

**Interface da `main` (não comprovadamente publicada):** `src/features/agenda/SadPublicBooking.tsx` + `sad-public.css` com logotipo oficial já existente, cartões/cores CAPO, seleção de segunda-feira, 60 minutos consecutivos, nome, CMS, confirmação, sem consulta de cadastros CAPO; bypass do login **somente** para `/agendamento-sad` em `src/app/providers.tsx` (commit `4ca626dba30252ac0aede8fbaba662e994cfcc9f`). Token fica no fragmento da URL (`#token`), não na query string. `src/features/reports/SadLinkManagement.tsx` (commit `395cd87b25f687716e991a400adb26d1593fbfad`) e inclusão em `ReportsPage.tsx` (commit `5ffb6258dc22ee4a8f6358cbd54c297ea183b354`) permitem ao Gestor gerar, copiar e revogar link. `src/features/agenda/SadJulianaAgendaPanel.tsx` (commits `4bbff35116c4d8009a0806306f5034f867d36bd0`, `c2f866fc734d7de431ba660b1c307246763378a6`) é acessível pela agenda de Juliana em `AgendaPage.tsx` (commit `8d8b074d241a9555ffd1e5e7af568fc6279ae8ef`). Contém histórico externo SAD, retorno de 30 minutos, confirmação, falta, cancelamento e remarcação, sem registrar pacientes no CAPO.

**Teste:** caso `tests/unit/sad-external-booking-contract.test.ts`, commit `958d0f58f4483a2218015a70beff379c899c68f6`, escrito mas ainda **não executado com sucesso**. Conferência Supabase somente leitura: função de slots retornou horários plausíveis da segunda-feira 14/12/2026; em 09/12 havia **zero** registros em `private.sad_partner_links`, `private.sad_external_patients`, `private.sad_external_appointments`, `private.sad_external_audit`. Nenhum token foi emitido; nenhum paciente real usado em teste; agendamentos CAPO anteriores preservados. Permissões públicas verificadas: RPCs `sad_public_slots_for_edge` e `sad_book_for_edge` sem EXECUTE para `anon`/`authenticated`, com EXECUTE exclusivamente `service_role`. Funções internas por papéis exigem autenticação, termo e ambiente.

**Pendências verificáveis:** GitHub Actions `npm run build` permanece **failure** inclusive em commits anteriores da base; logs GitHub não foram recuperados (404 BlobNotFound) e não houve build local integral. **Não confirmado deploy Cloudflare da nova interface, rota pública real em navegador, disponibilidade real com token válido, agendamento/retorno autenticados, provas de concorrência, usabilidade e homologação pela Titular.** O Edge Service foi implantado, mas a interface não está comprovadamente online. A emissão do link real fica para o Gestor após publicação e validação funcional; não entregar link fictício nem gerar token sem sessão autenticada. A equipe deve conferir previamente as consultas CAPO já existentes nas segundas. Regras específicas e período comercial SAD podem ser administrados via revogação do link; não assumida data de término.

**Status:** 🟢 infraestrutura de banco e Edge Function efetivamente instaladas, isoladas e versionadas; 🟢 código frontend e testes incluídos na `main`; 🟡 testes automatizados, build, frontend online, autenticação de emissão do link, operação end-to-end e homologação **pendentes**. Não encerrar como concluído operacionalmente sem evidência.

---

## 09/12/2026 — VERDE — Inclusão de PDF de dias e horários semanais dos profissionais

**Autorização expressa da Titular:** “verde para inclusão desse relatorio”, com referência ao modelo já apresentado e exigência de **geração de PDF nas mesmas configurações institucionais dos PDFs de Transporte e Nutrição**. Relatório exclusivamente operacional, gerado dentro do CAPO em **Relatórios Gerenciais**, sem modificar as regras de agendas ou os geradores existentes homologados.

**Backend instalado no Supabase oficial** (`fftebavlhbfcrvrtnrld`): migration `professional_weekly_schedule_report_20261209`, fonte `supabase/migrations/20261209103000_professional_weekly_schedule_report.sql`, commit `b61fadb2e37ad04e3bec5dbeaacbea2c22e98d62`. RPC `public.get_professional_weekly_schedule_report_for_interface(p_reference_date date)` exclusivamente de leitura, valida sessão e termo, conta ativa e autorização Gestor/Titular ou Coordenador; considera grades semanais ativas que intersectam o mês de referência, profissionais ativos de produção, dias ativos, especialidades e intervalos recorrentes de alimentação/café. Não inclui dados clínicos, de pacientes, perfis de homologação nem intervalos de bloco pontual. Respeita o contexto de visibilidade do profissional. `anon` sem EXECUTE; `authenticated` somente pode chamar a RPC, que revalida papéis e contexto.

**Frontend na `main`:** serviço autorizado em `src/lib/supabase/rpc.ts` (commit `6f03789bf8ca3890d3d29603a7f41b1a11753d33`); gerador de PDF `src/features/reports/professional-hours-pdf.ts` (commit `647a87cf74e54c0ab5089180cdbeee5761218fe8`) reutiliza `buildCapoDocumentPdf`, incluindo o timbre oficial existente, A4, paginação, emissão, autoria/identificação e rodapé institucional, sem alterar os arquivos de PDF Transporte/Nutrição. Exibe profissional, especialidade, dias, faixa horária, duração, intervalos e vigência. `src/features/reports/ProfessionalHoursPdfReport.tsx` (commits `23c8502f46796b745cf09cbfe4e3ce4fc18adac7` e `15fbb63489b92f9e54197dba496fa687ecdff97d`) inclui mês de referência, botão Gerar PDF e mensagem de resultado; `src/features/reports/ReportsPage.tsx` (commit `774bd38de6c7f0a801f143d0903f8bac90cf543a`) adiciona o componente somente ao painel **Relatórios Gerenciais**, preservando relatórios profissionais e administrativos.

**Teste versionado:** `tests/unit/professional-hours-pdf.test.ts` (commit `45013e8dca160ab0bd9bdf297e9daabec34c9f7e`) cobre dias, horários, intervalos, mês vazio, ausência de dados de pacientes e estrutura de Blob PDF. **Não há evidência de que a suíte tenha sido executada com sucesso**.

**Verificação física:** migration registrada no Supabase (`20261209133725`); definição da RPC recuperada; `anon` sem execução e `authenticated` com execução condicionada ao próprio controle da RPC. Leitura administrativa somente SQL confirmou oito configurações semanais vigentes em janeiro de 2027; não houve alteração de dados reais. O GitHub Actions `Validate production build` segue falhando na main, incluindo commits anteriores e posteriores; logs não recuperados anteriormente, motivo ainda não verificado.

**Status:** 🟢 RPC implantada e verificada estruturalmente; 🟢 interface e compositor de PDF versionados na main; 🟡 CI/build, publicação Cloudflare, teste funcional autenticado do botão e homologação operacional pendentes de verificação. Não declarar a opção disponível na versão online até confirmar deploy. Não pedir novamente aprovação funcional já concedida para as etapas técnicas deste escopo.

---

## 08/12/2026 — 🟡 Execução efetiva do novo fluxo: bloqueio imediato + remanejamento administrativo

**Escopo autorizado:** implementar a regra VERDE registrada neste Documento Mestre: bloqueio pontual operacional de agenda imediato, solicitações automáticas vinculadas quando atingirem consultas, vermelho “Aguardando remanejamento”, ação Remanejar e encerramento administrativo somente após resolução. Preserve os fluxos independentes de grupo/visita, rotina de café/alimentação, perfis, RLS e agenda permanente. **Trabalho executado neste chat, não apenas diagnóstico.**

**BACKEND instalado no Supabase oficial `fftebavlhbfcrvrtnrld`:**
- Migration `capo_agenda_remanejamento_fluxo_transacional_20261208`, fonte `audit/capo_agenda_remanejamento_fluxo_transacional_20261208.sql`, commit `55a3de044bed91f9e9a47333189508fb19a23156`: extensão pontual das RPCs existentes `create_agenda_block_for_interface` e `create_agenda_period_for_interface` para os tipos `bloqueio`, `reuniao`, `atividade`, `relatorio`, com trigger de pós-inserção `trg_capo_agenda_remanejamento_request`. Na mesma transação da gravação, consulta agendamentos individuais e familiares afetados, cria solicitação administrativa e grava vínculos nas tabelas privadas já existentes, sem cancelar/remarcar consultas. Uma mesma operação de bloqueio por período compartilha a solicitação; nova solicitação só existe com consultas atingidas. Qualquer erro de criação da solicitação desfaz o bloqueio. Conflitos reais, bloqueios estruturais/recorrentes, grupos e exceções não foram reescritos.
- Migration `capo_agenda_remanejamento_read_20261208`, fonte `audit/capo_agenda_remanejamento_read_20261208.sql`, commit `23da8d9acc30a7a22cda6cb7f28df7162b92ba7e`: leitura autorizada dos blocos e agendamentos originais, distinguindo individual, familiar e grupo, com situação derivada do registro real.
- Migration `capo_agenda_remanejamento_pending_grid_20261208`, fonte `audit/capo_agenda_remanejamento_pending_grid_20261208.sql`, commit `87feb241a80f5ac3f3345d17aea40679e6541dd0`: leitura protegida das pendências por período/profissional, para projeção em vermelho na grade.
- Mantida proteção anterior `private.capo_agenda_remanejamento_guard` contra encerramento prematuro de solicitações. Trigger oficial de solicitações notifica o Administrativo ao criar e o solicitante ao concluir, conforme regras já existentes.

**FRONTEND versionado na `main`:**
- `src/lib/supabase/rpc.ts`: novos contratos de leitura autorizada; commits `757f4a43dd738d3bbb067cd4de8668dc8b106945`, `f9ba00c2185971213cd7c85bfda543f6892de021`.
- `src/features/requests/RequestsPage.tsx`: mostra profissional, período/razão, lista de consultas atingidas e situação em tempo real, botão **Remanejar**, retorno à solicitação, atualização das pendências e botão Concluir desabilitado enquanto houver itens sem resolução; backend igualmente mantém o impedimento. Commits `93dc38b6812cd65343f610906a32c6a52eb66ba1`, `8f1418eaa431a958536a202559dadcb219197a7b`, `28fb21570e11d41671d9984b932cd971f8a20f45`, `0e5f5f7306066f88f23859b783332cc38587cf82`, `040e99fe08b719f08553f410abbdefc2aed9e317`.
- `src/features/agenda/AgendaPage.tsx` e `agenda-page.css`: sinalização vermelha “Aguardando remanejamento” nas visões dia/semana/mês e ação administrativa por item; formulário de remanejamento individual pré-selecionado, acesso à remarcação familiar canônica, remanejamento específico de participante de grupo e retorno à solicitação. Aviso WhatsApp permanece de envio manual quando os dados autorizados estão completos; nenhuma mensagem automática enviada. Commits `6c1fd86accb7754491ad5a54cac629b5e9af06e7`, `93a3fd8c490e640bd7c5d4b7d4a01991fb225fe1`, `739095a2321670b57b27e48ba146a9f2d1e0c074`, `2ccce0e30479ef303c721f8c739ae3f1edcf76dc`, `91a3a87b6048f37481d12fe531e325f1415d2376`.
- `src/features/agenda/OwnAgendaManager.tsx`: feedback ao profissional confirma envio da solicitação administrativa quando aplicável; commit `cfa38fc8acee48d7532b1b30903155b2593f221f`.
- Testes unitários adicionados `tests/unit/requests-page.test.tsx` (`5e0d2f3437e724a4ab39cd2d907d75b6a51182f1`) e `tests/unit/AgendaPage.test.tsx` (`8f850d4a17eee578fa918be8f006998b7db9eb6a`).

**Pós-check físico realizado:** definição atual das duas RPCs de criação e das duas RPCs de leitura conferida por hash; trigger de criação de solicitação presente na tabela `agenda_blocks`; `anon` sem execução nas RPCs e no helper interno; `authenticated` acessa apenas RPCs autorizadas; nenhum item real criado nas tabelas de vínculos durante a verificação (ambas com contagem zero). Nenhuma consulta real criada, cancelada ou remarcada para teste. Migrações de backend retornaram sucesso.

**Limites de evidência e pendências obrigatórias:** GitHub Actions `Validate production build` retornou falha também em commits anteriores e posteriores à intervenção; job publicado sem steps/logs acessíveis (download dos logs 404 BlobNotFound). Não foram executados aqui `typecheck`, suíte unitária, build local nem teste autenticado ponta a ponta. Interface versionada na `main` não equivale a deploy confirmado em Cloudflare. Testar tecnicamente e, somente após resultado satisfatório, publicar em destino CAPO validado com autorização vigente; validar operacionalmente em Manuteste/dados fictícios antes de homologação. Não simular criação de bloqueios, consultas ou solicitações com dados reais em produção. Não declarar homologação automática.

**Estado desta implementação:** 🟢 backend implantado e conferido estruturalmente; 🟢 interface e testes versionados na `main`; 🟡 CI/build, implantação da interface, teste funcional autorizado e homologação operacional pendentes. Não pedir novamente VERDE para a execução documental deste escopo já autorizada; tratar bloqueio técnico real sem reabrir regras aprovadas.

---

## 08/12/2026 — VERDE — Novo fluxo transversal: bloqueio imediato com remanejamento administrativo pendente

**Determinação da Titular:** substituir, para bloqueios operacionais pontuais, a exigência de remanejamento prévio (referências 28.216/28.217 de 09/11/2026) pelo bloqueio imediato da disponibilidade, com solicitação automática de serviço ao Administrativo Operacional quando houver consultas atingidas. Autorização para montar o fluxo e registrá-lo na main. Abrangência transversal, sem exceção por nome de profissional. Preservar a regra de intervalos homologada em 08/12, grades permanentes, histórico, isolamento de produção/homologação, permissões e demais módulos.

**Fluxo obrigatório:**
1. Profissional autorizado registra bloqueio total/parcial, reunião, atividade ou relatório na própria agenda, com período e motivo; Gestor mantém suas permissões. Banco valida grade, conflitos reais e contexto, identifica consultas ativas atingidas e impede imediatamente novas reservas no período. Intervalos de café/alimentação não são conflitos.
2. Sem consultas atingidas: bloqueio normal, sem solicitação desnecessária.
3. Com consultas atingidas: gravar bloqueio e solicitação administrativa vinculada na mesma transação, deduplicada por operação. Não cancelar, remarcar, registrar falta ou excluir consultas automaticamente. Manter pacientes existentes visíveis em vermelho, com texto “Aguardando remanejamento”; manter horário indisponível para novas reservas.
4. Solicitação apresenta profissional, período, motivo, nomes e horários originais das consultas atingidas, com acesso restrito ao Administrativo autorizado. Identificar pacientes individuais, familiares cuidadores e participantes de grupo pelos contratos canônicos, sem duplicar cadastro ou incluir informação clínica. Manter referência estável ao agendamento original e progresso derivado do estado real.
5. Botão individual **Remanejar** abre diretamente a agenda do profissional responsável, com paciente/consulta original pré-carregados e modalidade existente “Remanejamento pelo CAPO / Bloqueio de agenda”, exibindo apenas horários válidos. Reutilizar RPCs e fluxo oficial de remanejamento, inclusive WhatsApp manual conforme comportamento existente; não criar novo mecanismo de agendamento. Após confirmação, voltar à solicitação e atualizar progresso pelo banco.
6. Ao resolver todas as consultas atingidas, retirar a sinalização vermelha e apresentar bloqueio definitivo; não reabrir a disponibilidade. Administrativo conclui o serviço pelo módulo existente somente quando todas as pendências estiverem resolvidas, sem justificativa artificial; notificar o profissional pelo fluxo oficial de conclusão. Preservar histórico de remarcação e autoria.
7. Prevenir duplicidade, concorrência e conclusão prematura; falha na criação da solicitação deve desfazer o bloqueio correspondente quando houver consultas afetadas. Não usar avisos soltos como substituto da solicitação de serviço. Bloqueios de grupo e visita domiciliar devem preservar seus contratos específicos; validar remanejamento de participantes e familiares sem ampliar permissões. Ajustes estruturais, exceções de horário e demais fluxos não estão autorizados a sofrer alterações indiscriminadas.

**Plano de implementação:** conferir estrutura física existente (agenda_blocks, solicitações/eventos, vínculos de consultas, notificações, RPCs de remanejamento e disponibilidade); reutilizar contratos e ampliar somente o necessário; backend transacional primeiro, interface Agenda/Solicitações depois; testar bloqueio sem/com pacientes, concorrência, duplicidade, remanejamento parcial/total, impedimento de conclusão antecipada, retorno à solicitação, grupo/familiar, isolamento, permissões e não regressão de intervalos. Registrar evidências físicas e commits. Não alterar consultas reais para teste.

**Status:** VERDE funcional registrado pela Titular; especificação aprovada para implementação. Este registro documental não equivale à instalação de migration, alteração da interface, publicação ou homologação operacional. 

---

## 08/12/2026 — 🟢 HOMOLOGAÇÃO PELA TITULAR — Regra transversal de bloqueios operacionais e intervalos

A Titular determinou expressamente “homologa e registra” após a implementação no Supabase oficial e a apresentação do pós-check da regra transversal de bloqueios. **Ocorrência funcional homologada pela Titular e encerrada administrativamente.** Mantida a regra única para todos os profissionais: café e alimentação não impedem bloqueios operacionais totais/parciais, reuniões, atividades ou relatórios; preservar consultas, grupos, visitas domiciliares, intervalos permanentes, permissões e remanejamento obrigatório quando houver consultas afetadas. Referências: migration agenda_unify_operational_blocks_and_intervals_20261208, commit 356e6d727154e1d22fffb82319fc152ca7561d4e e registro de auditoria b1d8840ed2cc3aa3db60e4b6b3f7eb6a172881e4. A homologação expressa não constitui evidência de teste autenticado de gravação: esse teste não foi executado pelo agente, permanecendo como observação técnica independente, sem reabrir a homologação concedida. Não modificar novamente o fluxo sem ocorrência concreta e autorização. Nenhum bloqueio de reunião criado pelo agente nesta homologação.

---

## 08/12/2026 — VERDE — Regra transversal de bloqueios operacionais e intervalos de rotina

**Autorização:** Titular solicitou revisar todos os profissionais e unificar a regra, após relatos de impedimento no bloqueio de reunião do Ilton em 18/12 e de bloqueio na agenda da Scheilla. Intervalos de café/alimentação não constituem conflito com bloqueios operacionais totais ou parciais. Preservar consultas, grupos, grades permanentes e conflitos reais.

**Diagnóstico físico:** create_agenda_period_for_interface excluía intervalos apenas para o tipo bloqueio; reunião, atividade e relatório continuavam sujeitos a falso conflito. O pré-check também não considerava integralmente a vigência da grade. Revisados tipos de blocos ativos dos profissionais e perfis de homologação. Identificado intervalo recorrente de quarta-feira de Jaqueline 15h–15h30, “Café / estudo”, ainda classificado como outro, sem vínculo com grupo; os demais registros outro identificados eram grupos de Psicologia protegidos.

**Execução:** migration agenda_unify_operational_blocks_and_intervals_20261208 aplicada com sucesso no Supabase oficial. SQL versionado em audit/agenda_unify_operational_blocks_and_intervals_20261208.sql, commit 356e6d727154e1d22fffb82319fc152ca7561d4e na main. Duas RPCs existentes ajustadas: create_agenda_period_for_interface e create_agenda_block_for_interface. Bloqueio, reunião, atividade e relatório deixam de conflitar com intervalo/alimentação; no planejamento por período, a vigência da configuração e a distinção entre data específica e recorrência são verificadas. Preservadas as regras especiais de bloqueio geral, grupos, remanejamento obrigatório, autorização e ACL. Corrigido unicamente o tipo do intervalo de quarta-feira de Jaqueline (2123789e-c7e8-40d5-bb10-56c53f35ea7a), sem alterar horários ou recorrência. Nenhuma consulta criada/remarcada/cancelada, nenhuma edição de frontend, nenhuma mudança em grupos ou visitas domiciliares.

**Pós-check:** hashes das funções bloco/período antes: 3e2a036bcf20a354db77ebdb663674bc / e5bc3427d9b99fcbeb5a03d75320f691; depois: 5f914a5eb6f3327dfb77e7dc4b72909f / 4b51ad2e2e4256aaa8fad96748e78eda. ACL autenticada preservada, anon sem execução; presença de validação de remanejamento confirmada. Classificação do intervalo de Jaqueline confirmada. Consulta de verificação somente leitura para Ilton em 18/12, 08h10–15h00: dois intervalos preservados e zero conflitos de blocos não rotineiros para cada um dos quatro tipos operacionais. Nenhuma consulta individual encontrada nesta data na leitura anterior. Não houve chamada de gravação autenticada nem teste operacional da Scheilla (data/horário não informados); sem homologação funcional antecipada. **Status: implementação e verificação estrutural concluídas; teste operacional pendente.**

---

## 07/12/2026 — 🟢 HOMOLOGAÇÃO PELA TITULAR — Solicitações administrativas: conclusão sem justificativa obrigatória

**Relato operacional:** ao tentar concluir uma solicitação administrativa, a interface exigia texto de providência ou justificativa com pelo menos cinco caracteres, mesmo quando não havia motivo adicional a informar. **Regra solicitada:** registrar os passos realizados quando existirem e permitir a conclusão sem justificativa inventada; manter comunicação de andamento e conclusão ao solicitante.

**Diagnóstico físico:** a interface `src/features/requests/RequestsPage.tsx` exigia texto em todas as ações exceto iniciar; a RPC `public.update_administrative_request_for_interface` também aplicava comprimento mínimo a `complete`. Os campos `administrative_requests.administrative_response` e `administrative_request_events.detail` aceitam NULL. O trigger `notify_admin_request` já notifica o solicitante quando a situação passa a `in_progress`, `completed` ou quando uma providência é registrada conforme sua condição; não foi alterado.

**Correção pontual efetuada:** interface alterada para não exigir texto ao clicar em **Concluir**, com instrução de preenchimento opcional e mensagem de confirmação; teste automatizado adicionado. A migração versionada `supabase/migrations/20261207211500_complete_administrative_request_without_justification.sql` substituiu somente a definição da RPC vigente, excluindo `complete` da lista de ações que exigem justificativa e persistindo NULL ao concluir sem texto. **Registro de providência, devolução, reenvio, recusa e cancelamento continuam exigindo mínimo de cinco caracteres.** Autorizações, máquina de estados, histórico de eventos, notificações, RLS e demais módulos não foram alterados.

**Evidência:** migração Supabase `complete_administrative_request_without_justification_20261207` retornou sucesso; leitura posterior da definição física confirmou `complete` fora da exigência textual, conclusão mantida, histórico e permissões `EXECUTE` de `authenticated` preservados e `anon` sem execução. Commits da main: `ded3b5de4ed4d5cf303df809463a89a42469b7df` (tela), `9509c3fa3fb2d536e722b3d6514d6b7503763194` (teste), `414e3e48893254f33e3a4e64ef7d3365f8085722` (migração).

**Homologação expressa da Titular (07/12/2026):** após apresentação dos resultados da manutenção, a responsável determinou **“pode fechar homologado”**. **Encerrar administrativamente esta ocorrência de correção como APROVADA/HOMOLOGADA PELA TITULAR**, sem reabrir o escopo de regra de negócio ou solicitar novo aceite. A aprovação da Titular não é evidência de execução de teste funcional fim a fim. **Ressalva técnica preservada:** build automatizado do GitHub registrou falha sem causa diagnosticada, e não houve comprovação de publicação Cloudflare ou teste da interface publicada; esses itens permanecem como pendências técnicas independentes de implantação/observação, sem invalidar a decisão formal de homologação. Supabase corrigido e verificado, frontend e teste commitados na main; nenhum dado fictício será criado para testes. **Status: 🟢 homologado pela Titular e ocorrência funcional encerrada; 🟡 confirmação técnica do build e publicação pendente separadamente.**

---

## 07/12/2026 — 🟡 TESTE FUNCIONAL EM SUSPENSO — comunicação interna: recado em equipe

**Decisão da responsável:** deixar a validação funcional da conversa em grupo **pendente até o próximo envio real de um recado à equipe**, sem criar mensagens de teste, sem exigir teste imediato e sem declarar homologação antecipada.

**Escopo esperado:** quando um recado for destinado a mais de um usuário, todos os destinatários e o remetente devem visualizar **uma única conversa compartilhada** com todas as respostas, identificação do autor, ordem cronológica, avisos e leitura individual. Os acessos de usuários não participantes devem permanecer negados. Mensagens individuais, demandas administrativas e conversas históricas não podem sofrer regressão.

**Estado técnico nesta data:** alteração de conversa em grupo preparada na branch `fix/comunicacao-interna-grupos-20261207`, PR [#28](https://github.com/danielecarvalho45/caposistema/pull/28), **ainda não integrada à main, não aplicada ao Supabase de produção e não implantada**. Workflow de build do PR falhou sem causa confirmada pelos logs disponíveis; não é possível validar o comportamento de grupo na aplicação online neste estado. A implantação depende de validação técnica anterior à verificação operacional.

**Gatilho futuro de validação:** após integração segura e publicação da funcionalidade, aproveitar o **próximo recado real enviado a múltiplos profissionais** para verificar se as respostas dos participantes permanecem no mesmo fio, com autoria e notificações corretas. Registrar evidências e resultado somente após observação; se a implantação ainda não tiver ocorrido, manter pendente e não atribuir à versão atual o comportamento novo.

**Status:** 🟡 pendência deliberadamente suspensa; nenhuma alteração adicional de código, banco, mensagens ou publicação por este registro. Não reabrir o teste antes do recado em equipe, salvo defeito ou risco comprovado.

---



### 07/12/2026 — Manutenção cirúrgica — bloqueio de agenda da psicóloga Jaqueline em 21/12/2026
Relato: Jaqueline (Psicologia) não conseguia registrar bloqueio total da agenda para segunda-feira, 21/12/2026, embora a agenda estivesse aberta. Diagnóstico físico informado na execução: sem agendamento de paciente ou atendimento familiar na data e sem bloqueio específico prévio; um bloco recorrente ativo de segunda-feira, 15h–15h30, descrito como “Café / estudo”, estava classificado tecnicamente como `outro`, gerando falso conflito na RPC `create_agenda_period_for_interface`. A regra homologada de bloqueio geral exclui intervalos de café/alimentação do conflito; por isso, a correção foi limitada ao registro de agenda `e5c813ce-4353-439f-a10f-d75d16e04470`: atualização no Supabase de `block_type='outro'` para `block_type='intervalo'`, preservando descrição, faixa horária, recorrência semanal, vínculo de configuração e estado ativo. O UPDATE retornou a linha alterada e nova verificação da condição de conflito retornou zero registros incompatíveis. O registro semelhante de quarta-feira ficou intocado. Nenhuma interface, função, migration, agenda de pacientes ou bloqueio em nome da profissional foi alterado nesta manutenção; auditoria existente preservada. **Encerramento da ocorrência pontual em 07/12/2026:** a Titular confirmou expressamente “bloqueado pode concluir”, informando que efetuou o bloqueio da agenda referente a 21/12/2026. Registrar o bloqueio como realizado segundo confirmação operacional da Titular e concluir esta solicitação específica; não presumir conferência independente da persistência em banco. **Pendência futura distinta:** na próxima tentativa de bloqueio feita pela própria Jaqueline em seu login, a Titular verificará se o problema original também foi resolvido para esse acesso. Até tal teste, não declarar homologado o funcionamento do bloqueio pelo login da profissional. Não houve novo SQL, modificação de interface ou publicação nesta atualização documental. Registro documental retrospectivo com base nas evidências da manutenção relatadas em 07/12/2026; sem nova execução SQL nesta atualização.

## 04/12/2026 — VERDE — continuidade Scheilla: preservar dia e horário

Manuteste TESTE-CAPO-0007: presença 04/12 08h10, semanal registrado; consulta 15/12 08h00 preexistente por remarcação manual de 30/11. Não foi criada pela recorrência. Titular reafirma que semanal/quinzenal exige exatamente +7/+14 dias, mesmo horário; somente alteração expressa permite outra data. Escopo: reconhecer divergência na reserva existente, informar data esperada e registrada, preservar reserva e encaminhar alteração pelo fluxo existente, sem duplicar, apagar ou mudar silenciosamente. Abrange Scheilla e Psicólogo 2, individual e continuidade familiar já integrada; proteger demais perfis, grupo, cadastro, histórico e isolamento. Backup backup/scheilla-dia-hora-2026-12-04. VERDE recebido. Testar retorno existente compatível/incompatível, escolha semanal/quinzenal, indisponibilidade e remarcação; não movimentar dados reais. Risco baixo na mudança de resposta, homologação pendente.

---

## 04/12/2026 — Execução: continuidade familiar Scheilla

Migração scheilla_family_continuity_20261204 aplicada; SQL audit/scheilla_family_continuity_20261204.sql. Preferência privada por fila de acompanhamento familiar e profissional, 7/14 dias, sem acesso direto dos clientes; RPC exclusiva Scheilla/Psicólogo 2, presença confirmada, contexto e vínculo verificados, retorno existente reaproveitado, grade oficial e RPC familiar original reutilizadas. Frontend d8d14a894003753607b830fd16ea1dcf5e2b6c53 reutiliza modal individual para familiar. Build/publicação anterior 9f408f8 comprovados pelo log Cloudflare da Titular (14:39:56 UTC). Limitações: remarcação familiar no Manuteste bloqueada até validar roteamento isolado; produção emite aviso administrativo, ainda não solicitação completa com aceite; encerramento familiar apresenta orientação, sem encerrar paciente vinculado, ainda precisa integrar fluxo próprio. Não declarar conclusão integral ou homologação. Novo build, deploy e testes operacionais pendentes de evidência. Nenhum agendamento real modificado nesta etapa.

---

## 04/12/2026 — VERDE — Sequência de atendimento da Scheilla e Psicólogo 2

Titular autorizou adequação cirúrgica da interface profissional para individual, familiar cuidador e Arteterapia: antes da presença, somente Iniciar atendimento e Falta; após presença, abrir continuidade da modalidade. Preservar recorrência semanal individual/grupo, alternativas de grupo, retorno familiar, solicitações e permissões administrativas, demais perfis inclusive Danilo, registros históricos e isolamento. Diagnóstico: AgendaPage expõe seletor de frequência e escolhas de grupo antes da presença, retorno familiar inline após confirmação e cancelamento genérico; ações administrativas da imagem correspondem ao contexto administrativo e não devem ser retiradas desse contexto. ChatGPT executor, backup backup/scheilla-sequencia-atendimento-2026-12-04. Alteração frontend delimitada, sem modificar RPCs ou dados; homologação pendente.

---

## 04/12/2026 — Complemento da replicação pontual Scheilla — familiares cuidadores

Por determinação expressa da Titular, incluir também os dois atendimentos de familiar cuidador de 27/11, inclusive horário já transcorrido, exclusivamente em 04/12. Origem e destino cruzados em family_psychology_appointments; horários 08h10–09h10 e 10h30–11h30, fila scheduled, vínculos existentes, sem retorno ativo já vinculado, sem impedimento por psicólogo do paciente vinculado, sem bloqueio ou exceção identificados. Inserção administrativa direta e transacional de dois retornos, com referência return_from_id à origem, status agendado, autoria administrativa atribuída à conta da Titular que autorizou a operação (sem simulação de login), nota de lançamento técnico e triggers preservados. A operação excepcional não utiliza a RPC normal de retorno, que veda horário passado e exige presença anterior; não altera essa regra nem registra presença ou falta. Sem alterar fila, histórico anterior, grade, código ou regras gerais. Não houve envio de avisos. Conferir agenda visualmente; total esperado 9 registros, incluindo 7 já conferidos no lançamento anterior. A causa da dificuldade manual e ausência de recorrência permanece fora do escopo.

---

## 04/12/2026 — Operação pontual autorizada — replicação da agenda Scheilla de 27/11 para 04/12

VERDE expresso da Titular para reproduzir os mesmos pacientes e horários exclusivamente em 04/12, incluindo participante que faltou na sessão anterior. Conferência prévia: origem 7 registros (1 individual 09h10, 6 grupo 13h30–17h); destino já tinha o mesmo individual às 09h10 com falta registrada. Preservado integralmente. Grupo vigente, capacidade 8, 6 pacientes reais ativos e não falecidos, ciclos ativos e vínculos de especialidade existentes, sem conflitos de pacientes/profissional/familiar nem bloqueio identificado. Inseridos somente seis registros de grupo com status agendado em transação única, com trava de agenda, verificações de disponibilidade, duplicidade, elegibilidade e quantidade esperada, mantendo triggers e restrições existentes. Operação administrativa direta no banco, sem simular login, sem copiar presença/falta da origem, sem novas funções, sem alteração de grade, periodicidade, histórico, código ou configurações. Conferência posterior: 7 registros na origem, 7 no destino, correspondência de paciente e início/fim em 7/7, 6 novos agendamentos de grupo, 1 falta individual preexistente preservada. Não houve envio de WhatsApp nem confirmação de presença. Causa da ausência de agendamento automático e da dificuldade manual não investigada nesta operação; eventual correção funcional requer diagnóstico e escopo próprio. Aguardando conferência visual da Titular.

---

## 02/12/2026 — HOMOLOGADAS, ENCERRADAS E CONGELADAS — Fisioterapia e liberação temporal do Manuteste

Titular confirmou expressamente ter realizado teste operacional tanto da alteração de comportamento da agenda implementada pelo Codex quanto da liberação temporal do ambiente de teste implementada pelo ChatGPT, autorizando a homologação de ambas.

### 1. Continuidade individual da Fisioterapia — Danilo / Homologação Fisioterapia
Escopo aprovado: periodicidade semanal/quinzenal por acompanhamento, próximo retorno individual conforme grade oficial, data específica, OK sem nova gravação, alteração de frequência, solicitação de remarcação ao Administrativo e encerramento no fluxo existente, sem grupos ou familiar cuidador. Preservar Psicologia e demais especialidades. Conferência independente nesta etapa: AgendaPage.tsx na MAIN contém isDaniloFlow e integração com capo_danilo_individual_continuity; Supabase registra migração danilo_individual_continuity versão 20261202205850. Build e testes anteriores conforme relatório do Codex; não repetir como testes independentes do ChatGPT.

### 2. Regra temporal geral do Manuteste
Escopo aprovado: registro antecipado de atendimento em perfil profissional fictício próprio, sem UUID fixo, inclusive futuros perfis de homologação, com conta/contexto de homologação ativos, paciente fictício, profissional fictício ativo e guardas de autorização e isolamento preservados; extensão à RPC de familiar conforme implantação registrada. Migração manuteste_temporal_geral_20261202 versão 20261202211900 confirmada no Supabase. Manter bloqueios da produção, grade oficial, disponibilidade, permissões e dados reais protegidos. Não interpretar esta homologação como liberação indiscriminada de restrições temporais independentes.

### Fechamento
Ambas as manutenções HOMOLOGADAS, ENCERRADAS E CONGELADAS pela aprovação operacional expressa da Titular, aplicando a Regra Suprema. Evidência operacional é a declaração da Titular no chat; não presumir execução individual de todos os cenários, perfis, testes de concorrência, familiares, produção ou validação independente do deploy Cloudflare. Ressalvas técnicas anteriores e problemas preexistentes fora do escopo permanecem registrados. Novas intervenções somente diante de defeito concreto ou novo escopo específico autorizado por VERDE. Nenhuma alteração de código, banco, configuração ou dados nesta homologação; somente registro documental.

---

## 02/12/2026 — Implantação — Liberação temporal geral de atendimento no Manuteste

Migração Supabase manuteste_temporal_geral_20261202, versão 20261202211900, aplicada com sucesso. RPC de presença individual/grupo deixa de restringir exceção a UUID fixo do Psicólogo 2; RPC de familiar passa a usar exceção equivalente, vinculada ao paciente fictício de origem. Exige conta ativa de homologação, contexto habilitado, papel profissional, profissional efetivo igual ao da consulta e fictício ativo, paciente fictício e proteção de escrita preexistente. Preserva autenticação, termo, autorizações, transições de status, auditoria e bloqueio futuro da produção. Conferência estrutural pós-migração nas duas RPCs: sem UUID fixo, guardas presentes, anon sem EXECUTE e authenticated com EXECUTE. Backup de código e SQL original em audit/rollback_manuteste_temporal_geral_20261202.sql (ad9f85ef); SQL aplicado em audit/manuteste_temporal_geral_20261202.sql (0eb8fead). Nenhuma alteração de frontend, dados, grade ou horários. Não houve teste autenticado de ponta a ponta nem teste dinâmico negativo de produção nesta etapa; a exceção é para atendimento antecipado no perfil profissional simulado próprio, não altera outras restrições temporais independentes eventualmente existentes. Homologação operacional ABERTA: confirmar atendimento futuro no Manuteste Fisioterapia e demais perfis, inclusive familiar, retorno, falta e isolamento. Atualizar sessão/tela para teste; não requer nova publicação frontend por esta migração.

---

## 02/12/2026 — VERDE — Liberação temporal geral do Manuteste

Titular autorizou correção e implantação pelo ChatGPT. Causa comprovada: RPC update_appointment_attendance_for_interface limita exceção futura ao UUID do Psicólogo 2; RPC de familiar não possui exceção. Remover dependência de identidade fixa, permitir atendimento antecipado exclusivamente em contexto ativo de homologação, profissional fictício ativo e paciente fictício, preservando permissões e isolamento existentes. Verificar familiar cuidador, demais perfis e frontend; não alterar regras da produção, grade, bloqueios de disponibilidade, recorrência, dados ou outras funcionalidades. Backup backup/manuteste-temporal-geral-2026-12-02; versionar SQL original e alteração. Homologação pendente.

---

## 02/12/2026 — REGRA PERMANENTE — Protocolo integrado ChatGPT/Codex para manutenção e construção do CAPO

**Determinação expressa da Titular:** este protocolo é obrigatório nos chats de continuidade e nas sessões do Codex, tanto para manutenção corretiva/evolutiva quanto para construção de novas funcionalidades do CAPO. Atualiza o protocolo de direcionamento ChatGPT/Codex de 02/12/2026 nos pontos de escolha da ferramenta, autorização e implantação. A Regra Suprema de preservação das funcionalidades homologadas, segurança e isolamento permanece integralmente vigente. O Documento Mestre na MAIN é a fonte oficial de continuidade.

### 1. Escolha da ferramenta — autonomia da Titular
- O ChatGPT deve investigar o relato, consultar o Documento Mestre e os manuais aplicáveis, confrontar comportamento esperado com código/banco efetivos, apresentar diagnóstico fundamentado (distinguir hipótese de causa comprovada), proposta cirúrgica ou desenho de construção, riscos, itens protegidos e critérios de aceite. Investigação somente leitura não depende de VERDE.
- Recomendar ChatGPT, Codex ou atuação combinada conforme complexidade, dependências, capacidade de execução e testes, segurança, risco de regressão e limites de utilização. A recomendação é consultiva, nunca obrigatória.
- A escolha final pertence exclusivamente à Titular. Mesmo com recomendação de Codex, ela pode determinar continuidade integral pelo ChatGPT, inclusive por economia da cota do Codex. Não recusar nem condicionar a manutenção à ferramenta recomendada apenas por preferência técnica; executar tudo que for viável na ferramenta escolhida, declarando impedimentos concretos e limitações de acesso/teste sem inventar resultados.
- Não transferir trabalho ao Codex automaticamente, nem exigir contratação, upgrade ou créditos adicionais. Priorizar recursos da assinatura atual. A opção combinada também depende da escolha da Titular.

### 2. Responsabilidades e sequência
- ChatGPT: central de comando, investigação, desenho do comportamento, parecer técnico breve, registro do escopo no Documento Mestre, preparação do comando completo quando Codex for escolhido, conferência de evidências e registro da homologação.
- Codex (quando escolhido): leitura da documentação e revisão física do código/banco, backup, implementação, testes, integração e implantação autorizadas, verificação da publicação, disponibilização para teste operacional, registro técnico e relatório final.
- ChatGPT (quando escolhido como executor): cumprir as mesmas etapas de execução e implantação dentro das capacidades e acessos efetivos; explicitar verificações que não puder realizar e não delegar por iniciativa própria.
- Sequência: relato → investigação imediata somente leitura → diagnóstico/desenho e parecer (problema, proposta, risco baixo/médio/alto, recomendação justificada, critérios de teste) → escolha da Titular e registro do escopo → VERDE específico → execução contínua → implantação/verificação → teste operacional pela Titular → homologação expressa, registro e congelamento. Evitar burocracia, perguntas repetidas e novos pedidos de VERDE para etapas já autorizadas.
- Manutenção estética ou pontual, documentação e investigação geralmente favorecem ChatGPT; fluxos complexos, dependências frontend/banco, auditorias extensas e testes automatizados podem favorecer Codex. Estas são recomendações, não restrições à escolha.

### 3. VERDE único — implementação e implantação
- Todo novo escopo de manutenção ou construção destinado à execução deve explicitar a autorização conjunta de implementação e implantação: backup reversível, alterações estritamente delimitadas, validações, migrações Supabase quando necessárias, integração na MAIN, publicação Cloudflare pelo fluxo existente, conferência pós-publicação, disponibilização no Manuteste para teste operacional e documentação.
- O VERDE específico da Titular sobre esse escopo completo autoriza todas essas etapas, inclusive quando o executor escolhido for Codex. Não separar implementação de implantação por padrão, nem exigir novo VERDE para merge, migração ou publicação já expressamente incluídos. A restrição anterior de que Codex apenas prepara alterações sem implantar fica substituída por esta regra, exclusivamente para escopos com implantação explicitamente autorizada.
- Se a Titular limitar expressamente a autorização (somente diagnóstico, desenho, preparação local, documentação, homologação ou outra etapa), respeitar o limite. Nenhum VERDE genérico autoriza mudança fora do escopo, intervenção irreversível, alteração indevida de dados reais ou quebra de proteção. Interromper somente diante de impedimento técnico real, risco concreto de regressão/segurança ou necessidade de ampliar escopo.
- Prosseguir continuamente até disponibilizar a funcionalidade para teste operacional, sem microetapas de aprovação. Não declarar implantação, teste ou homologação sem evidência.

### 4. Conteúdo obrigatório do comando ao Codex
Fornecer texto pronto para copiar, com repositório/branch/base atual, Documento Mestre e manuais aplicáveis, problema e evidências, comportamento aprovado, escopo e VERDE, arquivos/contratos identificados, proteções, estratégia de backup/rollback, testes positivos/negativos, critérios de aceite e entrega. Incluir expressamente implementação, aplicação das migrações necessárias, integração na MAIN, implantação/publicação, verificação e registro quando integrantes do escopo autorizado. Não incluir credenciais, segredos ou dados reais de pacientes. Não presumir que o chat consegue enviar comandos ou operar a sessão do Codex diretamente.

### 5. Segurança, concorrência e preservação
- Não executar alterações concorrentes na mesma manutenção pelo ChatGPT e Codex. Enquanto um executor estiver trabalhando, o outro pode conferir registros somente leitura sem interferir; coordenar transferência de responsabilidade e verificar revisão atual antes de integrar. Preservar commits de terceiros e não sobrescrever documentos ou alterações concorrentes.
- Usar backup reversível, branch de trabalho quando aplicável, diff mínimo revisado, testes de regressão, validação de permissões e isolamento lógico no banco existente. Não reconstruir funcionalidades congeladas, não ampliar escopo, não corrigir falhas preexistentes não autorizadas, não alterar timbres/identidade visual/contratos protegidos sem autorização específica.
- Produção e Manuteste devem permanecer isolados conforme regras existentes; testes operacionais exclusivamente com dados fictícios em homologação. Construção de novas funcionalidades também exige preservar os fluxos já homologados, documentar regras e critérios e passar por validação antes de homologar.

### 6. Entrega e homologação
- Executor registra no Documento Mestre o que foi efetivamente executado, arquivos/commits, migrações, backup/rollback, build, testes e resultados comparados à base, publicação, verificações pós-implantação, limitações e pendências. Relato de terceiro deve ser identificado como tal; não confundir análise sintática, testes simulados, build ou publicação com teste operacional real.
- ChatGPT confere o relatório e as evidências disponíveis na MAIN/Supabase/publicação, sem duplicar a implantação já concluída. Se faltar acesso ou evidência, declarar precisamente.
- Somente a Titular aprova o teste operacional e autoriza a homologação. Registrar encerramento e congelamento na MAIN conforme Regra Suprema, sem presumir aceite de pendências independentes.
- Regra aplicável imediatamente a todos os chats de continuidade de manutenção e construção do CAPO. Este registro documental não modifica código, banco, configuração ou dados e não constitui autorização funcional adicional para manutenção em curso.

---


## 02/12/2026 — Implementação preparada para revisão — continuidade individual da Fisioterapia

VERDE de implementação recebido para Danilo Flaviano de Paiva e para o perfil existente Homologação — Fisioterapia. Base `5d0514ec35e32e795a0a9eeb7119e3bfebe87145`, backup local `backup/danilo-continuidade-2026-12-02`, branch local `work/danilo-continuidade` e commit funcional `ec7077f`.

A confirmação de presença individual abre o fluxo de frequência ou apresenta o próximo retorno confirmado. A preferência é registrada no acompanhamento da especialidade, por profissional, com valores de 7 ou 14 dias. A data específica usa a disponibilidade oficial e não define frequência. Uma reserva existente é reaproveitada. Alterar a frequência preserva essa reserva. Remarcar usa a solicitação administrativa vinculada à consulta, e OK fecha a janela sem escrita. Falta e encerramento seguem as rotas existentes. A seleção de Arteterapia, grupo e familiar permanece sob as condições originais da Psicologia.

A migração `supabase/migrations/20261202180000_danilo_individual_continuity.sql` adiciona uma tabela privada com privilégios restritos e uma RPC de Fisioterapia com validação de sessão, termo, profissional efetivo, especialidade, ambiente e ciclo ativo. A RPC bloqueia a linha do paciente antes de consultar e registrar o próximo retorno e utiliza a reserva oficial e a proteção de sobreposição já instalada. A reserva é revertida se a duração efetivamente gravada divergir do horário oficial. As RPCs da Sheila e do Psicólogo 2 não são substituídas. A classificação de agendamentos administrativos após retomada permanece no fluxo existente e deve ser conferida no teste operacional.

Conferência física somente leitura no Supabase. Ambos os perfis estão ativos e vinculados à Fisioterapia. A grade de Danilo registrava 60 minutos de segunda a sexta, com vigência até 31/12/2026. No Manuteste, a grade vigente registrava 40 minutos às terças e quintas, além de uma configuração histórica de 30 minutos válida em 30/09/2026. A migração respeita a grade vigente da data, inclusive quando se encerra a vigência cadastrada.

Build de produção aprovado e 15 testes de interface aprovados com respostas simuladas do Supabase. SQL e PL/pgSQL analisados sintaticamente. A suíte completa teve 326 testes aprovados e as mesmas 163 falhas (29 arquivos com falha) da base, que tinha 311 testes aprovados. O typecheck teve os mesmos 53 diagnósticos da base. Pendente no Manuteste, com pacientes fictícios, validar a execução da migração e das permissões, persistência após recarga, concorrência, bloqueios e exceções reais da grade, encerramento e retomada, e recebimento do feedback após aceite e resolução administrativos. A aprovação final cabe à Gestora/Titular. Nenhuma migração foi aplicada, nenhum dado foi alterado e nenhuma publicação foi executada nesta manutenção.

Reversão pelo fluxo autorizado. Reverter o commit funcional e restaurar a versão anterior da interface antes de executar `audit/rollback_danilo_individual_continuity_20261202.sql`. O script remove a RPC e conserva a tabela privada, as preferências, as consultas e as solicitações já registradas. Se a remoção definitiva da tabela for necessária, exportar e conferir os dados antes. Para reativar, reconciliar o histórico de migrações no fluxo do CAPO e executar novamente o SQL aprovado antes de disponibilizar a interface.

---

## 02/12/2026 — FLUXO ESTRUTURAL — Fisioterapia / Danilo: continuidade individual semanal e quinzenal

**Autorização e status:** Titular solicitou expressamente registrar o desenho apresentado neste chat. Escopo exclusivamente documental. FLUXO PROPOSTO E REGISTRADO — IMPLEMENTAÇÃO PENDENTE DE VERDE ESPECÍFICO. Referência: continuidade individual da Scheilla (Sheila) e do Psicólogo 2 com grupo, registrada em 27/11 e consolidada em 30/11/2026, com aprovação operacional relatada no Manuteste em 30/11. Não presumir teste integral no perfil real da Sheila. Adaptar somente o fluxo individual para Danilo (Fisioterapia) e perfil fictício equivalente de homologação, cuja identidade e configuração deverão ser verificadas antes de implementar. Não incluir grupo, Arteterapia ou familiar cuidador.

### 1. Decisão ao confirmar presença/iniciar atendimento individual
Consultar acompanhamento ativo da especialidade, paciente, profissional, ciclo atual, frequência registrada e próxima consulta válida. Primeira consulta ou retorno antigo sem programação definida: abrir Tela A. Paciente já atendido na especialidade mantém classificação de retorno, inclusive após encerramento e retomada; novo ciclo não herda automaticamente a frequência anterior. Não inferir periodicidade clínica de registros antigos. Falta segue o fluxo de Faltosos homologado, sem gerar retorno automático por esta regra.

### 2. Tela A — sem programação definida
Apresentar quatro botões compactos 3D, cores suaves CAPO, ícones, duas colunas, na ordem:
| Semanal | Quinzenal |
| --- | --- |
| Data específica | Encerramento |

- Semanal: um clique agenda somente a próxima consulta, 7 dias depois da consulta atual, no mesmo dia da semana e horário, e persiste frequência de 7 dias para o acompanhamento/ciclo atual com Danilo.
- Quinzenal: equivalente, 14 dias depois e frequência de 14 dias.
- Data específica: abrir escolha de data e horários efetivamente disponíveis na agenda oficial de Danilo; confirmar uma única reserva, sem presumir nova frequência pela escolha isolada.
- Encerramento: abrir fluxo de encerramento assistencial existente, sem encerrar automaticamente todo o ciclo geral ou gerar novo retorno.
- Se já existir próxima consulta válida, não duplicar nem substituir silenciosamente; permitir definição de frequência e remarcação legítima conforme fluxo existente.

### 3. Tela B — retorno com programação definida
Ao confirmar presença, reconhecer a frequência do acompanhamento/ciclo atual. Se não existir próxima consulta válida, tentar gerar somente a próxima em 7/14 dias, mesmo horário da consulta atual. Se já existir, reutilizar o registro. Exibir frequência e data/hora efetivamente gravadas. Apresentar quatro botões na ordem:
| OK | Remarcar |
| --- | --- |
| Alterar frequência | Encerramento |

- OK: primeiro botão, verde suave, ícone de confirmação. Fechar imediatamente a janela e retornar à agenda, sem nova gravação, alteração de frequência ou duplicação de avisos.
- Remarcar: encaminhar solicitação de remarcação da consulta pertinente ao Administrativo, como no fluxo da Sheila; não permitir remarcação direta pelo fisioterapeuta por esta ação. Preservar histórico, permissões, acompanhamento, aceite e feedback individual ao solicitante, inclusive no Manuteste. Disponível também para retornos antigos sem frequência.
- Alterar frequência: alternar semanal/quinzenal, persistir para o ciclo atual, verificar disponibilidade e eventual próxima reserva; não duplicar nem alterar consulta existente silenciosamente, respeitar fluxo autorizado de remarcação.
- Encerramento: abrir processo oficial existente, sem gerar retorno adicional.
- Em caso de horário ocupado, bloqueado, fora da grade efetiva ou indisponível, informar claramente e permitir seleção de alternativa real; nunca afirmar que houve reserva sem confirmação da gravação.

### 4. Proteções técnicas e escopo
Manter a agenda individual oficial de Danilo, sua grade, duração, intervalos, exceções e bloqueios; não copiar a grade da Sheila. Não criar séries futuras antecipadas, agendas paralelas ou segundo banco. Prevenir duplicidade por paciente/profissional/ciclo e preservar histórico e permissões. Isolar dados reais e fictícios no Manuteste. Preservar integralmente Psicologia, Arteterapia, familiar cuidador, demais especialidades, Faltosos, solicitações, notificações, interface e demais comportamentos homologados. Não alterar dados clínicos nem atribuir frequência a pacientes reais por migração. Usar o padrão visual CAPO já aprovado.

### 5. Parecer técnico e critérios de aceite
Diagnóstico de leitura: AgendaPage.tsx utiliza isScheillaFlow restrito aos dois identificadores de profissionais da Psicologia e RPCs específicas capo_scheilla_followup_periods e capo_scheilla_individual_continuity; grupo utiliza mecanismo separado capo_scheilla_artetherapy_followup. Não ampliar simplesmente a condição compartilhada de grupo/individual; analisar contratos e separar com segurança o escopo individual da Fisioterapia, preservando a proteção da Psicologia. Ferramenta recomendada: CODEX / fluxo combinado, devido às dependências frontend/Supabase, necessidade de revisão de permissões e execução de build e testes de regressão. Antes de executar: consultar manuais aplicáveis, identificar perfil real e fictício, verificar regras físicas, registrar escopo, obter VERDE específico, criar backup reversível e revisar diff mínimo. Depois do VERDE, prosseguir continuamente no escopo até teste operacional, salvo impedimento técnico real.

Testar no Manuteste exclusivamente com pacientes fictícios: primeira consulta semanal/quinzenal, retorno automático de 7/14 dias, paciente antigo sem frequência, retorno após encerramento, data específica, alteração de frequência em ambos os sentidos, persistência após recarga, conflito de horário, bloqueio, próxima consulta preexistente, ausência de duplicidade, OK sem efeitos adicionais, solicitação de remarcação e feedback administrativo, falta, encerramento, isolamento e ausência de regressão na Sheila/Psicólogo 2 e demais perfis. Conferir build, publicação e evidências; homologação expressa da Titular obrigatória.

**STATUS: REGISTRADO — PENDENTE DE VERDE DE IMPLEMENTAÇÃO.** Nenhuma alteração de código, banco, agenda, perfil, periodicidade ou dados autorizada ou efetuada por este registro documental.

---

## 02/12/2026 — HOMOLOGADO, ENCERRADO E CONGELADO — Faltosos: botão Agendar amarelo

Titular confirmou verificação operacional e autorizou expressamente a homologação da alteração estética do botão Agendar na aba Remanejamento / Remarcação. Escopo aprovado: amarelo pastel, tamanho compacto, sem borda, relevo 3D suave e ícone discreto de calendário. Implementação exclusivamente em src/features/no-shows/no-shows-page.css, commit 9422f5264c031a1b6992614bfab0c22335b3f5fe; backup backup/faltosos-agendar-amarelo-2026-12-02. Preservados Link e estado de navegação para a agenda, regras de remarcação, autoria, mensagens, histórico, permissões e banco. Homologação baseada na verificação relatada pela Titular, sem confirmação independente de build/deploy ou testes automatizados. Manutenção estética ENCERRADA E CONGELADA conforme Regra Suprema. Reabrir somente mediante solicitação específica e novo VERDE. Nenhuma alteração de código, banco ou dados nesta etapa; somente registro documental.

---

## 02/12/2026 — VERDE — Faltosos: apresentação do botão Agendar

Titular aprovou exclusivamente apresentação compacta, amarelo pastel, relevo 3D suave, sem borda, com ícone discreto de calendário, na aba Remanejamento / Remarcação. Diagnóstico: Link existente para /agenda sem estilo de botão; CSS atual estiliza apenas button nesse bloco. Ferramenta: ChatGPT, intervenção pontual em CSS, sem necessidade de reconstrução. Backup backup/faltosos-agendar-amarelo-2026-12-02. Preservar integralmente destino, estado de navegação, regras de agendamento, permissões, histórico, autoria, WhatsApp, banco, isolamento e demais controles homologados. Teste previsto: visual desktop/mobile, foco por teclado e abertura da mesma agenda do profissional. VERDE recebido; homologação estética aberta.

---

## 02/12/2026 — HOMOLOGADO, ENCERRADO E CONGELADO — Faltosos: autoria e WhatsApp

Titular confirmou expressamente que realizou o teste operacional e autorizou a homologação. Escopo homologado: identificação do responsável pelo registro da falta, especialidade e profissional da consulta, mensagem preestabelecida no WhatsApp e assinatura automática do login, omitindo Gestor/Titular nas mensagens externas. Preservar integralmente remarcação, notificações, histórico, permissões, estética e isolamento lógico. Manutenção encerrada e congelada conforme Regra Suprema; reabertura somente mediante problema concreto e novo VERDE específico. A homologação é baseada no teste relatado pela Titular, não em confirmação independente de build, deploy ou teste de todos os perfis pelo assistente; ressalvas técnicas anteriores permanecem registradas. Nenhuma alteração de código, banco ou dados nesta etapa, somente registro documental. Não estender este aceite a outras pendências de Faltosos.

---
## 02/12/2026 — HOMOLOGAÇÃO E FECHAMENTO — Faltosos: integração com agenda e reagendamento

Titular informou teste operacional concluído com sucesso: integração do fluxo de Faltosos com a agenda e finalização de ocorrência. Em resposta à confirmação específica sobre apresentação exclusiva dos dias e horários disponíveis da agenda do profissional, respondeu afirmativamente. Homologação operacional registrada conforme declaração da Titular; ocorrência anterior de 30/11/2026 encerrada. Preservar profissional original, disponibilidade efetiva, bloqueios, vínculo com consulta anterior, histórico, permissões, notificações e isolamento lógico. Não alterar funcionalidades homologadas sem erro concreto e novo VERDE específico. Não houve correção de código ou banco nesta sessão; não se atribui o resultado a uma intervenção técnica desta sessão nem se afirma execução independente de testes ou teste separado no perfil AO. Fechamento conforme Regra Suprema.

---


## 02/12/2026 — Protocolo de direcionamento ChatGPT/Codex — continuidade de manutenção

**Determinação da Titular:** manter os chats de continuidade como central de comando e aproveitar melhor a assinatura ChatGPT Plus já contratada, sem terceirização de programação nem contratação adicional sem autorização. Este registro documental foi solicitado expressamente; não autoriza manutenção funcional. A Regra Suprema de 26/11/2026 permanece integralmente vigente.

### Escopo e critérios obrigatórios
- Ao receber relato, iniciar diagnóstico somente leitura, consultar Documento Mestre, manuais aplicáveis e estado físico no main/banco, confrontando comportamento esperado e constatado. Não pedir nova autorização para investigação de leitura.
- Antes do VERDE, emitir parecer breve e fundamentado: **CHATGPT** (escopo pontual, dependências conhecidas, alteração mínima, investigação de banco ou documentação com ferramentas disponíveis); **CODEX RECOMENDADO** (alterações multiarquivo, dependências cruzadas, regressão sistêmica, necessidade de executar build/testes locais ou auditoria extensa); ou **COMBINADO** (diagnóstico e regras no chat, implementação/testes no Codex, retorno ao chat para conferência). Avaliar risco, acesso efetivo, capacidade de testes e custo de uso; não encaminhar automaticamente apenas pelo tamanho da tarefa.
- Quando recomendar Codex, fornecer instrução pronta para copiar, com repositório/branch e revisão de referência, evidências, comportamento esperado, escopo autorizado, arquivos/contratos identificados, itens congelados, backup/rollback, testes positivos e negativos, critérios de aceite e formato do relatório. Não incluir dados reais de pacientes, credenciais ou segredos. O chat aconselha; não presume capacidade de encaminhar ou executar no Codex automaticamente.
- Registrar diagnóstico, escopo e ferramenta recomendada no Documento Mestre; aguardar VERDE específico antes de alterar código, banco ou configuração. Não exigir novos VERDE para etapas intermediárias do mesmo escopo; prosseguir até teste, salvo bloqueio real ou risco que exija nova decisão. Não ampliar escopo, refatorar ou reconstruir funcionalidade homologada.
- Preferir branch de trabalho e revisão do diff antes de integrar ao main, respeitando fluxo existente de publicação e autorização. Codex não deve publicar, aplicar migrações em produção ou alterar dados reais por iniciativa própria. Preservar permissões, timbres, estética, contratos, isolamento Manuteste/produção e demais funcionalidades homologadas.
- Ao retornar do Codex, conferir alterações e evidências, commits, testes, build, deploy quando aplicável, pendências e rollback; registrar no Documento Mestre. Não declarar teste, publicação ou homologação sem comprovação. Titular realiza teste operacional e homologa explicitamente.
- Priorizar Plus e recursos incluídos, sujeitos a limites de uso e disponibilidade. Só sugerir upgrade ou créditos adicionais se houver necessidade concreta demonstrada; nenhuma compra automática. A API comercial de IA é cobrança independente da assinatura.

Formato breve de parecer: problema/causa comprovada ou hipótese pendente | escopo e itens protegidos | ferramenta recomendada e motivo | testes previstos | registro | aguardar VERDE. Se ChatGPT for suficiente, continuar no mesmo chat; se Codex for vantajoso, orientar a Titular e preparar instrução, sem criar etapas burocráticas adicionais.

Aplicável imediatamente à metodologia de manutenção do CAPO; poderá ser adotado no futuro projeto comercial independente, sem transferência de dados ou alteração do CAPO por este registro. Nenhuma alteração funcional autorizada neste ato.

---


## 02/12/2026 — Faltosos: execução do VERDE de autoria e WhatsApp

Escopo: autoria efetiva da falta (não confundir com titular da agenda), especialidade e mensagem aprovada com assinatura do login, sem Gestor/Titular. Backup frontend/main: backup/faltosos-autoria-whatsapp-2026-12-01. Banco: migração 20261202150704_no_show_author_and_specialty_20261202, aplicada após correção de erro de sintaxe da primeira tentativa; SQL e reversão versionados no commit 59229379. RPC existente get_no_show_followups_for_interface preserva colunas, filtros, ordenação, guardas de autorização e isolamento; acrescenta especialidade da consulta e autoria comprovada pela transição auditada para faltou. Caso ausência ou ambiguidade, não atribui autoria; usa nome cadastrado ou identificação da conta responsável quando não vinculada a profissional. Não altera registros de pacientes ou faltas. Frontend: commits 98dda5e9 (mensagem), 03f3a59c (campos opcionais do contrato), af95f6c1 (fila/detalhe e especialidade na mensagem). Componente compartilhado WhatsApp, remarcação e demais fluxos preservados. Comparação com backup confirmou somente Documento Mestre, NoShowsPage.tsx, rpc.ts e migração modificados. Consulta em transação somente leitura sob identidade da titular: sete ocorrências visíveis, todas com autoria e especialidade; nove ocorrências totais no banco. Anon sem EXECUTE; authenticated com EXECUTE e guardas mantidas. Ensaio AO não concluído: não localizada sessão elegível na seleção usada, RPC recusou sessão inválida; não houve gravação. Homologação e teste operacional ainda pendentes. CI do commit af95f6c1: npm run build concluído com failure, log indisponível (404 BlobNotFound); Cloudflare Pages em andamento na última consulta. Não declarar publicação confirmada nem liberar como validado antes de verificar build/deploy. Não ampliar o escopo para corrigir causas não identificadas. Regra reforçada pela titular: após VERDE, executar continuamente as etapas do mesmo escopo até teste, interrompendo somente por impedimento real ou risco de regressão.

---

## 01/12/2026 — VERDE — Faltosos: autoria e WhatsApp

Titular autorizou exclusivamente identificar quem registrou a falta e preencher mensagem de WhatsApp aprovada, com nome do login e função profissional quando aplicável, omitindo Gestor/Titular. Preservar remarcação, contatos, histórico, notificações, estética, permissões e isolamento. NoShowsPage usa professional_name da agenda e PatientWhatsAppButton sem message; componente já suporta message. Auditoria física: oito transições para faltou com autor vinculado a auth_user_id; não atribuir autoria sem evidência. Backup backup/faltosos-autoria-whatsapp-2026-12-01. Alteração e homologação ainda pendentes neste registro de escopo.

---

## 30/11/2026 — DIAGNÓSTICO — Faltosos: remarcação e disponibilidade profissional

Relato da Titular: no Gestor/Titular, data informada não efetiva consulta e opção de reagendamento apresenta horários fora da agenda criada; investigar igualmente AO. Documento Mestre e código main consultados. NoShowsPage.tsx (blob aa9dc112a969c3d32e13a385749e4f77426b756d) encaminha para /agenda com origem no_show_reschedule, paciente, profissional e consulta originais. Registro de contato via register_no_show_contact_for_interface grava next_contact_date, não cria consulta. AgendaPage.tsx (blob a501ddd9e8b8877f7f378d8969757a27aaa733c4) abre formulário de remarcação, utiliza CapoDateInput sem restrição a dias de atendimento e lista horários retornados por getAvailableAppointmentSlots. RPC física reschedule_appointment_for_interface consultada somente leitura: exige profissional original e acompanhamento ativo, delega criação à create_appointment_for_interface e vincula sucessor ao original. Causa da oferta de horários indevidos na RPC de disponibilidade e eventual falha efetiva de gravação ainda não demonstradas; não declarar diagnóstico completo sem verificar contratos de grade/slots e erro de execução.

Proposta sujeita a VERDE específico: corrigir exclusivamente integração Faltosos/Agenda para abrir agenda efetiva do profissional original, restringir datas e horários à configuração vigente e vagas livres, confirmar persistência antes de encerrar ocorrência, preservar histórico, feedback, WhatsApp, notificações, permissões e isolamento manuteste/produção. Não alterar rotina de contato nem demais origens de remarcação sem necessidade comprovada. Backup, diff mínimo, testes em GT/AO no manuteste e homologação expressa. Nenhuma alteração de código ou banco efetuada. Diagnóstico complementar pendente; correção não autorizada.

---
# 26/11/2026 — REGRA SUPREMA VINCULANTE — PROTEÇÃO DE HOMOLOGAÇÃO E REGRESSÃO GRAVE DO TIMBRE DOS PDFs

**Determinação expressa da Gestora/Titular:** toda funcionalidade, estética, documento, cabeçalho, rodapé, identidade visual, permissão e comportamento aprovado e homologado fica CONGELADO. Esta regra prevalece sobre quaisquer orientações anteriores de reparo automático ou continuidade. Alteração somente mediante solicitação específica e aprovação expressa da Titular (VERDE do escopo correspondente). VERDE não é autorização ampla, não se transfere a outra funcionalidade e não autoriza refatoração, substituição, reconstrução, ajuste estético ou ampliação de escopo por iniciativa técnica. Correção de erro deve ser cirúrgica, exclusivamente na causa constatada. Não desconstruir para construir. Não modificar o que funciona. Sem autorização específica, somente diagnóstico de leitura.

**Protocolo obrigatório:** antes de cada alteração, consultar Documento Mestre, matriz e manuais aplicáveis; confrontar estado físico e decisão homologada; identificar contratos e dependências compartilhadas; registrar escopo e itens protegidos; criar backup reversível; realizar diff mínimo; testar regressões em todos os módulos atingidos, respeitar isolamento lógico produção/homologação; conferir build e publicação; documentar evidências e limitações; manter homologação aberta até aprovação explícita da Titular. Qualquer regressão detectada exige interrupção da ampliação de escopo e investigação; não declarar sucesso sem evidência. Cabeçalho, rodapé e timbre dos documentos já aprovados são protegidos; manutenção de conteúdo ou comportamento não autoriza mudanças neles.

**Incidente grave relatado em 26/11/2026:** PDF oficial de Plano Alimentar emitido às 08:25 apresenta no timbre central “CASA DE APOIO AO PACIENTE ONCOLÓGICO”, divergente da denominação oficial “CENTRO DE APOIO AO PACIENTE ONCOLÓGICO”. Evidência visual conferida na primeira página do PDF encaminhado pela Titular. A própria marca à esquerda contém a denominação correta. Não registrar dados clínicos ou identificadores do paciente no GitHub. Titular solicita correção em TODOS os PDFs, exclusivamente da denominação incorreta, preservando demais aspectos homologados.

**Diagnóstico físico, somente leitura:** os três geradores em src/lib/pdf reutilizam getCapoDocumentLogoJpeg de capo-document-brand.ts (blob 09242e550afa3632c0eea7fd337870f23165b109). Histórico do timbre compartilhado: última alteração registrada em 30/09/2026, commit 76237b61800dfd69be1deed3735e2dc0cb407118. Gerador geral capo-document-pdf.ts (blob 4867263d0d5e18d2219ba8cde381b9fcf37ac171) já sobrepõe a denominação CENTRO no PDF. Geradores específicos nutrition-document-pdf.ts (blob 222d2d2cdb933963864d4e0be2a504a1a351b923) e capo-transport-request-pdf.ts (blob 8cc7311a6a990fb01ea49f49275e3a206a0d361a) desenham a imagem sem essa correção. Criação dos geradores específicos em 19/11 e 25/11, respectivamente. Indício técnico de perda da correção preexistente na criação de renderizadores próprios; não há evidência de troca recente da imagem compartilhada nem de autoria intencional da regressão. Não alterar a imagem pública de login/menu, rodapés, conteúdo clínico, dados, assinaturas, banco, permissões ou PDFs oficiais históricos armazenados.

**Backup:** branch backup/pdf-identidade-antes-correcao-2026-11-26 criada a partir da main anterior ao registro. Correção dos geradores ainda PENDENTE, a executar mediante VERDE específico para restaurar exclusivamente a denominação oficial. Homologação ABERTA. Conferir PDFs de Nutrição, Transporte e gerador geral (relatórios, documentos assistenciais e administrativos), inclusive páginas subsequentes, garantindo ausência da denominação errada e preservação de todos os demais elementos. Documentos oficiais anteriormente emitidos não serão sobrescritos silenciosamente; reemissão somente pelo fluxo autorizado existente.

---

## 26/11/2026 — CAPO INCLUSIVO — ACESSIBILIDADE DIGITAL — PENDÊNCIA ESTRUTURAL

Gestora/Titular autorizou expressamente (VERDE) o registro do projeto CAPO INCLUSIVO no Documento Mestre, mantendo-o como PENDÊNCIA para continuidade futura. Autorização restrita à documentação; não autoriza implementação neste momento.

Objetivo: promover autonomia de profissionais e pacientes, incluindo pessoas cegas, com baixa visão, daltonismo, deficiência auditiva, motora ou cognitiva, pessoas idosas e com dificuldades de leitura. Adotar WCAG 2.2 AA e eMAG como referências técnicas de projeto, sem declarar conformidade antes de auditoria e testes.

**Etapas pendentes, em ordem proposta:**
1. Links enviados aos pacientes: investigar contratos existentes de confirmação e remarcação; propor botão acessível “Ouvir informações”, leitura em português brasileiro sob comando do usuário, controles de repetição e interrupção, orientação das escolhas e anúncio de resultado somente após confirmação efetiva pelo sistema. Preservar endereço, validade, segurança, estética e fluxo homologado. Priorizar voz local no dispositivo quando disponível, sem transmitir dados sensíveis a serviços externos nem armazenar áudio; disponibilizar alternativa textual acessível e compatibilidade com TalkBack/VoiceOver. Posteriormente avaliar demais links efetivamente existentes.
2. Painel universal de acessibilidade: preferências individuais, ampliação de fonte, contraste e redução de efeitos, mantendo estética original como padrão.
3. Navegação inclusiva: teclado, foco visível, nomes acessíveis, leitores de tela, mensagens e avisos; acessibilidade essencial permanente, independente de ativação do painel.
4. Assistente CAPO inclusivo: leitura das orientações e equivalentes textuais dos modelos visuais, sem reconstruir manual visual homologado.
5. Agendas e formulários: identificação textual de situações, campos obrigatórios e erros; não depender exclusivamente de cor ou ícone.
6. Documentos e PDFs acessíveis: ordem de leitura, texto selecionável, estrutura semântica e alternativas acessíveis quando necessário, preservando timbres e documentos homologados.
7. Testes e homologação individual por etapa, perfil, tecnologia assistiva e dispositivo; idealmente participação de pessoas com deficiência visual.

Regras permanentes: preservar Regra Suprema e isolamento lógico produção/homologação; não exigir declaração de deficiência; incluir perfis atuais e futuros; proteger privacidade e dados de saúde; priorizar recursos sem licença recorrente adicional, sem presumir ausência de custo de desenvolvimento; incorporar acessibilidade às futuras manutenções mediante escopo autorizado. Toda etapa exige investigação, proposta, VERDE específico, backup, testes, registro e homologação da Titular. Não alterar funções já homologadas sem autorização específica.

**STATUS: PENDENTE — planejamento registrado, implementação não iniciada. Próxima etapa: diagnóstico somente leitura dos links de confirmação e remarcação, após retomada pela Titular.** Nenhuma alteração de código, banco, links ou interface neste registro.

---

## 26/11/2026 — HOMOLOGAÇÃO E FECHAMENTO — Manual visual do Assistente CAPO

Gestora/Titular declarou expressamente “HOMOLOGADO PERFEITO” após confirmação do comportamento de pesquisa, orientação por assunto e visualização do modelo preenchido. Manual visual dos 18 assuntos iniciais aprovado e etapa ENCERRADA / CONGELADA conforme Regra Suprema. Preservar botão Visualizar exemplo preenchido, modelos fictícios, ampliação/redução/fechamento, permissões existentes, ausência de gravação e de abertura de outra aba na orientação. Manter atualização dos modelos vinculada a futuras manutenções especificamente autorizadas e homologadas. Não alterar a funcionalidade por iniciativa técnica. Registro de homologação pela Titular, não declaração de execução independente de testes automatizados ou validação técnica do deploy. Não estender este aceite a etapas distintas sem confirmação expressa. Nenhuma alteração de código ou banco neste fechamento.

---

## 26/11/2026 — VERDE — Manual visual do Assistente CAPO

Titular autorizou substituir a abertura de módulo em outra aba nas orientações pelo botão “Visualizar exemplo preenchido”, com modelos fiéis aos campos existentes, dados fictícios, possibilidade de ampliar/reduzir/fechar, sem navegar ou gravar. Consultados Documento Mestre, Matriz Funcional, Manual Técnico e campos/controles dos componentes de Agenda, Transporte, Nutrição, Assistência Social, Familiar/Cuidador, Solicitações, Receita, Faltosos, Relatórios, TI, Coordenação e Notificações. Backup backup/assistente-modelos-visuais-2026-11-26.

Implementação: help-examples.ts (050c22d1) contém recortes estáticos em HTML renderizado, não capturas reais das telas, para os 18 assuntos já cadastrados. Agenda administrativa contempla novo agendamento e remarcação; Transporte PDF contempla solicitação, endereço e periodicidade. Rotinas sem formulário recebem esquema visual de consulta. Asteriscos usados nos campos verificados; exemplos não são prescrição ou classificação clínica. Nenhuma informação real, URL de compartilhamento válida ou dados de paciente. CapoHelp.tsx (ff04329b): substituição do link de módulo por botão de exemplo, exibição local, ampliação/redução/fechamento e limpeza ao trocar assunto ou resolver. Mantida integração de suporte e acesso autorizado ao Painel Técnico na etapa de suporte, não confundido com o atalho removido. capo-help.css (2bfb4682): estilos exclusivos dos modelos. Sem alteração do posicionamento do assistente, girassol, menus, formulários operacionais, banco, permissões, navegação geral ou outras funcionalidades. Base de conhecimento e filtros de acesso existentes preservados.

Verificação estática: 18 IDs de assunto e 18 chaves de modelo correspondentes, sem lacunas ou extras. Testes de cobertura adicionados em tests/unit/capo-help-examples.test.ts (4bab1a3f), não executados independentemente. Checks: npm run build=completed/failure; Cloudflare Pages=in_progress/pendente. Teste visual autenticado, mobile e publicação ainda não confirmados. Homologação ABERTA: conferir cada recorte com a tela real, legibilidade, ampliação e fechamento, ausência de navegação, preservação de formulários em andamento e dos controles de suporte. Modelos não representam todos os formulários do sistema, somente assuntos cadastrados. Atualizar modelo e fonte a cada manutenção homologada aplicável, sem modificar fluxos operacionais. Regra Suprema mantida.

---

## 26/11/2026 — VERDE ESTÉTICO — Assistente CAPO à esquerda e girassol institucional

Titular aprovou posição inferior esquerda, botão flutuante transparente e discreto, cores padrão CAPO e mesmo girassol da saudação “Tenha um ótimo dia de trabalho!”. Determinou somente elevar Sair e Status do Sistema, sem modificar sua aparência ou ação. Modelo ilustrativo aprovado exclusivamente quanto ao posicionamento; não substituir Home, logo, menus ou cartões. Conferidos Documento Mestre, Matriz, Manual Técnico, AppShell/GestorShell e estilos. Ambos os menus utilizam Conexão como indicador inferior; mantido texto e comportamento, sem deslocar quadro Status do Sistema da Home. Backup backup/assistente-estetica-esquerda-2026-11-26.

CapoHelp.tsx commit bf95efbfd80c4f877b1e5fcfc6afadf59baf9152: substituição exclusiva das duas representações emoji por /assets/capo-girassol-natural.svg, mesma imagem da saudação em ambos os shells. capo-help.css commit fccaaa83c782dede453504cd205490cb59b068a8: âncora esquerda, alinhamento esquerdo, botão compacto com gradiente translúcido azul CAPO e relevo discreto, imagem proporcional, adaptação mobile, reserva inferior de 64px + área segura nos dois menus quando assistente presente, min-height 0 nas listas para preservar rolagem. Não altera markup, estilo individual, ordem ou comportamento de Sair/Conexão. Preserva demais elementos e funções; nenhuma alteração no banco, rotas, base de conhecimento, permissões ou suporte.

Diferenças conferidas nos dois arquivos. Checks: npm run build=completed/failure; Cloudflare Pages=in_progress/pendente. Teste visual autenticado e responsivo ainda não realizado; homologação estética ABERTA até confirmação Titular. Conferir menus fechados/abertos, perfis acumulados, telas baixas e mobile, legibilidade e ausência de sobreposição de Sair/Conexão com assistente minimizado. Não considerar publicação confirmada sem evidência. Regra Suprema mantida.

---

## 26/11/2026 — VERDE DE IMPLEMENTAÇÃO — Assistente Virtual CAPO — versão inicial

Titular autorizou execução após aprovação e registro estrutural. Documento Mestre, Matriz Funcional, Manual Técnico e contratos frontend de rotas, contexto e suporte consultados. As Especificações Estruturais e Manual da Interface completos não foram localizados como arquivos independentes na árvore main consultada; não declarar inventário exaustivo de todas as regras. Backup backup/assistente-capo-2026-11-26 a partir de 310d61303466a46144e2d657f0131889bc3c71dd.

Implementação aditiva: src/features/help/help-knowledge.ts (5bc8761c): 18 orientações iniciais de agenda administrativa/profissional, Transporte PDF/link/Assistência Social, grupos Psicologia, bloqueio, faltosos, solicitações, planejamento alimentar, acompanhamento social, familiar, receita, relatórios, TI, coordenação e notificações, com referência de fonte, filtro canAccessAppRoute e condições adicionais de papel/especialidade. Busca normaliza acentos, palavras e prefixos; prioriza módulo atual; lista resultados para seleção e informa ausência de orientação, sem gerar resposta inventada. Base estática versionada, sem API externa, sem pesquisa em dados de pacientes. Não é cobertura integral das rotinas, interpretação generativa, leitura do estado real de formulários ou diagnóstico automático. Atualização futura após homologações deve ser manual e versionada.

src/features/help/CapoHelp.tsx (eef2db8f, 48c8ebf0) e capo-help.css (ec9748da): botão flutuante minimizado, girassol, cores pastel e relevo, janela independente responsiva, pesquisa, orientação, resolução e suporte. Minimizar mantém estado local; fechar limpa; acesso a módulo em outra aba para evitar navegar para fora da atividade atual, somente se tópico autorizado. Não armazena pergunta em banco nem transmite automaticamente texto livre. Encaminhamento reutiliza TechnicalSupportRequest com perfil, módulo e assunto da orientação predefinidos, descrição revisável e confirmação por envio manual; texto livre da pesquisa não é copiado automaticamente para evitar propagação de dados sensíveis. Aviso de não informar conteúdo clínico, dados pessoais ou senhas. Perfil sem acesso ao suporte usa painel técnico quando autorizado. Formulário existente recebeu apenas props iniciais opcionais (705e0517), padrões antigos e RPC preservados. App.tsx (fc7ec278) inclui componente nos dois shells autenticados, chave por conta/contexto principal/paciente de teste. Nenhuma mudança em banco, rotas, permissões, geradores, agenda, fluxos homologados ou serviços externos.

Testes unitários adicionados tests/unit/capo-help.test.ts (66615b48): relevância da busca PDF, restrição AO, orientação profissional genérica para futura especialidade, ausência de resposta para termo desconhecido. Testes escritos, não executados independentemente. Checks da main neste ponto: npm run build=completed/failure; Cloudflare Pages=in_progress/pendente. Sem validação autenticada, visual/mobile, envio de chamado ou confirmação de build/deploy. Homologação ABERTA; conferir todos os perfis, funções acumuladas, contexto manuteste, contraste, sobreposição com controles, minimizar/reabrir, busca, ausência de resposta, links em outra aba e suporte confirmado. A base inicial exige expansão e revisão por módulo; não declarar cobertura universal. Sem custo de API externa; infraestrutura não mensurada. Preservar a Regra Suprema.

---

## 26/11/2026 — VERDE DOCUMENTAL — Fluxo estrutural do Assistente Virtual CAPO — Posso ajudar?

**Autorização e estado:** a Gestora/Titular aprovou o registro deste desenho estrutural no Documento Mestre da branch main. Escopo deste VERDE exclusivamente documental. **FLUXO ESTRUTURAL APROVADO E REGISTRADO — IMPLEMENTAÇÃO NÃO INICIADA.** Não autoriza modificar interface, código, banco, permissões, dados, rotas ou serviços. A implantação dependerá de novo VERDE específico. Aplicar integralmente a Regra Suprema.

### 1. Objetivo e abrangência
Assistente de orientação operacional integrado ao CAPO para esclarecer dúvidas, orientar rotinas, distinguir etapas obrigatórias pendentes de possíveis dificuldades técnicas, facilitar treinamento e encaminhar problemas ao suporte existente. Disponível em todos os perfis atuais e futuros, nas telas autenticadas, conforme permissões efetivas. Não substituir os fluxos existentes.

### 2. Fluxo estrutural
Usuário clica em Posso ajudar? → abertura não intrusiva → identificação automática de perfil, permissões e tela/contexto operacional autorizado → apresentação de assuntos relevantes ou pergunta digitada → pesquisa na base de conhecimento aprovada → orientação objetiva passo a passo ou esclarecimento adicional → acesso opcional à funcionalidade autorizada, sem perda de dados → pergunta “Conseguiu resolver sua dificuldade?” → Sim: encerra orientação e continua atividade; Não: complementa orientação ou oferece encaminhamento ao suporte. Distinguir dúvida operacional, etapa pendente (somente se tecnicamente verificável) e possível falha técnica; não diagnosticar como comprovado um erro sem evidências.

### 3. Identidade e comportamento visual
Botão flutuante “Posso ajudar?” no canto inferior direito, símbolo do girassol e identidade institucional CAPO, tons suaves, acabamento translúcido e efeito 3D discreto conforme padrão homologado. Inicialização minimizada; abertura exclusivamente por ação do usuário; janela independente, minimizável, adaptável a desktop, tablet e celular. Não interromper atendimento, não recarregar a página, não cobrir controles essenciais, preservar menus, atalhos e espaço de trabalho.

### 4. Orientação por perfil e contexto
Reutilizar contexto efetivo de acesso e permissões existentes, sem criar autorização paralela. Gestor/Titular: gestão e operações autorizadas; Administrativo Operacional: agendas, filas, confirmações, transporte e documentos; Coordenação: gestão e acompanhamento autorizados; Psicologia: individual, grupos, retornos e familiar cuidador; Nutrição: atendimento, plano alimentar e documentos; Assistência Social: acompanhamento social, visitas domiciliares, vulnerabilidade e luto; Clínico Geral: atendimento, receitas, retornos e encaminhamentos; Fisioterapia: atendimentos, agenda e retornos; TI/Manutenção: suporte e diagnóstico; novos perfis: conforme atribuições e permissões efetivas. Não expor funcionalidades restritas nem presumir que todos os perfis tenham as mesmas ações.

### 5. Base oficial de conhecimento
Fontes: Documento Mestre de Auditoria e Manutenção, Matriz Funcional de Perfis e Automações, Especificação Funcional Estrutural, Especificação Estrutural, Manual Técnico Integrado Banco/Interface, Manual da Interface, registros de manutenções e homologações. Base de orientações revisada, versionada e organizada por módulo, perfil, funcionalidade, etapa e dificuldade, com prevalência das regras vigentes e mais recentes homologadas. Não publicar integralmente manuais técnicos internos, segredos, credenciais ou dados de pacientes. Não apresentar propostas pendentes como funcionalidades vigentes.

### 6. Atendimento da dúvida
1. Abrir assistente.
2. Identificar perfil e tela.
3. Mostrar assuntos relevantes.
4. Permitir seleção de assunto ou digitação de pergunta.
5. Pesquisar base oficial revisada.
6. Apresentar orientação objetiva em etapas.
7. Oferecer acesso opcional à funcionalidade existente, somente quando autorizado e sem perder dados digitados ou interromper atividade.
8. Perguntar se resolveu.
9. Se sim, encerrar orientação.
10. Se não, complementar ou oferecer suporte.
Minimizar e reabrir sem interromper o trabalho. Se não houver resposta confiável, informar a limitação e pedir esclarecimento ou oferecer suporte, sem inventar respostas.

### 7. Encaminhamento ao suporte
Quando necessário, oferecer solicitação de manutenção no fluxo já existente. Pré-preencher, quando disponível e autorizado, perfil, módulo/tela, dificuldade relatada e orientações realizadas; permitir complemento e revisão pelo usuário; oferecer cancelar ou encaminhar. Enviar exclusivamente mediante confirmação expressa, reutilizando chamados, notificações, acompanhamento e feedback existentes. Não criar fila paralela. Minimizar dados, não incluir conteúdo clínico, credenciais ou identificadores desnecessários. Não afirmar envio/resolução sem confirmação do fluxo existente.

### 8. Atualização permanente
Manutenção/implantação → testes e homologação pela Titular → registro no Documento Mestre → atualização da base revisada do assistente → disponibilização aos perfis autorizados. Toda nova funcionalidade ou manutenção homologada deve contemplar atualização das orientações quando aplicável. Não publicar orientações de funcionalidades não homologadas. Manter rastreabilidade da fonte e versão.

### 9. Segurança e limites
Caráter exclusivamente orientativo. Permitido orientar, pesquisar base oficial, identificar contexto autorizado, direcionar para ações existentes e encaminhar chamado mediante confirmação do usuário. Proibido alterar pacientes, agendar/cancelar automaticamente, mudar permissões, executar manutenção, modificar banco autonomamente, ignorar regras homologadas ou expor informações restritas. Preservar LGPD, confidencialidade e isolamento lógico de produção/homologação no banco existente. Não criar acesso privilegiado ou substituir verificações existentes.

### 10. Estrutura técnica proposta
Primeira versão interna sem API externa de IA: componente flutuante global adaptado às estruturas de navegação existentes; base de conhecimento versionada; pesquisa por termos, sinônimos, abreviações e normalização de acentos; identificação de contexto; navegação autorizada; integração com suporte existente. Não equivale a IA generativa e não compreende ilimitadamente perguntas livres nem diagnostica qualquer erro automaticamente. Custo adicional previsto de API: R$ 0,00; impactos de infraestrutura ainda devem ser avaliados. Qualquer integração externa, IA paga, ampliação de autonomia ou alteração estrutural exige autorização específica.

### 11. Etapas de implantação e critérios de aceite
1. Aprovação do fluxo estrutural pela Titular (concluída).
2. Registro no Documento Mestre (concluído nesta entrada).
3. Inventário de funcionalidades homologadas.
4. Construção da base de conhecimento por perfil.
5. Desenvolvimento do assistente flutuante.
6. Integração com contexto operacional.
7. Integração com suporte existente.
8. Testes no ambiente manuteste, sem dados reais: todos os perfis, perfis acumulados e futuros, desktop/mobile, minimização, dúvida respondida/não respondida, navegação sem perda de estado, autorização de acesso e encaminhamento confirmado, isolamento e ausência de regressões.
9. Homologação expressa da Titular.
10. Publicação e fechamento, com evidências técnicas e observância da Regra Suprema.
Etapas 3–10 NÃO INICIADAS; aguardar novo VERDE de implementação. Antes de desenvolver, confrontar documentos vigentes e contratos reais, criar backup, limitar diff, testar e registrar resultados e limitações. Não declarar funcionalidade implementada ou homologada por este registro documental.

### 12. Regra Suprema de continuidade
O assistente deverá adaptar-se ao CAPO, e não o CAPO adaptar-se ao assistente. Implantação independente e incremental; não reconstruir, substituir ou desconstruir funcionalidades homologadas. Preservar regras, estética, documentos, dados, permissões, rotas, automações e fluxos existentes. Toda intervenção futura depende de solicitação específica e VERDE.

### 13. Identificação oficial
**Assistente Virtual CAPO — 🌻 Posso ajudar?**
“Facilitando sua rotina para que você possa dedicar mais tempo ao cuidado.”

---

## 26/11/2026 — HOMOLOGADO, ENCERRADO E CONGELADO — correção pontual do contexto de homologação no Transporte

Gestora/Titular declarou expressamente “HOMOLOGADO” em resposta à manutenção imediatamente anterior, relativa à orientação de seleção do paciente autorizado em manuteste e à continuidade da confirmação da solicitação e emissão do PDF de Transporte. Correção pontual aprovada pela Titular, encerrada e congelada conforme Regra Suprema. Preservar isolamento, regras de gravação, permissões, geração de documentos, assinaturas, links, canais e histórico. Fluxo funcional de Transporte permanece homologado e fechado. Esta aprovação operacional não equivale a execução independente de testes automatizados ou confirmação técnica de build/publicação. Nenhuma alteração de código ou banco nesta etapa; somente registro documental. Não estender esta homologação às manutenções estéticas ou de outros módulos ainda pendentes. Reabertura somente mediante erro concreto, solicitação específica e novo VERDE.

---

## 26/11/2026 — VERDE EXECUTADO — orientação de contexto de homologação no Transporte

Relato: Administrativo Operacional simulado não avança confirmação e geração do PDF. Consulta somente leitura confirmou protocolo de homologação ainda solicitado, sem confirmação de dados ou PDF, última atualização em 30/09/2026. Conta manuteste ativa, contexto habilitado e paciente selecionado diferente do paciente do protocolo. Contratos físicos capo_patient_visible_in_current_context e capo_patient_write_allowed_in_current_context distinguem leitura dos pacientes de teste e gravação exclusiva no paciente selecionado; manage_transport_request_for_interface chama capo_assert_patient_write_context. Incompatibilidade comprovada; clique autenticado não reproduzido e logs não disponíveis. Não remover proteção nem mudar contexto automaticamente. Matriz Funcional, Manual Técnico e Documento Mestre consultados.

Backup backup/transporte-contexto-homologacao-2026-11-26. TransportPage.tsx commit 6613bedc8027e58cd4b7dae5407f1fc29e51557c, blob ca113c0aed9086e210495be22d5af47628de5b13: orientação do paciente autorizado na tela, validação de seleção antes de carregar contexto de transporte, abrir protocolo ou selecionar paciente; bloqueio local da confirmação, criação e geração do PDF em contexto incompatível, aviso explícito. Contas reais não recebem essa restrição de interface; proteção física permanece intacta. Nenhuma alteração de banco, dados, contexto de homologação, gerador, PDF, assinatura, canais, permissões ou demais módulos. Para testar protocolo anterior, selecionar seu paciente simulado no contexto manuteste, reabrir Transporte e confirmar solicitação; não gerar nova solicitação desnecessariamente. Fluxo funcional homologado permanece fechado.

Limites: npm run build=completed/failure; Cloudflare Pages=in_progress/pendente. Diff conferido; teste autenticado e automatizado independente não executado. Homologação pontual ABERTA até verificar seleção compatível e confirmação/PDF em ambiente isolado. Não afirmar que o protocolo foi confirmado nem que o PDF foi gerado.

---

## 26/11/2026 — VERDE EXECUTADO — harmonização estética do acompanhamento de Transporte

Titular autorizou manutenção pontual de apresentação em fluxo de Transporte homologado e FECHADO. Preservar explicitamente Documentos complementares, Visualizar PDF, Baixar PDF, emissão/consulta/reuso, teste, cópia e revogação de link, canais WhatsApp setor/responsável e Gmail, validação prévia, registro manual de encaminhamento, encerramento, cancelamento, assinaturas, anexos, PDF e histórico. Somente um botão de download do PDF de encerramento visível na área de ações do protocolo encerrado; visualização anterior mantida dentro da auditoria. Documento Mestre, regra específica de congelamento do Transporte, Matriz Funcional §18.11 e Manual Técnico consultados.

Backup backup/transporte-estetica-acompanhamento-2026-11-26. TransportPage.tsx commit 24788dd7ad8792b20ab4ae83915ed7831b1ae4af, blob 67de85b325928fdb0e26b4dc08cd6a52475e4e97: classes exclusivamente para apresentação do acompanhamento, lista e ações; retirada do estilo inline forte somente dos botões WhatsApp no encaminhamento; ação de visualizar PDF de encerramento anterior movida para accordion de auditoria com mesma condição de disponibilidade; consulta de versões mantém condições administrativas originais; botão PDF de encerramento reutiliza openPdf(request,true,'closure'). Demais condições, handlers, funções, campos e rótulos originais preservados. CSS transport-contacts.css commit 3846dab5a5b553dd6ee8771076baf7daf7b3cac2, blob 92fc42f866d29c5110182b7e2796ceec87b361e4: escopo transport-tracking-panel, informações em linhas separadas, cartões leves, botões pastel azul, verde e rosa, quebra responsiva, estado desabilitado visível, destaque de seleção de veículo mantido. Nenhuma alteração em geradores, banco, contratos RPC, tokens, permissões, mensagens, canais, dados ou outras telas. Conferência estática dos diffs realizada. Não foi emitido link nem encaminhado documento real.

Limites: Cloudflare Pages=in_progress/pendente; npm run build=completed/failure. Sem execução independente de testes automatizados ou navegador autenticado. Homologação somente estética ABERTA para conferir organização, documentos, geração e validação de link, canais, registro, download e visualização histórica em manuteste. Fluxo funcional permanece HOMOLOGADO E FECHADO; não reabrir estrutura.

---

## 26/11/2026 — VERDE EXECUTADO — fonte e visualização integral da agenda mensal

Titular autorizou exclusivamente aumentar nomes para 13px e horários para 12px, retirar rolagem interna e permitir expansão automática das células para exibir todos os agendamentos retornados. Documento Mestre, Matriz Funcional e Manual Técnico consultados. Backup backup/agenda-mensal-fonte-sem-rolagem-2026-11-26. Alteração exclusiva em src/features/agenda/agenda-page.css, commit d78d22c94c99edfd954be5c249ac3ae2d5e93a05, blob f23ed93d86ba3d7d63c3721343b50d7c6ac353db. Regras restritas à classe agenda-month-compact, abrangendo grade efetiva e fallback, inclusive Home: altura automática, sem limite máximo, overflow visível na grade, células e lista interna; quebra de linha dos nomes. Preservados datas, cores, ausência de bordas, espaçamento, links, colunas e demais vistas. A página pode crescer verticalmente; não se elimina a rolagem geral do navegador. Nenhuma alteração de TSX, dados, permissões ou banco. Diff conferido, exclusivamente CSS.

Limites: npm run build=completed/failure; Cloudflare Pages=in_progress/pendente. Não executados testes visuais autenticados ou automatizados independentes. Homologação ABERTA até aprovação expressa da Titular.

---

## 26/11/2026 — VERDE EXECUTADO — agenda mensal resumida sem bordas

Titular solicitou retirar bordas e divisórias da agenda mensal de consultas e autorizou VERDE exclusivamente estético. Documento Mestre, Matriz Funcional e Manual Técnico consultados. Backup backup/agenda-mensal-sem-bordas-2026-11-26. Alteração única em src/features/agenda/agenda-page.css, commit 7b163c217dec628d6717eec395331ea1a1ca4375, blob 5fca0a982da8ee7f68fd3a4bf92fa83b6be76b38: seletores restritos a agenda-month-compact retiram contornos externos, internos e divisórias dos grupos, mantendo separação discreta de 6px, cabeçalhos, grade, alturas, horários e nomes clicáveis. Sem alteração em TSX, regras, dados, banco, vistas diária/semanal ou calendários civis homologados. Diff conferido: apenas acréscimo CSS.

Limites: npm run build=completed/failure; Cloudflare Pages=in_progress/pendente. Teste visual autenticado e automatizado independente não executados. Homologação ABERTA até aprovação expressa da Titular.

---

## 26/11/2026 — VERDE EXECUTADO — resumo mensal de consultas com nome clicável

Titular aprovou mostrar somente horário e nome clicável de paciente na grade mensal, ocultando horários livres e botões operacionais, mantendo os dias efetivos, grupos, bloqueios, visitas domiciliares e acesso ao agendamento. Matriz Funcional §3, Manual Técnico e Documento Mestre consultados. Calendários civis homologados permanecem congelados.

Backup backup/agenda-mensal-resumo-clicavel-2026-11-26. AgendaPage.tsx commit d1f8c775716627b1fbb8d75172d8c99890d8cf88: ramo exclusivo month e fallback compacto, nome como botão de navegação para a vista diária canônica, data e profissional correspondentes, localização/foco por identificador do agendamento, grupo/participante ou visita após carregamento. Não inicia atendimento nem altera dados automaticamente. Horários livres omitidos apenas visualmente, dias configurados mantidos, nomes duplicados por mesma consulta suprimidos; grupos com participantes e links para ações no dia, visitas resumidas e bloqueios identificados. Ações diárias e semanais preservadas; painel detalhado de grupos permanece acessível na vista diária e semanal. Identidade de pacientes somente quando autorizada pelo retorno existente, sem ampliar escopo. CSS commit 1d5725584d563a8887787684cac947f85ae31d6b: grade delimitada, células compactas com altura entre 100 e 180px (proporção pode variar para visão ampla), rolagem interna e nomes azuis clicáveis. Teste existente adaptado para navegação mês/dia no commit c9c2f6e78d4d26dbfd3af59f41d764ed487cdc23; não executado independentemente. Nenhuma alteração Supabase, RPC, calendário civil, rotas ou dados.

Limites: abertura usa tela diária existente e foco na linha, não cria formulário individual novo. Foco depende de agendamento ainda disponível no retorno autorizado. Testes de interação, responsividade e renderização autenticada pendentes. Check observado: npm run build=completed/failure; Cloudflare Pages=in_progress/pendente. Build anterior failure sem diagnóstico confirmado. Homologação ABERTA: conferir nome clicável em todos os perfis e agenda geral, data/profissional corretos, grupos, familiar, visita, bloqueios, ausência de horários livres na vista mensal e ações inalteradas no dia/semana. Não declarar homologação sem aprovação da Titular.

---

## 26/11/2026 — VERDE EXECUTADO — grade quadrada da agenda mensal de consultas

Titular informou que visualização mensal da agenda de consultas não apresentou mudança esperada; autorizou correção distinta dos calendários civis já congelados. Documento Mestre, Matriz Funcional §3 e Manual Técnico consultados. Diagnóstico: main já contém filtro de datas efetivas e número dinâmico de colunas (AgendaPage.tsx); Cloudflare do commit fd70e3bd2a5fb7e18ea4de26e981202662005391 consta success. RPC física get_agenda_schedule_grid_for_interface consultada somente leitura: datas derivadas de dias ativos da configuração, horários e bloqueios; nenhum ajuste de banco autorizado ou efetuado. CSS anterior ainda definia cartões de altura variável e rolagem horizontal/limite interno, sem geometria quadrada uniforme. Esta é uma causa visual identificada no código, não comprovação da causa de toda a ocorrência relatada.

Backup backup/agenda-mensal-grade-quadrada-2026-11-26. Alteração somente em src/features/agenda/agenda-page.css, commit 079edc2da416e52bdfdcb11be39177013f14980a, blob 325afe0659965600ed2584f44bda533e46e21992. Regras anexadas para vista mensal efetiva e fallback: proporção 1:1 com altura mínima para legibilidade, divisórias, cabeçalhos azul suave, rolagem interna para preservar todos os horários e ações, largura disponível e colunas dinâmicas já existentes. Em telas estreitas a altura mínima pode impedir quadrados perfeitos; não sacrificar ações ou legibilidade. Nenhuma mudança na lógica de datas, Dia/Semana, calendário civil, grupos, agendamentos ou banco. Diff restrito ao CSS.

Limites: build anterior GitHub Actions failure, tentativa de consultar logs retornou 404; não diagnosticada causa. Checks deste commit: npm run build=completed/failure; Cloudflare Pages=in_progress/pendente. Sem teste visual autenticado ou execução independente do build. Homologação ABERTA; conferir grade mensal filtrada e geral, profissionais com diferentes dias, grupos, bloqueios e rolagem, desktop/mobile. Se dias sem atendimento continuarem visíveis, identificar perfil/período e dados efetivamente recebidos, sem modificar calendário civil homologado.

---

## 26/11/2026 — HOMOLOGADO, ENCERRADO E CONGELADO — calendário mensal civil nas Homes

Gestora/Titular declarou expressamente “CONCLUIDO CALENDARIO HOMOLOGADO”. Registra-se a aprovação do calendário mensal civil compacto na Home profissional, imediatamente abaixo de Faltosos, e a estética de grade do calendário correspondente do Gestor/Titular, com sua posição ao lado do Status do Sistema, conforme os registros abaixo. Preservar células delimitadas, cores, dimensões, navegação, Hoje, destaque da data atual e independência dos agendamentos. Demais quadros permanecem intactos. Homologação da Titular não equivale a confirmação independente de compilação, publicação ou testes automatizados. Encerramento e congelamento conforme Regra Suprema; reabertura somente mediante solicitação específica e novo VERDE. Não abrange a manutenção distinta de compactação da agenda mensal de consultas nem outras pendências.

---

## 26/11/2026 — VERDE EXECUTADO — calendário compacto na lateral das Homes profissionais

Titular autorizou exclusivamente acrescentar calendário civil mensal pequeno e discreto imediatamente após o quadro Faltosos encaminhados ao Administrativo. Demais quadros mencionados apenas como referência de localização, sem autorização para alterar ordem, estética, conteúdo ou comportamento. Preservar homologação dos Cancelamentos do Dia e outras funcionalidades.

Backup backup/calendario-home-profissionais-2026-11-26. Alteração única em src/features/agenda/AgendaPage.tsx, commit 8169c1c73f43c5cffedae3e28dcc3ab457dc8633, blob 8163e26f665b51b0295c8ca4b8a47eda483d07ac: componente local ProfessionalMonthlyCalendar reproduz calendário civil do Gestor em dimensões compactas (grade sete colunas, células de altura mínima 23px, cabeçalho azul suave, bordas, dia atual azul, fins de semana diferenciados, setas, Hoje, data America/Sao_Paulo). Inserção de uma chamada após quadro Faltosos dentro de embeddedHome && isProfessional. Confirmados consumidores do componente compartilhado NutritionPage, SocialPage e AssistentialPage, abrangendo perfis profissionais atuais e futuros que utilizam essa Home. Calendário independente da agenda de consultas, sem RPC ou dados. Diff conferido: somente componente novo e chamada; nenhum quadro existente removido, deslocado ou reescrito. Gestor, CSS global, banco, permissões e demais perfis intocados.

Limites: último check npm run build aguardava execução e Cloudflare Pages em andamento. Teste visual autenticado e automatizado independente não executados. Homologação ABERTA até aprovação da Titular; verificar posição, legibilidade desktop/mobile, navegação e destaque da data atual; congelar após aprovação expressa.

---

## 26/11/2026 — VERDE EXECUTADO — estética em grade do Calendário Mensal da Home Gestor/Titular

Titular solicitou e aprovou expressamente o modelo de calendário tradicional com células delimitadas, linhas horizontais e verticais, fundo branco, cabeçalho azul suave e destaque azul da data atual. VERDE específico exclusivamente estético, sem alterar calendário de consultas nem outros quadros.

Backup backup/calendario-estetica-grade-2026-11-26. Alteração única em src/features/gestor/GestorDashboard.tsx, commit f202974467d6782ab302f3b54e316fe8ab12cdb9, blob 833e9480fe1eae1f1112b76cf8ab5ec18d120652: grade de sete colunas sem espaçamento entre células, borda externa e divisórias internas uniformes, cabeçalhos delimitados, células vazias cinza suave, fins de semana diferenciados e altura mínima uniforme. Diff conferido: somente estilos do componente GestorMonthlyCalendar, sem alterar data civil, cálculos, navegação, Hoje, posição ao lado do Status do Sistema, responsividade da seção, demais componentes, banco, permissões ou outros perfis. CSS global intocado.

Limites: na última consulta npm run build aguardava execução e Cloudflare Pages estava em andamento. Não houve teste autenticado visual ou automatizado independente desta alteração. Homologação ABERTA até aprovação expressa da Titular, quando o calendário e sua estética devem ficar congelados pela Regra Suprema.

---

## 26/11/2026 — VERDE EXECUTADO — Calendário Mensal na Home Gestor/Titular

Titular solicitou calendário mensal na parte inferior, ao lado de Status do Sistema, e aprovou modelo/VERDE específico: calendário civil compacto, navegação mensal/anual por setas, Hoje, destaque azul na data atual e fins de semana diferenciados, sem integração adicional com agenda ou dados. Matriz Funcional e Documento Mestre consultados; proteger indicadores existentes.

Backup backup/gestor-calendario-mensal-2026-11-26. GestorDashboard.tsx commit fbe7f48946e76d678f2576a1b344ed05dfc5072f, blob 593595456db33d6fa082b656d4f20c3d2e873862: componente local GestorMonthlyCalendar, data civil via utilitário capoTodayIso (America/Sao_Paulo), atualização do destaque a cada minuto e foco, navegação e retorno Hoje. Acrescentado depois de HomeTechnicalStatus na seção inferior, sem alterar os dois componentes existentes. gestor.css commit 7490d9d5960b91ae30d1c7206087b22e07176ee7, blob 29e04f8ffbeecc18556b09355708fa0096bd2dbf: apenas regras anexadas e restritas à nova classe da seção, três colunas desktop, dois painéis lado a lado abaixo dos indicadores até 1050px e uma coluna até 620px. Nenhuma mudança de agenda, RPC, banco, permissões ou demais perfis. Conferência das árvores comprovou somente dois arquivos de frontend alterados; CSS anterior preservado integralmente. Cálculo de datas conferido isoladamente para novembro/dezembro 2026, janeiro 2027, fevereiro comum e bissexto.

Limites: GitHub Actions npm run build apresentou failure, causa ainda não determinada; Cloudflare Pages em andamento na última consulta. Não executado teste automatizado do componente nem teste autenticado visual. Homologação ABERTA até Titular confirmar apresentação, navegação, Hoje e responsividade; congelar somente após aprovação expressa. Manutenções anteriores independentes.

---

## 26/11/2026 — VERDE EXECUTADO — compactação dos dias de atendimento na agenda mensal

Titular solicitou retirar da visualização mensal os dias em que profissionais não atendem; aprovou VERDE específico para alterar somente apresentação, inclusive Agenda Geral sem filtro (união dos dias efetivos) e perfis atuais/futuros. Substitui exclusivamente a apresentação fixa de 42 células da manutenção de 23/11; não modifica demais regras homologadas.

Backup backup/agenda-mensal-dias-atendimento-2026-11-26. Alteração exclusiva em src/features/agenda/AgendaPage.tsx, commit c55a72e372e612ecbc8834556cac799fddceffb8, blob 46faa69bd9c4b2302b698a55fb128534c1dd4e43. HomeScheduleGrid filtra somente view=month pelas datas efetivamente retornadas da grade autorizada (livres, agendadas e bloqueadas, incluindo atendimentos extraordinários), visitas domiciliares e sessões coletivas. Mantém ordem cronológica dos cartões, reduz colunas ao número de dias da semana efetivamente presentes, sem células de datas vazias ou externas ao período; informa ausência de dias quando vazio. Cada cartão mantém sua própria data, não se trata de alinhamento rígido por dia da semana em caso de exceções. Fallback AgendaResults, utilizado quando a grade indisponível, apresenta somente datas com consultas retornadas, sem inferir disponibilidade. Vistas dia e semana, navegação, ações, estilos gerais, dados, configurações, grupos, bloqueios, permissões, isolamento e Supabase não alterados. Diff conferido no GitHub, restrito a um arquivo.

Limites: dias dependem da grade autorizada efetivamente retornada, não se inventam dias ausentes por falha do backend. Na última consulta CI build aguardava execução e Cloudflare Pages estava em andamento. Sem execução independente de testes automatizados ou navegação autenticada. Homologação ABERTA: conferir mês integral, profissionais com dois ou mais dias, bloqueios e horários extraordinários, grupos, todos os profissionais, desktop/mobile, vistas dia/semana preservadas e fallback. Congelar somente após aprovação expressa da Titular.

---

## 26/11/2026 — HOMOLOGADO E CONGELADO — apresentação dos grupos de Psicologia

Gestora/Titular autorizou expressamente homologar a manutenção de apresentação de Arteterapia e demais grupos de Psicologia registrada abaixo, abrangendo agenda profissional, reserva, Agenda Geral e Homes administrativas. Etapa encerrada e congelada conforme Regra Suprema. A aprovação é da Titular; não equivale a confirmação independente de build, testes automatizados ou cenários técnicos ainda não verificados pelo assistente. Preservar regras, dados, isolamento e demais funcionalidades. Reabertura somente mediante solicitação específica e novo VERDE. Demais manutenções permanecem independentes.

---

## 26/11/2026 — VERDE EXECUTADO — apresentação de Arteterapia e demais grupos de Psicologia

Titular relatou ausência dos participantes na agenda profissional, durante reserva, na Agenda Geral sem filtro e nas Homes administrativas; autorizou correção pontual. Diagnóstico somente leitura: grupo ativo, sexta-feira 13h30–17h00, capacidade 8, bloco tipo outro, configuração vigente desde 12/11. Contagem física de agendados por sessão: 13/11 = 5; 27/11 = 6. Sem dados pessoais de pacientes neste registro. Grade oficial representa período coletivo como bloqueado/outro, enquanto Home filtra agendados. RPC de sessões exige profissional específico e preserva controle de escopo; frontend anteriormente não consultava sem filtro.

Backup backup/agenda-grupo-visualizacao-2026-11-26. Alterações exclusivamente frontend: AgendaPage.tsx commit 5e36de3ef62f1275e55cd5970dede44698eb797c (blob 031cfdd4b06d4ef04531a1c6a122762933481070): consulta RPC existente por profissional selecionado ou por profissionais presentes na grade autorizada com bloco outro, associa profissional à sessão e ao pareamento por data e horário, mostra participantes na faixa dia/semana/mês, mantém painel de participantes e reserva também sem filtro; identificação profissional nas comunicações do grupo passa a usar a sessão. DailyTeamAgendaRows.tsx commits 5281a3b5e583e62d2d26ca41403cbae7813c692c e 1f446dc3bf55cad74cdb0052f7c41b20e97290b2 (blob bdb265d938ab4ee852c223bcfe60c03e50858ffb): carrega sessões por profissionais da grade autorizada com bloco outro, exibe grupos com participantes, capacidade e link para agenda filtrada, mantém ordem cronológica e elimina duplicação da faixa correspondente no modo completo. Ações de grupo permanecem no painel canônico da Agenda, não são substituídas por ações individuais da Home. Não alterada RPC, capacidade, configuração, banco, registros de pacientes, regras de bloqueio ou rotas. Conferência de árvores comprovou somente os dois arquivos alterados antes do registro.

Limites: consulta de grupos sem filtro depende de bloco outro presente na grade retornada; cenários de configuração/bloqueio que ocultem integralmente essa faixa e testes por perfil ainda exigem validação. Não executados build independente, testes automatizados ou navegador autenticado. GitHub Actions npm run build failure (causa não confirmada), Cloudflare Pages em andamento na última consulta. Homologação ABERTA: conferir 27/11 na Home GT/AO, Agenda Geral todos, filtro da psicóloga, Home profissional, dia/semana/mês e reserva com seis nomes/duas vagas; validar grupo bloqueado, outros profissionais, isolamento e atualização após ações em homologação, sem criar consulta real de teste. Não declarar funcionamento operacional homologado antes de aprovação Titular.

---

## 26/11/2026 — VERDE EXECUTADO — Pendências do Dia na Home do Gestor/Titular

Relato: quadro existente no AO ausente na Home da Titular. Matriz Funcional 12/09, seções 18.1 e 18.2, determina espelhamento funcional do administrativo no Gestor autorizado. Documento Mestre registra que a composição anterior da lateral das duas Homes era diferente. Titular aprovou VERDE específico para incluir o quadro no topo da lateral Gestor sem modificar demais quadros, estética ou Home AO.

Diagnóstico físico: HomePage.tsx possui quadro e consulta getPendingItems(8,0), com até cinco ocorrências exibidas, mas GestorDashboard.tsx não consultava nem renderizava esse resumo. RPC get_pending_items_for_interface existente no Supabase reconhece administrador e AO, com diferenças de escopo autorizadas. Apesar do rótulo Pendências do Dia, retorna também pendências anteriores abertas, priorizando vencidas; manter sem alteração o contrato e os filtros existentes.

Backup backup/gestor-pendencias-dia-2026-11-26. Alteração exclusiva em src/features/gestor/GestorDashboard.tsx, commit 57923dd24356f04e0851537228f544a04579dc8a, blob 11307fb7f6f8fb348c43db12ecffadaab6b5531e. Adicionada leitura da mesma RPC pelo serviço existente, com proteção contra atualização após desmontagem, e reprodução do quadro AO, incluindo estados carregando, erro, vazio e até cinco ocorrências. Inserido antes de Aniversariantes no mesmo aside. Conferência posterior confirmou diff restrito e quadro idêntico ao AO salvo indentação. HomePage.tsx, gestor.css e home-page.css mantiveram blobs anteriores. Sem nova fila, tabela, migração, permissão ou mudança em registros, agendas, atalhos e demais perfis.

Limites: GitHub Actions npm run build apresentou failure (causa não apurada nesta etapa), Cloudflare Pages em andamento na consulta do commit. Não executados testes automatizados independentes ou teste autenticado. Homologação ABERTA até Titular conferir o quadro após publicação e aprovar fechamento; então congelar conforme Regra Suprema. Não confundir com manutenção independente de Faltosos ou PDFs.

---

## 26/11/2026 — HOMOLOGADO E CONGELADO — Cancelamentos do Dia no topo da lateral profissional

Gestora/Titular declarou expressamente “homologado” após a alteração de posição registrada abaixo. Etapa ENCERRADA e CONGELADA conforme Regra Suprema. Preservar a ordem aprovada e todo o visual, dados e comportamento anteriores; somente reabrir mediante solicitação específica e novo VERDE. Homologação operacional informada pela Titular; não equivale a execução independente de testes automatizados pelo assistente. Esta aprovação não abrange a manutenção dos PDFs nem o link/mensagem de Faltosos, que permanecem separados.

---

## 26/11/2026 — VERDE EXECUTADO — posição de Cancelamentos do Dia na lateral da Home profissional

Titular aprovou expressamente apenas deslocar o quadro existente Cancelamentos do Dia para a primeira posição da mesma coluna lateral, mantendo integralmente as cores, dimensões, estilo, conteúdo, comportamento e demais quadros. A nova ordem é: Cancelamentos do Dia; resumo Agendados/Confirmados/Faltosos; Notificações; Faltosos encaminhados ao Administrativo. Esta decisão substitui exclusivamente a posição abaixo de Faltosos homologada em 19/11/2026; todas as demais regras permanecem congeladas.

Backup: backup/home-profissional-ordem-cancelamentos-2026-11-26. Alteração exclusiva em src/features/agenda/AgendaPage.tsx, commit 7531af6458d43a48729db5fad77cfe3c7cc69f1d, blob 70fbbefa782922127002df8ed06012d341a6b876. O componente ProfessionalDailyCancellations foi deslocado de último para primeiro filho do mesmo aside agenda-home-side, dentro da condição embeddedHome && isProfessional. Conferência posterior na main comprovou que a única diferença é essa movimentação de uma linha. O componente, CSS, consultas, filtros, contadores, agenda, notificações, banco, permissões e demais fluxos não foram alterados. Abrangência: perfis profissionais atuais e futuros que utilizam a Home compartilhada AssistentialPage/AgendaPage; não alterar telas administrativas.

Check do GitHub Actions aguardava execução e Cloudflare Pages estava em andamento na consulta do commit. Não executados testes interativos ou visualização autenticada nesta sessão. Homologação ABERTA até a Titular conferir a Home profissional, inclusive com cancelamentos e sem cancelamentos, e aprovar fechamento. Nenhuma alteração adicional autorizada.

---

## 26/11/2026 — VERDE EXECUTADO — restauração cirúrgica da denominação institucional dos PDFs

Titular concedeu VERDE específico após registro da Regra Suprema. Correção exclusivamente da denominação errada no timbre, sem redesenho. Backup preexistente backup/pdf-identidade-antes-correcao-2026-11-26 preservado.

- Nutrição: src/lib/pdf/nutrition-document-pdf.ts, commit 3dd2994e6eac8340324fa3020ef7127685f9ef2e, blob 76a4d87559dc55dc99d8cb90e0cf12b3da811d11. Reutilizada exatamente a sobreposição branca e texto azul da solução preexistente no gerador geral: CENTRO DE APOIO AO / PACIENTE ONCOLÓGICO, em todas as páginas.
- Transporte: src/lib/pdf/capo-transport-request-pdf.ts, commit aa199ba42bbe33c2448d388a27a1d395aa2dc5ca, blob 69e28b04c012f285fa39a2e62acb995ec1471155. Mesma sobreposição, deslocada 3 pontos verticalmente para respeitar posição preexistente do timbre de Transporte, em todas as páginas.
- Verificação física na main: retirada apenas dos trechos acrescentados reproduz integralmente os arquivos anteriores, sem outra diferença. Gerador geral 4867263d0d5e18d2219ba8cde381b9fcf37ac171, timbre compartilhado 09242e550afa3632c0eea7fd337870f23165b109 e nome de download 7a7bce519c48c60563514c6c1145fb72ea7905a9 permanecem com blobs idênticos. Simulação local da sobreposição exata no cabeçalho do PDF nutricional enviado confirmou visualmente a denominação correta e preservação das demais marcas e linhas. Não modificados o PDF oficial armazenado, banco, conteúdo clínico, rodapés, assinatura, login, menus ou permissões.
- Limites: simulação visual não equivale à emissão real pelos dois geradores. Vitest não executado nesta sessão. Check npm run build do GitHub Actions falhou tanto no commit de referência anterior 4b262c68 quanto no commit aa199ba4; causa específica não confirmada, endpoint de anotações indisponível. Cloudflare Pages do commit aa199ba4 estava em andamento na consulta. Não afirmar publicação nem homologação até confirmação.
- Homologação ABERTA: após publicação, emitir PDFs em ambiente de homologação de Nutrição e Transporte, conferir também documento geral e páginas subsequentes, preservando conteúdo, rodapés, logos e dimensões. Encerrar somente mediante aprovação da Titular. Documentos emitidos anteriormente permanecem intactos; eventual reemissão pelo fluxo autorizado.

---

## 25/11/2026 — VERDE — Nutrição: identificação do paciente no nome do PDF baixado

Titular autorizou somente o nome local do arquivo no download: PLANO ALIMENTAR - NOME COMPLETO DO PACIENTE - CAPO NUMERO.pdf, usando identificação do documento oficial persistido, preservando zeros à esquerda e acentos, sem duplicar prefixo CAPO; caracteres inválidos de nome de arquivo tratados; dados ausentes explicitamente indicados, jamais inventados. Abrange os dois caminhos de download existentes de NutritionPage.tsx (profissional e documento por ID nas entregas administrativas e consulta gerencial), inclusive documentos anteriores. A opção download da URL assinada privada existente recebe o nome calculado; visualização e validade de 120s inalteradas, nenhum link público ao paciente. Gerador, assinatura, revisão, PDF original, caminho de armazenamento, WhatsApp, estados de entrega, banco e permissões preservados. Backup backup/nutricao-antes-nome-download-2026-11-25. PR 26 integrada na main, merge f2bc1fe3f000760d273131bed3b970546c6cd6d1; conferidos blobs NutritionPage.tsx 3b8b5210e5ef1d51288814ae33efd808ba76964e, nutrition-download-filename.ts 7a7bce519c48c60563514c6c1145fb72ea7905a9; gerador inalterado 222d2d2cdb933963864d4e0be2a504a1a351b923. Testes unitários adicionados para identificação, zeros, prefixo, acentos, caracteres inválidos e ausência de campos, não executados no ambiente. Build, CI, publicação Cloudflare e nome efetivo salvo pelo navegador não confirmados. Homologação ABERTA até teste pela Titular; conferir downloads dos perfis autorizados e documentos anteriores. Sem gravação de dados reais. A Titular relatou sucesso na reabertura de entrega anterior; confirmação integral do envio WhatsApp permanece pendente.

---

## 25/11/2026 — VERDE — Nutrição: WhatsApp na entrega administrativa do PDF oficial

Relato confirmado: a solicitação de entrega administrativa disponibilizava Visualizar PDF, Baixar PDF e ações de andamento, mas não existia botão WhatsApp na página de Nutrição. Titular autorizou inclusão pontual com mensagem pronta e anexo manual, sem link de acesso para paciente. Backup backup/nutricao-antes-whatsapp-2026-11-25. Consulta somente leitura às definições vigentes de get_nutrition_admin_deliveries_for_interface e get_patient_contact_for_interface confirmou retorno patient_id vinculado ao documento, autorização administrativa, isolamento pelo contexto e contato do paciente ativo não falecido, com telefone principal ou secundário. Implementação em NutritionPage.tsx: reutiliza PatientWhatsAppButton, estilo e aba CAPO existentes, para entregas pendentes ou em andamento com documento, fora da visão gerencial exclusiva de reabertura; saudação dinâmica America/Sao_Paulo e mensagem aprovada de encaminhamento do plano alimentar, sem URL ou conteúdo clínico do PDF. Administrativo baixa o PDF pelo botão existente, confere destinatário, anexa manualmente, envia e conclui entrega manualmente. Abertura WhatsApp não comprova envio nem altera status. Possibilidade de reenvio enquanto aberta; reabertura segue regra autorizada existente. Não alterar gerador, revisão, plano, banco, permissões, rotas, fluxo profissional, armazenamento privado ou Transporte. PR 25 integrada na main, merge b504cc6229e575d9e7564c8695b5fcc5c8e2c946, blob confirmado 81d0c15079ff0b454135eee2b04d4fc376e2f5be; comparação confirmou somente 12 linhas adicionadas em NutritionPage.tsx. Central de Pendências legada GestorOperationalPage não alterada: usar página Nutrição/Entregas nutricionais para baixar e enviar. A reutilização da abertura existente depende das permissões do navegador, contato cadastrado e sessão WhatsApp; não foi executado teste autenticado, build, CI ou verificada publicação Cloudflare. Homologação ABERTA para conferir botão, contato correto, mensagem, aba, anexo manual e conclusão no fluxo autorizado, sem dados fictícios em produção.

---

## 25/11/2026 — NORMA PERMANENTE — Identidade visual e paleta oficial do Sistema CAPO

Registro documental solicitado pela Titular após aprovação visual das boas-vindas em 3D e da padronização estética. Esta norma complementa as PRs 20–24; não autoriza alteração funcional nem declara homologação operacional dos demais perfis. Referência é a estética aprovada, nunca a reprodução dos atalhos da Titular nos outros perfis.

### 1. Conceito estético e elementos institucionais

Estilo clássico, elegante, delicado, confortável para uso prolongado: vidro acetinado translúcido em tons pastéis, degradês suaves, relevo 3D discreto, sombras leves, cantos arredondados, ícones vetoriais de traço arredondado. Evitar cores chapadas intensas, brilho excessivo, animações decorativas e poluição visual. Preservar fonte Arial, Helvetica, sans-serif dos shells canônicos, logomarca CAPO original, cabeçalho, rodapé institucional e fundo original. Azul institucional de texto #17365f. Na composição Gestor, fundo base branco a #f8fbfe com halos translúcidos azul rgb(0 96 182 / 21%), rosa rgb(241 72 153 / 19%), amarelo rgb(250 186 3 / 18%) e verde rgb(130 195 43 / 18%); sidebar rgb(250 253 255 / 72%) com blur 5px. Não substituir a composição de fundo dos perfis em manutenção funcional.

### 2. Paleta dos botões principais laterais — valores efetivos aprovados

| Identidade / aplicação | Luz do degradê | Base translúcida | Sombra de relevo | Texto e ícone |
|---|---|---|---|---|
| Azul — Início e gestão da agenda | rgb(235 246 255 / 78%) | rgb(184 213 234 / 49%) | rgb(91 135 171 / 32%) | #365d7e |
| Rosa — Operacional, profissional e atendimento | rgb(255 239 245 / 78%) | rgb(230 188 205 / 48%) | rgb(160 106 130 / 30%) | #79425c |
| Amarelo — Gestor, Coordenação e grupos administrativos conforme perfil | rgb(255 249 229 / 80%) | rgb(235 216 158 / 48%) | rgb(156 129 67 / 30%) | #765b22 |
| Verde — TI, suporte e manutenção | rgb(242 250 235 / 80%) | rgb(190 215 177 / 48%) | rgb(100 140 83 / 30%) | #46673c |
| Lilás — Sair | rgb(249 241 255 / 78%) | rgb(215 197 231 / 48%) | rgb(130 106 158 / 30%) | #654c7c |

Botões agrupadores: degradê 170deg, raio 12px, altura mínima 54px, fonte 15px/peso 600, relevo externo de aproximadamente 3px com sombra difusa e brilho interno discreto. Sair: cápsula centralizada, altura mínima 34px, fonte 12px, ícone 19px. Preservar grupos inicialmente recolhidos e abertura exclusiva nos perfis já organizados; Início direto. Os links internos usam acabamento neutro azul translúcido, raio 9px, separação 4px e marca de página ativa. Não trocar função real, permissões ou contexto para obter efeito visual. Os estilos legados de acumulados são suavizados pelas sobrescritas compartilhadas em quick-access.css.

### 3. Paleta dos cartões de acesso rápido

| Família de cor | Base translúcida (--capo-glass) | Texto/ícone (--capo-ink) |
|---|---|---|
| Azul padrão | rgb(190 213 237 / 53%) | #365d7e |
| Verde / menta | rgb(183 221 193 / 55%) | #236b43 |
| Rosa | rgb(235 188 208 / 55%) | #96375c |
| Roxo / violeta | rgb(211 193 239 / 55%) | #64409b |
| Amarelo / âmbar | rgb(242 216 163 / 55%) | #865a18 |
| Cinza azulado | rgb(204 214 228 / 55%) | #405a75 |

Degradê 155deg de branco a 67% para a base; borda branca 80% de 1px, raio 12px; sombra 0 3px 0 rgb(66 91 120 / 12%), 0 6px 11px -4px rgb(66 91 120 / 24%) e brilho interno inset 0 1px 0 rgb(255 255 255 / 70%). Texto e ícones com cor opaca de leitura, preservando família cromática de cada atalho. Retirar somente a faixa branca que envolve os acessos rápidos; fundo transparente sem caixa, borda ou sombra de seção. Não eliminar fundos de outros painéis. Preservar títulos e descrições dos atalhos, ordem, dimensões responsivas e destinos. Nas grades compartilhadas padrão: 8 colunas em tela larga, 4 até 1250px, 1 até 620px, respeitando as regras específicas e móveis existentes. Elevação ao passar mouse de 2px, pressão de 1px, foco visível; respeitar redução de movimento. Não aplicar esse efeito indiscriminadamente a controles clínicos, formulários, tabelas ou alertas.

### 4. Boas-vindas e iconografia

Quadro de boas-vindas permanece branco translúcido rgb(255 255 255 / 72%), borda #d9e7f3 e raio 9px, com relevo estático: 0 3px 0 rgb(94 125 157 / 13%), 0 7px 15px -5px rgb(48 80 114 / 19%), inset 0 1px 0 rgb(255 255 255 / 85%). Preservar saudação contextual, mensagem de boas-vindas, girassol, coração, “Cuidar hoje. Mais possibilidades amanhã.” e comportamento responsivo. Título visual redundante “Painel Geral do CAPO” removido na Home Gestor/Titular, mantendo aria-label; não remover títulos funcionais de outras páginas.

Ícones de pacientes, profissionais e familiares: silhuetas clássicas de pessoas em SVG, sem depender de fontes emoji; traço 1.8 e extremidades arredondadas no CapoIcon, viewBox 24x24, CapoShortcutIcon padrão 24px nos atalhos e 18px nos links laterais. Utilizar catálogo de CapoIcon e mapeamento por destino; manter ícones dos botões agrupadores aprovados. Não utilizar emoji de aparência variável em novos atalhos de navegação. Ícones decorativos não substituem rótulos acessíveis.

### 5. Regra de continuidade obrigatória

Fontes de referência na main: src/styles/quick-access.css (blob aa45182f950ffe5e98079ab290fcdeb9aef63428), src/components/icons/CapoIcon.tsx (b9ddc02af68856f8c6ab96f4e1b8de126b821d0a), src/components/shell/AppShell.tsx (68436ae33beec098c127c8b0602b37a02db462c5), src/features/gestor/GestorShell.tsx (ccf10d89b0ee34849d53dc5ecb45684b42dea7bd), app-shell.css, gestor.css e home-mobile-standard.css. quick-access.css importado globalmente em App.tsx. Reutilizar classes/componentes compartilhados nos perfis existentes, acumulados, novos cadastros e novas especialidades, sem CSS individual por profissional. Novas telas devem aderir explicitamente a esses componentes. A paleta não é mecanismo de autorização. Não copiar atalhos de outro perfil, criar rotas, alterar fluxos, permissões, banco, dados, cabeçalho, Home ou funcionalidades homologadas em nome de estética. Qualquer mudança posterior do padrão aprovado requer autorização expressa VERDE, backup, registro e homologação. Preservar isolamento da homologação e conferir desktop/mobile, contraste, navegação por teclado e acesso a todos os destinos. Titular informou que o acabamento das boas-vindas ficou ótimo; conferência visual dos demais perfis e validação técnica permanecem abertas. Este registro é exclusivamente documental, sem mudança de código de interface.

---

## 25/11/2026 — VERDE — Destaque 3D do quadro de boas-vindas e retirada do título redundante

Autorizada retirada exclusivamente visual de “Painel Geral do CAPO” da Home do Gestor/Titular, preservando identificação acessível da seção via aria-label. Aplicado relevo estático e delicado com sombra externa e brilho interno nos dois componentes compartilhados de boas-vindas, via quick-access.css, mantendo integralmente fundo branco translúcido, dimensões, posicionamento, saudação, girassol, coração e mensagem institucional. Abrange os perfis atuais e futuros que utilizam AppShell/GestorShell. Atalhos, menus, rotas, permissões, dados, RPCs e fluxos não alterados. Backup backup/boas-vindas-antes-3d-2026-11-25. PR 24 integrada na main, merge 86746802647bf5d10f613086b995cf095407ee4f; conferidos blobs GestorDashboard.tsx 307bbcf6fe74ca81e5c94d91a583ceea84c268d9 e quick-access.css aa45182f950ffe5e98079ab290fcdeb9aef63428. Comparação confirmou apenas dois arquivos de interface. Compilação, testes e publicação Cloudflare não confirmados. Homologação visual ABERTA até conferência desktop/mobile.

---

## 25/11/2026 — VERDE — Padrão visual permanente e compartilhado dos acessos rápidos e menus laterais

Titular aprovou referência estética da sua Home, sem replicar conteúdo ou atalhos entre perfis. Regra permanente: preservar listas, ordem, nomes, destinos, estados de navegação, ações, papéis e permissões; novos profissionais e especialidades devem herdar a aparência pelos componentes compartilhados, sem CSS individual por cadastro. quick-access.css carregado globalmente em App.tsx: fundo transparente somente nas seções de atalhos, cartões pastel translúcidos com relevo 3D suave, contorno delicado, contraste, estados de foco e movimento reduzido; menus laterais com acabamento coerente, incluindo funções acumuladas. CapoShortcutIcon centraliza ícones vetoriais por destino, com fallback de documento; GestorDashboard mantém seus ícones CapoIcon originais. Aplicado às Homes de Administrativo, Coordenação, profissionais assistenciais, Nutrição, Assistência Social, TI e aos links internos de AppShell/GestorShell. Os botões principais já homologados da Titular mantêm estrutura; não foram alterados banco, RPC, rotas, funções, cadastros, fluxos ou autorizações. Backup backup/visual-compartilhado-2026-11-25. PR 23 integrada na main, merge a00c9e9fb9ade3c94a7f3cf56096485e6d57c82f; conferidos blobs quick-access.css 46237fe0f3981668e75d4a8cb59fa4cfed7eb934 e CapoIcon.tsx b9ddc02af68856f8c6ab96f4e1b8de126b821d0a. Comparação de 11 arquivos. Sem status de CI, build, testes ou publicação Cloudflare confirmados. Homologação ABERTA: verificar aparência, contraste, responsividade, cada perfil e manutenção dos atalhos existentes, sem dados reais de teste. Novas telas que não utilizem classes/componentes compartilhados deverão aderir a este padrão.

---

## 25/11/2026 — VERDE — Padronização lateral do Administrativo Operacional, Coordenador e TI com função única

Titular constatou que os três perfis de função única permaneciam com menu antigo e autorizou padronização. AppShell.tsx: identifica papel único real e contexto principal correspondente; reutiliza acabamento pastel translúcido, ícones, Início direto, Sair lilás, grupos inicialmente recolhidos e abertura exclusiva. AO: atendimento/agendamento, filas/acompanhamento, solicitações/fluxos, comunicação/relatórios, suporte/manutenção. Coordenação: equipe/agendas, filas/acompanhamento, solicitações/fluxos, relatórios/governança, suporte/manutenção; inclui atalhos de rotas já autorizadas do painel, busca ativa, linha do tempo e auditoria. TI: Área Técnica em TI e Manutenção, notificações e demais acessos autorizados em grupo separado; módulos painel, chamados, diagnóstico e manutenção permanecem na página técnica original. Todos os links anteriormente autorizados preservados por partição e grupo residual; nenhum novo poder, rota, fluxo, banco, RPC ou Home alterado. Perfis profissionais, acumulados e Titular inalterados. Backup backup/menu-perfis-unicos-2026-11-25. PR 22 integrada na main, merge ab866a213f3dffee8d6e5479d8417fcafa81440c; blob AppShell verificado e419c82f7932e11c769b433a3b06d55e13900058. Comparação confirmou alteração em um arquivo. Build, testes e publicação Cloudflare ainda não confirmados. Homologação ABERTA até teste visual e funcional dos três perfis, desktop e mobile, respeitando isolamento de homologação.

---

## 25/11/2026 — VERDE — Organização visual do menu lateral de profissionais com função única

Titular aprovou quatro grupos recolhíveis, com abertura exclusiva: Atendimento ao Paciente (rosa, Minha Agenda e atividades específicas, encerramentos, relatórios), Solicitações Administrativas (amarelo, solicitações, encaminhamentos, transporte, odontologia, comunicação e notificações existentes), Gestão da Minha Agenda (azul, gerenciar e solicitar alteração ao Coordenador), Suporte e Manutenção (verde). Início azul direto e Sair lilás em cápsula. Acabamento pastel translúcido derivado da estética aprovada da Titular. AppShell.tsx aplica somente quando contexto principal profissional e conjunto de papéis contém exclusivamente profissional; menus acumulados e demais contextos preservados. Partição dos links já autorizados, sem novas rotas ou concessões. Renovação de receita permanece no atendimento quando autorizada; cabeçalho, Home, banco, RPC, histórico e fluxos clínicos inalterados. Backup backup/menu-profissional-2026-11-25. PR 21 integrada na main, merge cc59b4adbcda661e06174d2a262f64ddf397a62d, blob AppShell verificado 52743d381037d77c2123336588c5e20a536e8211. Conferência estática confirmou alteração em um único arquivo e preservação da lista de destinos; build/testes e deploy Cloudflare não confirmados. Homologação ABERTA, conferir desktop/mobile e cada especialidade em contexto autorizado, sem dados reais de teste.

---

## 25/11/2026 — VERDE — Suavização estética e limpeza de atalhos exclusivos da Titular

Autorizado retirar Suporte do menu Operacional da Titular e o botão Início redundante do cabeçalho, mantendo Início lateral, TI, Comunicação Interna, Voltar, sininho, solicitações de manutenção e histórico. Ajuste exclusivamente em GestorShell.tsx: cores pastel translúcidas, degradê acetinado, sombras e relevo 3D suavizados, texto opaco para legibilidade, dimensões e ícones preservados. Estilos restritos à classe gestor-sidebar--titular; AppShell e demais perfis inalterados. Nenhuma rota, permissão, banco ou fluxo funcional modificado. Backup backup/titular-menu-antes-suavizacao-2026-11-25. PR 20 integrada na main, merge e417fc00943ffddd8b9134a68d1bd7add014ec7a, blob verificado c1c141ec54ee1e757286324b2bbd74e7c65ca531. Comparação confirmou alteração em um único arquivo. Build, deploy Cloudflare e contraste visual real ainda não confirmados. Homologação visual ABERTA até conferência da Titular.

---

## 25/11/2026 — VERDE — Padronização visual dos menus laterais de funções acumuladas

Autorizada extensão do padrão de botões da Titular aos demais contextos com múltiplos papéis. AppShell.tsx: detecta mais de um papel conhecido, reaproveita paleta, relevo, tamanho, ícones e abertura exclusiva inicialmente recolhida; conserva links existentes filtrados pela autorização real. Agrupa links específicos e mantém compartilhados no contexto principal, sem simular papéis. Contas de função única preservam JSX anterior; GestorShell não foi alterado (Titular preservada, outros contextos primários administrador ainda pendentes de avaliação). Notificações e contadores, Home, cabeçalho, rotas, banco, permissões e homologação isolada não alterados. Backup backup/menu-acumulado-2026-11-25. PR 19 integrada na main, merge 92c329b8e8efb2c217a689214b03e6974a33f1b7; conferido blob AppShell 73eb65c167f374a022bfde2e9b6acf4fef2db02d. Sem evidência de build/testes/deploy Cloudflare. Validar combinações reais de papéis, menu mobile, acesso a todos os destinos anteriores e agrupamento; homologação ABERTA.

---

## 25/11/2026 — VERDE EXECUTADO — Integração coordenada da organização exclusiva da Titular

Após relato de que a aba Gestor permanecia igual apesar de publicação, verificação confirmou que PRs 13–17 permaneciam em branches independentes, sem integração na main. Novo VERDE autorizou consolidar e publicar exclusivamente alterações previamente aprovadas. Backup específico: backup/titular-antes-integracao-2026-11-25 (base ef1de838c4f3c30d8dd4bf3693ca2953327a846d). PR consolidada 18, merge confirmado pelo GitHub em 144637c8328c2a898f19543c4fef395cc5857420. Conferida leitura da main com GestorShell.tsx blob 05b2bb469badea0f53e2e4ceb0a6c66f1df29d7f. Consolidou estado de navegação para Nutrição, Transporte, Relatórios e Encerramentos, e organização dos atalhos de Fluxos/Gestor, sem substituir uma alteração pela outra. Cinco arquivos de frontend alterados: GestorShell, NutritionPage, TransportPage, ReportsPage, ClosuresPage. Nenhuma alteração em rota, banco, RPC, dados, permissões, Home ou componentes clínicos. Acesso antigo sem estado mantém comportamento original; Central de Pendências e hub Fluxos ainda mantêm ações mistas originais. As PRs antigas são versões intermediárias, não integrar separadamente. Familiar/Cuidador reutiliza componente único e não foi alterado. Sem evidência de execução de build/typecheck/Vitest ou publicação Cloudflare no momento do merge; homologação ABERTA, confirmar deploy e operação no login Titular sem movimentar pacientes reais para teste. Notificações duplicadas, revisão TI e ícones internos não incluídos nesta integração. Não declarar ausência de regressão sem homologação.

---

## 25/11/2026 — Titular: primeira etapa de organização interna Operacional

Titular informou ter conferido a mudança estética dos botões principais, preservada nesta etapa. VERDE para organização incremental Operacional. Commit 3b62e1bc2de395195d636e2c4ff895aeff99f1ff: GestorShell.tsx recebe lista de 17 acessos operacionais baseada em navigation-config.ts e route-access.ts vigentes, filtrados pela autorização real da conta. Nenhuma rota criada ou alterada. Acessos anteriores exclusivos /gestor/fluxos, /gestor/busca-ativa e /gestor/familiares mantidos em grupo transitório para impedir perda de acesso. Demais contas e workspace/Home preservados; nenhum banco, RPC, permissão ou automação alterado. Rotas compartilhadas Nutrição, Transporte, Relatórios e Encerramentos ainda apresentam comportamento do contexto real Gestor; inclusão do link não equivale à separação funcional de suas páginas. Notificações e Suporte/Relatórios mantêm acessos existentes, eventual duplicidade de atalhos transitória até reorganização Gestor/TI. Refinamento gráfico dos ícones internos e desmembramento das páginas pendentes. Build/deploy e teste operacional ainda não comprovados; homologação geral ABERTA. Backup original backup/interface-titular-2026-11-25. Não declarar ausência de regressão sem teste.

---

## 25/11/2026 — Menu lateral exclusivo da Titular — estética aprovada e implementada no código

Commit: 246ac0c1e65aa3202b1fb46325246ab65c4ca5d0. Alteração exclusivamente em GestorShell.tsx, condicionada à identidade da conta oficial daniele e contexto administrador já existentes. Início azul (casinha), Operacional rosa (prancheta), Gestor amarelo (pessoas), TI verde (computador), Sair lilás em cápsula menor centralizada. Acabamento clássico-rústico, degradê suave, relevo suspenso, sombra, foco visível, abertura exclusiva de um grupo por vez, inicialmente recolhidos. Utilizadas as cores da prévia visual aprovada, sem aferição instrumental dos pixels da logomarca. Logomarca, lema, conexão, workspace/Home, cabeçalho, rodapé e comportamento de sair preservados. Links existentes e filtragem de autorização mantidos; agrupamento inicial conserva os conteúdos originais, sem desmembrar páginas mistas. Nenhuma alteração em rotas, banco ou RPC. Separação interna Operacional/Gestor/TI e ícones internos por função são etapa posterior incremental, sem reconstruir os fluxos nem retirar acesso. Notificações duplicadas permanecem pendentes. Backup: backup/interface-titular-2026-11-25. Verificação estática do trecho preservado realizada; build, deploy Cloudflare e teste visual/operacional ainda não comprovados. Homologação ABERTA.

---

## 25/11/2026 — VERDE — Regra de escopo da reorganização exclusiva da interface do login daniele

A Titular autorizou expressamente reorganizar exclusivamente a interface da sua conta oficial `daniele`, contexto Gestor/Titular, em três botões principais no menu lateral: Operacional, Gestor e TI, inicialmente recolhidos. A Home permanece integralmente como está. Matriz Funcional §§2, 6, 8, 13, 18.1 e 18.15: espelhamento integral do Administrativo Operacional, sem funções exclusivas da gestão na área Operacional; funções adicionais de gestão em páginas independentes, inclusive quando integram o mesmo fluxo (Nutrição: entregas versus gestão documental; Transporte: operação versus configuração institucional); TI separada. Preservar todas as funções e permissões acumuladas, demais contas, identidade visual, dados reais/homologação, documentos, automações, componentes funcionais e fluxos homologados ou aguardando homologação. Não reconstruir fluxo, modificar banco, RPC, gatilho, autorização ou rota existente. Se rota nova/adequação for indispensável ao desmembramento, apresentar previamente rota atual, causa técnica, proposta, impactos e garantias e aguardar aprovação específica. Notificações da Titular: uma apresentação por acontecimento, no formato Gestor, sem ocultar eventos distintos, sem apagar histórico ou afetar outros destinatários; se exigir alteração no banco, apresentar diagnóstico e aguardar autorização específica. Preservar sininho, atalhos e demais comandos da Home; conferir compatibilidade dos destinos atuais.

Backup criado: `backup/interface-titular-2026-11-25`. Este registro fixa o escopo, não comprova implementação ou homologação. Manter homologação da reorganização aberta até teste expresso da Titular. Nenhuma alteração funcional autorizada por este registro.

---

## 25/11/2026 — REGRA MESTRE DE COMPORTAMENTO — Continuidade operacional, congelamento seguro e recuperação durante atualização do CAPO

**Determinação da Titular:** estruturar o mecanismo geral de continuidade operacional para que as atualizações do sistema não interrompam os trabalhos administrativos ou assistenciais nem eliminem o conteúdo já digitado. Registrar primeiro o comportamento esperado no Documento Mestre, como referência para futura implementação. Abrangência: todos os perfis e módulos, sem reconstrução de funcionalidades existentes. Este registro é exclusivamente documental; não constitui implementação nem homologação do mecanismo integral.

### 1. Fundamento e estado atual

Preservar a regra de 19/11/2026 de recarga automática conservadora, limitada à Home ociosa e segura, sem edição, editor ativo ou modal. Preservar o aviso de nova versão e sua minimização em cinco segundos. A Titular confirmou em 25/11 que a nova versão é carregada no teste operacional; essa confirmação não abrange a recuperação de rascunhos. O mecanismo atual de recarga não garante restaurar o estado dos formulários; o congelamento integral é requisito a implementar.

### 2. Fluxo funcional obrigatório

```text
SESSÃO AUTORIZADA / ATIVIDADE EM ANDAMENTO
  |
  +-- Nova versão detectada -> aviso discreto, sem interromper a atividade
  |
  +-- Usuário continua trabalhando -> manter versão atual
  |
  +-- Atualizar agora
        |
        +-- Gravação, emissão ou outra operação em andamento?
        |     SIM -> aguardar conclusão confirmada; não interromper nem repetir
        |
        +-- Verificar página, contexto, paciente, etapa e estado do trabalho
        |
        +-- Há rascunho?
        |     SIM -> preservar temporariamente e verificar recuperação segura
        |     NÃO -> preservar contexto de navegação e dados já persistidos
        |
        +-- Proteção segura comprovada?
        |     NÃO -> impedir recarga, informar motivo, manter trabalho disponível
        |     SIM -> carregar nova versão
        |
        +-- Revalidar sessão, identidade, permissões e ambiente
        |
        +-- Reabrir página, paciente e etapa autorizados; reconciliar com o banco
        |
        +-- Restaurar rascunho sem transformá-lo em registro definitivo
        |
        +-- Continuar trabalho do ponto em que parou
```

### 3. Requisitos de comportamento

- Manter a sessão quando válida; nunca dispensar autenticação, termo vigente ou autorização atual para restaurar dados. Se a sessão tiver expirado, exigir acesso legítimo antes de recuperação.
- Preservar rota e parâmetros, paciente/agendamento ou entidade selecionada, etapa, campos preenchidos inclusive textos longos e quebras de linha, agenda/data/profissional/filtros, posição de rolagem e foco quando tecnicamente possível. Restaurar apenas dados ainda autorizados e compatíveis com a versão nova.
- Diferenciar alterações realmente pendentes de informações já salvas; uma edição anterior confirmada não deve, por si só, impedir atualização manual segura.
- Rascunho temporário não equivale a gravação definitiva. A atualização não deverá confirmar presença, criar agendamento, emitir PDF, finalizar atendimento, salvar definitivamente formulário, disparar WhatsApp ou repetir qualquer operação sem a ação humana ou regra funcional originalmente autorizada.
- Aguardar e verificar o resultado de gravações e emissões em andamento. Em caso de resultado incerto, reconciliar com o estado persistido e impedir reexecução automática que possa duplicar registros.
- Dados confirmados no Supabase continuam íntegros. Consultar novamente o banco após recarga, sem substituir silenciosamente uma edição mais recente por versão antiga ou um rascunho por dados vazios. Em conflito com alteração concorrente, informar e permitir resolução segura, sem sobrescrever automaticamente.
- Se a proteção, a leitura ou a compatibilidade do rascunho não puder ser garantida antes da recarga, conservar a versão e o trabalho atual, informar o motivo e permitir nova tentativa segura. Se a recuperação falhar após recarga, não descartar automaticamente o rascunho; oferecer recuperação autorizada e informar a falha.
- Não prometer restauração de arquivos locais, anexos não enviados ou estados não suportados: nessas situações impedir a atualização enquanto não houver procedimento seguro. Não enfraquecer controles existentes para viabilizar recarga.
- Segurança obrigatória: isolamento produção/manuteste no mesmo banco, proteção por conta, sessão e contexto, autorização revalidada por paciente e módulo, confidencialidade, minimização e retenção temporária. Não guardar conteúdo clínico em texto aberto no armazenamento do navegador. Definir tecnicamente proteção, expiração, limpeza no encerramento adequado e tratamento de troca de usuário; não misturar rascunhos nem exibir dados de outra sessão. A arquitetura de armazenamento será escolhida somente após investigação e autorização específica.
- Atualizações exclusivamente de banco preservam os contratos usados pelas versões ainda em execução; mudanças incompatíveis exigem estratégia de compatibilidade/transição. Não usar recarga como solução para perda de dados.

### 4. Exemplo obrigatório de aceitação: Nutrição

Juliana inicia atendimento autorizado, abre o Plano Alimentar do paciente, digita título e seções sem salvar definitivamente. Surge nova versão. Ao selecionar Atualizar agora, o mecanismo deve proteger e verificar o rascunho, carregar a nova versão e voltar ao mesmo paciente e etapa, recuperando integralmente os 12 campos e, quando possível, campos ampliados e posição. O rascunho permanece identificado como não salvo; a emissão do PDF permanece bloqueada até confirmação de salvamento e releitura fiel no Supabase. Se a profissional já salvou, recuperar o plano confirmado, sem duplicação. Se a gravação estiver ocorrendo, aguardar o resultado. Se a recuperação não for segura, não recarregar. O exemplo é requisito de comportamento, não teste já executado.

### 5. Abrangência e estratégia de implementação

Aplicar a regra aos perfis Gestor/Titular, Administrativo, Nutrição, Psicologia, Assistência Social, Clínica, Fisioterapia, Coordenação e demais perfis autorizados; incluir agendas, cadastros, Oferta CAPO, Resgate, Faltosos, atendimentos, documentos, Transporte, Solicitações, Encaminhamentos e demais rotinas. Inventariar estados e operações de cada módulo antes de definir adaptadores; mecanismo comum de coordenação da recarga, com captura/recuperação específica dos estados que cada módulo suporta. Não declarar cobertura geral antes da validação módulo a módulo. Não reconstruir fluxos homologados; correções estritamente necessárias, com backup e VERDE.

### 6. Critérios de teste e fechamento

- Sem trabalho pendente: atualização manual carrega nova versão e recupera contexto; atualização automática apenas na condição segura previamente aprovada.
- Com rascunho: recarga manual recupera integralmente os campos, sem confirmar ou gravar definitivamente.
- Com dados já salvos: reabertura reproduz o registro persistido e não duplica ações.
- Com gravação/PDF/solicitação em andamento: recarga aguarda resultado e não repete operação.
- Falha de rede, armazenamento indisponível, mudança de versão de formulário, conflito de dados, sessão expirada e troca de conta: proteger o trabalho, respeitar autorização e informar falha sem perda silenciosa.
- Confirmar isolamento produção/manuteste, comportamento em desktop/mobile, recuperação de rota e contexto, ausência de regressão nos módulos homologados e manutenção do aviso discreto.
- Testes técnicos com dados fictícios somente em ambiente isolado ou mocks; não criar ou modificar pacientes reais para ensaio. Homologação operacional por usuários autorizados e aprovação expressa da Titular.

**Status:** regra de comportamento registrada para estruturação; implementação, arquitetura técnica, testes e homologação integral pendentes. Nenhum frontend, banco, login ou cadastro alterado por esta anotação. Aguardar VERDE específico antes de executar manutenção funcional.

---

## 25/11/2026 — CONFIRMAÇÃO OPERACIONAL DA TITULAR — atualização manual carrega a nova versão

A Gestora/Titular informou expressamente que realizou testes e confirmou que a nova versão é carregada pelo CAPO. Registrar como evidência operacional relatada pela Titular da efetividade do carregamento da nova versão, no contexto da investigação do botão “Atualizar agora” da janela de atualização. Não atribuir o problema relatado a falha de publicação ou entrega da versão sem evidência adicional. A confirmação não constitui homologação da preservação integral de rascunhos, retomada do paciente/etapa ou proteção de operações em andamento durante recarga manual.

**Investigação técnica:** CapoAutomaticVersionUpdate.tsx mantém recarga automática restrita à Home ociosa, sem edição, editor em foco ou modal; minimização em cinco segundos preservada. O botão manual chama window.location.reload(), exigindo confirmação se houve edição na sessão, inclusive quando a edição já foi salva. NutritionPage mantém o texto ainda não salvo em estado React; não há garantia de restauração integral após recarga. Plano confirmado no Supabase permanece persistido. A questão de bloqueio manual indevido e congelamento integral continua em investigação, sem alteração funcional nesta etapa. Não retirar as proteções vigentes. Aguardar VERDE específico para qualquer manutenção.

**Escopo desta anotação:** exclusivamente documental, conforme solicitação expressa da Titular. Nenhuma alteração no frontend, banco, permissões, autenticação ou dados de pacientes. A confirmação da nova versão foi fornecida pela Titular; não representa teste independente do Cloudflare executado pelo assistente.

---

## 25/11/2026 — VERDE — correção pontual do salvamento detalhado do Plano Alimentar da Juliana

**Relato:** nutricionista Juliana Teixeira Rios Camargo não consegue salvar Plano Alimentar no login real. Investigação antes do VERDE confirmou conta ativa de produção, vínculo profissional, especialidade Nutrição, papel profissional e aceite do termo vigentes. Última autenticação observada 25/11 às 15h53 (Brasília). Consulta de contexto nutricional respondeu HTTP 200 nos logs; não foram encontradas chamadas recentes de salvamento na API. Não foi alterado login nem registro de paciente.

**Causa confirmada no código:** NutritionPage chama saveDetailedNutritionPlan com os 12 campos e identificador do paciente; a operação save_nutrition_plan_detailed_for_interface existe no banco e no serviço, mas faltava no switch de createSupabaseTransport, que rejeitava a RPC antes de encaminhá-la. Não se trata de limite de caracteres ou ausência de autorização da Juliana.

**Backup:** backup/nutricao-rpc-salvamento-2026-11-25. **Correção:** commit cc097028adf85c1fac5207055db8f1379f21a422, exclusivamente uma linha case 'save_nutrition_plan_detailed_for_interface' no grupo existente que encaminha operação e argumentos via confirmedRpc. Comparação com backup confirma que essa é a única mudança em rpc.ts. Teste de regressão com o transportador real e cliente simulado, todos os 12 campos e texto longo, commit 29bd8a960026c91c44fd6da61df538c34c0bf533. Não houve alteração no banco, permissões, interface do plano, PDF ou registros reais. Teste versionado mas não executado; publicação Cloudflare e funcionamento na sessão real ainda não comprovados.

**Homologação aberta:** após publicação, preservar eventual rascunho antes de atualizar a página; Juliana deverá salvar durante atendimento legítimo, verificar confirmação e persistência após reabrir, atualizar plano existente e gerar PDF oficial. Aguardar retorno expresso da nutricionista e aprovação da Titular. Não testar gravando conteúdo fictício em produção.

---

## 25/11/2026 — VERDE — Oferta Inicial: segundo contato sem adesão transfere ao Resgate, sem novos ciclos de 72h

**Decisão da Titular:** após a segunda chamada, recusa, ausência de resposta ou necessidade de novo contato não devem reiniciar a espera de 72 horas. Encaminhar automaticamente à fila de Resgate da Oferta CAPO, com nova tentativa após 15 dias. Aceite expresso continua gerando o vínculo e abre agendamento. Preservar justificativas, datas, responsáveis e histórico, bem como isolamento produção/manuteste. Não confundir com perda de seguimento, faltosos ou encerramentos assistenciais. VERDE expresso recebido.

**Investigação prévia:** `ActiveSearchPage.tsx` tinha dois caminhos de registro. O formulário geral transferia somente sem_resposta após 72h; recusou encerrava a Oferta Inicial, novo_contato podia reprogramar data. O formulário específico de segundo contato utilizava `register_offer_rescue_contact_for_interface`, que encerrava imediatamente o Resgate em caso de recusa. A abertura inicial do WhatsApp é um registro idempotente de abertura, não confirmação de envio. O prazo existente de 72h é contado da primeira Oferta registrada; este critério temporal foi mantido para a segunda tentativa, sem presumir contato por abertura de aba ou passagem de tempo isolada.

**Backup:** `backup/oferta-segundo-contato-resgate-2026-11-25`.

**Banco:** migration `supabase/migrations/20261125193000_offer_second_contact_rescue.sql`, commit `a71f41fa3ac13a028d4c4296bee7a66237b37419`, aplicada com sucesso como `offer_second_contact_rescue_20261125`. Mantidas assinaturas das duas RPCs. A RPC inicial encaminha os três resultados padronizados de não adesão para a RPC de Resgate após 72h da primeira Oferta; antes desse prazo, mantém o fluxo aberto e o mesmo vencimento inicial, inclusive primeira recusa. A observação é gravada separadamente no registro do Resgate, preservando o limite anterior de 1000 caracteres sem concatenar ao resultado. A RPC de Resgate, na entrada pela segunda tentativa, mantém ativa a recusa expressa (accepted_service=false) e programa +15 dias, assim como ausência de resposta. Encerra os registros iniciais ainda ativos, preservando conteúdo histórico e evitando pendência residual. Não altera a regra anterior de recusa expressa posterior já no Resgate. Aceite conserva a regra de abertura de ciclo. Bloqueio por paciente, autorização, termo, papéis e escopo de contexto mantidos; acrescentada verificação explícita de visibilidade na RPC inicial. Não houve atualização retroativa dos pacientes ou filas existentes.

**Interface:** `src/features/gestor/ActiveSearchPage.tsx` commit `61282029efc96d55cbc51992d3c25957ee45e14e`: os resultados do formulário geral passam pela mesma RPC inicial e a interface muda para Resgate mediante confirmação retornada pelo banco; retirado campo de nova data manual na Oferta Inicial para impedir reprogramação repetitiva. Segundo formulário também mantém Resgate na não adesão e abre Agenda no aceite. Mensagens e demais fluxos mantidos. Testes de regressão adaptados no commit `5537b76947080a9943a384b623b622612b3774b0` para recusa, sem resposta e novo contato após 72h, preservação da observação, prazo original e aceite.

**Verificação:** migration retornou sucesso; leitura posterior das definições das duas RPCs confirma delegação, prazo original de 72h, prazo de 15 dias, registro da justificativa e distinção entre primeira entrada e recusa posterior no Resgate; ambas autorizadas para authenticated e negadas a anon. Não foram executados testes autenticados com pacientes, Vitest/build ou confirmada publicação Cloudflare. Nenhum registro de paciente foi alterado para testar. **Homologação aberta**, verificar no uso legítimo após o deploy: primeira tentativa sem adesão mantém prazo inicial; segundo contato após 72h com qualquer das três opções transfere para Resgate ativo, mantém histórico e não duplica fila; aceite abre Agenda; nova tentativa em 15 dias. Manter demais módulos homologados fechados.

---

## 25/11/2026 — VERDE: padronização visual azul CAPO dos botões de WhatsApp

**Escopo autorizado:** estender identidade visual aprovada nos aniversariantes aos controles de abertura do WhatsApp em todo CAPO. Não alterar regras, mensagens, links, destinatários, permissões, banco ou fluxo. Consulta prévia a este Documento Mestre e busca no código por WhatsApp, openCapoWhatsAppTab, reserveCapoWhatsAppTab, PatientWhatsAppButton, wa.me e whatsapp.com; revisão dos controles encontrados na branch main. Backup `backup/whatsapp-padrao-azul-2026-11-25`.

**Implementação:** componente `PatientWhatsAppButton.tsx` commit `49bf139c02c8b77097a2cbe10065175c3b0ded06` exporta estilo visual compartilhado e ícone SVG de WhatsApp. Fundo azul-claro #e8f6ff, símbolo/texto #006bd9, borda #b9ddf5, cantos arredondados, altura mínima 32px. Aniversariantes mantêm ícone compacto 32×32 sem texto; demais ações mantêm rótulos específicos visíveis quando necessários para distinguir finalidade/destinatário, inclusive telefone das condolências e canais de Transporte. Rótulos acessíveis e estados ocupados/desabilitados preservados. Ações que só registram contato ou navegam ao módulo, campos de telefone e e-mail não são transformados em botões de WhatsApp.

**Aplicação em controles independentes (sem alterar handlers):** AgendaPage `404e03206d118b3a0e2123e8eecfac27a3da7174`; FamilyAgendaBookingPanel `e5ca1a8af54b5806de46e67f848aa0b6f45733a1`; FamilyLinkRebookingAction `070e7611a9e11f2bad2c93dec711a465a5c76ef5`; FamilyPsychologyReturnAction `cef0d369a6e3a117915cf0f3cee1fb9408a61e4d`; QueuePage `56276fa84c76d5b2a1539c089f6eec7420057359`; RenewalPrescriptionPage `56b8ca9e2afbc8bdbc2743418b03dba08fa1753b`; PatientsPage `16d35192b60435c9bd2def328848c3295263c494`; FamilyCaregiverPage `7e2347ea6e04d7a989f8ea330d661a114b730db5`; RegisterPatientDeath `51b18a210e4361ae513f9b1d6160cfb5bf3da9af`; TransportPage `59dfd3c2358ecad29eabaa4c90522b3310b06226`. Os consumidores do componente compartilhado, incluindo faltosos, aniversariantes, alteração de endereço e remanejamento, recebem o padrão sem alteração nos arquivos consumidores.

**Verificação:** comparação estática com backup confirmou função openContact intacta, linhas de URL e abertura/reserva de WhatsApp iguais em todos os 11 arquivos modificados, whatsapp-tab.ts e rpc.ts com SHA idêntico; nenhum SQL ou registro real alterado. Não foram realizados build, Vitest, verificação de deploy Cloudflare, ensaio em sessão autenticada ou teste visual de todos os layouts. Busca por código não constitui garantia de cobertura integral de controles fora do índice; verificar visualmente no uso normal. Status: implementação versionada, homologação exclusivamente visual/operacional em aberto. Manter funcionalidades anteriormente homologadas fechadas quanto às regras de negócio. Não gerar contatos artificiais em produção.

---

## 25/11/2026 — VERDE: ícone compacto azul CAPO para WhatsApp dos pacientes aniversariantes de hoje

**Solicitação da Titular:** reduzir exclusivamente o botão de abertura do WhatsApp ao lado dos pacientes aniversariantes de hoje, preservando mensagem já estipulada e comportamento; correção estética final expressa: manter padrão CAPO azul-claro, com símbolo reconhecível do WhatsApp. Não confundir com botão de atualização. Módulo de aniversariantes homologado em 24/11, reaberto somente para este ajuste pontual. Consulta prévia a este Documento Mestre e aos quatro componentes reais antes do VERDE.

**Backup:** `backup/aniversariantes-whatsapp-compacto-2026-11-25`. **Implementação:** `src/components/contact/PatientWhatsAppButton.tsx` commit `a362407603b3c1711107f984d91acf83bd82cb2e`: opção compacta opt-in (default false), botão de 32×32 px com símbolo de 20 px, azul institucional #006bd9, fundo #e8f6ff, borda suave, rótulo acessível e tooltip, preservando feedback, estado ocupado e função openContact. Aplicada exclusivamente às três chamadas de aniversário de paciente em `BirthdayPanel.tsx` (`e53cfec6f42b25b4b461dac9707fafc0c8f8dc7a`), `HomePage.tsx` (`1c8394411acaf48dc95b90a915531fe6c7ad6509`) e `GestorDashboard.tsx` (`4a9f50fa908d6e9d10c43f404ce1c01a2976fe82`). Não amplia permissões de WhatsApp nem afeta equipe mensal.

**Verificação estática pós-commit:** openContact idêntico ao backup, opção padrão falsa e botão original preservado; cada uma das três Homes/componentes difere exclusivamente pela propriedade compact, exatamente uma ocorrência por arquivo. Mensagem de parabéns, consulta autorizada de telefone, reutilização da aba WhatsApp e envio manual permanecem inalterados. Nenhuma alteração de banco, RPC, datas de nascimento, permissões ou demais módulos. Não foram comprovados build/deploy nem validação visual/operacional em sessão real. Manutenção pontual aguardando confirmação visual da Titular; homologação anterior das regras de aniversariantes preservada.

---

## 25/11/2026 — CONSOLIDAÇÃO DO FLUXO VIGENTE — Plano Alimentar e PDF da Nutrição — HOMOLOGAÇÃO ABERTA

**Decisão da Gestora/Titular:** manter o fluxo existente e dispensar a reconstrução anteriormente cogitada. Consolidar os ajustes pontuais autorizados. A homologação operacional será feita por Juliana Teixeira Rios Camargo durante atendimentos efetivos de pacientes reais, mediante construção, salvamento e emissão dos planos alimentares no uso normal do serviço. Não criar consultas, planos, PDFs ou dados artificiais em produção para ensaios técnicos. A confirmação de sucesso da Nutricionista será comunicada à Titular, que autorizará a homologação e fechamento. Até lá, manter testes e manutenção em aberto. Registro exclusivamente documental.

### 1. Desenho do fluxo vigente

```text
LOGIN PROFISSIONAL DA NUTRICIONISTA
  |
  +-- HOME / Minha Agenda
  |     Confirmar presença -> banco registra confirmado
  |     Revalidar consulta, especialidade e vínculo profissional
  |     Abrir /nutricao com o mesmo paciente selecionado
  |
  +-- Atalho Planejamento Alimentar
        Abrir /nutricao -> pesquisar paciente autorizado
                       |
                       v
           CONTEXTO NUTRICIONAL DO PACIENTE
          Identificação, plano atual, alerta mínimo
                       |
             +---------+---------+
             |                   |
          Sem plano         Plano existente
          Campos livres     Recuperar conteúdo
             |              Editar se autorizado
             +---------+---------+
                       v
           CONSTRUIR / ATUALIZAR PLANO
          12 campos, 11 com Ampliar/Reduzir
          Prévia opcional
                       |
                       v
           SALVAR / ATUALIZAR PLANO
          Gravar no Supabase e reler contexto
          Conferir plan_id e os 12 campos
                       |
           Banco confirmou conteúdo?
             |                   |
            NÃO                 SIM
             |                   |
       Preservar texto           |
       Informar falha            |
       Bloquear PDF              |
       Corrigir e repetir        v
             +---> Salvar   GERAR DOCUMENTO OFICIAL
                             Criar revisão / snapshot
                             Recuperar documento autorizado
                             Compor PDF nutricional
                             Upload em capo-documents
                             Registrar vínculo do PDF
                                      |
                            Registro confirmado?
                             |                 |
                            NÃO               SIM
                     Informar falha      PDF disponível
                     Plano preservado         |
                                    +---------+---------+
                                    |         |         |
                                 Visualizar  Baixar   Enviar ao
                                    PDF       PDF   Administrativo

REABERTURA POSTERIOR -> recuperar plano autorizado -> atualizar
-> salvar e conferir -> nova revisão PDF, sem substituir documentos antigos.
```

### 2. Comportamento esperado da interface e do banco

- Tela própria de Planejamento Alimentar: Home não recebe formulário alongado; Voltar retorna à Home ou agenda de origem. Confirmação de presença e atalho existente são portas de entrada distintas.
- Identificação automática do paciente (nome, Nº CAPO, CMS), com sinalização mínima de vulnerabilidade quando autorizada. Registro clínico permanece no VIVVER.
- Campos na ordem vigente: título editável (padrão PLANO ALIMENTAR ORAL); café da manhã; almoço; sobremesa do almoço; lanche da tarde; jantar; sobremesa do jantar; hidratação; suplementação nutricional; outras orientações; orientações nutricionais em tratamento oncológico; observações complementares.
- Campos livres sem limites fixos artificiais anteriores de 250/5000 caracteres no formulário e nas duas RPCs de salvamento, respeitados limites técnicos naturais. Nenhuma orientação nutricional pré-preenchida automaticamente.
- Ícones independentes Ampliar/Reduzir nas 11 áreas de texto: 13 linhas ao ampliar, tamanho original ao reduzir, mesmo valor preservado. Texto excepcionalmente extenso pode exigir rolagem. Ampliar não salva automaticamente; título permanece de uma linha.
- Prévia facultativa, não equivale ao PDF oficial. Salvar/atualizar e gerar PDF são ações separadas. Exigir paciente autorizado e permissão de edição. Plano de outro profissional permanece sem edição. Ao falhar a gravação ou conferência de releitura, preservar rascunho, informar erro e não declarar sucesso. PDF somente após confirmação do plano salvo, sem alterações pendentes.
- PDF oficial criado do snapshot persistido da revisão; criação, geração, upload privado e registro são etapas distintas. Falha não apaga o plano salvo. Histórico e documentos oficiais anteriores preservados.
- Após registro confirmado, disponibilizar Visualizar PDF, Baixar PDF e Enviar ao Administrativo. Este último solicita entrega administrativa vinculada ao documento, não confirma entrega externa automaticamente. Administrativo não assume autoria nutricional nem altera conteúdo profissional; preservar permissões vigentes de consulta/entrega e emissão gerencial autorizada.
- Reabertura do mesmo paciente recupera o plano atual; atualização autorizada e emissão posterior geram nova revisão documental, sem sobrescrever PDFs anteriores.

### 3. Padrão visual vigente do PDF

Timbre oficial CAPO preservado integralmente, inclusive imagem, dimensões proporcionais e posicionamento existentes no gerador nutricional. Apenas conteúdo abaixo do timbre: azul-claro e verde suave conforme referência homologada do Transporte; títulos centralizados e em negrito; identificação do paciente; texto justificado em coluna única; seções vazias omitidas; quebra automática de textos extensos e páginas A4; rodapé com data/hora de emissão (America/Sao_Paulo) e paginação. Nenhuma mudança no PDF de Transporte ou no gerador global.

Identificação profissional centralizada no final, sem autoria repetida no início:

```text
Juliana Teixeira Rios Camargo
Nutricionista Oncológica e Paliativista
CRN: [registro profissional cadastrado]
```

Qualificação específica condicionada ao professional_id persistido da Juliana; nome e registro obtidos do documento oficial, sem inventar número. Outros profissionais mantêm autoria própria. Na geração gerencial autorizada, preservar autoria original do documento, sem atribuir o ato nutricional ao Administrativo.

### 4. Homologação operacional — ABERTA

Verificar no atendimento real legítimo: confirmação abre o paciente correto; recuperar plano anterior quando existente; preencher e editar textos extensos, ampliar/reduzir sem perder conteúdo; salvar e conferir persistência após reabrir; gerar PDF somente de plano salvo; conferir timbre, paleta, títulos, margens, acentos/símbolos, conteúdo integral, múltiplas páginas, CRN e identificação profissional, data/hora e histórico; visualizar, baixar e solicitar entrega administrativa quando necessário. Confirmar publicação Cloudflare e registrar o retorno da Juliana. Não declarar Vitest/build, renderização ou execução ponta a ponta já comprovados. Limitação conhecida: fonte WinAnsi ainda não representa todos os caracteres Unicode; permanece pendência de validação/correção pontual se necessário.

**Governança:** produção e manuteste isolados; preservar dados reais e funcionalidades homologadas. Transporte permanece fechado. Nenhuma intervenção funcional, SQL ou deploy nesta consolidação. Futuras correções somente após investigação e novo VERDE. Aguardando aprovação expressa da Titular após retorno da Nutricionista.

---

## 25/11/2026 — VERDE — Nutrição: identidade visual do PDF e identificação profissional específica da Juliana

**Autorização da Titular:** preservar integralmente o timbre existente e adequar somente o conteúdo interno do PDF do Plano Alimentar ao padrão visual homologado do Transporte: tons suaves azul/verde, títulos centralizados e em negrito, identificação do paciente, texto justificado em coluna única, ausência de seções vazias, paginação, data/hora no rodapé e autoria ao final. Identificação específica aprovada: Juliana Teixeira Rios Camargo / Nutricionista Oncológica e Paliativista / CRN cadastrado. Não reconstruir fluxo, tela, banco, timbre nem PDF Transporte.

**Backup:** `backup/nutricao-pdf-estetica-2026-11-25` criado antes da intervenção.

**Implementação exclusiva no gerador nutricional:** `src/lib/pdf/nutrition-document-pdf.ts`, commits `ee7639976b52421460cb1a2d5128a09af08f0bbc` e `015da48c74bf1a20c8b1049d1ad7c95919ca6a39`. Reutilizada a paleta do Transporte sem importar ou alterar seu gerador. Faixas suaves, títulos centralizados, identificação do paciente abaixo do título, conteúdo justificado existente, seções preenchidas somente, autoria centralizada ao final e data/hora da geração capturada uma vez em America/Sao_Paulo com paginação. A imagem oficial, largura, altura proporcional, coordenadas e comando do timbre nutricional ficaram idênticos ao backup. A identificação específica depende do professional_id persistido do documento (Juliana, ID confirmado por SELECT no Supabase), não de nome digitado; a autoria original continua sendo a do documento, inclusive na eventual geração gerencial já autorizada. CRN proveniente do author_registration do banco, sem número inventado ou prefixo duplicado. Outros autores mantêm nome e registro próprios, sem a qualificação exclusiva. Não foi alterado nenhum PDF anterior.

**Verificação:** leitura posterior confirmou timbre/posição, paleta, autoria vinculada ao ID, CRN, data/hora, justificação, omissão de seções vazias e lista de seções preservadas. SHA idêntico ao backup para `capo-document-brand.ts`, `capo-transport-request-pdf.ts` e `NutritionPage.tsx`. Testes de regressão atualizados em `tests/unit/nutrition-document-justification.test.ts`, commit `2da8775f3eecc187ce53b946724244a03d9f4aaf`, para assinatura exclusiva e não duplicada, ordem da autoria, paleta, rodapé e timbre. Supabase somente leitura; nenhuma migração, alteração de dados ou emissão real.

**Limites:** não houve execução comprovada de Vitest/build, publicação Cloudflare nem renderização/homologação autenticada. A limitação anterior de representação Unicode pela fonte WinAnsi permanece. Conferir CRN real cadastrado, aparência em A4, textos extensos, múltiplas páginas, autoria e emissão no ambiente autorizado sem usar pacientes reais como ensaio. Manutenção em aberto até homologação expressa.

---

## 25/11/2026 — VERDE — Nutrição: ampliação e redução individual de campos do Plano Alimentar

**Decisão da Titular:** após visualizar a proposta de ampliação individual, dispensou a nova implementação de fluxo e autorizou exclusivamente a inclusão de ícones Ampliar/Reduzir nos campos de texto existentes. Preservar formulário, tela própria, limites removidos anteriormente, salvamento, confirmação, PDF, estética e outras funcionalidades.

**Backup:** branch `backup/nutricao-ampliar-campos-2026-11-25` anterior às alterações.

**Implementação:** `NutritionPage.tsx` commit `d88ed32759c80c8b5cbc69445124fb5495acde09` acrescenta estado local independente por seção e botão type=button com ícone e rótulo Ampliar/Reduzir, aria-expanded/controls e associação acessível de rótulo ao textarea. Campo amplia para 13 linhas e retorna ao número de linhas original; o valor controlado e o onChange continuam os mesmos. Estado visual reinicia ao selecionar paciente. As 11 seções de texto são abrangidas; título de uma linha permanece como existente. `nutrition-document.css` commit `0405f443e425594dc3d12374e9f267192cb97ad3` acrescenta estilo exclusivamente local, discreto e responsivo. Não há gravação ao ampliar/reduzir; salvamento permanece explícito. Textos excepcionalmente extensos ainda podem exigir rolagem mesmo ampliados.

**Verificação:** independentState=true; allSections=true; controlledText=true; resetOnPatient=true; noLengthLimits=true; saveFunctionUnchanged=true; noNewDbCall=true. Teste unitário para ampliar, editar, reduzir, preservar valor e salvar, sem alterar outro campo, incluído no commit `d2e89909c676cc1192653b64ace1be2419b7fe95`. Execução Vitest/build, deploy Cloudflare e homologação autenticada não comprovados. Nenhum SQL, paciente real, gerador PDF ou outro fluxo alterado. Manutenção aberta para homologação pela Titular.

---

## 25/11/2026 — VERDE — Nutrição: retirada de limites artificiais dos campos de Plano Alimentar

**Autorização da Titular:** digitação livre de textos extensos, sem limites fixos de caracteres, sem reconstruir o fluxo, alterar estética, permissões, histórico ou outros módulos. Investigação anterior demonstrou limites de 250 caracteres no título e 5000 por campo nas RPCs e na interface; não comprovado que fossem a causa específica do relato de falha real de salvamento.

**Backup:** branch `backup/nutricao-texto-livre-2026-11-25`, criada antes da intervenção.

**Banco:** migration `supabase/migrations/20261125180500_nutrition_free_text.sql` (commit `853d282ccc16261e8664dbdd43c0021bacd59953`), aplicada com sucesso no projeto oficial como `nutrition_free_text_20261125`. Retiradas exclusivamente as verificações de tamanho 250/5000 nas duas RPCs de salvamento, preservando assinaturas, regras de sessão, autorização, escopo, ciclo, autoria, arquivamento e gravação. Colunas continuam TEXT e snapshot JSONB. Conferência somente leitura posterior: ambas RPCs sem as verificações fixas, authenticated com EXECUTE, anon sem EXECUTE, escopo nutricional preservado. CHECKs existentes não limitam o texto; trigger de imutabilidade documental mantido. Nenhum registro de paciente ou plano foi alterado para testar.

**Interface:** `src/features/nutrition/NutritionPage.tsx` commit `2a3c1d559d415231610d774d77aebbf1ee82975c` remove somente maxLength 250/5000 dos campos do plano; limites de outros formulários não alterados.

**PDF exclusivo:** `src/lib/pdf/nutrition-document-pdf.ts` commit `50a5521b293cb87fa69912e27d7387b7200fecaf` quebra títulos extensos e palavras sem espaços em linhas, preservando margens, composição A4, paginação e geradores de outros módulos. Testes de regressão para título extenso e sequência de 6001 caracteres versionados no commit `39ba4ab948b430478d4bb7d3c63e95a8dfb3052f`. **Limitação remanescente:** fonte Helvetica/WinAnsi existente não representa todos os caracteres Unicode (alguns são substituídos); não declarar suporte Unicode integral do PDF. A retirada dos limites de digitação e salvamento não exige reescrever o gerador. A solução de fontes Unicode precisa de validação própria para não causar regressão visual/documental.

**Estado:** banco corrigido e verificado por leitura, frontend e ajuste de quebra PDF versionados. Não comprovados Vitest/build, publicação Cloudflare ou salvamento/geração ponta a ponta em sessão manuteste. A homologação continua aberta, incluindo texto longo, acentos, símbolos, múltiplas páginas e confirmação da persistência. Nenhuma alteração no Transporte, agenda, outros PDFs ou dados reais.

---

## 25/11/2026 — VERDE — inclusão cirúrgica de preferência no link existente de remarcação

**Autorização e limite absoluto:** a Gestora/Titular deu **VERDE** exclusivamente para incluir três escolhas **clicáveis** após clicar **"Não poderei comparecer"** no link público de confirmação **já existente, funcional e com a estética aprovada**: (1) **Próxima consulta disponível**; (2) **Daqui a 15 dias ou após esse período**, contado da solicitação; (3) **Não desejo remarcar**. A escolha é **preferência informativa para o Administrativo**, não consulta automática nem reserva; não alterar emissão/URL, validade, confirmação de presença, estética geral, agenda do profissional, mensagens atuais de WhatsApp, rotinas do familiar ou fluxo de transporte homologado e fechado.

**Leitura prévia do fluxo real:** `src/features/agenda/PublicAppointmentConfirmation.tsx` compartilhava a tela para paciente e familiar (discriminação `f=1`), chamava a Edge Function `appointment-confirmation` para paciente. O serviço antigo enviava `p_token_hash,p_decision` à RPC `respond_appointment_confirmation_link(text,text)`; esta já cancela a consulta original e gera notificação `appointment_patient_reschedule`. A solicitação administrativa é exibida por leitura preexistente; não houve necessidade de nova tela, URL ou alteração de agenda.

**Backup antes de qualquer alteração:** `backup/preferencia-remarcacao-link-antes-2026-11-25`.

**Implementação mínima e compatível, branch `main`:**

1. Migration `supabase/migrations/20261125235940_link_reschedule_preference.sql`, commit `1daec5f114126257e3c4b1e72e53f3a30ca657a8`, aplicada com sucesso no Supabase como `link_reschedule_preference_20261125`: acrescenta coluna opcional `appointment_confirmation_links.reschedule_preference`, restrita a `proxima_disponivel`, `apos_15_dias`, `nao_remarcar`, com `NULL` permitido para todo histórico anterior. Acrescenta **sobrecarga sem DEFAULT** `respond_appointment_confirmation_link(text,text,text)`, mantendo **intacta a função original de dois argumentos**. Somente `service_role` tem execução da nova sobrecarga; nega `anon` e `authenticated`. A sobrecarga valida a preferência e reutiliza a função já homologada para o cancelamento e notificação; **na mesma transação**, e somente após êxito, grava a escolha no link e acrescenta seu rótulo ao campo **`notifications.message`** da solicitação administrativa existente. Falha na etapa adicional interrompe e reverte a transação; consultas não são criadas. A resposta prévia `comparecera` e chamadas antigas com dois argumentos não sofreram mudanças.
2. `supabase/functions/appointment-confirmation/index.ts`, commit `7d1eaa2dd32c902547220f3c353ad6b1a16df104`: Edge Function mantém serviço, token, SHA-256, controles de CORS, autenticação de servidor, URL e todos os caminhos preexistentes; somente quando existe campo opcional `preference` na decisão `nao_comparecera`, encaminha `p_preference`. Publicação Supabase Edge Function **ACTIVE versão 2**, `verify_jwt=false` como na versão anterior, porque usa token público opaco e validação RPC `service_role` pelo servidor; não expõe chave ao navegador.
3. `src/features/agenda/PublicAppointmentConfirmation.tsx`, commit `bc823cd00ce99ecca9bedfabceb123aa8b6c5ee1` e preservação adicional de familiar `f6e1a6830e87dc52b8ac13ea467e9dbb5e9b91f2`: mantém os mesmos botões **Vou comparecer / Não poderei comparecer**, detalhes e logotipo. Para o link **de paciente somente**, tocar "Não poderei comparecer" exibe as três opções de rádio e o botão **Confirmar minha escolha**; o POST de cancelamento acontece **somente após seleção e confirmação**. Para o link de familiar, o botão e a mensagem de conclusão mantêm comportamento anterior. A confirmação `comparecera` mantém o POST anterior.
4. `src/features/agenda/public-confirmation.css`, commit `c6c0cb59dd819f5b644ee34189f7a6d96be685e3`: estilos locais somente das três opções, compatíveis com o card existente. Não troca identidade visual ou estrutura geral.

**Validação após implementação:**
- Banco confirmado: coluna e CHECK presentes; sobrecargas de **2 e 3 parâmetros** simultaneamente presentes; `anon` e `authenticated` sem EXECUTE na nova sobrecarga, `service_role` com EXECUTE. **Zero preferências registradas** no momento da leitura; nenhuma consulta real foi usada para teste nem notificação real foi alterada.
- Edge Function publicada na **versão 2, status ACTIVE**, contendo `p_preference`; permanece rota original.
- Leitura estática de `main` confirmou três opções, escopo somente do paciente, POST acionado depois do botão, ausência de criação de consulta no componente.
- O workflow GitHub Actions `Validate production build` está retornando **failure** em commits atuais (e também já falhava previamente em outras manutenções); **não foi comprovado build de frontend, publicação Cloudflare nem teste de clique em sessão real ou `manuteste`**. Não confundir ACTIVE da Edge Function com publicação atualizada do frontend. Verificação de status de commit no GitHub retornou `pending`, sem statuses publicados; portanto não afirmar Cloudflare entregue.

**Regras de uso preservadas:** "Próxima consulta disponível" orienta o Administrativo a buscar a primeira vaga real; "Daqui a 15 dias ou após" significa a partir do 15º dia, sem reserva ou promessa de vaga; "Não desejo remarcar" preserva cancelamento e informa a decisão administrativa, sem agendamento novo. A fila/notificação administrativa existente continua com o mesmo tipo e roteamento, mas agora a mensagem contém a preferência; o contato profissional, a agenda e o fechamento da notificação permanecem sob as regras atuais. Não alterar nem reconciliar notificações antigas sem autorização específica.

**Estado:** banco e Edge Function implementados/verificados; frontend versionado na `main`; **publicação Cloudflare e homologação funcional da pequena inclusão ainda pendentes**. Módulo de Transporte permanece **HOMOLOGADO/FECHADO**, sem qualquer mudança.

---

## 25/11/2026 — HOMOLOGAÇÃO EXPRESSA DA TITULAR — TRANSPORTE FECHADO, MANUTENÇÃO EXCLUSIVAMENTE PONTUAL

**Decisão expressa da Gestora/Titular:** a Titular declarou o **fluxo de Transporte TESTADO, CONCLUÍDO, HOMOLOGADO E FECHADO** e determinou seu fechamento definitivo como fluxo funcional. A ordem atual e prevalecente é **não reabrir o desenho estrutural do Transporte**. O comportamento de referência é **exclusivamente o fluxo que a Titular desenhou, testou e concluiu**, nos termos das etapas e regras aprovadas do Documento Mestre e do uso homologado no ambiente `manuteste`. Esta aprovação não equivale a uma nova inspeção técnica independente de todas as ações e não substitui a evidência de build/publicação quando ela for necessária para diagnosticar um erro futuro.

**Estado do módulo:** **HOMOLOGADO PELA TITULAR — FLUXO FECHADO — PROIBIDA RECONSTRUÇÃO/REDESENHO**.

### Regra vinculante de proteção do fluxo homologado

1. **Não reabrir, reestruturar, modernizar, refatorar ou reescrever** o fluxo de Transporte já construído por causa de outra demanda. Não trocar por telas/etapas paralelas nem modificar o comportamento que foi aprovado em `manuteste`; não remover ações, campos, mensagens, contatos, protocolos, PDFs, anexos ou histórico já homologados.
2. **Única manutenção admissível:** corrigir **erro concreto de comportamento inadequado do sistema em comparação com o fluxo homologado**, como divergência de banco, gravação, recuperação de dados, permissões, RLS, status, PDF/documento, link, mensagem, abertura de canal, botão, apresentação ou publicação. Corrigir apenas o defeito comprovado, **sem reabrir o escopo funcional**.
3. **Toda manutenção será cirúrgica e pontual:** primeiro investigar o relato, ler este Documento Mestre e as regras anteriores, identificar a causa e o **trecho exato** de código/RPC/constraint responsável, comparar com a última versão homologada e conferir dependências; só depois de **novo VERDE expresso para a correção específica** fazer a mínima intervenção necessária. Não usar o VERDE deste fechamento como autorização para intervenções futuras.
4. **Regressão é inaceitável:** nenhuma correção pode desconstruir função testada para construir outra. Preservar todo o comportamento preexistente, inclusive assinaturas, PDF e versões anteriores, protocolos individuais, solicitação/recebimento/acompanhamento/conclusão, contatos do Transporte, canais WhatsApp/Gmail, autoria e histórico.
5. **Preservar isolamento:** produção e `manuteste` continuam isolados logicamente dentro do banco existente; dados de teste não aparecem nos perfis reais, dados reais não aparecem em testes. Não criar outro banco nem mover registros de pacientes reais para simulações.
6. **Validação antes de encerrar defeito:** inspeção do antes/depois, testes da correção e dos caminhos vizinhos em homologação sem alterar pacientes reais, conferência de compatibilidade de contratos do banco, build/publicação aplicáveis e anotação no Documento Mestre. **Uma correção de defeito deve ser comprovada; não altera o status FECHADO do fluxo** nem autoriza redesenho.
7. **Preservar o histórico:** documentação das manutenções anteriores, inclusive registros que declaram testes técnicos pendentes naquele momento, permanece intacta como fotografia histórica. Esta entrada registra **a homologação e a decisão atuais da Titular** e não altera retroativamente verificações anteriores.

**Escopo deste registro:** atualização **exclusivamente documental** na branch `main`. **Nenhuma** alteração de interface, código funcional, banco Supabase, permissões, dados, PDFs, links, agendamentos, deploy ou ambiente `manuteste` é necessária ou autorizada por este fechamento.

**REGRA DE CONTINUIDADE ENTRE CHATS:** ao iniciar nova manutenção, conferir obrigatoriamente esta decisão antes de propor qualquer alteração no Transporte. **Transporte está homologado e fechado; apenas manutenção pontual de erro confirmado no comportamento aprovado, mediante novo VERDE.**

---

## 25/11/2026 — VERDE — correção GLOBAL da incompatibilidade de origem da remarcação por link

**Solicitação e escopo:** após identificar a falha de remarcação da paciente Simone Rodrigues Silva, a Gestora/Titular esclareceu que não deseja uma exceção para o caso individual: **"Verifica a incompatibilidade em todo sistema [...] localiza o erro do sistema e corrige o erro do sistema a remarcação da paciente faço manual"**. Autorização para corrigir a regra do sistema de forma global; **não reagendar a paciente nem alterar dados de consultas ou resolver notificações pendentes**.

**Investigação e comparação (somente leituras antes de corrigir):**
- A regra global `patient_appointments_reschedule_origin_check` de `public.patient_appointments` permitia `NULL`, `manual`, `bloqueio_agenda`, `alteracao_agenda`, `faltoso`; **não permitia `paciente_link`**.
- A RPC de uso geral `reschedule_appointment_for_interface` grava origens aceitas, enquanto a RPC dedicada `rebook_patient_link_cancellation_for_interface`, já implantada e com controle de autorização/ciclo/profissional/consulta cancelada, grava **`reschedule_origin='paciente_link'`** após criar a consulta sucessora. Por isso, a tentativa de remarcação pelo link era abortada pela constraint, com erro PostgreSQL `patient_appointments_reschedule_origin_check`, independentemente do paciente. A falha **não se limita à Simone**, e explica por que remarcações `manual` / `alteracao_agenda` funcionavam.
- Varredura das funções do banco com referência a `reschedule_origin` e comparação das origens persistidas não identificou outro literal necessário fora dos quatro já autorizados e o `paciente_link`. Não reconstruir agendamento, nem modificar código de agenda/PDF/WhatsApp.
- Os logs PostgreSQL de 25/11/2026 exibiam **cinco falhas** de violação dessa constraint antes da correção. Não foi possível atribuir cada registro individual de log a um paciente sem uma correlação identificada.
- Existiam **oito notificações** de `appointment_patient_reschedule` pendentes globalmente, inclusive pedidos de Simone; manter pendências intactas, para uso administrativo normal.

**Proteção:** branch GitHub `backup/constraint-origem-remarcacao-2026-11-25` criada a partir de `main` antes da mudança. Migração versionada na `main`: `supabase/migrations/20261125235930_fix_link_reschedule_origin_check.sql`, commit `d174c3199578e73618b9604243f7210eef1618c7`. Aplica guarda prévia do contrato e substitui **somente a CHECK** pela mesma lista anterior + `paciente_link`, ainda aceitando `NULL` e rejeitando valores imprevistos. Nenhuma RPC, trigger, grants, RLS, cadastro ou registro de agendamento foi alterado.

**Banco:** migration `fix_link_reschedule_origin_check_20261125` aplicada no projeto Supabase CAPO `fftebavlhbfcrvrtnrld` com resultado **success**. A restrição foi relida com `convalidated=true` e definição explícita contendo as cinco origens. Consulta read-only depois da migração: **222 agendamentos**, **26 com origem de remarcação registrada**, **zero origens inválidas**, **oito notificações de remarcação por link pendentes** e **sete registros de consultas para Simone**; nenhum pedido foi concluído ou agendamento foi criado como parte dos testes. A função `rebook_patient_link_cancellation_for_interface` permaneceu com validação de papéis, contexto do paciente, vínculo `rescheduled_from_id` e resolução da notificação somente depois do sucesso da remarcação.

**Resultado:** **CAUSA GLOBAL CORRIGIDA E CONSTRAINT DO BANCO VALIDADA**. A operação ponta-a-ponta na interface ainda requer teste de homologação com conta `manuteste` (paciente/consulta simulados, sem interferir em dados reais), inclusive primeira consulta de Nutrição de 60 minutos e demais especialidades. A migração no banco já atua em produção e homologação dentro do mesmo projeto, respeitando os contextos isolados; **não declarar a interface testada por clique nem afirmar publicação Cloudflare**. A remarcação da paciente Simone será feita manualmente pela Gestora, conforme determinação; não automatizar nem alterar seus registros.

---

## 25/11/2026 — VERDE — correção pontual de confirmação indevida no reagendamento de primeira consulta pelo link

**Relato da Gestora/Titular:** o Administrativo tentou reagendar primeira consulta solicitada pelo link do paciente e o CAPO passou a pedir uma confirmação adicional fora do fluxo. Após investigação somente leitura, Gestora/Titular autorizou expressamente: **VERDE**.

**Causa identificada no código:** `src/features/agenda/AgendaPage.tsx`, função `createAppointment`, executava a verificação de consulta ativa e mostrava a mensagem **"Consulta anterior ainda ativa / Esta consulta é adicional. Manter os dois agendamentos"** mesmo quando a origem era `patient_link_cancellation`. A função já possuía caminho dedicado `rebookPatientLinkCancellation`, com validações no banco para a consulta original cancelada pelo link; a confirmação de vaga adicional é específica do agendamento comum, não da remarcação do link. O botão da interface também exigia `appointmentType` para todos os casos, embora o caminho específico de link recupere o tipo original no banco e o tratamento da ação já faça a exceção.

**Proteção:** branch `backup/agenda-link-primeira-consulta-antes-correcao-2026-11-25` criada a partir da `main` imediatamente antes da intervenção.

**Manutenção cirúrgica:** commit `2a8aabb9b6fe609d39f1efbab34a8b9da726bf55`, **somente** `src/features/agenda/AgendaPage.tsx`:
1. Conferência para **consulta adicional** e checkbox são executados/exibidos somente para agendamento administrativo **comum**, não quando `origin=patient_link_cancellation` e o identificador da consulta cancelada foi carregado.
2. Ao carregar solicitação do link, limpar alerta/aceite anterior de vaga adicional, evitando estado residual da tela.
3. Botão administrativo em origem de link passa a exibir **"Confirmar remarcação"** e aceita o tipo a partir do registro original, sem exigir seleção redundante. Fora desse caminho, o tipo obrigatório e a regra de confirmação extra mantêm-se íntegros.
4. Preservar explicitamente `rebookPatientLinkCancellation`, que valida consulta original cancelada, vínculo correto de paciente/profissional/ciclo/especialidade, inexistência de novo agendamento ativo vinculado e resolução administrativa da notificação após gravar. Não alterar status, dados de consultas, notificações ou RLS no Supabase, nem fluxo de familiar/cuidador ou confirmação de presença.

**Verificação estática pós-commit:** leitura da `main` confirmou 8/8 condições relevantes: chamada da RPC específica preservada, bloqueio comum mantido, alerta de vaga adicional oculto na origem link, aceite residual limpo, exceção de tipo no botão, novo rótulo, aviso de duplicidade comum preservado, demais chamadas inalteradas. **Nenhum paciente real foi reagendado para testar.**

**Limitação:** workflow `Validate production build` do GitHub Actions para o commit `2a8aabb9b` retornou **failure**, assim como a execução imediatamente anterior `7f82bf74`. Logs de jobs não disponíveis nesta sessão; não é possível afirmar se a falha se relaciona a esta alteração, nem comprovar build, deploy na Cloudflare ou clique autenticado nos perfis. **Implementado no código; compilação/publicação/homologação funcional ainda NÃO comprovadas.**

**Teste obrigatório em homologação:** (1) paciente de teste envia "Não poderei comparecer" pelo link; (2) administrativo abre notificação e seleção do paciente com consulta originalmente de primeiro atendimento; (3) escolhe novo horário; (4) não surge confirmação de consulta adicional; (5) um clique em "Confirmar remarcação" conclui a RPC dedicada e resolve aviso; (6) nova consulta mantém tipo original, mesmo profissional, especialidade e ciclo, enquanto original permanece cancelada/auditável; (7) WhatsApp abre texto de aviso manual; (8) agendamento normal com conflito continua exigindo confirmação de consulta adicional; (9) produção e `manuteste` mantêm isolamento.

**Estado:** alteração de código registrada em `main`, **não homologada**; nenhuma mudança no banco ou nos dados reais.

---

## 25/11/2026 — VERDE EXECUTADO — reestruturação da página de Transporte, protocolos, acompanhamento e PDF

**Autorização expressa:** após registro do desenho estrutural no Documento Mestre (`fc0c19aa`), Gestora/Titular autorizou: **"verde para as atualizações"**. Escopo implementado: interface administrativa de Transporte, novos protocolos por solicitação, filas/abas, contatos na própria tela, busca, autoria/canal, PDF e mensagens, conclusão individual sem PDF obrigatório, preservando separação entre necessidade geral e protocolos. **Não foi autorizada e nem realizada modificação em agendas, prontuários, cadastros clínicos ou transportes reais para teste.**

**Proteção prévia:** branch `backup/transporte-antes-reestruturacao-2026-11-25` criada a partir da `main` antes dos ajustes.

**Implementação GitHub / main:**
1. Banco versionado na migration `supabase/migrations/20261125233000_transport_protocol_worklist_closure.sql` (commits `07f578a2`, correções de sintaxe `e4ff2383`): coluna `transport_requests.protocol` única, sequência global e trigger de geração por novo pedido; preserva UUID e vincula identificação legível ao registro. Os pedidos existentes foram preenchidos **sem alterar PDFs assinados ou recriar solicitações**. Coluna `closure_reason` para encerramento; RPC `manage_transport_request_for_interface('complete')` passa a exigir justificativa de 5 a 500 caracteres, preservando as demais etapas e autorização Gestor/AO; `get_transport_context_for_interface` devolve protocolo/motivo; `get_transport_reminder_queue_for_interface` evita novos avisos de protocolos encerrados **com motivo gravado**, preservando legado sem motivo.
2. Nova RPC administrativa `get_transport_worklist_for_interface` separa **recebidas da Assistência Social**, **concluídas/canceladas** e consulta de **acompanhamento** por nome, número CAPO ou protocolo. Faz checagem de `auth.uid`, termo vigente, conta ativa e Gestor/AO, restringe pacientes ao contexto correto `capo_patient_visible_in_current_context`; não concede `EXECUTE` a `anon`. Migração adicional `20261125235500_transport_worklist_accent_search.sql` (commit `d6b70d7`) aplica busca por nome sem diferença de acentos/caixa.
3. Extensão exclusiva de leitura do histórico `20261125234500_transport_closure_history_context.sql` (commit `2fb871d6`) expõe `closure_pdf_path` na mesma RPC autenticada do contexto do paciente, de forma a manter acesso a **PDFs de encerramento legados**. Pedidos novos concluídos pela nova ação não exigem PDF de encerramento, mas os documentos antigos não são apagados.
4. Serviço/whitelist em `src/lib/supabase/rpc.ts` (commit `1f5daca4`) expõe `getTransportWorklist` nos mesmos controles de transporte.
5. `src/lib/pdf/capo-transport-request-pdf.ts` (commits `c4b53647` e `439e24ae`): acrescenta **telefone do paciente e protocolo** na IDENTIFICAÇÃO DO PACIENTE do **novo PDF oficial**, mantendo campos opcionais no contrato TS para compatibilidade de chamadas/testes existentes. Não reemite PDFs previamente assinados sem a ação de nova versão.
6. `src/features/transport/TransportPage.tsx` (commits `9b8073a7`, `2155f64e`, `018d45d0`, `02849306`, `18088bd8`): remove painel explicativo extenso e o modal de **contatos institucionais**; coloca contatos visíveis e edição local exclusivamente ao Gestor; cria abas discretas **Solicitar / Acompanhar, Recebidas, Concluídas**; as recebidas são filtradas por origem social, clique abre **paciente e protocolo exato** na tela administrativa; concluídas/canceladas acessíveis no histórico; busca por nome/CAPO/protocolo dentro do Acompanhamento; mantém busca original por paciente, preservando contexto em navegação; mostra protocolo, solicitante original e canal registrado em cada pedido. No Acompanhamento, **Encerrar protocolo** exige motivo e usa `manageTransportRequest('complete')` sem gerar PDF novo; cancelamento individual e encerramento da necessidade permanecem distintos. No WhatsApp/Gmail de encaminhamento, acrescenta telefone e protocolo ao texto; Gmail continua aberto com destinatário/assunto/corpo preparados e aviso explícito para **conferir assinatura com logo antes de enviar**. O envio e o registro de encaminhamento continuam MANUAIS.
7. `src/features/transport/transport-contacts.css` (commit `ae2b483a`): estilo CAPO discreto, abas responsivas e contatos em faixa da própria página, sem substituir componentes externos ou as janelas de anexos e endereço/periocidade já homologadas.

**Migrações executadas no Supabase:** `transport_protocol_worklist_closure_20261125`, `transport_closure_history_context_20261125`, `transport_worklist_accent_search_20261125` retornaram sucesso. A primeira tentativa de migração apresentou erro de sintaxe por terminadores ausentes entre funções; a versão SQL foi corrigida e aplicada com sucesso, sem aplicação parcial confirmada. O arquivo versionado final contém a correção.

**Verificações de leitura após aplicação:** havia **4 solicitações** existentes, **4 protocolos preenchidos**, **0 protocolos nulos**, unicidade confirmada; RPC nova presente; `anon` sem `EXECUTE` e `authenticated` com `EXECUTE` condicionado às verificações internas; checagem de `pg_get_functiondef` confirmou persistência de `closure_reason` no encerramento e a inclusão de `closure_pdf_path` para histórico. Validações estáticas pontuais do código confirmaram novos botões, textos e chamadas; não substituem execução de build.

**LIMITAÇÕES E PENDÊNCIAS DE HOMOLOGAÇÃO:** GitHub Actions `Validate production build` segue com resultado **failure** no último commit consultado e em execuções anteriores; o log não pôde ser obtido (erro de recurso indisponível), portanto **não há build/compilação confirmada nem validação de deploy Cloudflare**. Ainda não foram realizados testes por clique com sessão autenticada Gestor, AO e Assistência Social em `manuteste`, impressão PDF ou abertura de WhatsApp/Gmail reais, nem confirmação visual mobile/desktop. **Não declarar homologado ou funcionamento em produção validado.** O link de composição do Gmail (`view=cm&body=...`) **não garante carregar automaticamente a assinatura gráfica preexistente**; a assinatura/LOGO do usuário deverá ser conferida manualmente no Gmail ou redesenhada com integração autorizada específica; não alegar que foi corrigida de forma garantida nesta versão.

**Próximas validações:** conferir build/deploy; testar Gestor/AO/Assistência Social nos respectivos acessos isolados; cadastrar/atualizar contatos e seleção de destinatários, recebidas sociais e protocolo certo, outros pedidos do mesmo paciente, consulta genérica, periodicidade, PDF com telefone/protocolo, assinatura/histórico de versões, link 24h, WhatsApp/Gmail, encerramento com motivo sem PDF adicional, cancelamento isolado, aba concluídas, busca, responsividade, histórico de PDF antigo e lembretes sem falso encerramento. Não usar paciente real para testes nem registrar mensagem como enviada automaticamente.

**Complemento de navegação (mesmo VERDE):** commit `54edc917` limpa o filtro de protocolo ao salvar uma **nova** solicitação, para o Administrativo visualizar imediatamente todos os pedidos do paciente sem ficar preso ao protocolo que estava aberto. Mudança pontual na mesma tela, sem alteração adicional de banco.

**Estado:** **CÓDIGO E MIGRAÇÕES IMPLEMENTADOS; HOMOLOGAÇÃO FUNCIONAL E PUBLICAÇÃO AINDA NÃO COMPROVADAS.** Não alterar fluxos homologados de outros módulos sem novo comando.

---

## 25/11/2026 — VERDE EXCLUSIVO PARA REGISTRO DOCUMENTAL — desenho estrutural integral do Transporte (sem implementação)

**Autorização expressa:** após apresentar à Gestora/Titular o fluxo estrutural de Transporte no diálogo, foi solicitado "primeiro registra o fluxo do transporte no main e me da ok", seguido do comando **VERDE**. O escopo desta autorização é **somente registrar este desenho no Documento Mestre da branch main**. **Não há autorização nesta etapa para modificar interface, código funcional, Supabase, migrations, PDFs, usuários, agendamentos, contatos, dados reais ou homologação.** As regras abaixo distinguem o que já está implementado das melhorias propostas, ainda **NÃO IMPLEMENTADAS**, e não substituem requisitos anteriormente homologados.

### A. Princípio funcional e entidades

1. **Paciente:** cadastro CAPO único; localizar por nome, número CAPO ou CMS, ignorando acentuação/caixa na busca pertinente; preservar endereço, telefone, identidade, agenda e isolamento produção/`manuteste`.
2. **Necessidade de Transporte (`transport_need_cycles`):** reconhecimento ativo quando o paciente precisa do serviço; é diferente de uma solicitação individual. A Assistência Social autorizada pode solicitar cancelamento da necessidade; Gestor/Titular e Administrativo Operacional têm ações administrativas de reconhecimento/encerramento conforme capacidades vigentes.
3. **Solicitação individual (`transport_requests`):** cada pedido próprio, com ID único e seu próprio agendamento (opcional se não houver agendamentos ativos), justificativa, veículo opcional, embarque, periodicidade, documentos, autor, destinatários, encaminhamento e ciclo de vida. **Permitir múltiplas solicitações para o mesmo paciente e mesma necessidade**, sem sobrescrever ou duplicar cadastro. Cancelamento ou encerramento de um pedido não encerra automaticamente os demais pedidos nem a necessidade geral. Necessidade encerrada não deve receber pedidos novos sem novo reconhecimento/validação.
4. **Protocolo legível proposto:** criar número único gerado no banco ao salvar cada solicitação, p.ex. `TR-2026-000001` **apenas ilustrativo**; associação imutável ao UUID existente, inclusive sob concorrência. Exibir na referência operacional, na busca, no histórico, na mensagem WhatsApp/Gmail e no PDF oficial. Definir retrocompatibilidade para solicitações antigas sem reescrever documentos históricos; ainda não implementado. O campo `external_reference` existente **não equivale** por si só a esse novo protocolo.

### B. Organização da página administrativa — estética institucional CAPO

- Preservar identidade visual original CAPO (tons suaves institucionais azul/verde, detalhes rosa, ícones discretos, botões compactos, tipografia, responsividade e pouco alongamento/rolagem).
- Cabeçalho **Fluxos e Providências — Transporte**; retirar **somente a explicação textual extensa do fluxo**, não as ações operacionais.
- Abas discretas **no topo**: **Solicitar / Acompanhar** (padrão), **Solicitações Recebidas** e **Solicitações Concluídas**; mesmas áreas na página administrativa, sem pop-up ou rota paralela ao clicar no paciente.
- Logo abaixo do cabeçalho Fluxos e Providências: **Contatos do Transporte** em faixa **fixa na disposição da página** (não sobreposição/modal), com WhatsApp principal do setor, telefone do responsável e e-mail institucional. Mostrar **Cadastrar contato** se vazio e **Atualizar** se preenchido, edição local e sem abrir nova janela. **Somente Gestor/Titular altera cadastro e seleção de destinatários**, AO usa/visualiza; manter RPCs, `transport_sector_contacts`, contatos independentes de produção e homologação, canais autorizados e gravação no banco original. Fixo significa posição estável na página, **não posição sticky/flutuante obrigatória**.
- **Solicitar / Acompanhar:** mesma área administrativa atual de localizar paciente; buscar, selecionar e manter paciente identificado, necessidade ativa, nova solicitação e lista de protocolos. Ao alternar abas, abrir/prosseguir/voltar, **não perder paciente selecionado, protocolo, aba nem a posição de navegação sem necessidade**.
- **Solicitações Recebidas:** **somente pedidos originados pela Assistência Social** com justificativa, solicitante original, data, paciente clicável, situação e ID do pedido. Ao clicar no paciente, navegar para Solicitar / Acompanhar e carregar **o mesmo paciente e o protocolo exato** (não apenas o primeiro pedido daquele paciente), apresentando a justificativa e as ações administrativas do pedido. Não confundir com pedidos abertos pelo Administrativo. A fila RPC atual `get_transport_administrative_queue_for_interface` contém pedidos `solicitado` e `confirmado` de várias origens: **precisará identificação segura do perfil/autor e filtragem antes de implementar esta aba**, sem perda da fila operacional de pedidos administrativos.
- **Solicitações Concluídas:** histórico de protocolos efetivamente encerrados, independentemente da origem, com paciente, protocolo, situação, veículo, data, responsável, justificativa final, PDFs/versões/anexos e auditoria. Pesquisa/consulta somente, não alterar pedido encerrado. A RPC atual da fila administrativa não retorna `realizado`; nova leitura autorizada ou extensão segura será necessária sem ampliar acesso a dados reais/homologação.

### C. Fluxo desde a origem até o atendimento

1. **Origem:** (a) Gestor/Titular ou AO iniciam diretamente; (b) Assistência Social com capacidade e vínculo ativo abre pedido e informa justificativa, que segue para a fila administrativa. Registrar **solicitante original**; quem confirma, gera PDF e encaminha permanece identificável como **executor administrativo**, sem substituir autor.
2. **Seleção do paciente:** carregar contexto do paciente e todas as solicitações sob a necessidade; manter cadastro/endereço/telefone existentes; exibir contexto administrativo sem redirecionar para janela nova.
3. **Reconhecer necessidade**, se ainda inexistente e permitido ao perfil. Não misturar o comando de **encerrar necessidade geral** com encerrar protocolo.
4. **Criar solicitação:** se houver atendimento ativo, permitir vincular consulta adequada; sem qualquer agendamento ativo, criar pedido genérico, sem inventar consulta nem endereço de atendimento. Justificativa é obrigatória (mínimo existente no backend); salvar o pedido no banco sem alegar que PDF, encaminhamento ou entrega ocorreram automaticamente.
5. **Confirmar solicitação** por Gestor/AO, com preservação da autoria original; conferir embarque com opção **mesmo endereço do cadastro** ou **endereço alternativo somente deste pedido**; confirmar periodicidade **única/semanal/quinzenal**; selecionar opcionalmente **Carro/Ambulância** com um clique, persistindo no pedido.
6. **Gerar PDF oficial:** somente após confirmação dos dados exigidos; dados: paciente (nome completo, Nº CAPO, CMS, endereço residencial, **telefone cadastrado a acrescentar**), embarque, origem/destino, consulta real vinculada (profissional, especialidade, data/hora 24h e endereço de atendimento), periodicidade, justificativa integral, solicitante original, emissor efetivo e assinatura institucional com data/hora. **Adicionar protocolo legível** quando existir. Se houver telefone principal e secundário, priorizar principal e usar "Não informado" se nenhum, sem impedir pedido. **Telefone/protocolo no PDF são propostas ainda não implementadas.**
7. **Assinatura e versões:** preservar PDF oficial homologado, armazenamento privado e autoria real; alterações após assinatura exigem nova versão e nova assinatura, mantendo documentos anteriores, não os sobrescrever. Escolha tardia de Carro/Ambulância obedece a regra já implementada de reemissão com trava de link até a nova assinatura.
8. **Anexos:** arquivos PDF complementares relacionados ao mesmo pedido, histórico de autoria e restrições atuais de quantidade/tamanho/estado. Não anexar automaticamente fora do fluxo homologado.
9. **Link documental:** após PDF confirmado/assinado, gerar acesso direto para documentos oficiais e complementares, **validade de 24h, sem PIN** no fluxo vigente; testar acesso antes de liberar encaminhamento, respeitar expiração, revogação, reemissão, permissões e privacidade; não confundir com modalidade anterior de PIN/7 dias registrada historicamente.
10. **WhatsApp / Gmail:** selecionar canais cadastrados, abrir diretamente o WhatsApp Web ou Gmail com texto preparado, contendo nome completo, **telefone do paciente**, endereço de embarque, Carro/Ambulância se selecionado, **protocolo**, dados de consulta quando existentes, link documental e autor/assinatura. **O operador efetua o envio manualmente**; abrir aplicativo/link não comprova envio/recebimento. Canal deverá ser preenchido automaticamente ao abrir e persistido **após confirmação explícita do operador** em registrar encaminhamento. Correção planejada para o Gmail: preservar assinatura já configurada na conta (nome/cargo/logotipo) se tecnicamente compatível, sem recriar logo no CAPO nem presumir que o link de composição com `body` a inclui. **Telefone/protocolo nas mensagens e ajuste de assinatura do Gmail não implementados.**
11. **Lembretes de periodicidade:** manter avisos operacionais já existentes para semanal/quinzenal quando elegíveis, sem envio automático, sem marcar "recebido", sem criar consultas futuras e sem confundir agendamento cancelado/remarcado. A recorrência da necessidade/pedido não significa registro automático de viagem. Ao encerrar protocolo recorrente, impedir novos lembretes daquele pedido; investigar RPC atual `get_transport_reminder_queue_for_interface` que inclui `status='realizado'`, para impedir avisos indevidos **sem quebrar pedidos históricos**.

### D. Acompanhamento e ciclo de vida por protocolo

- Em **Acompanhamento**, pesquisa por nome do paciente, Nº CAPO ou protocolo legível, considerando múltiplos pedidos do mesmo paciente; carregar **protocolo escolhido** e manter contexto/posição ao salvar.
- Exibir paciente, solicitante original (nome e perfil), quem processou, canal de encaminhamento automático, destinatário institucional, data/hora de cada providência, veículo, periodicidade, justificativa, PDF, anexos, link conforme validade, observações e situação.
- Situações de **interface propostas**: Recebida → Em preparação → Encaminhada → Em acompanhamento (quando recorrência ainda aberta) → Concluída; alternativa Cancelada. **Não renomear diretamente os status persistidos atuais `solicitado`, `confirmado`, `realizado`, `cancelado`** sem rever backend/relatórios. O banco hoje guarda encaminhamento separadamente em `external_forwarded_at`; a interface atual mostra botão "Concluir e gerar PDF de encerramento".
- **Cancelar solicitação**: quando o pedido aberto não será utilizado, permitir ao Gestor/AO cancelar **somente o protocolo**, com justificativa obrigatória, nome do autor e carimbo temporal; preservar todos os demais pedidos. Respeitar bloqueios de status atuais.
- **Encerrar solicitação**: quando a finalidade do **protocolo** terminar, p.ex. fisioterapia recorrente finalizada, permitir ação própria com motivo obrigatório, usuário e data, **sem obrigatoriedade de produzir outro PDF de encerramento**. Guardar o PDF oficial e anexos anteriores, retirar o protocolo da fila ativa e disponibilizar em Concluídas. A RPC existente `manage_transport_request_for_interface('complete')` permite mudar para `realizado` após encaminhamento, mas hoje **não exige motivo de conclusão nem oferece campo dedicado**; desenhar persistência auditável antes de implementar, sem alegar que `realizado` certifica que o veículo prestou a viagem. A alteração para **encerramento com justificativa e sem novo PDF** é proposta, NÃO executada.
- **Cancelar/encerrar necessidade geral**: ação distinta, aplicável quando o paciente não necessita mais de qualquer transporte, conforme papel e regras atuais. Encerrar um pedido não deve fechar a necessidade geral nem todos os demais protocolos.
- **Consultas recorrentes:** pedido semanal/quinzenal já encaminhado poderá continuar **Em acompanhamento** até encerramento administrativo próprio, sem ser fechado automaticamente pelo mero envio/encaminhamento. Não presumir conclusão da viagem nem satisfação de todas as consultas a partir do envio.
- **Histórico/auditoria:** preservar documentos oficiais anteriores, versões assinadas, anexos, responsável por cada transição e registro de produção/homologação isolados; não regravar dados clínicos, agenda ou solicitações reais já encerradas.

### E. Perfis e pontos técnicos identificados na leitura em 25/11/2026

- **Gestor/Titular:** toda operação administrativa de Transporte; exclusivo cadastro/atualização de contatos e configurações institucionais.
- **Administrativo Operacional:** localizar paciente, reconhecer necessidade conforme regras, criar, confirmar, gerar/assinar PDF administrativo, selecionar veículo, encaminhar, acompanhar e cancelar/concluir protocolo; sem edição de contatos institucionais.
- **Assistência Social com capacidade autorizada:** solicita Transporte com justificativa, acompanha contexto autorizado e pode solicitar cancelamento da **necessidade**; não recebe competência para emitir/encaminhar PDF administrativo ou alterar contatos.
- **Banco já existente:** `transport_requests.id` UUID, `patient_id`, `appointment_id` anulável, `need_cycle_id`, `requested_by`, `external_channel`, `external_reference`, `completed_at`, `cancelled_at`, `cancellation_reason`, `vehicle_type`, `periodicity`; tabelas `transport_need_cycles`, `transport_sector_contacts`, `transport_pdf_versions`, `transport_document_attachments` e `transport_document_shares`.
- **Limites atuais que precisam de correção futura aprovada separadamente:** fila administrativa atual não diferencia perfil originador nem lista concluídos; busca atual do Acompanhamento não filtra por protocolo; geração de protocolo legível ainda não existe; PDF e mensagem não incluem todos os novos campos pedidos; o botão atual exige PDF de encerramento; conclusão atual não obriga justificativa; lembrete atual inclui `realizado`; assinatura gráfica do Gmail não é garantida pelo link de composição. **Não aplicar correções sob este VERDE documental.**
- **Proteções obrigatórias na implementação futura:** não desconstruir funcionalidades homologadas; manter banco único com contextos isolados (`manuteste` vs real); preservar RLS, termo, perfil, caminhos de PDF, acesso externo de 24h, histórico, dados anteriores e logs; fazer backup, mudança pontual, testes do Gestor/AO/Assistência Social, testes mobile/desktop, PDF real controlado somente em homologação, verificações sem regressão e adendo posterior neste Documento Mestre.

**Estado nesta etapa: DOCUMENTAÇÃO APENAS.** Estas especificações são o desenho aprovado para registro no GitHub; **não equivalem a execução, teste ou homologação** das melhorias. Qualquer mudança operacional exigirá outro VERDE explícito.

---

## 25/11/2026 — VERDE EXECUTADO — veículo Carro/Ambulância na solicitação, PDF e mensagens de Transporte

**Autorização expressa:** Gestora/Titular solicitou opção facultativa de escolha em um clique **Carro** ou **Ambulância**, salva na própria solicitação de Transporte, incluída no PDF oficial e nas mensagens institucionais de WhatsApp/Gmail. Solicitou também nome completo do paciente e endereço de embarque no corpo das mensagens. Os modelos já emitidos e o PDF visual homologado devem ser preservados; não reconstruir fluxos previamente aprovados.

**Backup:** `backup/transporte-tipo-veiculo-pdf-mensagens-2026-11-25`.

**Banco:** migração `supabase/migrations/20261125212000_transport_optional_vehicle_type.sql`, commit `fae3a486`, aplicada no Supabase `fftebavlhbfcrvrtnrld` como `transport_optional_vehicle_type_20261125` com `success:true`. Adicionada coluna `transport_requests.vehicle_type` nullable com CHECK limitando a `carro` ou `ambulancia`, sem preencher solicitações anteriores. RPC `set_transport_vehicle_type_for_interface(uuid,text)` exige autenticação, termo, conta ativa, contexto isolado do paciente e Gestor/AO ou Assistência Social autorizada com ciclo e capacidade; permite selecionar/desmarcar somente nas solicitações abertas antes de gerar PDF, proibindo mudar PDF oficial já persistido, encaminhamento ou pedido finalizado. Contexto `get_transport_context_for_interface` passou a incluir `vehicle_type` na lista de solicitações sem mudar suas permissões, filas ou outras informações. Verificação de leitura: `authenticated` pode executar RPC (com validação interna) e `anon` não; resposta do contexto inclui campo; nenhuma solicitação antiga recebeu tipo de veículo na migração.

**Integração:** `src/lib/supabase/rpc.ts` commit `d7ae30ef` adiciona operação e método `setTransportVehicleType` ao transportador; `src/features/transport/TransportPage.tsx` commit `aba907a6` mostra botões de um clique **Carro** e **Ambulância** no bloco da solicitação enquanto ainda não houver PDF gerado, com desmarcação opcional clicando novamente, confirmação pelo banco e recarga do contexto. O tipo selecionado aparece posteriormente como registro de leitura. `src/features/transport/transport-contacts.css` commit `57650522` destaca seleção. Como regra de integridade, não permite alterar veículo após emissão do PDF; emitir revisão documental exige fluxo versionado existente.

**PDF:** `src/lib/pdf/capo-transport-request-pdf.ts` commit `513c9e3c` acrescenta somente uma linha opcional `Veículo solicitado: CARRO/AMBULÂNCIA` na seção `TRAJETO SOLICITADO`, usando o estilo de linha padrão já homologado. Não modifica PDFs de encerramento, documentos anteriores, logo, rodapé, paginação ou estrutura compartilhada; a chamada de geração passa `vehicleType` do contexto.

**Mensagens:** WhatsApp Web e Gmail mantêm a abertura com um clique, destinatário já cadastrado, link direto de 24 horas, assinatura institucional e envio manual; texto agora inclui `Paciente: [nome completo]`, `Endereço de embarque: [boarding_address]` (com fallback do cadastro só se ausente) e tipo de veículo apenas quando selecionado. A limitação do Gmail de usar URL de composição com texto simples persiste; isso não representa hiperlink HTML garantido.

**Conferências:** SQL confirmou coluna criada, RPC `authenticated=true/anon=false` e contexto incluindo `vehicle_type`; nenhuma solicitação real foi alterada e nenhum novo PDF ou mensagem foi gerado em nome de paciente. Confirmação de deploy Cloudflare e teste operacional autenticado permanecem necessários para homologar totalmente.

**Estado:** implementação versionada, banco migrado; pendente conferir publicação frontend e homologação com operação real ou teste isolado.

---

## 25/11/2026 — ADENDO DO VERDE — validação obrigatória antes de encaminhar link de Transporte

A Gestora/Titular também havia autorizado verificar o link antes do envio. A implementação inicial de `Testar acesso` abria a página para inspeção manual, mas não bloqueava o envio quando o servidor rejeitava o link. Para cumprir integralmente a autorização, foi realizada a proteção automática abaixo:

- Migração `supabase/migrations/20261125200500_transport_share_access_probe.sql`, commit `033f95b6`, aplicada com `success:true` como `transport_share_access_probe_20261125`: RPC restrita `probe_transport_direct_share_for_edge(text)`, exclusiva da `service_role`, valida token, modalidade, revogação, prazo e PDF preparado, sem devolver caminhos ou arquivos, sem incrementar o contador de acessos e sem alterar qualquer solicitação.
- Edge Function `transport-share-access` commit `34affdeb`, implantada na **versão 5 ACTIVE**, aceita o parâmetro `check_only:true`; consulta apenas a RPC de validação e retorna `valid:true` ou erro específico, sem gerar links assinados.
- Frontend `src/features/transport/TransportPage.tsx` commit `fd2621a5`: a emissão ou recuperação de um link executa automaticamente o teste de validação antes de habilitar os canais WhatsApp e Gmail. Se o servidor responder com falha, os botões ficam desabilitados e uma orientação de erro aparece. O operador pode repetir a tentativa com `Gerar link`, que reutiliza o mesmo link ainda válido; `Testar acesso` continua abrindo a página para conferir visualmente PDF e anexos.
- Não houve emissão, revogação ou envio de link real por esta manutenção. Token protegido no esquema privado `capo_private`. Teste read-only transacional da RPC probe com token fictício retornou `status=invalid` corretamente, sem gravar acesso. Teste completo com a conta do Gestor e destinatário em homologação continua necessário. Cloudflare confirmou `SUCCESS` para `fd2621a5`.
- Correção pontual extra `e4172345`: a janela manual `Testar acesso` passou a usar aba nomeada, permitindo diferenciar bloqueio de pop-up de abertura bem-sucedida; `opener` desassociado. Este ajuste preserva os demais fluxos.

---

## 25/11/2026 — VERDE — correção de link de Transporte (403 e reuso) e encaminhamento

**Autorização:** após auditoria do fluxo completo do Transporte, Gestora/Titular concedeu VERDE para corrigir acesso externo negado, regeneração que inutilizava links anteriores, recuperação do link após atualizar a página, teste antes de enviar, clareza dos erros e preenchimento automático do canal de encaminhamento, preservando toda a interface homologada anterior, modelo do PDF, assinaturas, anexos, histórico e isolamento produção/homologação.

**Backup pré-intervenção:** `backup/transporte-corrigir-links-403-2026-11-25`.

**Evidências (antes de corrigir):** última solicitação de Transporte possuía PDF oficial e um anexo registrados e presentes em `storage.objects`, link `direct_24h` mais recente válido e duas emissões anteriores revogadas precocemente; `transport_document_shares.access_count=0`. Registros da Edge Function mostraram **POST HTTP 403** e preflight 204 às 15:10:13Z de 25/11; RPC PostgREST retornou 200, mas o acesso externo foi negado. Os logs não incluíam o token nem determinavam inequivocamente se o endereço usado era um link já revogado. Não foi possível atribuir definitivamente esse único 403 a uma causa específica. A implementação existente revogava o endereço anterior a cada nova geração e não recuperava o link após recarga, configurando falha concreta de continuidade.

**Banco:** migração `supabase/migrations/20261125195500_transport_stable_direct_link_and_diagnostics.sql`, commit `22a9bf8a`, aplicada com `success:true` como `transport_stable_direct_link_and_diagnostics_20261125` no projeto `fftebavlhbfcrvrtnrld`. Novo esquema interno `capo_private`, sem `USAGE` para `anon` ou `authenticated`, e tabela interna de tokens recuperáveis por RPC definer, sem `SELECT` para usuários finais, com RLS. As novas emissões `create_transport_direct_share_for_interface(uuid)` verificam conta ativa, termo, papel autorizado, paciente/contexto, PDF preparado e transação de atualização da solicitação; **reutilizam o mesmo token e vencimento** se o link da solicitação ainda está válido. Apenas após vencimento/revogação gera novo token aleatório e vencimento em 24h. A recuperação `get_transport_direct_share_for_interface(uuid)` é restrita a Gestor/AO com os mesmos controles e nunca cria ou revoga. Links antigos sem token privado não podem ser recuperados após recarga: por segurança, o primeiro link emitido na versão nova não revoga esses links ainda válidos; a partir daí, as reconsultas recuperam sempre o novo link. Links antigos com PIN continuam sob controle legado até vencimento ou revogação explícita.

**Diagnóstico:** `open_transport_direct_share_for_edge(text)` mantém autorização exclusiva `service_role` e passa a devolver status `ok`, `expired`, `revoked`, `invalid` ou `unavailable`; somente `ok` devolve caminhos privados e audita acesso. A Edge Function `transport-share-access` atualizada no commit `079ff759` foi publicada na **versão 4 ACTIVE** e retorna explicações distintas; não expõe documentos sem token autorizado. Links externos continuam sem código, limitados a 24h, com signed URLs de no máximo 120s e sem bucket público.

**Frontend:** `src/lib/supabase/rpc.ts` commit `f220effd`: endpoint de recuperação em lista permitida. `src/features/transport/TransportPage.tsx` commits `2c7566ce` e `620b7478`: ao selecionar/reabrir o paciente, tenta recuperar link válido da solicitação autorizada; `Gerar link` reutiliza token válido e mostra informação de reuso sem reiniciar validade; há botão `Testar acesso` que abre a página dos documentos para conferência visual antes de enviar. WhatsApp/Gmail continuam abrindo diretamente mensagens preenchidas. Ao clicar em um canal, o campo `Canal utilizado no encaminhamento` é preenchido automaticamente, mas a conclusão permanece explicitamente manual por `Registrar encaminhamento`. Mensagem separa endereço web por linhas em branco para melhorar detecção automática em Gmail; **Gmail com composição por URL de texto simples não garante hiperlink HTML durante edição** — essa limitação não deve ser descrita como resolvida por completo sem integração de rascunho HTML do Gmail ou teste de destinatário após envio. Não foram tocados gerador de PDF nem arquivos reais.

**Segurança verificada:** `anon` e `authenticated` não possuem USAGE nem SELECT no esquema/tabela privados; `anon` não pode executar RPC de recuperação; Edge mantém acesso `service_role`. Migração aplicada sem gerar link de paciente real. Nenhuma revogação ou envio real foi realizado pela manutenção.

**Pendente para homologação:** confirmação Cloudflare do commit final, teste autenticado no ambiente de homologação e com usuário destinatário para abrir o link (PDF e anexo), conferir expiração/revogação, recuperação após recarga, reuso sem mudança de prazo, WhatsApp/Gmail e registro de encaminhamento. O erro HTTP 403 anterior pode ter sido causado por link antigo revogado; a correção impede a repetição desse cenário com links gerados na nova versão, mas a validação de acesso real só se confirma com teste end-to-end.

**Estado:** banco e Edge atualizados; código versionado, publicação e homologação operacional a conferir.

---

## 25/11/2026 — VERDE EXECUTADO — abertura direta de WhatsApp e Gmail no encaminhamento de Transporte

**Solicitação e autorização:** Gestora/Titular solicitou que o botão WhatsApp do Transporte abra diretamente a mensagem no WhatsApp Web, exatamente como os avisos aos pacientes, e que o canal e-mail abra diretamente uma nova composição no Gmail, com destinatário, assunto e mensagem institucional já preenchidos. VERDE concedido expressamente. Preservar o link direto da documentação com validade de 24 horas, seleção cadastrada dos destinatários, documentos anexados, PDF oficial homologado e registro manual do encaminhamento.

**Proteção:** branch de backup `backup/transporte-whatsapp-gmail-antes-2026-11-25` criada antes das alterações.

**Investigação:** `src/components/contact/PatientWhatsAppButton.tsx` já utiliza o compartilhado `openCapoWhatsAppTab` de `src/components/contact/whatsapp-tab.ts`, com URL `https://web.whatsapp.com/send?phone=...&text=...`, nome de aba reutilizável e abertura no clique. Transporte usava `https://wa.me/...` e abertura própria `globalThis.open(...,'capo-transporte-whatsapp')`; o e-mail usava `mailto:`, dependente do aplicativo padrão do sistema. Essas diferenças explicam por que seu comportamento não era o mesmo do CAPO para pacientes.

**Correção cirúrgica no frontend:** alterado **apenas** `src/features/transport/TransportPage.tsx`, commits `3b9afe85b58dd330653fc334b3f4ead13db20035` e `0c5d8f48b3d5680458b9e429369fa64edb7cb896`. Importado `openCapoWhatsAppTab` do módulo homologado; o Transporte usa a URL do WhatsApp Web com telefone internacional normalizado e texto da mensagem existente já preenchido, no clique direto, reutilizando a aba controlada pelo CAPO, com orientação de desbloqueio de pop-up quando necessário. Para e-mail, o Transporte constrói endereço `https://mail.google.com/mail/?view=cm&fs=1&to=...&su=...&body=...`, preenche destinatário, assunto `CAPO — Solicitação de Transporte` e corpo da mensagem institucional, abre a composição no Gmail na aba nomeada `capo_transporte_gmail`, desassocia `opener`, solicita foco e informa bloqueio do navegador quando a aba não abre. Não dispara envio automático, não altera fluxo de pacientes nem requer integração/autorização do Gmail. O usuário precisa estar autenticado no Gmail desejado. A mensagem atual mantém link para PDF oficial e anexos, aviso de 24 horas, nome do emissor e orientação para envio manual.

**Impacto e validação:** nenhuma operação Supabase, RLS, Edge Function, tabela, armazenamento, solicitação de paciente ou PDF real foi modificada. O botão do canal selecionado e a condição de link gerado continuam inalterados. Inspeção estática confirmou reutilização do módulo padrão e URL de composição Gmail. Publicação deve ser verificada nos checks `Cloudflare Pages` dos commits `3b9afe85` e `0c5d8f48` antes de considerá-la concluída. Teste autenticado no navegador e homologação com envio manual seguem pendentes. O workflow de GitHub Actions `npm run build` já apresentava falha independente da Cloudflare nas últimas versões e não é prova de deploy fracassado.

**Estado:** alteração versionada; verificação de publicação e homologação a conferir.

---

## 25/11/2026 — VERDE EXECUTADO — link direto de Transporte 24h sem PIN e seleção persistida do setor

**Comando autorizado pela Gestora/Titular:** após assinar o PDF oficial, as ações permanecem **Visualizar PDF**, **Baixar PDF**, **Gerar link**; o novo link deve abrir diretamente a documentação (PDF oficial + anexos da solicitação), sem código, permitir visualizar e baixar, exibir aviso explícito para baixar os arquivos e expirar automaticamente após **24 horas**. Após gerar o link, exibir apenas WhatsApp e/ou e-mail selecionados no cadastro do Setor de Transporte; cada clique abre o WhatsApp ou e-mail com mensagem institucional contendo o link e aviso do prazo. Não alterar interface até a justificativa, layout do PDF homologado, anexos, assinatura administrativa, histórico e confirmação de envio manual.

**Backup:** `backup/transporte-link-direto-24h-antes-2026-11-25`, criada antes de implementar a mudança.

**Banco de dados — links:** migration `supabase/migrations/20261125190000_transport_direct_share_24h.sql`, commit `11e35468`, aplicada no Supabase `fftebavlhbfcrvrtnrld` como `transport_direct_share_24h_20261125`. Adicionada coluna `transport_document_shares.access_mode` com valor padrão `pin`, preservando inalterados todos os links antigos e PINs de acesso. Nova RPC `create_transport_direct_share_for_interface(uuid)` exige Gestor/AO autenticado, termo, conta ativa, contexto isolado, PDF oficial confirmado/preparado; emite token aleatório 256 bits, armazena apenas hash, expiração `clock_timestamp()+interval '24 hours'`, revoga links anteriores desta solicitação e retorna apenas token e vencimento, sem PIN. Nova RPC `open_transport_direct_share_for_edge(text)` é exclusiva da service_role, valida token, modalidade `direct_24h`, revogação e vencimento **no servidor** antes de liberar documento oficial e **todos** os anexos da mesma solicitação. `anon` e `authenticated` não têm `EXECUTE` nessa função, e a função administrativa não é executável por `anon`.

**Banco de dados — seleção de canais:** migration `supabase/migrations/20261125191000_transport_sector_selected_channels.sql`, commit `94fce61a`, aplicada como `transport_sector_selected_channels_20261125`. Adicionada coluna `transport_sector_contacts.selected_channels`, restrita a `whatsapp_primary`, `phone_responsible` ou `email`; carregamento pela RPC de contatos já existente passou a devolver seleção persistida. Nova RPC `set_transport_sector_channels_for_interface(text[])` requer Gestor/Titular autenticado, termo e conta ativa e valida que cada canal selecionado possui contato cadastrado. Usa o mesmo `slot` do usuário, preservando **produção e homologação isoladas**. A seleção não é preenchida automaticamente quando não há escolha registrada; o Gestor deve salvar os canais desejados uma vez.

**Edge Function:** `supabase/functions/transport-share-access/index.ts`, commit `c6ae4a3b`, implantada como versão **3 ACTIVE**, `verify_jwt=false` como na versão anterior, valida origem exclusiva `https://caposistema.pages.dev`, formato do token e usa service_role internamente. Quando não há PIN, chama só a nova RPC de acesso direto; quando PIN é informado, usa a RPC antiga e preserva links existentes. Cada arquivo recebe URL assinada privada com TTL no máximo 120 segundos e nunca maior que o tempo restante do link principal, evitando permanência de URLs de download após o vencimento.

**Frontend:** em `src/lib/supabase/rpc.ts`, commits `5267a1fa` e `8aabdb12`, operações `createTransportDirectShare` e `setTransportSectorChannels` adicionadas à lista permitida. Em `src/features/transport/TransportPage.tsx`, commits `c49b4876` e `bfd02d2e`, botão `Gerar link` usa acesso direto, monta endereço com fragmento `#direto=`, mostra aviso de 24 horas sem PIN, mantém revogação/cópia; a mensagem institucional já existente reforça disponibilidade de toda a documentação e vencimento em 24 horas, sem alterar a abertura em um clique no WhatsApp/e-mail nem marcar envio automaticamente. Os canais selecionados são carregados do cadastro; somente Gestor os altera e salva na janela Contatos do Transporte; AO utiliza essa seleção persistida.

**Página externa:** `public/transporte-documentos.html` commit `92da3318` avisa sobre 24 horas e download; `public/transport-documents-client.js` commit `c62e3038` distingue links diretos `#direto=` (acesso automático, sem formulário/PIN) de links antigos `#acesso=` (formulário PIN preservado), lista apenas **Visualizar** e **Baixar PDF**, mostra data exata do vencimento no fuso de Brasília e mensagem de indisponibilidade em caso de expiração ou revogação.

**Conferências:** migrações retornaram `success:true`; leitura de permissões mostrou `anon=false` para gerar link, `authenticated=false` e `anon=false` para abrir links diretamente no banco, `service_role=true` somente para Edge; contagem de novos links reais `direct_24h` permaneceu **zero** durante implementação (sem gerar compartilhamento de paciente real). Cloudflare retornou **SUCCESS** para o commit `c62e3038` do script público. Aguardar check específico do commit `bfd02d2e` para afirmar publicação da última integração de seleção. Workflow separado de GitHub Actions `npm run build` continua apontando falha não diagnosticada e não equivale necessariamente ao resultado do deploy Cloudflare.

**Pendente:** teste autenticado com Gestor no ambiente `manuteste` para salvar destinatários, confirmar PDF, gerar link, abrir a página sem código, visualizar/baixar PDF e anexos, validar abertura das mensagens e bloqueio após 24 horas; testes não foram executados em paciente real. **Nunca utilizar dados reais para simular vencimento.**

**Estado:** funcionalidades implementadas, banco e Edge Function implantados; publicação final da Cloudflare e homologação operacional conforme checagem.

---

## 25/11/2026 — VERDE EXECUTADO — simplificação do encaminhamento de documentos de Transporte

**Comando aprovado pela Gestora/Titular:** preservar integralmente a interface até a justificativa, o modelo e o gerador do PDF oficial já aprovados. Novo fluxo pós-documento: **assinar PDF → Visualizar PDF / Baixar PDF / Gerar link**; após gerar o link, mostrar **apenas os canais selecionados em Contatos do Transporte** (WhatsApp do setor, WhatsApp do responsável e/ou e-mail cadastrado). O clique no canal abre a mensagem institucional já estabelecida, reforçando claramente que **o PDF oficial e toda a documentação complementar anexada estão disponíveis no link**. Não criar novas versões da solicitação durante o encaminhamento.

**Backup:** branch `backup/transporte-antes-simplificar-encaminhamento-2026-11-25` criada antes de editar o frontend.

**Código alterado:** exclusivamente `src/features/transport/TransportPage.tsx`, commit `2371dc38e47b8181cd89a8496bd1871a8fcd9b7a`. Após assinatura (`pdf_prepared_at`), ações operacionais são organizadas como **Visualizar PDF**, **Baixar PDF** e **Gerar link**; anexos podem continuar sendo gerenciados separadamente. A criação do link seguro ainda usa a RPC existente (`create_transport_share_for_interface`, validade 7 dias e PIN separado); seu resultado mostra o link/código e oferece cópia/revogação. Canais previamente escolhidos na seção de Contatos do Transporte aparecem **somente depois que o link desta solicitação tiver sido gerado na sessão atual**. Se nenhum canal estiver escolhido, a tela instrui selecionar o destinatário. Para e-mail, o botão exibe o endereço cadastrado; WhatsApp exibe canal e contato. A mensagem original mantém saudação, destinatário, dados do paciente, consulta, expiração, assinatura, e agora destaca que a documentação completa (PDF e anexos) está no mesmo link. A abertura automática via `wa.me` e `mailto:` após clique no canal foi preservada, sem marcar envio automaticamente. O botão de criação de **nova versão de PDF** foi removido do fluxo operacional; versões anteriores já existentes permanecem preservadas e disponíveis em seção recolhida **Histórico documental (auditoria)**. A RPC de reemissão e a estrutura histórica existente no banco não foram alteradas/deletadas.

**Confirmação do pacote no link:** o banco foi consultado em leitura: `open_transport_share_for_edge` monta `documents` com o PDF oficial `request_pdf_path` mais `jsonb_agg` de **todos os registros** `transport_document_attachments` para a mesma solicitação. A Edge Function `transport-share-access` devolve URLs assinadas temporárias (120 s) para cada PDF e anexo, mediante token válido e PIN separado; página pública de documentos permite visualizar, baixar e imprimir. Não se alterou esse backend nem seus controles de autenticação, restrição de serviço, validade e revogação de link. Ao adicionar novo anexo, o sistema revoga links anteriores, exigindo outro compartilhamento. Perfis Gestor/AO mantêm permissão de encaminhamento; Assistência Social solicita e Administrativo encaminha.

**Validação:** inspeção estática do arquivo e verificação da RPC em leitura. Não foi feito compartilhamento nem envio real em nome do usuário, não foram gerados tokens/PINs reais, PDFs ou solicitações de pacientes, e nenhum dado de produção ou homologação foi alterado. Publicação Cloudflare deve ser aferida pelo check `Cloudflare Pages` do commit de interface `2371dc38`. Teste logado do WhatsApp/e-mail, anexos e homologação do usuário pendente.

**Estado:** alterações aplicadas e versionadas; sem modificação de Supabase; publicação/homologação conforme verificação de checks posterior.

---

## 25/11/2026 — VERDE EXECUTADO — data/hora da geração no rodapé do PDF oficial de Transporte

**Autorização:** Gestora/Titular solicitou data/hora da geração do documento no rodapé do PDF de Transporte e confirmou com VERDE (incluindo reconfirmação). Escopo estritamente visual; não alterar solicitação, fluxo, dados clínicos, permissões, assinatura administrativa, PDF de encerramento ou histórico.

**Backup:** `backup/transporte-pdf-antes-rodape-data-2026-11-25`, branch criada antes da alteração.

**Implementação:** commit `ba095c50f0f2eb83031fc6a4948d02260856f967`, exclusivamente em `src/lib/pdf/capo-transport-request-pdf.ts`. O gerador oficial captura uma única vez, no momento da criação do Blob PDF, a data/hora real pelo relógio do cliente com fuso `America/Sao_Paulo`, formato brasileiro (ex.: `Documento gerado em: 25/11/2026 às 11:15`), e insere o mesmo texto no rodapé de todas as páginas, alinhado à esquerda; paginação permanece à direita, separador discreto em azul/verde suave. O modelo novo com títulos centralizados, texto justificado, periodicidade realçada, endereço sem duplicação e autoria nominal foi preservado. A nova data só é registrada na nova emissão; PDFs anteriores armazenados e os carimbos de versões arquivadas permanecem intactos.

**Conferência:** GitHub `main` atualizado por operação pontual no gerador do PDF. As operações de reemissão, confirmação do novo PDF, visualização de versões anteriores, emissão normal, WhatsApp e encaminhamento não foram editadas. Não houve alteração Supabase nem emissão fictícia para paciente real.

**Publicação e homologação:** conferir resultado da implantação da Cloudflare Pages referente ao commit `ba095c50` antes de afirmar publicação concluída; verificar no navegador e em PDF baixado se o rodapé aparece em todas as páginas e se o horário corresponde ao de Brasília. O workflow separado do GitHub Actions pode apresentar falha independente; o check Cloudflare Pages é a referência de publicação. Nunca declarar homologação visual sem teste da Titular.

**Estado:** alteração versionada, aguardando prova da publicação e homologação visual do PDF.

---

## 25/11/2026 — VERDE EXECUTADO — recuperação de publicação Cloudflare e reintegração isolada do PDF de Transporte

**Autorização:** diante de duas implantações falhas, a Gestora/Titular solicitou expressamente que o assistente técnico resolvesse a falha de publicação, preservando o CAPO, os dados da paciente Maria do Bom Parto e fluxos de Transporte previamente homologados.

**Diagnóstico com evidências de Cloudflare Pages via checks do GitHub:** commits de layout `c8f5b49`, integração do PDF `e94bf0e` e RPC `c1572d6` possuíam resultado **success** na verificação **Cloudflare Pages**. O commit `52b69de`, que adicionou a interface complexa de histórico/reemissão em `src/features/transport/TransportPage.tsx`, foi o primeiro com resultado **failure**; os commits documentais seguintes permaneceram falhando. A validação separada de GitHub Actions `npm run build` também apresentava falhas em diversos commits anteriores que, apesar disso, tinham implantação Cloudflare **success**: logo, esse check do GitHub Actions não foi usado como prova de falha de compilação do código de Transporte. O log completo de erro do Cloudflare não esteve disponível, portanto a **linha sintática específica da falha original não foi comprovada**.

**Proteção de versão:** criada branch `backup/transporte-antes-reparar-deploy-2026-11-25`, apontando para a `main` anterior às mudanças. Para isolar a regressão, o arquivo `src/features/transport/TransportPage.tsx` foi pontualmente restaurado ao conteúdo do commit já aprovado pela Cloudflare `c1572d6`, **sem retirar o gerador visual novo** `buildTransportOfficialPdf` e sem alterar Supabase, PDF em Storage ou fluxos homologados. Commit de isolamento `c518817a1c5c1d08a11db58e0f70f8fc6c109757`: check **Cloudflare Pages SUCCESS** observado diretamente no GitHub.

**Reintrodução controlada e testes por implantação:** reemissão mínima com botão **“Atualizar PDF para novo modelo”**, confirmação do operador, preservação do documento anterior, chamada autenticada `reissueTransportPdf`, aviso de nova assinatura/preparo e vínculo do emissor real ao login foi introduzida no commit `99217baeef0851abcf7b2e8b853e8e7092c78386`: check **Cloudflare Pages SUCCESS** observado. Em commit separado `fb61e5d4014f129be28ba04839aee4b7492f0e78`, reintegradas visualização simplificada do histórico, botão **“Versões anteriores do PDF”**, consulta de versões arquivadas via RPC existente e abertura de arquivo privado com URL temporária, mantendo layout CAPO; check **Cloudflare Pages SUCCESS** observado. Essa sequência prova que a versão reconstruída em etapas foi aceita no pipeline Cloudflare. Não reconstruir nem alterar novamente funções homologadas sem erro específico.

**Banco e isolamento preservados:** nenhuma migration, função, tabela, RLS, paciente, agendamento ou PDF real foi alterado durante este reparo de publicação. Conferência posterior no Supabase confirmou pedido `ae365b56-7a9a-4899-810a-a9a52b1754cc` da Maria do Bom Parto em status `confirmado`, com o mesmo `request_pdf_path`, carimbos de confirmação/preparo intactos, `external_forwarded_at` nulo e zero registros de histórico arquivado — isto é, a Titular **ainda não executou** o novo botão no pedido real. Reemissão fica disponível somente para pedido confirmado, PDF preparado e não encaminhado; após acionar, necessita nova confirmação pelo botão operacional **“Assinar PDF”**. O histórico permanece acessível aos perfis administrativos autorizados.

**Limites dos testes:** verificou-se de forma conclusiva **sucesso da publicação Cloudflare** nos três commits da recuperação. Foram feitas leituras estáticas da interface e leitura de preservação de dados no Supabase. Não se realizou clique real no botão, upload de PDF da paciente, conferência de renderização no navegador com login, assinatura administrativa nem homologação ponta a ponta no ambiente da Titular. Falhas persistentes do workflow GitHub Actions são um **problema independente de CI** a investigar separadamente; não significam falha das implantações bem-sucedidas na Cloudflare.

**Orientação de homologação:** recarregar a sessão CAPO após publicação; localizar a solicitação da Maria no Acompanhamento; clicar **“Atualizar PDF para novo modelo”**; confirmar; depois **“Assinar PDF”**, **“Visualizar PDF”** e conferir **“Versões anteriores do PDF”**. Não clicar em excluir solicitação e não recriar registro. Sem envio automático ao WhatsApp.

**Estado:** publicação de produção **recuperada e confirmada** via check Cloudflare; novo modelo e ações de reemissão/histórico na `main` publicada; homologação funcional no navegador pendente.

---

## 25/11/2026 — INVESTIGAÇÃO — Cloudflare Pages falhou após versão de PDF de Transporte

**Relato:** Gestora/Titular informou que as mudanças do documento de Maria do Bom Parto não apareceram e, em seguida, esclareceu explicitamente: **"falhou no cloud"** (falha de publicação na Cloudflare Pages). O diagnóstico deve considerar o pipeline de publicação, não somente cache local ou botão de visualização.

**Evidências conferidas, apenas leitura:** branch `main` do repositório `danielecarvalho45/caposistema` contém `src/lib/pdf/capo-transport-request-pdf.ts` (novo modelo), integração `buildTransportOfficialPdf` em `src/features/transport/TransportPage.tsx`, botão `Atualizar PDF para novo modelo` e chamadas à RPC de versionamento. A consulta ao banco Supabase confirma que a solicitação `ae365b56-7a9a-4899-810a-a9a52b1754cc` de Maria do Bom Parto continua com mesmo `request_pdf_path`, status `confirmado`, PDF anteriormente assinado/preparado, sem encaminhamento externo e **zero registros em `transport_pdf_versions`**. Nenhuma reemissão foi executada em produção.

**Limite da evidência:** ferramentas conectadas não forneceram log do build/deploy da Cloudflare Pages. Sem linhas de erro do pipeline, não é possível indicar com segurança o arquivo/linha responsável ou mesmo se a falha é compilação TypeScript, instalação, configuração, GitHub/Cloudflare ou outra etapa. Consulta ao GitHub não apresentou checks ou workflows associados à publicação; a ausência deles não é evidência de sucesso. A simples presença dos arquivos na `main` **não significa que o deploy foi publicado**. Não fazer correções especulativas nem afirmar build/deploy executados.

**Próximo passo técnico:** obter a primeira linha de erro relevante da implantação falha em Cloudflare Pages → projeto `caposistema` → Deployments/Implantações → implantação com falha → Build logs/Logs de compilação; registrar a etapa, arquivo, linha, mensagem e commit. Só então aplicar correção pontual, verificando TypeScript/build, preservação da branch de backup, procedimentos de Transporte, isolamento `manuteste` e documento original, após autorização VERDE específica se necessária.

**Situação:** diagnóstico de bloqueio de publicação confirmado pelo relato; causa raiz da falha de build ainda sem log e, portanto, **pendente**. Nenhum código, banco, dado de paciente, PDF ou configuração Cloudflare foi alterado nesta investigação.

---

## 25/11/2026 — VERDE EXECUTADO — nova versão de PDF de Transporte com histórico e reconfirmação

**Autorização:** a Gestora/Titular autorizou VERDE após investigar por que o PDF da paciente Maria do Bom Parto Santos Sousa permanecia com a estética antiga. A investigação documentou que o botão Visualizar PDF lê o arquivo PDF já armazenado, que não muda quando o layout do gerador é alterado. O objetivo autorizado é permitir atualizar documentos já gerados, sem perder a versão anterior e sem desconstituir o fluxo de encaminhamento.

**Estado anterior verificado em produção (somente leitura):** pedido `ae365b56-7a9a-4899-810a-a9a52b1754cc` da Maria do Bom Parto, status `confirmado`, PDF vinculado no Storage, `request_pdf_signed_at` e `pdf_prepared_at` preenchidos, **sem `external_forwarded_at`**. A função `register_transport_pdf_for_interface` bloqueia substituição direta de PDF já confirmado. O sistema usa URL assinada para abrir `request_pdf_path` e entrega histórico de autoria por campos próprios. Acesso a arquivos do bucket privado é limitado pelo contexto/perfil; nenhum documento real foi editado ou baixado durante a investigação.

**Proteção GitHub:** branch criada antes de qualquer modificação `backup/transporte-pdf-versoes-antes-2026-11-25`.

**Migração aplicada com sucesso no Supabase `fftebavlhbfcrvrtnrld`:** `transport_pdf_versions_safe_reissue_20261125`, versionada em `supabase/migrations/20261125160000_transport_pdf_versions_safe_reissue.sql` (commit `191c87b1727d4c9ea1b404375e2b2529f1ffe2ff`). Nova tabela `transport_pdf_versions` registra caminho anterior, autoria/horários de geração, confirmação/assinatura, responsável pela substituição, momento e caminho da nova versão; RLS habilitada e nenhuma concessão direta a `anon`/`authenticated`. RPC administrativa `reissue_transport_pdf_for_interface(uuid,text)` exige sessão autenticada, termo, conta ativa, Gestor/AO, isolamento de paciente, solicitação `confirmado` **ainda não encaminhada**, PDF existente preparado/confirmado, dados de embarque e periodicidade válidos, novo caminho PDF diferente e arquivo já existente no bucket privado. Transação única arquiva metadados do PDF anterior, revoga links de documentos existentes, troca a referência do PDF corrente e **limpa apenas os metadados de confirmação e preparo do novo documento** para exigir reconfirmação pelo fluxo já homologado; preserva arquivo anterior no bucket, dados do paciente, identidade da solicitação e status da solicitação. RPC `list_transport_pdf_versions_for_interface(uuid)` retorna o histórico só para Gestor/AO em contexto permitido, permitindo visualizar versões anteriores pelo bucket privado.

**Frontend e API:** `src/lib/supabase/rpc.ts` recebeu duas operações autenticadas e whitelist correspondente (commit `c1572d6bac20b2d501f88ac3aa33d9fa35967a9c`). `src/features/transport/TransportPage.tsx` (commit `52b69def63f1254d69f7b89a2b094c5f46aaa717`) passou a apresentar botão **“Atualizar PDF para novo modelo”** apenas para solicitações confirmadas com PDF existente/preparado e sem encaminhamento. Clique solicita confirmação expressa do operador, gera novo PDF com layout azul/verde suave e atribui a emissão ao login atual; chama a nova RPC para arquivar/trocar o documento e instruir nova confirmação pelo botão **“Assinar PDF”**. Também permite consultar **“Versões anteriores do PDF”** e abrir cópia antiga com URL assinada temporária, sem sobrescrever o arquivo. Botões de WhatsApp, fluxo de solicitação, confirmação, anexos, compartilhamento, assinatura administrativa original, PDF de encerramento, datas e autoria da Assistência Social foram preservados.

**Validação após mudança:** leitura no Supabase confirmou tabela nova existente, RLS ligada, zero grants diretos aos clientes, ACL das duas RPCs apenas `postgres` e `authenticated`, ambas `SECURITY DEFINER` com isolamento de paciente. Registro da Maria continua com PDF antigo e os carimbos históricos íntegros; nenhuma versão arquivada até que um operador clique no recurso, portanto **não houve alteração do PDF real, dados ou estado do pedido da Maria por esta manutenção**. Leitura estática da `main` confirmou presença do botão novo, confirmação, persistência no Storage, RPC, histórico, controle de permissão, vínculo original de solicitante e nome do login emissor no PDF. GitHub não retornou verificações de status ou workflow para o commit de interface; **não houve confirmação de TypeScript/build, Vitest, deploy Cloudflare nem teste autenticado end-to-end**. A disponibilidade imediata do botão no navegador dependerá da publicação da `main`.

**Homologação pendente:** no perfil Gestor/AO e preferencialmente em `manuteste`, solicitar nova versão de PDF já assinado porém não encaminhado, verificar o histórico do PDF anterior, o novo layout, a preservação do nome de solicitante e emissor, revogação de link antigo e necessidade de nova confirmação; após confirmar, validar Visualizar/Baixar e criação de novo link seguro. Para o pedido real da Maria, a própria Titular pode executar a opção quando a versão for publicada, sabendo que precisará reconfirmar o documento. Não reemitir automaticamente arquivos já encaminhados, nem apagar/alterar PDFs antigos.

**Estado:** infraestrutura e código versionados, verificação estrutural aprovada; geração/assinatura real e publicação Cloudflare **não verificadas**. Homologação operacional pela Gestora/Titular pendente.

---

## 25/11/2026 — INVESTIGAÇÃO: Maria do Bom Parto visualiza PDF anterior apesar do novo modelo de Transporte

**Relato:** Gestora/Titular informa que a solicitação da paciente Maria do Bom Parto está “em processamento” e que, ao clicar em Visualizar PDF, aparece a estética antiga; pediu investigação, sem novo VERDE para alteração funcional.

**Evidência Supabase, leitura do registro exato:** pedido `ae365b56-7a9a-4899-810a-a9a52b1754cc` da paciente Maria do Bom Parto Santos Sousa, status armazenado `confirmado`, criado em **25/11/2026 10:38:31 (America/Sao_Paulo)**, PDF oficial vinculado em **10:40:29**, caminho privado `transport/ae365b56-7a9a-4899-810a-a9a52b1754cc/solicitacao-transporte-1795614047552.pdf`; confirmação/preparação do PDF em **10:55:05**. Os horários de gravação no Supabase estavam em UTC (+00), convertidos para Brasília (-03). Não houve alteração de dados do paciente, documento ou solicitação.

**Causa do PDF antigo persistente, confirmada pelo código:** `src/features/transport/TransportPage.tsx`, botão `openPdf(request,false)`, solicita `getTransportDocument(id)`, recupera **`request_pdf_path` já persistido** e cria URL assinada com `storage.from('capo-documents').createSignedUrl(path,120)`. Portanto **Visualizar PDF apenas abre o arquivo existente, não regenera com o modelo novo**. O modelo suave foi versionado em `src/lib/pdf/capo-transport-request-pdf.ts` (commit `c8f5b49e`) e integrado exclusivamente para **nova geração** no `TransportPage.tsx` (commit `e94bf0e2`). O fato de haver código novo na GitHub `main` não modifica o PDF já armazenado. **Não foi confirmado nesta verificação se o deploy Cloudflare que o usuário abriu já continha o commit**; não atribuir a falta de atualização unicamente a cache ou deploy sem evidência.

**Situação e causa distinta de “em processamento”:** o estado persistido no banco é `confirmado`, com `request_pdf_signed_at` e `pdf_prepared_at` definidos. A frase de exibição “Em processamento” é rótulo genérico da interface para itens da fila administrativa, não prova que o PDF esteja sendo processado ou recriado.

**Solução proposta, sem execução:** preservar e auditar o PDF assinado/preparado antigo; para pedidos já documentados e que precisem do novo layout, desenhar opção explícita de **gerar nova versão do documento**, sem sobrescrever silenciosamente o arquivo vigente nem alterar autoria/data/status/encaminhamentos; confirmar primeiro impacto no fluxo de confirmação/preparo e link externo e, se necessário, homologar em `manuteste` com aprovação VERDE. Para novos pedidos, verificar Cloudflare Pages deploy da `main` e emitir um PDF novo no contexto isolado antes de homologação. Não reabrir regras de Transporte homologadas sem autorização.

**Estado:** investigação concluída por leitura do GitHub e Supabase, sem alteração funcional, sem substituição de PDF real; depende de novo VERDE para implementar regeneração/versionamento de PDFs já emitidos.

---

## 25/11/2026 — VERDE: estética suave do PDF oficial de Transporte sem mudar o fluxo e com autoria nominal

**Pedido e aprovação:** Gestora/Titular aprovou o modelo visual apresentado para o PDF oficial da solicitação de Transporte, depois pediu tons mais suaves conforme a logo CAPO (azul claro/verde), títulos maiores centralizados e em negrito, texto de justificativa justificado, endereço residencial sem repetição quando o embarque é igual ao cadastro, periodicidade destacada, bloco final objetivo sem linha de assinatura e com nomes de quem solicitou e quem gerou o documento. Durante a implementação esclareceu **“no final nome do administrativo”** e solicitou explicitamente **verificar o fluxo como foi montado e mantê-lo**. O VERDE foi restrito a essa apresentação; o vínculo entre solicitante e emissor permanece o do sistema.

**Proteção de versão:** `backup/transporte-pdf-antes-layout-suave-2026-11-25`, criada antes das alterações.

**Mudanças apenas no GitHub `main`:** novo gerador específico `src/lib/pdf/capo-transport-request-pdf.ts` (commit `c8f5b49eae8ea2163ac1bb3eeb045900da1dc956`), com cabeçalho/timbre institucional existente, cores azul/verde suaves, seções centralizadas, justificação da narrativa, periodicidade visualmente destacada e paginação de texto extenso. Integração pontual em `src/features/transport/TransportPage.tsx` (commit `e94bf0e28d43c9efa5521d7fb43c4413da67905a`) troca apenas a construção do **PDF da solicitação**. Nenhum outro gerador PDF é modificado; o PDF de encerramento continua pelo método anterior. Não há mudança nas rotinas Supabase RPC, migrações, tabelas, funções, storage, WhatsApp, link seguro ou dados de pacientes.

**Autoria e fluxo preservados, sem sobrescrever solicitante:** (a) `requestedBy: field(request,'requested_by')` e `requestedByRole: field(request,'requested_by_role')` continuam vindos do registro persistido, seja solicitação por Gestor/Titular, Administrativo Operacional ou Assistência Social; (b) `issuer: accessContext.full_name ?? accessContext.username` continua sendo o **nome efetivo do login de quem gera o documento**, e agora aparece na linha final **“Documento gerado por: [nome real]”**; (c) “Transporte solicitado por” mantém a identificação real de autoria da solicitação, inclusive quando feita pela Assistente Social. O sistema não passa a atribuir automaticamente a autoria a outro administrativo apenas por este emitir o PDF. Não há assinatura desenhada no documento: a identificação nominal é informativa, sem afirmar certificação eletrônica. A etapa operacional de assinatura/confirmação do PDF no sistema permanece inalterada, conforme fluxo anterior, assim como PDF → confirmação/encaminhamento → encerramento e controles de permissão.

**Estética e conteúdo:** se `boarding_source='cadastro'`, apresenta “Mesmo do endereço residencial cadastrado”, evitando copiar o endereço na seção Trajeto; se endereço alternativo, imprime o endereço de embarque fornecido. Pedido sem consulta vinculada segue genérico. Dados de paciente, consulta, especialidade, profissional, local de atendimento e periodicidade seguem vinculados ao registro da solicitação. Justificativa integral sem truncamento intencional, com possibilidade de páginas adicionais quando necessário. Texto de fechamento é objetivo; apenas o nome do emissor aparece, sem assinatura.

**Conferência efetuada:** leitura posterior dos dois arquivos na `main` confirmou importação/uso do gerador de Transporte, manutenção dos parâmetros `requested_by`, `requested_by_role` e emissor nominal do login, operação existente de upload em `capo-documents`, `registerTransportPdf`, botão de criação de solicitação e gerador do PDF de encerramento. Não foi feita alteração funcional do banco.

**Limites da verificação:** trata-se de conferência estática do GitHub; não afirmar compilação, Vitest, CI, publicação Cloudflare ou teste de PDF real/impresso sem evidência. Necessária homologação operacional: emitir PDF no fluxo Gestor, Administrativo e pedido originado pela Assistência Social; conferir a atribuição nominal nos três casos, paginação da justificativa extensa, alinhamento do texto, visual no navegador e PDF baixado, mantendo separação de produção e `manuteste`. Não modificar fluxos homologados sem novo erro concreto e VERDE.

**Estado:** mudança estética versionada e conferida no código; homologação de emissão/renderização operacional ainda pendente.

---

## 25/11/2026 — VERDE EXECUTADO — Justificativa de Transporte sem limite artificial de 500 caracteres

**Autorização:** Gestora/Titular, após investigação de quatro tentativas HTTP 400 de criação em 25/11 e esclarecimento de que `transport_requests.transport_notes` é do tipo PostgreSQL `text`, autorizou **VERDE** para retirar o limite máximo da justificativa, sem alterar outras rotinas. O mínimo de cinco caracteres permanece obrigatório. O limite físico de armazenamento do PostgreSQL não foi alterado.

**Proteção:** branch de backup anterior `backup/transporte-justificativa-antes-sem-limite-2026-11-25`. Migração versionada na `main` em `supabase/migrations/20261125143000_transport_notes_unlimited.sql`; commit `3dc1347d6493dda9d3972e2ee9004431c7b6a53a`.

**Alteração aplicada no Supabase `fftebavlhbfcrvrtnrld`:** migration `transport_notes_unlimited_20261125` retornou sucesso. Em `create_transport_request_for_interface(uuid,uuid,text)`, validação de 5–500 mudou para apenas mínimo de 5; em `manage_transport_request_for_interface(uuid,text,text,text,text,text)`, a edição posterior de `p_transport_notes` também requer somente mínimo de 5; em `capo_validate_transport_request()`, removido exclusivamente o bloqueio de `new.transport_notes > 500`. As definições efetivamente instaladas foram reutilizadas com substituições exatas via `CREATE OR REPLACE FUNCTION`, preservando o restante do SQL. A interface `src/features/transport/TransportPage.tsx` já não possuía `maxLength` no campo Motivo da solicitação; por isso não houve alteração no frontend.

**Preservações:** não modificar limites de justificativa de cancelamento, endereço de embarque, referência externa ou outros campos que tenham regras independentes. Não alterar fluxo de necessidade ativa, agendamento opcional, Assistência Social, Gestor/Titular, Administrativo Operacional, notificações, PDF, WhatsApp, compartilhamento de documentos, RLS, separação de produção e `manuteste`, dados clínicos ou pacientes.

**Validação estrutural pós-migração (somente leitura):** as três funções mantêm verificação de mínimo de cinco caracteres e não possuem limite de 500 para `transport_notes`; ACL, `SECURITY DEFINER` e `search_path` originais foram preservados; os cinco gatilhos ativos de `public.transport_requests` continuam habilitados; coluna `transport_notes` permanece `text`. A quantidade de solicitações permaneceu em 3, sendo o registro mais recente de 08/10/2026; nenhum pedido foi inserido para teste.

**Limites de evidência e homologação:** não houve teste end-to-end autenticado de criação/edição com justificativa longa, pois não se deve gerar solicitações fictícias no ambiente real. O fluxo operacional completo (Salvar, Confirmar, PDF e WhatsApp) **ainda necessita homologação da Titular**, preferencialmente em `manuteste` isolado. Não declarar cura de outros erros sem evidência; se persistir erro, consultar logs atuais e identificar causa concreta antes de novo VERDE.

**Estado:** migração aplicada, verificações estruturais aprovadas, homologação operacional pendente.

---

## 25/11/2026 — INVESTIGAÇÃO SEM ALTERAÇÃO — solicitação de Transporte não salva após preenchimento da justificativa

**Relato:** a Gestora/Titular informou que o erro de solicitação de Transporte persiste, apesar das manutenções anteriores: ao preencher a justificativa e salvar, a solicitação não é gravada e o fluxo não avança. Solicitou exclusivamente **investigação da causa**, sem VERDE para correção.

**Fontes consultadas:** histórico de Transporte neste Documento Mestre (especialmente mudanças de 24/11); `src/features/transport/TransportPage.tsx` e `src/lib/supabase/rpc.ts` da `main`; definição efetivamente instalada de `public.create_transport_request_for_interface(uuid,uuid,text)`, colunas, constraints e triggers de `public.transport_requests`; logs PostgREST/Edge e PostgreSQL do projeto Supabase `fftebavlhbfcrvrtnrld`.

**Evidência concreta de erro em 25/11 (America/Sao_Paulo):** quatro chamadas `POST /rest/v1/rpc/create_transport_request_for_interface` retornaram **HTTP 400**, às **10:30:06, 10:30:19, 10:31:37 e 10:32:07**, com quatro erros correlatos no PostgreSQL: **`O motivo do transporte deve possuir entre 5 e 500 caracteres.`**. A leitura `get_transport_context_for_interface` respondeu HTTP 200. A tabela `transport_requests` contém apenas três registros históricos, o mais recente de 08/10/2026; nenhum pedido novo foi gravado em 25/11 no levantamento.

**Causa demonstrada para essas quatro tentativas:** falta de correspondência entre a validação de `Motivo da solicitação` na tela e o limite aceito pelo banco. O frontend em `TransportPage.tsx`, seção `createRequest` e botão `Salvar solicitação`, só exige `reason.trim().length >= 5` e **não impede justificativas com mais de 500 caracteres**. A RPC instalada rejeita qualquer texto com comprimento fora de 5–500. As requisições chegaram ao Supabase e foram rejeitadas pela validação, antes do `INSERT`. Como a interface impede enviar texto com menos de cinco caracteres, **excesso de comprimento é a explicação mais provável para os erros concretos observados**, embora os logs consultados não exponham o comprimento exato dos textos enviados. Não atribuir essas tentativas a falha no PDF, falta de função RPC ou falha de conexão.

**Histórico relevante:** a manutenção de 24/11 corrigiu a exigência de agendamento, permitindo pedido genérico, e ampliou permissões e fluxo administrativo; porém não alinhou o tamanho máximo da justificativa na UI com o contrato preexistente de até 500 caracteres. As novas alterações de PDF/links não corrigem uma RPC de criação que rejeita o texto antes de gravar o pedido.

**Solução proposta, PENDENTE DE VERDE:** adicionar validação explícita de **até 500 caracteres** ao campo e ao `createRequest`, com indicação clara de tamanho e orientação visível ao operador; manter integralmente a justificativa digitada caso não passe na validação; preservar RPC, limite do banco, agendamento opcional, permissões Gestor/AO/Assistência Social, notificação, PDF, WhatsApp, isolamento produção/homologação. Testar com 5, 500 e 501 caracteres em homologação isolada e somente após confirmar o sucesso testar o avanço do fluxo completo. Qualquer rejeição restante deverá ser investigada separadamente, sem presumir que todos os problemas tenham a mesma causa.

**Estado:** investigação concluída para as quatro tentativas de 25/11; **sem alteração de código, funções, dados, migrações, registros ou triggers**. Aguarda VERDE expresso antes da intervenção funcional.

---

## 25/11/2026 — VERDE EXECUTADO — CORREÇÃO PONTUAL DA REGRESSÃO DE CONFIRMAÇÕES E REMARCAÇÕES POR LINK

**Autorização:** a Gestora/Titular concedeu VERDE expresso após análise da investigação documental de 25/11 (commit `631c0ef8`). Manutenção delimitada à incompatibilidade entre `notifications.status='resolvida'` e o valor canônico permitido `resolvido`.

**Proteção anterior:** criada a branch GitHub `backup/confirmacoes-antes-status-2026-11-25` antes de qualquer alteração. O arquivo de migração foi versionado na `main`: `supabase/migrations/20261125101000_fix_confirmation_notification_status_capo.sql`, commit `92954eb89e99c36744ec7641996ab80e88e31f96`.

**Confirmação prévia no banco REAL `fftebavlhbfcrvrtnrld`:** `notifications_status_check` permite `pendente`, `visualizado`, `resolvido`. Foi encontrado `status='resolvida'` nos encerramentos de notificações pendentes em cinco funções instaladas: `capo_close_unanswered_on_manual_confirmation()`, `respond_appointment_confirmation_link(text,text)`, `respond_family_psychology_confirmation_link(text,text)`, `rebook_patient_link_cancellation_for_interface(uuid,uuid,timestamp with time zone,text)`, `rebook_family_link_cancellation_for_interface(uuid,timestamp with time zone)`. Outras ocorrências da palavra `resolvida` em telas/chamados técnicos e parâmetros de ação foram preservadas, pois não são o status canônico de `public.notifications`.

**Intervenção mínima:** migração `fix_confirmation_notification_status_capo_20261125` aplicada com sucesso no Supabase. Um bloco SQL verificou a existência e exatamente uma ocorrência de `status='resolvida'` em cada uma dessas cinco funções antes de substituí-la por `status='resolvido'` via `CREATE OR REPLACE FUNCTION` gerado a partir da definição instalada. Não alterou assinatura, lógica de confirmação, prazos dos links, agendamentos, pacientes, notificações existentes, constraints, tabelas, políticas RLS, gatilhos, grants, `SECURITY DEFINER`, `search_path`, controle de isolamento nem UI.

**Verificação posterior no Supabase (somente leitura):** cada uma das cinco funções apresenta zero ocorrências de `status='resolvida'` e uma ocorrência de `status='resolvido'`. Dois gatilhos manuais continuam habilitados: `appointment_previsit_contacts` e `family_psychology_previsit_contacts`. A restrição `notifications_status_check` continua intacta; as ACLs, `SECURITY DEFINER` e `search_path` foram conferidos. As 9 notificações pendentes `appointment_confirmation_unanswered` mantiveram-se pendentes, sem atualização de dados antigos.

**Limite da validação:** confirmada aplicação da migração e consistência estrutural do banco. **Não foram realizados testes operacionais end-to-end em consultas de pacientes reais, nem se declarou sucesso de WhatsApp, clique do link em navegador ou homologação da Titular.** Próximos testes autorizados no fluxo normal: confirmação manual na Home, confirmação por link de paciente e familiar, `não comparecerei` e remarcação, preferencialmente com dados de homologação isolados; depois homologação expressa da Titular. A mera aplicação SQL não prova publicação/deploy da interface.

**Situação:** correção técnica aplicada e verificação estrutural aprovada; homologação operacional ainda pendente. NÃO reconstruir fluxos homologados; reabrir somente com erro concreto e novo VERDE.

---

## 25/11/2026 — INVESTIGAÇÃO SEM ALTERAÇÃO — regressão das confirmações manual e por link

**Relato da Gestora/Titular:** confirmação manual pela agenda da Home não grava; posteriormente informou que o link de confirmação recebido pelo paciente também falha. A Titular registrou que ambos funcionavam anteriormente e solicitou apuração de regressão **antes de qualquer correção**. Em seguida solicitou explicitamente registrar a investigação neste Documento Mestre. **Não houve VERDE para intervenção funcional ou no banco.**

**Escopo da inspeção (somente leitura):** código da Home em `src/features/home/DailyTeamAgendaRows.tsx`, componente público `src/features/agenda/PublicAppointmentConfirmation.tsx`, Edge Function `supabase/functions/appointment-confirmation/index.ts`, migrações pertinentes, funções, restrições e indicadores de `public.notifications` no Supabase do CAPO (projeto `fftebavlhbfcrvrtnrld`); registros de erro PostgreSQL em 25/11/2026. Nenhum paciente ou consulta foi modificado.

**Falha demonstrada no Supabase:** tentativas de confirmação manual executam `register_appointment_previsit_contact_for_interface(uuid,text,text)` e disparam o trigger `capo_close_unanswered_on_manual_confirmation()`, que tenta fazer `UPDATE public.notifications SET status='resolvida'` sobre o aviso pendente `appointment_confirmation_unanswered`. A confirmação pelo link chama `respond_appointment_confirmation_link(text,text)` e também tenta encerrar esse aviso com `status='resolvida'`. O banco atual contém a restrição `notifications_status_check`, que admite apenas `pendente`, `visualizado` e `resolvido`, **não** `resolvida`. Nos logs do PostgreSQL de 25/11 há erros SQLSTATE `23514` na atualização da notificação, com rastreamento das duas rotas (trigger manual e RPC do link). Assim, quando a notificação pendente é atingida, a restrição rejeita a atualização e a operação de confirmação é revertida na transação. A Edge Function `appointment-confirmation` estava listada como `ACTIVE`; o problema **não foi atribuído** ao prazo de validade do link, que permanece inalterado.

**Origem e histórico da regressão:**
- A expressão incompatível `status='resolvida'` já aparece na migração original de confirmação por link `supabase/migrations/20261109150514_appointment_patient_confirmation_links_and_manual_followup.sql` (09/11), e novamente na manutenção `20261118112000_reschedule_notification_original_slot.sql`. Era uma falha latente, acionada apenas quando havia notificação pendente correspondente.
- A migração de **18/11** `supabase/migrations/20261118235940_notification_confirmations_separate_manual_close.sql` adicionou o gatilho `capo_close_unanswered_on_manual_confirmation` nos contatos prévios manuais de pacientes e familiares, utilizando a mesma grafia incompatível. Portanto, **essa manutenção introduziu/ampliou o caminho de falha na confirmação manual**, sem demonstrar quebra universal desde a aplicação.
- Os registros confirmam que o fluxo continuou funcionando em casos sem a notificação pendente. No levantamento de 25/11, houve **9 respostas por link em 23/11** e **10 em 24/11**, mas os logs recentes mostraram tentativas rejeitadas ao encerrar notificação. Na tabela `appointment_confirmation_unanswered`, notificações criadas até 18/11 tinham `resolved_at` preenchido, enquanto as criadas de 22 a 25/11 somavam **9 pendências não resolvidas** no levantamento. Esses números descrevem o estado observado naquele momento e não significam que todas as confirmações falharam.
- Outras migrações de remarcação por link e de notificações também contêm `resolvida`; exigem inspeção pontual das funções **efetivamente instaladas** antes de ajustes, sem assumir que toda ocorrência produz a mesma falha.

**Diagnóstico:** incompatibilidade de **valor do status da notificação**, e não falta da função, bloqueio geral de permissões, problema do botão da Home ou expiração dos links. O gatilho de fechamento automático incluído em 18/11 explica por que a confirmação manual passou a falhar em consultas com alerta pendente. A função do link já continha a incompatibilidade antes disso. O erro PostgreSQL `23514` e o `CHECK` atual foram verificados diretamente no Supabase.

**Proposta técnica para decisão posterior, sem autorização para executar:** alinhar somente os encerramentos de notificações afetados ao valor canônico **`resolvido`**, preservando a restrição atual `notifications_status_check`, os gatilhos de isolamento produção/homologação, os estados de consulta, as mensagens e a lógica de confirmação. Antes da aplicação: inventariar todos os escritores de `public.notifications.status` efetivamente instalados, conferir também Familiar/Cuidador e remarcação por link, proteger a versão anterior e preparar testes focados com erro e sucesso. Depois de eventual **VERDE expresso**, validar confirmação manual na Home e por link, com/sem notificação pendente, e registrar evidências no Documento Mestre.

**Situação:** **investigação concluída, regressão identificada, correção pendente de autorização VERDE.** Nenhum código, dado, constraint, trigger, migração ou Edge Function alterado nesta etapa documental.

---

## 25/11/2026 — HOMOLOGAÇÃO OPERACIONAL APROVADA E ETAPA ENCERRADA: aviso de receita pronta por WhatsApp

**Confirmação expressa da Gestora/Titular:** em 25/11/2026, após a implementação do botão **Avisar paciente — WhatsApp** na etapa administrativa de **Renovação de Receita**, informou **“testado ok pode fechar etapa”**. A etapa foi, portanto, **testada e aprovada operacionalmente pela Titular**, e está **encerrada**.

**Escopo aprovado:** aviso independente do encerramento administrativo, abertura do WhatsApp em um clique com mensagem preparada; escolha entre endereço de atendimento cadastrado do médico e endereço alternativo específico do aviso; manutenção da exigência de confirmação consciente de contato para concluir a receita. O WhatsApp não confirma envio nem conclui automaticamente a solicitação.

**Regra de preservação:** não refazer nem alterar o fluxo homologado sem relato concreto de erro e novo VERDE da Titular. A branch de restauração `backup/receita-antes-aviso-whatsapp-2026-11-25` permanece guardada. Nenhuma alteração funcional, SQL ou de dados nesta homologação documental.

**Evidência e limite:** homologação baseada no teste operacional confirmado pela Titular. Não confundir com execução independente de testes automatizados ou auditoria externa, que não foram afirmadas.

---

## 25/11/2026 — VERDE: WhatsApp independente para aviso de receita pronta no Administrativo

**Relato e decisão da Titular:** na tela de Detalhes da Renovação de Receita, status `Aguardando processamento administrativo`, a receita já foi marcada como pronta pelo Clínico Geral e foi informado um local de retirada. A Titular solicitou botão `Avisar paciente — WhatsApp` visível nesse momento, com **um único clique abrindo automaticamente a aba de WhatsApp do CAPO e preenchendo a mensagem**. O aviso deve ser **independente** de concluir a receita e da confirmação `Paciente contatado/orientado`. Endereço cadastrado do médico fica marcado por padrão; operador pode escolher `Outro endereço de retirada` e digitar local alternativo **somente para o aviso**, sem modificar o cadastro original.

**Preservação:** criada a branch `backup/receita-antes-aviso-whatsapp-2026-11-25`, apontando para `bfdab2e0e314b478a92728d75029e5b16ef2fca3`. Reversão deve atingir apenas os arquivos/trechos desta manutenção, preservando correções posteriores e o fluxo médico/administrativo já homologado.

**Implementação cirúrgica no GitHub `main`:**
- `src/features/renewals/RenewalPrescriptionPage.tsx`: na etapa administrativa, exclusivamente se `getPrescriptionRenewalOperationalContext` confirmar `medical_outcome='renewed'`, mostra seleção de endereço cadastrado do profissional via RPC já existente `getProfessionalCareLocation(doctor_id)`, ou endereço alternativo digitado localmente. Ao clicar no botão, usa `reserveCapoWhatsAppTab` de forma síncrona para reservar/reutilizar a aba, consulta o telefone permitido com `getPatientContact(patient_id)` e navega para `web.whatsapp.com/send` com mensagem preenchida incluindo paciente, nome do médico e especialidade Clínica Geral, local indicado pelo médico, endereço escolhido e assinatura do login. Se endereço/telefone faltar, não envia nem inventa dados, mostra orientação. WhatsApp exige envio manual. Não chama RPC de alteração da renovação, não conclui, não marca contato nem duplica notificação. Commits `e0199055d3c5664affa6c04afc5830f7d16d741a` e `7bf19260c98079b3dd75ad753c7c140bfebd54ee`.
- `src/features/renewals/renewal-prescription-page.css`: CSS pontual para seleção de endereço e botão responsivos, preservando os outros módulos — commit `8bcb56f98e5e555e2c40dc0b2f179d845d75af5f`.
- `tests/unit/renewal-prescription-page.test.tsx`: casos de regressão que verificam abertura e texto do WhatsApp no endereço cadastrado ou alternativo e ausência de conclusão administrativa/checkbox automático; mocks das consultas de endereço e contato — commit `6abf042acda498d972780c7cd4b35055a5443d2c`.

**Limites e pendências de homologação:** implementação versionada no GitHub, sem alteração de banco, dados assistenciais, Auth, permissões, decisão médica ou conclusão administrativa. A criação dos testes **não implica execução Vitest**. A publicação Cloudflare e o teste real da abertura do WhatsApp e do endereço do médico em contexto autorizado ainda precisam ser confirmados no navegador pela Titular; não declarar produção homologada nesta etapa.

---

## 24/11/2026 — APROVAÇÃO VISUAL DA TITULAR: logomarca CAPO com efeito 3D

**Manifestação expressa da Titular:** após a implementação do efeito de alto-relevo 3D na logomarca, respondeu **"perfeito, pode registrar"**. Fica registrada a **aprovação do resultado visual da logomarca**, para a tela de login e os menus laterais dos perfis abrangidos pela manutenção anterior.

**Decisão de continuidade:** preservar o acabamento aprovado da logomarca; não substituir o arquivo original nem alterar proporções, cores, dimensões ou posicionamento. Novas mudanças nesse efeito somente mediante novo relato e autorização expressa VERDE. Mantido o backup reversível `backup/logo-antes-relevo-3d-2026-11-24`.

**Limites do registro:** esta é a aprovação visual informada pela Titular; não representa comprovação de testes automatizados, inspeção individual de todos os perfis ou publicação no Cloudflare, que não foram verificados nesta etapa. Nenhuma alteração adicional em CSS, código funcional, dados ou banco.

---

## 24/11/2026 — VERDE: alto-relevo 3D somente na logomarca CAPO do login e menus laterais

**Determinação da Titular:** aplicar sensação de logomarca saindo da tela, em 3D elegante e estático, preservando a própria imagem, as cores, proporções e posicionamento. Abrange login, Gestor/Titular e todos os perfis que utilizam o menu lateral padrão (inclusive o modelo genérico de novos profissionais). Sem alterar os fundos, acessos rápidos, formulários, demais elementos ou funcionalidades.

**Backup reversível:** criada e confirmada a branch `backup/logo-antes-relevo-3d-2026-11-24` apontando para o estado anterior `c3cb07b5e258537c921fa12831501c3bf3d9a503`. Para reverter a mudança, remover somente os três blocos CSS novos e preservar commits posteriores.

**Implementação somente CSS no GitHub `main`:** aplicação de `filter: drop-shadow(...)` em três camadas de profundidade e `transform: translateY(-2px)` sobre a imagem original `/assets/capo-logo.jpg`. Sem substituir arquivo ou alterar HTML/React, altura, largura, cores ou proporção:
- `src/components/auth/access-gate.css`, seletor `.login-wrap .auth-logo` — commit `0644bce6eb6860e414733643bfe0f3a5feb99408`.
- `src/components/shell/app-shell.css`, seletor `.app-brand img[src="/assets/capo-logo.jpg"]` — commit `9baa66ed79226243abda3ca36c50d28dd504785d`.
- `src/features/gestor/gestor.css`, seletor `.gestor-brand img[src="/assets/capo-logo.jpg"]` — commit `5841dfbdf23bfd073ff7c8fa9e584e8f87c99027`.

**Validação:** alterações versionadas, sem alterações de banco, credenciais, regras ou rotinas. Não há comprovação nesta etapa de publicação Cloudflare, execução de testes automatizados ou verificação visual em desktop/mobile; homologação da Titular pendente.

---

## 24/11/2026 — VERDE: concluir padronização 3D dos atalhos da Assistência Social e do Painel Técnico

**Verificação precedente:** os atalhos coloridos dos componentes gerais do Gestor, Home e modelo profissional já possuíam o acabamento 3D, mas a Assistência Social (`.social-quick-card`) e o Painel Técnico (`.technical-quick-card`) utilizavam CSS próprio ainda sem o relevo aprovado. A Titular concedeu VERDE para completar **somente esses botões**, sem linhas de borda nem outras mudanças.

**Backup desta etapa:** branch `backup/atalhos-social-tecnico-antes-3d-2026-11-24` criada a partir do commit `4f3b212c80e3782d643cc501f95dd5a4e5a45565`. Reversão, se solicitada, deve remover somente os seletores desta etapa e preservar o restante das manutenções.

**Alterações em GitHub `main`:**
- `src/features/social/social-page.css`: regras específicas para `.social-quick-access.home-profile-standard .social-quick-card`, removendo a borda e aplicando relevo discreto por sombra e elevação no hover (commit `05c36a909c71ec9abe952be7777e7022c06325b9`).
- `src/features/technical/technical-page.css`: regras específicas para `.technical-page .technical-quick-grid .technical-quick-card`, com o mesmo relevo e sem contornos; o indicador do item ativo do Painel Técnico usa sombra reforçada sem a antiga linha de outline, preservando identificação visual do módulo ativo (commit `7c79a8672bea2f5121d5d35162a3adba4329cb2a`).
- Respeitados ponteiro hover e preferência `prefers-reduced-motion`; estados de foco receberam sombra perceptível. Fundo degradê, cartões não pertencentes aos atalhos, cores, fontes, ícones, tamanho, posição, funcionalidade, permissões e dados permanecem inalterados.

**Status:** alterações de CSS versionadas; sem migração ou modificações no banco. Publicação Cloudflare, testes automatizados e homologação visual de perfis em desktop/mobile não comprovados nesta etapa.

---

## 24/11/2026 — VERDE: efeito 3D discreto somente nos botões coloridos dos Acessos rápidos, sem bordas

**Determinação da Titular:** após aprovação do fundo degradê, manter o fundo exatamente como está (a retirada do branco já foi realizada). Alterar **apenas os botões coloridos dos Acessos rápidos**, com sombra/relevo 3D suave, **sem linha de borda ou contorno**. Não modificar outros botões, cartões comuns, formulários, menus, fontes, cores institucionais, ícones, tamanhos, posições, funções, agendas, permissões ou dados.

**Preservação reversível:** antes da manutenção, criada a branch `backup/atalhos-antes-relevo-3d-2026-11-24` no commit `226f7e16b97ac9c0779bcdf3f61da0f8997b0a08`. Branches anteriores `backup/visual-antes-mudanca-fundo-2026-11-24` e `backup/fundo-degrade-suave-antes-reforco-2026-11-24` permanecem disponíveis. Uma eventual regressão visual deverá reverter **somente os seletores adicionados nesta manutenção**, preservando todas as demais mudanças posteriores.

**Implementação exclusivamente CSS:** `src/features/gestor/gestor.css` (commit `abcb40694ea64fb3489ee92205f38d72cd8d60df`) adiciona relevo por `box-shadow`, remove somente a borda dos atalhos `.gestor-dashboard .gestor-quick-grid .gestor-quick-card`, e aplica elevação discreta ao hover em dispositivos com ponteiro. `src/features/home/home-page.css` (commit `846ad4f7fbcf34dc51f2809eab3e2e1f75f4c89f`) faz o equivalente somente nos `.home-profile-card.quick-*` coloridos das demais Homes. Estados de foco preservam destaque visual por sombra, sem linha de contorno; movimento desativado quando `prefers-reduced-motion: reduce`. Nenhuma regra de fundo da página foi alterada.

**Validação e limites:** alterações versionadas no GitHub `main`. Publicação no Cloudflare, execução de testes automatizados e homologação visual desktop/mobile pela Titular ainda não comprovadas nesta etapa. Não houve alteração no Supabase, no banco, em usuários ou em registros clínicos.

---

## 24/11/2026 — VERDE: reforço de visibilidade do degradê exclusivamente no fundo das telas internas (reversível)

**Relato da Titular:** após a primeira mudança de fundo, as cores da tela de login ficaram visíveis principalmente na parte inferior; o restante da Home permaneceu visualmente branco. A Titular autorizou expressamente reforçar o degradê e conservar a possibilidade de regressão visual se não gostar do resultado.

**Restauração protegida:** antes da segunda alteração, criada a branch `backup/fundo-degrade-suave-antes-reforco-2026-11-24`, apontando para `e02986d6da72ad2896200dd3788af9aa1fee9995`, preservando o estado integral imediatamente anterior ao reforço. A branch original `backup/visual-antes-mudanca-fundo-2026-11-24` continua protegendo o visual anterior à primeira mudança. Se a Titular solicitar retorno, reverter **somente as regras de background alteradas**, sem sobrescrever outras manutenções posteriores.

**Escopo CSS mínimo, sem alteração estrutural:** em `src/styles/global.css`, alterado somente `background` do seletor `html` para distribuir melhor as mesmas cores azul, rosa, amarelo e verde com transparência moderada nas regiões central, superior e inferior; commit `1902661f8d11fde13ec6e1e02424ce027cf1793a`. Em `src/features/gestor/gestor.css`, alterado somente `background` da regra `.gestor-shell` para o mesmo padrão; commit `d3d8eb7cfee6bbe94087fa538444890d55cbf331`. Quadros brancos, superfícies, bordas, botões, cabeçalho, sidebar, login, telas clínicas, permissões, dados e funções não alterados.

**Validação:** alteração CSS versionada; aprovação visual operacional pela Titular e confirmação de publicação Cloudflare pendentes. Sem mudança de banco, contas ou pacientes; nenhum teste destrutivo.

---

## 24/11/2026 — VERDE: somente fundo interno com degradê da tela de login (reversível)

**Solicitação e autorização:** a Titular apresentou imagens da Home do Gestor e da tela de login; autorizou expressamente **somente o fundo** das telas internas, reproduzindo o degradê já existente na tela de login. Quadros, cartões, bordas, menus, cabeçalhos, formulários, tipografia, funcionalidades e dados não podem sofrer alterações por esta manutenção.

**Ponto de restauração anterior à mudança:** branch GitHub `backup/visual-antes-mudanca-fundo-2026-11-24` criada e confirmada apontando para o commit `cf219da3de83c675de8af1d37255deb3945aaa1b`. A restauração, se solicitada, deve reverter pontualmente **apenas os fundos modificados**, preservando quaisquer alterações posteriores e não desfazendo outras funcionalidades.

**Alteração pontual no GitHub `main`:** `src/styles/global.css` — substituição exclusivamente do `background` do seletor `html` pelo mesmo conjunto de gradientes `radial-gradient` azul, rosa, amarelo, verde e `linear-gradient` branco da regra original `.login-wrap` de `src/components/auth/access-gate.css`; commit `f9e58abc7f375124d06d1f693489dd1880110466`. `src/features/gestor/gestor.css` — substituição exclusivamente do `background` da regra `.gestor-shell` pelo mesmo conjunto de gradientes; commit `f2d5239dbccbb7ce2d768e48451fed94664d552e`. A tela de login e os componentes existentes não foram alterados.

**Limites e validação:** somente CSS de fundo; sem migrações, banco, contas, dados assistenciais, RLS ou APIs. Cópia do estado anterior preservada. Teste visual em desktop/mobile, confirmação de publicação Cloudflare e homologação operacional pela Titular pendentes; não declarar testado/homologado previamente.

---

## 24/11/2026 — VERDE: recuperação de senha por link, sem tela de código após envio

**Relato e autorização da Titular:** o e-mail de recuperação já enviava link válido que levava diretamente à tela de definição de nova senha. A interface, porém, apresentava indevidamente `Confirmar código de recuperação` logo após enviar o e-mail. A Titular determinou manter exclusivamente o link e concedeu **VERDE**.

**Correção pontual no GitHub `main`:** `src/features/access/access-context.tsx` passa a apresentar a tela `email-sent` existente após `resetPasswordForEmail` bem-sucedido, com orientação para abrir o link enviado e verificar a pasta de spam; `src/components/auth/AccessGate.tsx` identifica a tela como `Link de recuperação solicitado`; `tests/unit/access-flow.test.tsx` verifica a orientação pelo link, a ausência do campo de código e a navegação de retorno ao login. Commits `f31a522336b2671382abf3660508ec727e0f8e9a`, `76c7a0ace61075decc86ff7493bd7f31a12ad36f` e `5f6cfa9436c4dc9cf4e3927f73fb795688ffb915`.

**Preservação:** não alterados o `resetPasswordForEmail`, o link/token gerado pelo Supabase, o tratamento do evento `PASSWORD_RECOVERY`, a validação de sessão, a alteração de senha, o fluxo de primeiro acesso, MFA, RLS, Edge Functions, banco de dados ou contas existentes. O componente antigo de código permanece no código-fonte sem navegação a partir do envio; a única correção autorizada foi o comportamento de pós-envio.

**Validação:** commits de código e teste versionados. Execução automatizada e confirmação de publicação Cloudflare ainda não comprovadas nesta etapa; homologação operacional pela Titular pendente.

---

## 24/11/2026 — HOMOLOGADO PELA TITULAR — Encerramento administrativo Aguardando início

**Confirmação operacional expressa da Titular:** “utilizado ok testado”. A Titular informa que utilizou e testou o fluxo de **Encerramento administrativo — Aguardando início**, introduzido na manutenção imediatamente abaixo, e o aprovou.

**Status da frente: OK — TESTADO PELA TITULAR / HOMOLOGADO / ENCERRADO.** Fica preservada a regra autorizada: cadastro CAPO mantido ativo, identificação amarela de espera no cadastro, ciclo encerrado administrativamente com histórico, sem contar o paciente como ativo em acompanhamento nos indicadores e relatórios; retorno futuro por novo ciclo sem novo cadastro, respeitando as verificações canônicas. A aprovação de uso foi dada pela Titular; **não afirmar que CI, suíte automatizada ou todas as situações de borda foram testadas** sem evidência específica.

**Regra de estabilidade e continuidade:** não refatorar, reconstruir ou alterar preventivamente esta funcionalidade homologada. Somente reabrir se houver divergência concreta relatada e após novo **VERDE**, com correção pontual e cirúrgica, sem regressão nos demais tipos de encerramento, cadastro, relatórios, Oferta CAPO, agenda ou isolamento de homologação.

**Mudança nesta etapa:** apenas atualização do Documento Mestre de Auditoria. Sem alteração de código funcional, banco ou dados dos pacientes.

---

## 24/11/2026 — VERDE: encerramento administrativo de Oferta CAPO aceita, acompanhamento não iniciado (cadastro AMARELO)

**Solicitação e autorização da Titular:** pessoa que ACEITOU a Oferta CAPO e decidiu AGUARDAR antes de iniciar atendimentos deve poder ter **Encerramento Administrativo — Aguardando início** no módulo `Encerramentos / Ciclos CAPO`. **Não inativar cadastro**, preservar nº CAPO, aceite da Oferta CAPO e histórico; apresentar marcador visual **amarelo** “Aguardando início” no cadastro; separar a pessoa dos **ativos em acompanhamento** nos indicadores e relatórios. Futuro ingresso usa fluxo já existente `open_return_care_cycle_for_interface`, sem novo cadastro. VERDE explícito recebido.

**Auditoria prévia:** `patients.status` (cadastro) é separado de `patient_care_cycles.status` (ciclo). RPC `finalize_care_cycle_for_interface` já exige encerramento de especialidades, portanto não se deve adulterá-la ou confundir ausência de início com alta profissional. `patient_care_cycle_specialties` já prevê `resolution_type='operational_withdrawal'`. `get_home_patient_status_counts_for_interface` considerava como “ativo” qualquer cadastro `status='ativo'` fora da fila de resposta; `get_reports_dashboard_for_interface` também incluía todos os cadastros ativos em `patients.active_current`; ambas precisaram separação. Foi mantido o fluxo original de encerramento/alta profissional e óbito.

**Implementação no Supabase:** 
1. Migration `administrative_closure_accepted_offer_waiting_start_20261124` aplicada. Criada `patient_care_cycle_waiting_start` com ciclo, paciente, justificativa, data/hora, autor; RLS habilitada, sem grants diretos à tabela. Criadas RPCs protegidas `close_unstarted_accepted_care_cycle_for_interface(p_patient_id,p_reason)` e `get_patient_waiting_start_for_interface(p_patient_id)`; restrição adicional de vínculo para leitura por profissional aplicada por migration `restrict_waiting_start_read_to_professional_patient_link_20261124`. As RPCs exigem sessão, termo, conta e papel; a escrita é exclusiva do Gestor/Titular e Administrativo Operacional, com isolamento do contexto via `capo_assert_patient_write_context`.
2. A escrita exige paciente vivo e `patients.status='ativo'`, ciclo ativo com `opening_type='initial_acceptance'` e aceite da Oferta CAPO previamente registrado em `patient_active_searches`. BLOQUEIA quando não há ciclo, há consulta agendada/confirmada/realizada/falta ou outra não cancelada/remarcada, existe encerramento profissional para o ciclo ou especialidade já com status diferente de `ativa`. Assim, nenhuma atividade assistencial pode ser mascarada como desistência antes de iniciar. A operação é transacional: cria registro de espera, encerra especialidades ainda ativas com `operational_withdrawal` (quando existentes) e encerra o ciclo com data/hora; **não atualiza `patients.status`**. Registros anteriores continuam auditáveis.
3. Migration `exclude_waiting_start_from_active_home_and_reports_20261124` aplicada: consulta central `get_home_patient_status_counts_for_interface` acrescenta categoria `awaiting_start`, a retira de `active` e `awaiting_response`, mantém total de cadastrados; `get_reports_dashboard_for_interface` exclui pacientes com esse encerramento e sem novo ciclo aberto de `patients.active_current`, mas preserva `total_current`. Um novo ciclo aberto faz cessar a classificação amarela automaticamente. Outros indicadores assistenciais de produções históricas (consultas realizadas, etc.) não são apagados.
4. SQL reproduzido/versionado na branch `main` em `supabase/migrations/20261124234500_administrative_accepted_offer_waiting_start.sql` commit `da881b4e7909a2cacbd265078c1b95a10375cbf1`; `supabase/migrations/20261124235000_waiting_start_home_reports_separation.sql` commit `09c1c49618788e71ba3a59e49a30ff41bd6910cc`.

**Frontend GitHub main:**
- `src/features/closures/closures-integration.ts` commit `c41db5fe9ce7a1285b19017a02559b536affa7c4`: integração da RPC com tratamento de erro.
- `src/features/closures/ClosuresPage.tsx` commit `1b87ebd5b3583ba7fab017283febc35c2a97f2bb`: quadro administrativo próprio com busca real de paciente, seleção, motivo preenchido editável e botão de confirmação; mantém os encerramentos por especialidade e retorno existentes. A RPC faz todas as verificações e só conclui se for elegível.
- `src/features/patients/PatientsPage.tsx` commit `c18ca559dc51c63b4655f142274eb1b5a4d4a508`: no cadastro selecionado, consulta segura da situação `waiting_start`; troca rótulo apenas na apresentação para “Aguardando início · Cadastro mantido” quando cadastro real está ativo e ciclo de espera confirmado. CSS amarelo pontual `src/features/patients/patients-page.css` commit `e32f0424b7744abb3b494e82c8f0d30f876d7e9f`. Não modifica `patients.status`.
- `src/features/gestor/GestorHomeSnapshots.tsx` commit `09036520efe49db91d7ba80ab3c01911ece30f68`: cartão “Aguardando início” separado dos pacientes ativos/aguardando resposta, com explicação.
- Teste de contrato `tests/unit/administrative-waiting-start-closure.test.ts` commits `91326db15f20c2e8159c1b1fb6b6d4a07a32e863` e `e9d6065a42ba4ab55d991ac4b4e3fc162cca8d32`: sucesso condicionado à confirmação de banco e propagação de erro, sem manipular cadastro por frontend.

**Verificação realizada:** migrações retornaram `success`; duas novas RPCs com EXECUTE para `authenticated`, negado para `anon`; RLS da tabela habilitada; `patient_care_cycle_waiting_start` com **zero registros** imediatamente após implantação, ou seja, nenhum paciente real/homologação encerrado como parte desta manutenção. As funções de indicadores e relatório foram substituídas preservando sua lógica original fora da classificação `aguardando_inicio`.

**Pendente de homologação real:** build/Vitest/CI, publicação Cloudflare, conferência visual desktop/mobile em todos os perfis autorizados; cenário completo de oferta aceita + consulta ainda ativa deve ser bloqueado até regularização; consulta concluída deve bloquear; consulta cancelada sem atendimento deve permitir a conclusão somente se as demais condições forem satisfeitas; cadastro deve permanecer `ativo` com rótulo amarelo, pessoa excluída do contador de acompanhamento ativo e presente nos cadastrados; novo ciclo de retorno elimina a classificação de espera sem apagar o histórico. Não declarar homologado por teste que não ocorreu. Aguardar relato de teste da Titular.

---

## 24/11/2026 — ENCERRAMENTO / OK: Aniversariantes em todas as Homes — homologação pela Titular

**Confirmação expressa da Titular:** “Já foi homologada pode encerrar como ok porém nenhum aniversário no mês mas na home já mudou agora se houver divergência manutenção pontual”.

**Status:** **OK — HOMOLOGADO E ENCERRADO PELA TITULAR** quanto à apresentação da Home conforme a regra autorizada: pacientes aniversariantes apenas do dia e aniversariantes da equipe CAPO do mês, abrangendo todos os perfis cujas Homes já possuem o painel, preservando localização, permissões e isolamento. A Titular confirmou ter observado na Home a alteração de apresentação após a implementação técnica descrita na entrada anterior.

**Limite da homologação observado:** não havia aniversariantes no mês na ocasião; portanto a lista mensal preenchida, a ordenação dos integrantes e o marcador “Aniversário hoje” **não foram validados com dados reais pela Titular**. Isso não impede o encerramento autorizado, mas deve permanecer explícito para auditoria. Não registrar teste inexistente, nem alterar nascimentos ou criar registros fictícios para completar a verificação.

**Regra de continuidade:** frente **ENCERRADA**. Não realizar novas mudanças preventivas, refatoração ou reconstrução do módulo. Reabrir **exclusivamente caso apareça divergência concreta** na listagem, permissões, apresentação, rolagem, mudança de dia/mês ou comportamento de um perfil, mediante nova autorização **VERDE** e manutenção cirúrgica sem regressões.

---

## 24/11/2026 — VERDE: aniversariantes da equipe mensal e pacientes diariamente em TODAS as Homes

**Solicitação e autorização:** Titular corrigiu escopo original: o painel de aniversariantes existe nas Homes de vários perfis; a alteração não é exclusiva da Home Gestor/Titular. VERDE expresso para que os pacientes permaneçam como aniversariantes **somente do dia** (fuso America/Sao_Paulo) e a equipe CAPO exiba **todos os aniversariantes do mês corrente**, inclusive datas já passadas naquele mês e datas futuras; ordenar por dia crescente, mostrar dia/mês, nome e função e distinguir discretamente quando o aniversário da equipe é hoje. Atualização automaticamente conforme a data de referência retornada do Supabase, sem data de nascimento completa, dados fictícios ou novos painéis extensos. Preservar painel no lugar homologado e regras de permissões/isolamento.

**Fontes consultadas:** Especificação Estrutural da Interface 12/09/2026 (regras por perfil e backend como autoridade); Matriz Funcional 12/09/2026 (Home aniversariantes de pacientes e equipe), `TAREFA_05_ANIVERSARIANTES.md` (contrato seguro, escopo por papel, `patients.birth_date` e `professionals.birth_date`), este Documento Mestre (Home preservada por perfil), RPC física e componentes reais do GitHub `main`.

**Supabase:** migration `birthdays_team_month_patients_day_all_profiles_20261124` aplicada com sucesso. A RPC existente `get_birthdays_for_interface()` foi modificada cirurgicamente somente na seleção **da equipe**: remove comparação com o dia corrente, mantém comparação do mês, perfil ativo, `capo_professional_is_production` já existente, demais autorizações e isolamento do paciente; ordena `team` por dia de nascimento crescente e nome; acrescenta apenas `birthday_day` numérico (não fornece nascimento completo, idade ou telefone). A consulta **de pacientes permanece integralmente inalterada** (dia/mês atuais, vivo/ativo, visibilidade no contexto, atuação própria do profissional). Permissões existentes permanecem preservadas. Migration SQL versionada em `supabase/migrations/20261124230000_birthdays_team_month_patients_day_all_profiles.sql`, commit `c47bbf0d7303c5cc74c78d21d7cff233fa94336c`.

**Interface em todas as Homes que usam aniversariantes:** `src/lib/supabase/rpc.ts` passa a interpretar `birthday_day`, preservando o restante do contrato (commit `2f007aaec3d95cd75d8cc57d77260d4cb16bca3e`). Novo componente compartilhado `src/components/birthdays/TeamMonthlyBirthdays.tsx` (commit `7d1fd85ec9285c37aad762fe1a990ab9521bd05a`, CSS compacto com rolagem interna commits `7e2adcc31d187c7026dfa307ffccbc29bd3e2aa8` e `25186c62a1a5a1072fab584d09a082adc226f5bf`) recebe os integrantes do mês e a data do banco, mostra DD/MM, nome e função; não altera hierarquia nem posição dos painéis.
- `src/components/birthdays/BirthdayPanel.tsx` (commit `ce7d2eca2e9b9c0a40ef19544efab222777cf80c`), consumido por Coordenação, Assistência Social e demais perfis assistenciais.
- `src/features/home/HomePage.tsx` (commit `f1fa187c2acbca531727f0a0844b3576d9c660cd`): Home comum e AO.
- `src/features/gestor/GestorDashboard.tsx` (commit `f3d37f3956c7df0cf5621f0f6d1ee7651d914ccb`): Gestor/Titular; preserva WhatsApp do paciente no dia e posição dos avisos de manutenção.
- `src/features/nutrition/NutritionPage.tsx` (commit `a24e5da6a3d29fc4292f610d54fde04b0a3b705a`): Nutrição; preserva navegação da agenda para tela própria de planejamento alimentar.
- Títulos atualizados em `AssistentialPage.tsx`, `SocialPage.tsx` e `CoordinationDashboard.tsx` (commits `dd8e47b00b031c78ebf3c24adf9e05d2e4a86f0f`, `24a22d1f20fde2f743fc3ce3a457fe55c7590c21`, `9793d5cdc9af82358505610cafe8fcbfccb9dcc7`), deixando explícita a divisão Pacientes Hoje / Equipe no Mês.

**Testes versionados, mas execução ainda não confirmada:** `tests/unit/supabase-rpc.test.ts` (commit `1da9b33ffba3d42264d818d2d97653cbec487b2b`) testa novo campo; `tests/unit/team-monthly-birthdays.test.ts` (commit `b284a6a6cd4fa4d05419876918fff8a559482c5f`) testa data mensal e marcador do dia; asserções de títulos adaptadas em `App.test.tsx`, `all-routes-smoke.test.tsx`, `social-page.test.tsx` (commits `8bd9a9636a1b0276e76940565b3ba7a13df7df49`, `97cd22e9f12c09ea137c410b9adb6c3ae289ef2d`, `707282af07ea242151a02fa42fe927e0743fc9bd`).

**Verificação técnica:** RPC em produção lida novamente e verificados filtros: `patients` permanece no dia/mês; `team` somente mês, com `birthday_day` e sem birth_date integral. Função disponível para `authenticated` e vedada a `anon` (confirmação ACL). Nenhum dado real ou de manutenção foi gravado em tabelas para teste. **CI/build, publicação no Cloudflare e testes autenticados nas Homes desktop/mobile não foram confirmados nesta execução**; homologação real pendente. Conferir a troca automática de dia e mês com sessão contínua, listagens por papel e escopo de homologação, visibilidade do mês e compactação mobile sem alongar a Home.

---

## 24/11/2026 — VERDE: inverter a ordem dos painéis na Home Gestor/Titular

**Solicitação aprovada:** mostrar **Avisos de Manutenção** acima de **Atividades Recentes** na Home do Gestor/Titular, inclusive em telas móveis. Manutenção exclusivamente visual, sem alterar conteúdo, notificações, permissões ou comportamento dos painéis.

**Implementação:** em `src/features/gestor/GestorDashboard.tsx`, a ordem de renderização passou de `<AuditRecentActivities /><MaintenanceNoticeBoard />` para `<MaintenanceNoticeBoard /><AuditRecentActivities />`. Commit `6b1588b1a7a8fd5056596750ae35d0ee3c3d93c8` na branch `main`. Nenhum outro componente ou banco foi modificado.

**Verificação:** alteração localizada confirmada pelo retorno do GitHub. Publicação no Cloudflare e inspeção visual autenticada (desktop/mobile) **não confirmadas nesta execução**; aguardam homologação da Titular.

---

## 24/11/2026 — VERDE: Cancelamentos do dia na Home dos profissionais — Cancelada x Remarcada

**Aprovação da Titular:** exibir somente cancelamentos cuja **data original da consulta corresponda ao dia atual na timezone America/Sao_Paulo**, abaixo dos Faltosos, em todos os perfis profissionais que já utilizam o painel canônico. Quando o paciente não possui nova consulta vinculada, mostrar **Cancelada**, horário original, motivo e **Sem nova consulta agendada**. Quando existe um sucessor válido vinculado ao agendamento cancelado, mostrar **Remarcada**, horário e motivo originais e a **data/hora da nova consulta**. Não duplicar registros, não apagar o original e não listar cancelamentos de dias anteriores/futuros na Home de hoje. O histórico e as agendas já homologados devem permanecer intocados.

**Situação confirmada antes do VERDE:** a RPC original `get_my_daily_appointment_cancellations_for_interface(p_date)` já filtrava `attendance_status='cancelado'`, profissional autenticado/contexto e data original do dia; `ProfessionalDailyCancellations.tsx` já aparecia na Home com atualização ao foco/visibilidade e a cada 30 segundos. A lista mostrava hora, paciente, motivo, data de cancelamento e autor, mas **não diferenciava se houve remarcação vinculada**. Não houve necessidade de alterar a estrutura de agenda, pacientes, notificações ou remarcações.

**Implementação cirúrgica:** 
- Supabase: aplicada com sucesso a migration `professional_daily_cancelled_or_rescheduled_labels_20261124`, função **read-only** `public.get_my_daily_appointment_cancellations_detailed_for_interface(p_date)`. Preserva a RPC anterior intacta, checa sessão ativa, termo, papel profissional, contexto de paciente e profissional, data original, e acrescenta `cancellation_status` e `new_appointment_date`. A nova data é obtida **somente** se existir sucessor de fato vinculado por `rescheduled_from_id`, mesmo paciente e profissional, e status não cancelado/remarcado; usa `LEFT JOIN LATERAL ... LIMIT 1` para impedir duplicidade. Não cria correspondências por nomes/data aproximados nem altera qualquer registro. Permissões: EXECUTE para `authenticated`, não para `anon`; controle de perfil continua na RPC. SQL versionado na branch `main` em `supabase/migrations/20261124220000_professional_daily_cancellation_status_presentation.sql`, commit `6a480c2a0de58f350c161a0a241fff0a44990de2`.
- UI: `src/features/agenda/ProfessionalDailyCancellations.tsx`, commit `10dc17c90829e5cadb4a6ad8cfeaabd47fa4b681`, consome a leitura enriquecida, exibe rótulo **Cancelada** ou **Remarcada**, motivo e horário originais, informação da nova data quando houver e texto **Sem nova consulta agendada** sem sucessor. Não move o painel nem altera outros componentes. `src/features/agenda/professional-cancellations.css`, commit `892afb24667245b26c0211fdc5096b6e6eaa239e`: etiquetas compactas e responsivas. `tests/unit/professional-home-cancellations.test.ts`, commit `6292bc922341d065ad221dcf5eecf4d243ab6cb5`: casos acrescentados para cancelamento simples e remarcação.
- Verificação de banco: `pg_proc` confirmou RPC nova, filtro por dia/status/contexto, EXECUTE para `authenticated` e NÃO para `anon`. Nenhuma consulta real ou fictícia foi modificada/criada para teste.

**Status:** código GitHub `main` e migration Supabase implementados. **Não há comprovação de build/teste automatizado, publicação Cloudflare ou teste operacional no login profissional em desktop/mobile**; portanto requer homologação da Titular. Confirmar em `manuteste` que cada perfil profissional enxerga apenas cancelamentos da data original de hoje; um registro `cancelado` sem sucessor exibe `Cancelada`, e com sucessor comprovado exibe `Remarcada` com nova data. Validar que outros dias permanecem no histórico, sem duplicidade, e que atualização automática/foco continua.

---

## 24/11/2026 — VERDE: correção cirúrgica da remarcação por link sem pendência residual

**Relato e investigação (somente leitura antes do VERDE):** quando o paciente selecionava “Não poderei comparecer” no link, a consulta original era cancelada, mas a Home Gestor/Titular e AO mantinha “Remarcação solicitada” mesmo após agendamento de nova data. O fluxo JÁ EXISTIA e não deveria ser reconstruído. A função `respond_appointment_confirmation_link` já altera a consulta original para `cancelado` e cria `notifications.appointment_patient_reschedule`; a RPC geral `reschedule_appointment_for_interface` aceita apenas `agendado`, `confirmado` ou `faltou`, não aceita o cancelamento pelo link. A navegação `patient_link_cancellation` em `AgendaPage.tsx` abria `createAppointment` comum, gravando a consulta com `operational_origin='cancelamento_link_paciente'` sem `rescheduled_from_id` e sem concluir a notificação. A rotina de Home `get_home_link_reschedule_for_interface` já depende da notificação não resolvida e de sucessor ativo vinculado, confirmando a lacuna.

**Registros investigados antes da alteração:** seis notificações de paciente pelo link ainda pendentes, seis consultas originais canceladas e dez agendamentos gerais com origem `cancelamento_link_paciente`. Em cinco das seis pendências existem novas consultas **possivelmente relacionadas** do mesmo paciente/profissional após o aviso; isso **não prova** que cada uma corresponde a uma remarcação específica porque o vínculo histórico não foi gravado. Portanto **não encerrar automaticamente nenhum registro preexistente sem correspondência documental exata**, preservando auditoria, isolamento e dados reais. Nenhum dado real ou de `manuteste` foi modificado nesta correção.

**VERDE expresso autorizado para a ligação já planejada. Supabase:** migration `patient_link_cancellation_atomic_rebooking_resolution_20261124` aplicada com sucesso. Nova RPC `rebook_patient_link_cancellation_for_interface(p_appointment_id,p_new_professional_id,p_new_slot_start,p_new_notes)`: exige Gestor/AO autenticado, conta ativa, aceite do termo, isolamento do paciente; valida consulta original **cancelada pelo link real** (decisão `nao_comparecera`) e notificação pendente, profissional original, ciclo/especialidade preservados, data futura, ausência de sucessor ativo. Usa a rotina canônica `create_appointment_for_interface` (respeita grade/vagas), vincula `rescheduled_from_id`, grava `reschedule_origin='paciente_link'` e resolve `appointment_patient_reschedule` na **mesma transação**, somente depois de criar o novo horário. Se qualquer etapa falhar, toda a operação reverte, mantendo a pendência. A consulta anterior fica `cancelado` para histórico e seção Cancelamentos do profissional, sem excluir o registro. A RPC é executável por `authenticated` (autorização interna por papel), não por `anon`. SQL versionado em `supabase/migrations/20261124210000_patient_link_cancellation_atomic_rebooking.sql` commit `634220219f27456d4a5a06d93d5b8285bc668521`.

**Frontend:** `src/lib/supabase/rpc.ts` commit `dbc20c55b6ca280756eaf522ef8d621c6946a7af` inclui a RPC na camada permitida. `src/features/agenda/AgendaPage.tsx` commit `7bc35fcc0213205b2033ce2141057096f1f54cb9` mantém a mesma tela, mas quando a origem for `patient_link_cancellation` valida o ID original, preserva seleção de paciente/profissional e usa o método específico `rebookPatientLinkCancellation` em vez de `createAppointment` sem vínculo. Após sucesso consome o estado de navegação para evitar reabrir a pendência. Demais agendamentos, retornos, remanejamentos, faltosos, Psicologia e familiar/cuidador continuam nas RPCs anteriores. Teste unitário de contrato de RPC acrescentado em `tests/unit/supabase-rpc.test.ts` commit `2b30abce6e92bc32ee41e25390bbb03b09a406b1` (não há prova de execução).

**Verificação:** migração retornou sucesso; `pg_proc` confirma RPC presente e EXECUTE apenas para usuário autenticado, não anônimo; nenhuma remarcação fictícia foi criada e nenhum paciente alterado. Imediatamente após a mudança: **seis notificações antigas permanecem pendentes**, porque não há prova de vínculo entre os agendamentos passados. Não interpretar isso como regressão da nova operação. Não foi confirmado build/CI, deploy Cloudflare ou teste autenticado end-to-end com Gestor/AO; requer homologação operacional no `manuteste`.

**Homologação necessária:** (1) consulta do ambiente de testes recebe `nao_comparecera` pelo link, sai da agenda ativa, aparece em cancelamentos/histórico e em pedido pendente; (2) Gestor/AO abre o pedido pelo botão da Home, escolhe a nova vaga **do mesmo profissional**, confirma e verifica novo `rescheduled_from_id`, `reschedule_origin='paciente_link'`, e notificação `resolvida`; (3) Home Gestor e AO deixam de listar a pendência após recarregar, novo horário aparece na agenda do profissional, horário antigo continua apenas em cancelamentos/histórico; (4) simular falha de vaga e confirmar que notificação permanece pendente e sem novo agendamento; (5) impedir remarcação duplicada, preservar local de atendimento e mensagem manual WhatsApp; (6) revisar separadamente seis pendências preexistentes antes de decidir conciliação, sem vinculação automática por nome/data.

**Estado:** implementação técnica registrada no GitHub e banco; aguarda homologação operacional.

---

## 24/11/2026 — VERDE: anexos PDF, link externo protegido e impressão para o Setor de Transporte

**Autorização:** após a manutenção do PDF de Transporte, a Titular solicitou anexar documentos adicionais ao mesmo pedido e enviar ao setor por **um único link na mensagem manual do WhatsApp**, para destinatário sem login CAPO **visualizar, baixar ou imprimir**. Modelo visual aprovado com prazo de validade, revogação, controle de acesso e código adicional. Concedido novo **VERDE**. Escopo restrito ao Transporte; não alterar dados clínicos, prontuários, agenda, contatos institucionais nem confirmação de WhatsApp.

**Implementação técnica:**
1. **Supabase — migration aplicada `transport_secure_documents_share_and_attachments_20261124`:** criadas tabelas `public.transport_document_attachments` (PDFs vinculados a um `transport_requests.id`, autor e momento do upload) e `public.transport_document_shares` (token e PIN armazenados como hashes, expiração, revogação, tentativas, última abertura, contador de acessos, emissor). Ambas protegidas por RLS e SEM acesso direto de `anon` ou `authenticated`; operações são mediadas por funções específicas. Contatos, pacientes, agendamentos e documentos antigos não foram alterados. Até 10 anexos por pedido, PDF de no máximo 10 MB, respeitando limites do bucket privado `capo-documents`. Não permite anexar em pedido encerrado ou já encaminhado.
2. **Correção da regra de Storage:** a função existente `private.capo_storage_document_access` ainda permitia **inserção de PDF de Transporte somente para Gestor**, embora o AO já tivesse permissão em RPCs e interface. Foi ajustada cirurgicamente para aceitar **Gestor/Titular e Administrativo Operacional** na pasta do pedido, com verificação de contexto/estado, preservando a leitura e os demais módulos. O bucket continua `public=false`, apenas MIME PDF, limite 10 MB. Função foi versionada na migration.
3. **RPCs autenticadas (somente Gestor/AO com sessão, conta ativa, termo vigente e contexto correto):** `register_transport_attachment_for_interface`, `list_transport_attachments_for_interface`, `create_transport_share_for_interface` e `revoke_transport_share_for_interface`. A criação exige o PDF oficial **preparado** da solicitação; retorna token e código somente no momento da emissão, com validade de **sete dias** por padrão. Nova emissão revoga a anterior. Após anexar outro PDF, a migration adicional `transport_invalidate_share_on_attachment_change_20261124` também revoga links anteriores, evitando exposição imprevista de novos anexos.
4. **Acesso externo:** Edge Function Supabase `transport-share-access` foi implantada com status `ACTIVE` versão **2** e código versionado em `supabase/functions/transport-share-access/index.ts` (commit `6258caab96a8fda58958032dac32d41e8d8f00c6`). Exige POST originário de `https://caposistema.pages.dev` com token aleatório de 256 bits e PIN de 8 dígitos; **nunca utiliza sessão do paciente ou conta CAPO no navegador externo**. Função administrativa de verificação `open_transport_share_for_edge` é `EXECUTE` **somente pelo `service_role`**, não por `anon` ou `authenticated`. Verifica expiração, revogação, PIN, limite de tentativas (até 5 por 15 minutos), pedido e PDF preparado, e emite URLs assinadas privadas de 120 segundos para visualizar ou baixar cada arquivo. Revogar impede **novas aberturas**; URLs de arquivo já emitidas podem permanecer válidas por até 120 s. Os anexos permanecem privados e nenhuma tabela clínica é exposta publicamente.
5. **Página externa estática:** `public/transporte-documentos.html` e `public/transport-documents-client.js` em `main`, commits `29242e83457ae2d34aef27ec68726b7f9a6fb383`, `546ca25a83553f3b2423ba81203f4f8d93ed858f`, `54a44316f7677312b80f06b6d32a5ce4f4c19a3c` e `35f76efcbe28ff31c7e2fb15dbae4ae54ba9e6bd`. Link `https://caposistema.pages.dev/transporte-documentos.html#acesso=<token>`: token somente em fragmento URL (não no caminho ou consulta HTTP); usuário informa o PIN recebido **por outro canal**; listagem contém botões separados **Visualizar, Baixar PDF e Imprimir**. “Imprimir” abre o visualizador PDF, que permite imprimir pelo dispositivo/navegador; não imprime automaticamente. Não fornece acesso ao CAPO interno. Incluídos cabeçalhos da página em `public/_headers` (commit `e3e9d69d15889b9eed01f24aeef22e38840d5258`) para impedir indexação por referer, armazenamento em cache e enquadramento em iframe, e limitar scripts/conexões.
6. **Frontend administrativo:** `src/features/transport/TransportPage.tsx`, commits `07af76f52932b890e2fc700dde15fe5f15865ca9` e `33104d674f36f080d3456a1d06328bfd0b6a763f`, inclui ícone **📎 Documentos complementares** com janela compacta, visualização/seleção de PDF; **🔗 Gerar link seguro** e **Revogar link** após PDF preparado; mostra código separadamente e permite copiá-lo; o WhatsApp/e-mail institucional permanece manual, mas agora recebe o link único na mensagem predefinida. É preciso transmitir o PIN por canal diferente, de preferência ligação. Sem confirmação de recebimento, sem anexo automático, sem registrar entrega apenas por abrir WhatsApp. Métodos e whitelist de RPC em `src/lib/supabase/rpc.ts` commit `594fd332c2e4e599ed6427670ae6e2a5a34cd0c2`, estilos compactos no `transport-contacts.css` commit `19a3f5c371cb7f1b903474c3aa672e0cad2e7e51`.
7. **Versionamento SQL:** `supabase/migrations/20261124190000_transport_secure_document_sharing.sql` commit `35a041997b13ace4db99daa14cbf7cde43d4a446`; `supabase/migrations/20261124200000_transport_revoke_share_on_new_attachment.sql` commit `a1e2b9926ff88f236e2c3cc32dbecaf391244212`.
8. **Testes unitários acrescentados (não executados nesta execução):** `tests/unit/supabase-rpc.test.ts` commit `be8e3dd2bc7e3db1e91ed5cc6857d4e0d60ec3d5`.

**Verificação objetiva realizada:** migration do Supabase retornou sucesso, Edge Function retorna `ACTIVE` (v2), consultas read-only confirmaram RLS/tabelas e permissões: `open_transport_share_for_edge` permite `service_role` mas NÃO permite `anon` nem `authenticated`; funções administrativas permitem `authenticated` mas NÃO `anon`. Armazenamento `capo-documents` continua privado. Contadores após implantação: **3 solicitações já existentes, 0 anexos, 0 links**, nenhuma informação de paciente inventada ou alterada para teste; nenhum documento publicado ou WhatsApp enviado.

**PENDÊNCIAS DE HOMOLOGAÇÃO REAL:** não houve clique autenticado Gestor/AO, upload PDF de ponta a ponta, criação de link real, acesso com PIN de destinatário, visualização/download/impressão em celular, execução de build/testes e confirmação de deploy da página HTML na Cloudflare. Não declarar homologado até que a Titular teste. A página está no GitHub `main`; a Edge Function está publicada no Supabase, mas o site Cloudflare depende do pipeline de publicação. A ação “Baixar todos em ZIP” não foi implantada, pois os arquivos podem ser baixados individualmente. Os anexos suportados nesta etapa são **PDFs**, não fotos JPG/PNG. O código enviado por outro canal é intencional para proteção de dados de saúde. Rever LGPD, retenção, validação do destinatário e eventual política institucional antes do uso real.

**Homologação orientada:** (1) Gestor/AO em `manuteste` incluir PDF sem contaminar base real, consultar anexo e gerar PDF oficial já preparado; (2) gerar link, copiar o código, abrir no browser sem login em celular/desktop e verificar lista, download e impressão; (3) errar PIN 5x e confirmar bloqueio temporário; (4) revogar link e confirmar negação, gerar novo e verificar antigo inválido; (5) acrescentar anexo e verificar revogação automática de link anterior; (6) abrir WhatsApp e confirmar **somente texto preparado**, envio humano; (7) verificar estado da agenda, PDFs antigos, contatos institucionais, permissões de Assistência Social, RLS, responsividade e isolamento real/manuteste.

---

## 24/11/2026 — VERDE: complementos pontuais do PDF de Transporte, embarque, periodicidade e lembretes manuais

**Autorização:** Titular aprovou o modelo de confirmação do local de embarque independente do endereço cadastrado e acrescentou os dados obrigatórios para o PDF oficial: nome, número CAPO, CMS, endereço residencial e endereço de embarque; em pedido vinculado à consulta, nome do profissional, especialidade, data/hora (24h) e endereço oficial de atendimento; periodicidade única/semanal/quinzenal; justificativa original; identificação de quem solicitou e assinatura institucional identificando o **login real de quem gerou**. A Assistência Social solicita; Gestor/Titular e Administrativo Operacional conferem e emitem. Para periodicidades semanal e quinzenal, aviso ao Administrativo com mensagem pronta de **WhatsApp para envio manual**, sem integração, botão “Recebido”, confirmação de recebimento ou falsa declaração de mensagem enviada. **VERDE específico concedido para esta manutenção**, sem autorização para alterar outras telas, agendas ou dados reais.

**Mudanças no Supabase (migrations efetivamente aplicadas):**
- `transport_pdf_details_boarding_periodicity_20261124`: novas colunas **exclusivas da solicitação** `transport_requests.boarding_address`, `boarding_source`, `periodicity`, `pdf_details_confirmed_at`, `pdf_details_confirmed_by`, com restrições de valores. Não atualiza `patients.address`, não altera agenda. RPC restrita `set_transport_pdf_details_for_interface(request_id,boarding_source,boarding_address,periodicity)` confere sessão, termo, Gestor/AO, paciente do contexto real/homologação, status do pedido e existência de PDF; grava endereço de embarque confirmado, que pode usar o endereço do cadastro ou outro informado somente no transporte. `get_transport_context_for_interface` retorna dados para o PDF: número CAPO e CMS via paciente; endereço residencial, embarque, periodicidade, justificativa, solicitante e função, profissional, especialidade, horário e `patient_appointments.care_location` com fallback em `professionals.care_location`.
- `transport_pdf_require_boarding_confirmation_20261124`: `register_transport_pdf_for_interface` rejeita registro oficial do PDF enquanto endereço e periodicidade não tiverem sido confirmados.
- `transport_manual_recurring_reminders_20261124`: RPC de leitura administrativa `get_transport_reminder_queue_for_interface()`, calculando a próxima ocorrência de transporte semanal (+7 dias) ou quinzenal (+14 dias), ancorada na data/hora da consulta vinculada. Exibe avisos relativos a consultas hoje ou amanhã, quando a solicitação já tem PDF confirmado, a necessidade permanece ativa e o paciente está ativo. Sem integração ou resposta automática do WhatsApp; mensagem é preparada para abertura por clique e enviada manualmente.
- Complementos `transport_pdf_appointment_specialty_priority_20261124` e `transport_reminders_exclude_cancelled_appointments_20261124`: priorizar **especialidade vinculada ao próprio agendamento**, e não a primeira do profissional, e excluir consultas canceladas/remarcadas da fila de lembretes. O sistema não cria agendamentos futuros nem inventa comparecimento ou envio. O cálculo de aviso antecipado usa provisoriamente **o dia anterior e o próprio dia**; esse prazo não havia sido fixado pela Titular e deverá ser validado na homologação. Para pedido genérico sem data de consulta, não existe data-base para lembrete recorrente automático; mantém a periodicidade no pedido, mas não inventa agenda.

**Mudanças no GitHub `main`:**
- `src/features/transport/TransportPage.tsx`, commits `1fb7829fbe68d6d71d976688568febd8ff68cc58`, `367d9ffe9717d207dac97c67c404466178ab4acc`, `93e35cf115da714c6b192de2642e324689bca487`: PDF oficial passa a apresentar os campos do paciente, endereço residencial (consulta), endereço de embarque confirmado, origem/destino, dados de consulta, periodicidade, justificativa, autoria da solicitação e autoria efetiva de emissão com cargo, data e **identificação institucional do login emissor no bloco de assinatura**, sem alegar assinatura digital certificada. O endereço do atendimento é obrigatório para gerar PDF de solicitação vinculada; não substitui por um endereço presumido. Ícones discretos “Endereço de embarque” e “Periodicidade” abrem janela pequena reutilizando padrão visual CAPO; o Administrativo deve confirmar explicitamente ambos antes do PDF. O endereço alternativo pertence só ao pedido; não altera cadastro do paciente. Novo aviso na **tela de Transporte** permite clicar “Abrir lembrete no WhatsApp” com texto preenchido para envio manual e não registra recebimento; ausência de push/cron e não há ação no sininho principal nesta etapa.
- `src/lib/supabase/rpc.ts`, commits `cd92fbfdafedfe93522c11d6bf52457e4860af74`, `dbd18e7ea79e829404cfb86071e8a7f66d89bc23`: métodos e whitelist das duas novas RPCs. `src/features/transport/transport-contacts.css` commit `61f5bd826e2e1745b9f004da4ff90b6950a03d1e`: somente estilos compactos do modal e aviso. `tests/unit/supabase-rpc.test.ts` commit `1851a5f1bd61a95b6c5331ae74085bf81a5f07f6`: adicionada regressão de roteamento das novas RPCs.
- SQL versionado em `supabase/migrations/20261124160000_transport_pdf_boarding_periodicity_manual_reminders.sql`, commit `1815edfb5ab2a5e6abb7f99e10e74a6a16678d79`, e em `supabase/migrations/20261124170000_transport_pdf_specialty_and_reminder_guard.sql`, commit `b62d5b559ef32beb6e2ab36236737b24ed673ad9`. Migration consolidada contém definições finais à época; último complemento prevalece em ordem de execução.

**Verificações sem gerar dados reais:** `information_schema.columns` confirmou as cinco colunas novas; `pg_proc` confirmou EXECUTE autenticado e ausência de permissão anônima nas RPCs de conferência, lembrete, registro de PDF e contexto. GitHub confirmou os commits de código e SQL. Nenhum endereço real ou de homologação foi modificado para teste; nenhuma mensagem WhatsApp foi enviada. **Não houve execução confirmada de build/CI, teste autenticado com perfis, PDF real, impressão ou publicação na Cloudflare. Implementação técnica não significa homologação.**

**Homologação operacional necessária:** confirmar endereço original/alternativo e que `patients.address` permaneça idêntico; cada solicitação tem endereço e periodicidade próprios; consulta vinculada mostra o **local real do atendimento** e o profissional; pedido genérico omite dados de consulta; PDF oficial contém CMS, número CAPO, justificativa e autoria solicitante/emitente corretas; não permitir PDF antes de confirmação; rotina de semanal/quinzenal aparece apenas para pedidos elegíveis, abre WhatsApp sem envio automático, sem confirmar recebimento, com reaproveitamento da aba; verificar responsividade e isolamento `manuteste`. A escolha provisória de antecipação de um dia deve ser ratificada antes da homologação desse subfluxo.

---

## 24/11/2026 — VERDE: Transporte administrativo completo, solicitações genéricas e governança de cadastros

**Autorização:** após testar e aprovar a aparência do Transporte, a Titular relatou que `Salvar solicitação` não produziu o resultado esperado nem o PDF e definiu novas regras. Deverá ser permitida **mais de uma solicitação para o mesmo paciente**, sem substituir a anterior; o sistema deverá aceitar solicitação **genérica automática apenas quando o paciente não tiver agendamento ativo**, sem novo seletor de modalidade. A Assistência Social encaminha solicitação e justificativa diretamente à administração; **Gestor/Titular e Administrativo Operacional** podem ambos iniciar solicitações, receber as da Assistência Social, confirmar, gerar/confirmar PDF oficial, encaminhar aos contatos fixos e concluir com PDF de encerramento. A diferença entre os dois perfis no módulo de Transporte é o **cadastro e edição dos contatos do setor**, exclusivos do Gestor/Titular. **VERDE expresso recebido** para execução cirúrgica sem regressões.

**Regra geral de governança aprovada:** no CAPO, **Gestor/Titular** é o único responsável por cadastro/alterações de usuários, profissionais, departamentos, contatos institucionais e configurações que alterem o comportamento do sistema; também executa todas as atividades administrativas operacionais, sem invadir conduta clínica. O **Administrativo Operacional** mantém o cadastro/atualização de **pacientes** e todas as ações administrativas de rotina já autorizadas (agenda, solicitações, transporte, relatórios operacionais, etc.), mas não pode criar usuários, departamentos nem redefinir regras e configurações estruturais. Profissionais não recebem privilégios administrativos por esta mudança. Interpretar esta governança sem remover atos operacionais homologados que não sejam cadastro de usuários/departamentos ou configurações do sistema. Mudanças futuras em permissões de outros módulos requerem auditoria pontual para evitar desconstituição do que já foi homologado.

**Causa concreta do problema de salvamento/PDF:** `TransportPage.tsx` exigia `selectedAppointmentId` e a RPC `create_transport_request_for_interface` exigia agendamento existente; o banco tinha `transport_requests.appointment_id NOT NULL`. A tela impedia salvar pedidos sem agendamento. A tela e as RPCs de gerar/confirmar PDF ainda restringiam emissão ao Gestor, impedindo que o Administrativo Operacional executasse o novo fluxo. A criação e emissão são etapas distintas por segurança; **Salvar solicitação** registra a solicitação; **Confirmar solicitação → Gerar PDF → Confirmar/assinar PDF** mantém a sequência administrativa, e os documentos podem então ser encaminhados. Havia ainda problema de feedback: `loadContext` removia a mensagem de êxito logo após salvar, confundindo o operador.

**Alterações realizadas na branch `main`:**
1. **Banco Supabase (migrations aplicadas com sucesso):** `transport_operational_generic_and_social_routing_20261124` e `transport_administrative_inbox_20261124`. A coluna `transport_requests.appointment_id` admite NULL; a RPC de criação valida agendamento somente quando indicado, mantém motivo obrigatório, necessidade de transporte ativa e as verificações de permissão; permite Gestor/Titular, Administrativo Operacional e Assistência Social com capacidade/vínculo exigido, mantendo a auditoria de autoria e ID individual por solicitação. `get_transport_context_for_interface` passa a fazer LEFT JOIN com agendamento para não ocultar registros genéricos. `recognize_transport_need_for_interface`, `register_transport_pdf_for_interface`, `sign_transport_pdf_for_interface` e `manage_transport_request_for_interface` foram ajustadas **apenas** para permitir o mesmo processamento pelo AO e Gestor, preservando aceite de termo, sessão autenticada, estado válido, caminho seguro do PDF, confirmação e demais bloqueios. A RPC de criação envia notificação ao papel administrativo operacional quando a solicitação vem da Assistência Social autorizada. Nova RPC `get_transport_administrative_queue_for_interface` fornece exclusivamente a Gestor/AO, com isolamento contextual, as solicitações abertas e suas justificativas, sem expor dados a usuários anônimos. Migração de código versionada no GitHub: `supabase/migrations/20261124133000_transport_operational_generic_and_inbox.sql`, commit `0b11efea5d5693f9f234bf91c3aaf603b457ce91`.
2. **Frontend de Transporte:** `TransportPage.tsx`, commits `02437c05c85431ad93a93c2b85bdb19f5a47e73a`, `dd30b5db0333002041409df56a674b9a93fa0ebf` e `d4131fc20b0a60412beab93a1d62f678a41ce33d`. AO pode reconhecer necessidade, criar solicitação, confirmar, gerar/confirmar PDF, encaminhar e concluir, como Gestor. O formulário utiliza seleção de consulta **somente quando há agendamento ativo**; sem agendamento, exibe mensagem breve de solicitação genérica e envia `p_appointment_id:null`. Não aparece um controle de modalidade. O registro de solicitação não tenta emitir PDF antes da confirmação administrativa; feedback após `loadContext` agora permanece visível. A justificativa da Assistente Social fica acessível na nova seção **Solicitações recebidas**, com lista compacta de pendências e abertura do paciente selecionado. Assistência Social apenas salva pedido justificado; não emite PDF nem efetua encaminhamento externo. Os contatos institucionais **continuam fixos**, editáveis somente pelo Gestor, visíveis/selecionáveis pelo AO.
3. **RPC frontend:** `src/lib/supabase/rpc.ts`, commit `11426e56dc0d276e484f5f7aaa35e42b83437a0a`: inclusão do método e da whitelist da nova fila de Transporte. **Estilo:** `src/features/transport/transport-contacts.css`, commit `d55425b1b325dbe4c15c84832198a39446964441`: apenas apresentação compacta da fila, preservando janela de contatos, posição do formulário acima do cancelamento e rosa institucional já aprovados pela Titular.
4. **Regressão unitária acrescentada:** `tests/unit/supabase-rpc.test.ts` commit `f07e77d972114c98c6b2c7bbd509faf84e41cce5`: verifica roteamento na camada RPC para fila administrativa, solicitação genérica com agendamento NULL, contatos e conclusão documental. **Teste foi adicionado, não há comprovação de execução automatizada.**

**Governança global examinada sem alterações desnecessárias:** `src/app/route-access.ts` já restringia `/gestor/equipe` e `/gestor/administracao` ao papel Gestor/Titular; `/transporte` já contemplava ambos os perfis administrativos e Assistência Social autorizada. A Home do AO já tinha atalho para Transporte. As funções DB inspecionadas de cadastro/atualização de profissionais e usuários, criação de especialidades, configuração de agendas e alteração de dados institucionais exigiam Gestor/Titular, inclusive a RPC de contatos do Transporte. Portanto, esses controles já implantados foram **preservados**, sem mudança global de RLS ou revisão ampla de rotinas clínicas. A governança ora explicitada é obrigatória para novas funções e manutenção futura; a inspeção não certifica exaustivamente todas as funções existentes.

**Endurecimento do isolamento após revisão:** aplicada ainda a migration `transport_request_guard_patient_context_20261124`, que faz a criação da solicitação exigir `capo_assert_patient_write_context(p_patient_id)` e paciente ativo/não falecido, impedindo gravação cruzada entre contextos real e homologação. O SQL consolidado foi atualizado no GitHub `supabase/migrations/20261124133000_transport_operational_generic_and_inbox.sql`, commit `f7b37ee6377698f87efdd2ea7e8140a6adbedc68`. Esta proteção foi acrescentada sem modificar registros existentes.

**Verificação objetiva:** Supabase confirmou a aplicação das migrations; leitura de `information_schema` confirmou `appointment_id IS_NULLABLE=YES`; `pg_proc` confirmou as RPCs da nova fila e funções administrativas com EXECUTE para `authenticated`, sem acesso `anon`; `transport_requests` manteve três registros existentes e nenhuma solicitação genérica fictícia foi gravada. Nenhum paciente real foi modificado para testar. Conferidos os commits do GitHub `main`. Os testes de clique com sessão autenticada, anexo/envio efetivo de PDF, compilação/CI e publicação Cloudflare **não foram comprovados** nesta execução. **Não classificar como homologado até teste da Titular.**

**Homologação obrigatória por perfil:** (i) Gestor cria/edita contato fixo, AO somente consulta e marca destinatários; (ii) AO salva vários pedidos com agendamento para o mesmo paciente sem duplicar/alterar o agendamento; (iii) AO salva genérico quando não há agenda e visualiza no histórico; (iv) Assistente Social salva justificativa, vê confirmação sem gerar PDF e Gestor/AO veem pedido na fila; (v) Administrativo confirma, gera, confirma PDF, baixa e anexa manualmente no WhatsApp ou e-mail com mensagem predefinida, registra encaminhamento e conclui com PDF de encerramento; (vi) rever isolamentos de `manuteste`, cancelamentos, PDF, responsividade mobile e ausência de regressões nas telas já aprovadas. Registrar homologação operacional separadamente, quando a Titular declarar os testes aprovados.

---

## 24/11/2026 — VERDE: manutenção cirúrgica do fluxo de Transporte — contatos, encaminhamento e encerramento

**Solicitação e autorização:** Titular pediu corrigir em conjunto (1) bloqueio de comunicação no encerramento com PDF; (2) ícone discreto de contatos do Setor de Transportes, com WhatsApp principal, telefone secundário do responsável e e-mail institucional, seleção de um, dois ou os três destinatários e abertura do WhatsApp com mensagem predefinida ao preparar envio do PDF e demais documentações; (3) posicionamento do formulário de solicitação acima do cancelamento, com as cores institucionais e detalhes no rosa da logomarca do CAPO. Concedeu **VERDE**, exigindo manutenção cirúrgica sem regressões.

**Estado anterior confirmado:** `TransportPage.tsx` já possuía reconhecimento da necessidade, vínculo de consulta, solicitação, confirmação, geração/assinatura de PDF, registro de encaminhamento, conclusão e PDF de encerramento; a função backend de conclusão existia com permissão `EXECUTE` para `authenticated`, mas `createSupabaseTransport` não liberava `complete_transport_request_with_closure_pdf_for_interface`, interrompendo a conclusão pela interface. Cancelamento da necessidade aparecia acima do formulário de solicitação. Não existia cadastro de contatos persistente nesse módulo.

**Correções na branch `main`:**
1. `src/lib/supabase/rpc.ts`, commit `1c0cc99b2990d8ac9cd3c9de0cf923b4684e98a8`: inclui explicitamente `complete_transport_request_with_closure_pdf_for_interface` no transporte permitido e acrescenta métodos de leitura/gravação de contatos com operações `get_transport_sector_contacts_for_interface` e `set_transport_sector_contacts_for_interface`. Não altera contratos de confirmação, geração, assinatura nem encerramento.
2. **Supabase, migrations aplicadas com sucesso:** `transport_sector_contacts_safe` e `transport_contacts_isolate_homologation`. Criada `public.transport_sector_contacts` com campos WhatsApp principal, telefone responsável, e-mail, alteração por conta e carimbo temporal; `slot=1` para produção, `slot=2` para conta de homologação, sem misturar os contatos. RLS habilitada, sem concessões diretas a `anon`/`authenticated` para a tabela; funções RPC `SECURITY DEFINER` fazem checagem de sessão, conta ativa, aceite do termo e perfil, concedidas apenas a `authenticated`. Leitura autorizada ao Gestor/Titular, AO e profissional autorizado; gravação somente a perfil Gestor/Titular. A gravação normaliza DDD/números e valida e-mail. Não foram preenchidos dados institucionais fictícios.
3. `src/features/transport/TransportPage.tsx`: commits `43a723f55b7a292448b2319b12ccca39317f9dd8`, `da0ffbb6114e83c6ed246b9529be59a87a566b8a`, `227e459cd4510de8f4314710108d9c01693aceb8` e `06a52afecb8060c76322a71284d92e94daddc024`. Acrescentado botão/ícone `Contatos do Transporte`, com janela própria pequena e fechamento; campos institucionais salvos por RPC, seleção independente por checkbox de até três destinatários e botões para abrir cada canal. Ao clicar em WhatsApp, abre mensagem preestabelecida com saudação contextual, nome do paciente e data do atendimento vinculados à solicitação, em aba nomeada para reutilização, e assinatura pelo usuário. O e-mail abre mensagem predefinida. Abas de destinatários são acionadas **mediante clique**, não há disparo automático sem revisão. O PDF assinado já existente pode ser baixado pelo comando original, e o usuário precisa anexá-lo manualmente com os demais documentos necessários ao WhatsApp ou e-mail. O CAPO não afirma entrega automática nem anexo automatizado. Confirmação administrativa de encaminhamento permanece ação distinta após o envio efetivo.
4. A mesma página foi reorganizada: seção de **preenchimento da solicitação acima da seção de cancelamento da necessidade**, mantendo reconhecimento prévio da necessidade e ações já existentes, inclusive justificativa, permissões e histórico.
5. `src/features/transport/transport-contacts.css`: commits `3c85fd988f52428c0e7e023b999b310b85d3adb3` e `7e1a6fe48c3651d10b36b2a577eb14b99db6d773`. Padrão visual existente com rosa institucional `#e90059` em detalhes, botão compacto e janela sobreposta que **não alonga a página**.
6. `tests/unit/supabase-rpc.test.ts`, commit `7d4bb905519978b3c951086ce27a94bd891bb554`: teste acrescentado para o encaminhamento das duas operações de contato e da conclusão documental na whitelist da camada de RPC.

**Verificações realizadas:** GitHub confirmou gravação dos commits; Supabase confirmou sucesso das duas migrations. Leitura do `pg_proc` confirmou RPCs existentes, `EXECUTE` para `authenticated` e não para `anon`. Consulta mostrou RLS habilitada na nova tabela, funções de contato com divisão produção/homologação e **zero registros novos**, sem números fictícios. Leitura de `transport_requests` indicou uma solicitação `solicitado`, duas `cancelado`, nenhuma `confirmado`, `realizado` ou encaminhada aguardando encerramento; nenhum pedido real foi alterado para teste. GitHub não exibiu execução de teste/CI associada aos commits consultados.

**Homologação operacional ainda exigida (não declarar testado sem execução):** na conta Gestor/Titular, abrir janela de Contatos, cadastrar dados institucionais corretos e comprovar persistência após recarregar; na conta AO, comprovar leitura, seleção e ausência de edição; no `manuteste`, comprovar contatos separados; selecionar um, dois e três destinos, testar abertura e mensagem do WhatsApp para cada número e e-mail, conferir anexo manual do PDF e demais documentos, registrar encaminhamento **apenas após envio efetivo**; confirmar solicitação, gerar/assinar PDF e concluir com PDF de encerramento, visualizar/baixar; verificar cancelamento abaixo do formulário, aparência em desktop/mobile, sem regressão na agenda, permissões e outras rotinas. **Não utilizar paciente real como ensaio** nem disparar mensagens para números reais de teste.

**Status:** IMPLEMENTAÇÃO E MIGRATIONS VERSIONADAS/APLICADAS; TESTES AUTOMATIZADOS, PUBLICAÇÃO CLOUDFLARE E HOMOLOGAÇÃO POR CLIQUE NA INTERFACE NÃO COMPROVADOS. Não declarar sistema homologado antes da aprovação da Titular.

---

## RESULTADO DO TESTE DOCUMENTAL 24/11/2026 — NÃO APARECEU

**Relato da Titular:** após a anotação de teste no Documento Mestre (commit `b06adddb399f367c0101a6b76d59289ca1e8fc86`), foi solicitado observar se o CAPO emitia indevidamente a mensagem de atualização. A Titular respondeu: **"não apareceu"**.

**Resultado observado:** APROVADO NO CENÁRIO TESTADO. A alteração exclusivamente documental não produziu novo aviso visível de atualização na sessão observada pela Titular, conforme o comportamento esperado.

**Escopo da homologação:** somente ausência do aviso indevido após edição documental. O teste não valida a exibição, os 5 segundos de minimização, a reabertura, a recarga segura nem outras sessões/dispositivos.

**Estado:** TESTE DOCUMENTAL ENCERRADO; NÃO REQUER CORREÇÃO. Registro documental sem modificação de frontend, banco ou dados assistenciais.

---

## TESTE DOCUMENTAL CONTROLADO 24/11/2026 — AVISO DE ATUALIZAÇÃO

**Finalidade:** verificar, no comportamento real do CAPO publicado, se uma anotação feita **somente neste Documento Mestre de Auditoria** dispara indevidamente a mensagem `Nova versão do CAPO disponível`.

**Ação de teste autorizada pela Titular:** adicionar este registro documental na branch `main`, sem alterar qualquer arquivo funcional (`src/`, `public/`, `vite.config.ts`, dependências ou gerador de versão), sem mudar configuração de atualização e sem modificar dados de pacientes ou Supabase.

**Resultado esperado:** após o commit exclusivamente documental, o sistema CAPO **não deve** apresentar um novo aviso de atualização por causa desta anotação; seu identificador de versão do frontend deve permanecer idêntico para os mesmos arquivos funcionais. A navegação e os atendimentos devem continuar normalmente. Se aparecer aviso, investigar primeiro se existia uma versão funcional pendente de atualização e qual versão o navegador já utilizava, antes de atribuir a causa a este registro.

**Procedimento de verificação da Titular:** manter uma sessão previamente atualizada do CAPO e observar o aviso; conferir também após voltar à aba, pois a verificação ocorre periodicamente (aproximadamente a cada 60 segundos). Não forçar atualização durante atendimento ou preenchimento de formulários. Informar se apareceu nova mensagem e em que circunstâncias.

**Situação:** TESTE DOCUMENTAL REGISTRADO — AGUARDANDO OBSERVAÇÃO E RESULTADO DA TITULAR. Este registro não representa teste visual realizado pelo assistente e não constitui homologação antecipada.

---

## 24/11/2026 — HOMOLOGAÇÃO DA TITULAR — botão Início no cabeçalho do Gestor/Titular

**Confirmação expressa:** após a correção de localização do botão `⌂ Início`, imediatamente antes de `Mensagens` no cabeçalho do login individual da Gestor/Titular Daniele, a Titular informou **"testado ok"**. Considerar a manutenção pontual aprovada operacionalmente no cenário verificado pela Titular.

**Decisão:** manutenção do posicionamento do botão **ENCERRADA/HOMOLOGADA PELA TITULAR**. Preservar a restrição individual, navegação em um clique e os demais comandos do cabeçalho. Não modificar preventivamente; reabrir apenas para ocorrência concreta com novo VERDE.

**Limites:** a confirmação de uso não equivale à execução de suíte automatizada, teste em todos os dispositivos ou demais perfis. Nenhum código funcional, dado real ou objeto do Supabase alterado neste registro documental.

---

## 24/11/2026 — Ajuste de localização do botão Início da Titular, conforme imagem

**Esclarecimento da Titular:** o botão `Início` solicitado anteriormente não pertence ao aviso flutuante de atualização; deve aparecer no cabeçalho fixo da Home/áreas do Gestor/Titular, imediatamente **antes de Mensagens**, conforme imagem encaminhada. Mantido o VERDE concedido para esse botão e a restrição individual da conta `daniele`.

**Correção na `main`:**
- `src/features/gestor/GestorShell.tsx` commit `83952389dff33a0ce11bab17e9f541ed94ba4b7c`: botão `⌂ Início` inserido imediatamente antes de `CommunicationUnreadLink` no `gestor-header-actions`, em um clique navega por React Router para `/`. Exibição restrita ao ID da conta individual oficial da Titular e contexto principal `administrador`; não é habilitado para qualquer Gestor de forma genérica.
- `src/components/system/CapoAutomaticVersionUpdate.tsx` commit `209f6adb337dca815e5ec5463612aacd405ed438` e `src/components/system/automatic-version-update.css` commit `49164a79ee875235c7a8e5898b1ac498c3619105`: removem o botão anteriormente colocado no aviso flutuante e seu CSS exclusivo. Preservadas minimização automática em 5 segundos, reabertura, opção `Atualizar agora`, detecção por versão e proteção de dados e atendimentos.

**Limites:** sem mudança no Supabase, em agendas, registros ou perfis. Comandos anteriores de Mensagens, Voltar, Avisos e Perfil não foram alterados. Commits confirmados no GitHub; não há prova de publicação Cloudflare, build/testes automatizados ou homologação de navegador. Conferir na conta real da Titular a posição imediatamente antes de Mensagens e navegação de um clique; confirmar ausência em outros logins e comportamento mobile.

**Estado:** CORREÇÃO DE POSIÇÃO VERSIONADA NA MAIN; PUBLICAÇÃO E HOMOLOGAÇÃO PENDENTES.

---

## 24/11/2026 — VERDE — botão Início exclusivo da Titular no aviso de atualização

**Problema e pedido:** no aviso de nova versão do CAPO, Titular solicitou botão `Início` ao lado da mensagem, com retorno à Home em um clique, apenas em sua conta de Gestor/Titular; confirmou VERDE para a implementação no aviso expandido e minimizado.

**Implementação pontual na `main`:**
- `src/components/system/CapoAutomaticVersionUpdate.tsx` — commit `b8285369c716e6d6655e3684327f36186aa1fed0`: usa o contexto autenticado existente (`useAccessFlow`) para exibir o botão exclusivamente quando `user_account_id` corresponde à conta oficial `daniele` e `primary_context.code === 'administrador'`. A verificação é individual, não por simples nome ou papel genérico. Botão `⌂ Início` aparece ao lado do título expandido e da faixa minimizada; usa navegação React Router `router.navigate('/')`, sem obrigar recarga da página. Nenhum novo privilégio é concedido.
- `src/components/system/automatic-version-update.css` — commit `2194a2aedd1f1c940088c241f4621d83291beb37`: alinhamento compacto/responsivo dos botões em desktop, tablet e celular.

**Proteções mantidas:** detecção da versão, minimização aos cinco segundos, botão `Atualizar agora`, confirmação em caso de edição e recarga automática somente na Home segura após 120 segundos de ociosidade, com demais critérios originais. O botão Início é navegação comum, não atualização forçada. Nenhuma alteração em banco Supabase, sessões, permissões, dados reais, homologação, agenda, atendimento ou formulários.

**Validação e limites:** commits de código confirmados no GitHub. Não foi executado build, Vitest, CI, deploy Cloudflare ou teste autenticado em conta da Titular e outros perfis. Conferir na interface o retorno à Home em um clique e ausência do botão nos demais logins; manter o aviso minimizado sem obstruir funções.

**Estado:** VERSIONADO NA MAIN; PUBLICAÇÃO E HOMOLOGAÇÃO OPERACIONAL PENDENTES DE CONFIRMAÇÃO.

---

## 24/11/2026 — VERDE: minimização automática do aviso de atualização da versão

**Relato e autorização:** aviso `Nova versão do CAPO disponível` permanecia expandido no canto inferior e dificultava a utilização de comandos na tela. Após leitura do histórico de 19/11/2026, Titular concedeu VERDE para a correção exclusivamente visual: exibir aviso normalmente, minimizar em cinco segundos, permitir reabrir e manter `Atualizar agora`.

**Correção cirúrgica na branch `main`:**
- `src/components/system/CapoAutomaticVersionUpdate.tsx`, commit `4614e5c20fa68f0bae83123cd06eb75ffada5bac`: estado local `noticeMinimized`; temporizador de cinco segundos iniciado quando se detecta nova versão e cancelado na desmontagem; cartão passa a faixa compacta `Atualização disponível`, com botão de reabertura; ação manual `Minimizar`. O comando `Atualizar agora` continua disponível ao reabrir e mantém a confirmação prévia quando houve edição.
- `src/components/system/automatic-version-update.css`, commit `8b355a7cea1f63e3c52069a06c109487276b3a2b`: faixa discreta e responsiva no canto inferior direito, ocupando apenas a área do próprio aviso; apresentação compacta também no celular.

**Invariantes preservadas:** nenhuma mudança na detecção por hash, intervalo de verificação de 60 segundos, recarga automática exclusiva da Home após 120 segundos sem atividade e demais condições de segurança (visibilidade, conexão, ausência de edição, editor e modal). Nenhuma alteração em Supabase, SQL, autenticação, agenda, atendimento, formulários, dados reais, perfis ou isolamento `manuteste`. A minimização não altera se e quando ocorrerá recarga segura.

**Validação e limites:** commits retornaram sucesso no GitHub. Não foi comprovada execução de build, Vitest, CI, deploy Cloudflare ou teste autenticado em desktop/tablet/celular. Homologar detectando uma versão realmente nova; verificar cartão por cinco segundos, faixa compacta, reabertura e botão de atualização, inexistência de obstrução de cliques e manutenção da proteção contra perda de dados. Não afirmar homologação sem confirmação da Titular.

**Estado:** CORREÇÃO VERSIONADA NA `main` / HOMOLOGAÇÃO OPERACIONAL E PUBLICAÇÃO PENDENTES DE CONFIRMAÇÃO.

---


---

## 18/11/2026 — Encerramento da implementação de Notificações e Solicitações; manutenção pontual somente sob ocorrência

**Determinação expressa da Titular após verificação na interface:** a readequação visual e a implantação das funções de **Notificações e Solicitações** foram verificadas. A Titular decidiu **ENCERRAR A FRENTE DE MANUTENÇÃO E IMPLEMENTAÇÃO** dessas funções. A análise definitiva do comportamento, incluindo as transições de estados, recepção pelos destinatários, confirmações por link/manual, solicitações profissionais, feedback e histórico, **somente será comprovada quando os fluxos forem utilizados em situações reais**. Não presumir homologação funcional integral a partir da verificação da apresentação.

**Regra de governança a partir desta decisão:**
1. Preservar os componentes e regras implantados. Não iniciar novas reestruturações, adições de funções, refatorações, ajustes preventivos ou novas implementações de Notificações e Solicitações.
2. Manutenção futura exclusivamente **pontual/cirúrgica**, motivada por ocorrência concreta constatada no uso real, precedida de investigação documental, GitHub e Supabase; nenhuma intervenção sem novo **VERDE** específico da Titular.
3. Manter o fluxo compartilhado do Gestor/Titular e Administrativo Operacional; `Notificações gerais` e `Confirmações de agendamento` separados; solicitações de profissionais direcionadas ao módulo `/solicitacoes`, onde são aceitas, executadas e concluídas; leitura de aviso não substitui execução da demanda; confirmação prévia pelo link/manual não é presença profissional; histórico e auditoria preservados.
4. Preservar separação entre dados reais e `manuteste`, permissões, módulos de óbito/luto e bloqueio de agenda congelados. Não usar registros fictícios no ambiente real para antecipar homologação.
5. **Pendências técnicas identificadas anteriormente, não homologadas nem consideradas resolvidas por este encerramento:** (a) gatilho `trg_capo_resolve_intake_notification_on_request_status` pode fechar aviso de entrada da solicitação já no aceite, antes da conclusão da demanda; (b) `read_at` compartilhado entre destinatários de notificações por papel pode afetar leitura de outro usuário; (c) confirmar no uso real o feedback ao profissional e o comportamento das confirmações/manual/link, incluindo familiar/cuidador. Essas pendências ficam **registradas para observação, não autorizam manutenção proativa**. Se se manifestarem como defeito operacional, reabrir exclusivamente o item afetado mediante VERDE e registrar resultados.
6. Verificação de interface declarada pela Titular não equivale a testes automatizados executados ou confirmação individual em todos os perfis, navegadores e cenários.

**Situação oficial:** **IMPLEMENTAÇÃO E MANUTENÇÃO DE NOTIFICAÇÕES E SOLICITAÇÕES ENCERRADAS POR DECISÃO DA TITULAR; ESTRUTURA PRESERVADA; COMPORTAMENTO EM ACOMPANHAMENTO NO USO REAL; REABERTURA SOMENTE PARA CORREÇÃO PONTUAL DE ERRO COM NOVO VERDE.** Nenhuma alteração de código funcional ou banco de dados realizada neste registro documental.

---

## 18/11/2026 — VERDE: Home administrativa em dois dias úteis, resumo de disponibilidade e perfis preservados

**Autorização da Titular:** alterar exclusivamente a apresentação da Home do **Gestor/Titular** e do **Administrativo Operacional**. Todos os perfis profissionais, incluindo Psicologia, Nutrição, Assistência Social e demais perfis, **não recebem a nova organização**, permanecendo no padrão já homologado. A Agenda Geral oficial e bloqueios/remanejamentos já homologados **não podem sofrer mudança de regras, grade, dados ou estrutura**.

**Regra operacional:** Home administrativa mostra duas agendas simultâneas em tela dividida (largura grande), a primeira para a data atual e a segunda para o dia útil seguinte; apenas segunda a sexta. Na sexta a segunda é a segunda-feira seguinte; sábado/domingo apresentam segunda e terça seguintes. Em telas pequenas, empilhar as colunas verticalmente. Na primeira coluna, listar **somente consultas agendadas** em ordem cronológica e manter também registros especiais de remarcação solicitada pelo link associados ao dia; não incluir linhas individuais de horário livre nem de bloqueio. Ao final da primeira coluna, resumo discreto de **profissionais com pelo menos um horário livre ainda futuro naquele dia**, calculado pelo resultado real da grade em tempo de consulta, com um único item por profissional e link **Consultar agenda** para a Agenda Geral filtrada naquele profissional e data. Horários passados não contam; quando não há disponibilidade, exibir mensagem. Na segunda coluna, agendamentos e horários livres com ação existente **Agendar**, sem listar bloqueios. Não inserir pacientes, horários ou disponibilidade fictícia.

**Implementação cirúrgica no GitHub `main`:**
- Novo componente `src/features/home/AdministrativeTwoDayAgenda.tsx` (commit `6e70d1d1960b4bd91410011206b4861f4388af24`; ajuste de cálculo de fim de semana `253d18a5a5c8a8247a7421a0f338c28b77d9eaed`; rótulos para fim de semana `c27c54f3cad7271c48f7171093ea159f4f1098ad`). Consulta **duas vezes** a RPC oficial `getAgendaScheduleGrid(data,data,null)`, sem alterar consultas/agendamentos nem guardar nova disponibilidade no banco; mostra estados de carregamento/erro por dia.
- `src/features/gestor/GestorDashboard.tsx` substitui apenas o painel da agenda da Home por `AdministrativeTwoDayAgenda` (commit `a0e655446316073a78fcb7bf39ceb8d2402ec537`). Aniversariantes, acessos rápidos, solicitações aprovadas, lateral e indicadores mantidos.
- `src/features/home/HomePage.tsx` substitui apenas o painel operacional quando `primary_context.code='administrativo_operacional'` (commit `2c7a529f8ba3c2f80b34b7fd1250e501c60503e8`); preserva `ProfileDashboard`, aniversariantes, faltosos, pendências e todos os outros perfis sem alteração.
- `src/features/home/DailyTeamAgendaRows.tsx` recebe parâmetros opcionais `mode`, `day`, `summaryLabel`, mantendo `mode='all'` como comportamento legado para qualquer consumidor que não solicite modo administrativo. `today` filtra apenas consulta ocupada/agendada, insere aviso de profissionais com vagas futuras ao final; `next` mantém agendamentos e vagas livres. Commits `b86f627d17b25316d4b148272c53b24db5cfcd0e`, `9af786c1b38511b80b2259fb61817d289bceeb43`, `006a102fd96f7504fdb39e43f8e77d4fbb32b03f`.
- `src/features/agenda/AgendaPage.tsx` apenas interpreta a nova origem de navegação `home_professional_schedule` com `professionalId` e `slotDate`: abre a Agenda Geral filtrada na data/profissional, sem abrir um novo agendamento, sem mudar o banco nem a lógica de bloqueio (commit `1413547c014d43d7172d971480537d9b078906a5`).
- `src/features/home/daily-team-agenda.css`: duas colunas responsivas, largura completa do painel administrativo e lista de disponibilidade discreta, commit `1c73232aa716ab443636172632de163c1e5043b1`.
- Novo teste de regressão escrito `tests/unit/administrative-two-day-home.test.tsx`, commit `dae398ca9be6e6153612fb0fb7e50a824e280d0e`, cobrindo sexta→segunda, fim de semana→segunda/terça, carregamento independente, horários livres exibidos apenas na coluna seguinte e link canônico de agendamento.

**Limites e pendências:** mudanças efetuadas somente nos arquivos do frontend e documentação no GitHub; **nenhuma migração ou dado real no Supabase**. Verificadas estaticamente importações/componentes, fluxo de dados, perfil restrito, continuidade do contrato `AgendaScheduleSlot`, funcionamento anterior por parâmetro opcional `mode='all'`. Não declarar testes Vitest/TypeScript/build, CI, publicação Cloudflare nem teste autenticado em Gestor/AO e nas Homes dos demais profissionais como concluídos sem execução efetiva. Confirmar visualmente responsividade, indicadores de confirmação manual/link, preservação de remarcação pelo link, disponibilidade futura sem falsos horários, clique "Consultar agenda", e sexta/fim de semana no calendário local.

**Situação:** CÓDIGO VERSIONADO NA MAIN / HOMOLOGAÇÃO VISUAL E OPERACIONAL PENDENTE / NENHUMA ALTERAÇÃO EM AGENDA GERAL, BLOQUEIOS OU HOMES DOS PERFIS PROFISSIONAIS.

---

## 18/11/2026 — Ajuste visual da Home: restaurar lateral e reduzir agenda administrativa

**Pedido da Titular, continuidade da manutenção da Home autorizada:** preservar na Home do Gestor/Titular os componentes **Aniversariantes de hoje** e **Atividades Recentes** exatamente na coluna lateral que ocupavam antes da divisão da agenda, mantendo a agenda de dois dias úteis visualmente mais discreta. Na Home do Administrativo Operacional, preservar igualmente a lateral anterior de **Pendências do dia** e **Faltosos**. O escopo é exclusivamente de apresentação; preservar as regras de dias úteis, filtragem de horários, disponibilidade, pacientes, ações e os componentes dos demais perfis.

**Causa confirmada:** no CSS `src/features/home/daily-team-agenda.css` o seletor `.gestor-dashboard-grid > .capo-two-day-home, .operational-dashboard-grid > .capo-two-day-home` tinha `grid-column: 1 / -1`; isso fazia a agenda expandir para as duas colunas do grid-pai, deslocando a lateral original para uma linha inferior. O grid-pai preexistente já possuía estrutura principal + lateral e os componentes de aniversariantes/atividades estavam mantidos no DOM.

**Correção cirúrgica aplicada:** commit `ed1fc157e981d8a5ce0f59a752c70a73d08221d6` na branch `main`. Na regra exclusiva da Home administrativa a agenda ocupa somente `grid-column: 1`, restabelecendo a lateral original na segunda coluna; as duas agendas internas continuam lado a lado em larguras adequadas e passam a usar tipografia, paddings, espaçamentos e botões menores exclusivamente sob `.capo-two-day-home`. Mantida quebra responsiva para uma coluna em telas reduzidas. Nenhuma alteração de JSX, de consultas SQL, migrações, bloqueio/grade da Agenda Geral, ou interfaces dos profissionais.

**Validação:** alteração visual versionada no GitHub; execução de build, testes DOM e homologação visual no Cloudflare não comprovada. Verificação de estrutura do CSS e grid original realizada por leitura do repositório. Confirmar na interface publicada se a lateral voltou à posição esperada sem overflow em desktop/tablet e se os botões continuam legíveis e acionáveis.

**Estado:** AJUSTE VISUAL VERSIONADO / HOMOLOGAÇÃO DA HOME PENDENTE.

---

## 18/11/2026 — Refinamento da Home administrativa: somente agendados e avisos de disponibilidade em ambos os dias

**Solicitação da Titular:** a nova Home administrativa com dois dias úteis ficou visualmente longa e esticada. Corrigir a apresentação para **mostrar exclusivamente consultas agendadas nos dois dias**, preservando ao final de **cada coluna** um único aviso sucinto com os profissionais que possuem horários livres no dia correspondente e link `Consultar agenda`; horários livres individuais não devem ocupar a visão rápida. Manter aniversariantes/atividades recentes na lateral original do Gestor e pendências/faltosos na lateral original do Administrativo Operacional. Não mudar a Home profissional nem a Agenda Geral.

**Implementação pontual GitHub `main`:** `AdministrativeTwoDayAgenda.tsx` passou a usar o modo compacto `today` em ambas as colunas, preservando a consulta separada à grade real de cada dia e o cálculo de segunda a sexta-feira. Passou a apresentar título discreto, linha de contexto `Consultas agendadas · disponibilidade ao final` e resumo de vagas por data (commit `4f1b8744f2f64420fdbbe397324be7ba3eb201f4`). Em `DailyTeamAgendaRows.tsx`, o resumo passou a ser neutro quanto à data (`Profissional · horários disponíveis`), mantendo o filtro de slots `livre` com início posterior ao instante atual, e links `home_professional_schedule` que abrem a agenda canônica na data e profissional; pedidos de remarcação já vinculados ao link continuam preservados (commit `b7cb0d91d5e43a1c8cb0122166e40d3f9cba3759`). O CSS `daily-team-agenda.css` reduziu densidade, tipografia, padding e lacunas **somente dentro de `.capo-two-day-home`**, e limitou a altura por coluna com rolagem interna, para a agenda não se alongar verticalmente nem empurrar os painéis laterais (commit `b03a35a607ee272baa2c96c16c8c9eb8bf6da3dc`). Teste específico de duas colunas alterado para verificar ausência de linhas `Horário livre` em ambas e presença do resumo e link de consulta na segunda, commit `aecfa6fe8a4a0958d760db203960b1fe8aea0d4c`.

**Preservação:** Gestor/Titular e Administrativo Operacional utilizam o mesmo componente de Home administrativa; não foram tocados componentes das Homes de profissionais, estrutura de Agendas, bloqueio/remanejamento homologado, status de presença, banco Supabase, horários, profissionais ou dados reais. A regra de múltiplos profissionais com vagas usa grade real e agrupa por ID de profissional, sem repetir horários na visão rápida. Visualização da Agenda Geral segue autorizada por papel.

**Validação pendente:** arquivos de código e teste versionados; não há confirmação de execução de Vitest, build, Cloudflare ou homologação visual autenticada nesta etapa. Conferir responsividade e legibilidade da lista interna rolável em Gestor e Administrativo Operacional e se o aviso de disponibilidade de ambos os dias acompanha os dados reais.

**Estado:** AJUSTE VISUAL E FILTROS VERSIONADOS NA MAIN / AGUARDA HOMOLOGAÇÃO VISUAL DA TITULAR.

---

## 18/11/2026 — Homologação pela Titular da Home administrativa compacta em dois dias úteis

**Confirmação operacional expressa da Titular:** após a manutenção de layout e filtros da Home administrativa, a Titular informou **“Tá ok deu certo”**, confirmando que a apresentação corrigida funciona conforme esperado na interface utilizada.

**Escopo homologado pela Titular:** somente as Homes de **Gestor/Titular** e **Administrativo Operacional** apresentam agenda em dois dias úteis; em ambos, a visualização rápida mostra consultas agendadas e, ao fim de cada dia, aviso compacto de profissionais com horários livres e acesso para consultar a Agenda Geral. Foram mantidos o painel lateral de **Aniversariantes e Atividades Recentes** no Gestor/Titular e de **Pendências e Faltosos** no Administrativo Operacional; a agenda passou a ser compacta e com rolagem própria para evitar alongamento da Home. As Homes dos profissionais continuam no padrão anterior.

**Decisão de manutenção:** **ENCERRADA E APROVADA VISUALMENTE PELA TITULAR**. Preservar o padrão, sem mudanças preventivas ou reestruturação. Reabrir exclusivamente para erro concreto com novo **VERDE** e correção cirúrgica. A confirmação de uso da Titular não significa execução de suíte automatizada ou homologação de fluxos não exercitados.

**Preservação:** nenhuma modificação de banco Supabase, agendamentos, bloqueios da Agenda Geral ou Homes profissionais neste registro documental.

---

## 18/11/2026 — VERDE: padronização global de barras de rolagem com azul translúcido

**Autorização expressa da Titular:** após aprovar a Home administrativa de dois dias úteis, solicitou substituir o contraste da barra de rolagem por **azul-claro translúcido, discreto, fino e arredondado**. Em seguida ampliou expressamente o escopo visual para **todas as barras de rolagem do sistema CAPO, todos os perfis e todas as telas** e autorizou a execução com **VERDE**.

**Implementação única e global:** `src/styles/global.css`, importado por `src/main.tsx` após `tokens.css` para todos os perfis, recebeu os tokens `--capo-scrollbar-thumb` (`rgb(69 151 214 / 29%)`) e `--capo-scrollbar-thumb-hover` (`rgb(54 131 201 / 48%)`). Aplica `scrollbar-width: thin` e `scrollbar-color: ... transparent` para navegadores com suporte padronizado, e pseudoelementos `::-webkit-scrollbar`, `::-webkit-scrollbar-track`, `::-webkit-scrollbar-thumb` com largura e altura de 7px, trilho transparente, borda arredondada e incremento leve de cor no hover para motores que suportem esse desenho. Em `forced-colors: active`, mantém cores e espessura automáticas do sistema para acessibilidade.

**Escopo preservado:** somente CSS global estético. Não alterar `overflow`, direção, posição, altura, gesto de toque, navegação, rolagem efetiva, agendas, bloqueios, agendamentos, notificações, solicitações, permissões, dados reais ou homologação. Em dispositivos e navegadores que desenham barras sobrepostas/nativas, o acabamento pode ser controlado pelo próprio sistema operacional, sem regressão funcional.

**Commit GitHub:** `aec4ff55e362f304cbc247552d8e7cd0e0f9ceef` no repositório `danielecarvalho45/caposistema`, branch `main`. A regra está no único arquivo global já carregado na entrada `src/main.tsx`; os estilos locais de módulos e Homes não precisaram ser alterados.

**Verificações e limites:** conferidos por leitura do GitHub a importação da folha global, ausência de padrão de scrollbar existente na folha global e os tokens da identidade visual. Não executado `vitest`/build, teste visual em Firefox, Chromium, Safari e celular, nem confirmada publicação Cloudflare; o padrão final depende do suporte do navegador. **Status: ESTILO GLOBAL VERSIONADO, HOMOLOGAÇÃO VISUAL DA TITULAR PENDENTE.**

---

## 19/11/2026 — VERDE: Comunicação Interna independente de Solicitações

**VERDE expresso da Titular (19/11/2026).** Implantar canal bidirecional de mensagens/recados entre Administrativo (Gestor/Titular e Operacional) e profissionais ativos, inclusive de profissional para profissional, com destinatário individual ou múltiplo, eventual vínculo opcional com paciente autorizado, respostas, histórico de autoria e leitura. **Toda demanda oficial de providência deve passar pelo Administrativo.** Profissional não pode gerar demanda oficial diretamente para outro profissional. O Gestor/Titular executa as mesmas funções administrativas do Operacional, preservados limites de conduta assistencial.

**Arquitetura obrigatoriamente segregada:** módulo novo `/comunicacao` e tabelas novas `capo_internal_communications` (uma conversa por destinatário) e `capo_internal_communication_messages` (respostas cronológicas por conversa). Distinguir tipos `recado` e `demanda_administrativa`; **somente Gestor/Titular e Administrativo Operacional** podem iniciar tipo `demanda_administrativa` e devem direcioná-lo exclusivamente a profissional assistencial ativo e autenticado. Remetentes profissionais podem enviar somente `recado`, nunca demanda formal. O retorno do destinatário libera conclusão administrativa; aceitar/iniciar, responder e concluir registram situação e alteração temporal. Recado abre como mensagem, leitura automática ao abrir; não gera tarefas, encaminhamentos, agendamentos nem altera paciente/prontuário.

**Fluxo de exemplo sem paciente obrigatório:** Administrativo envia recado de confirmação de agenda, mensagem de reunião ou demanda formal de visita domiciliar/consulta de encaixe; profissional recebe na caixa e pelo indicador próprio no cabeçalho, pode responder; na demanda, pode iniciar e enviar feedback; o Administrativo conclui após resposta. Nenhuma comunicação autoriza agendar, bloquear ou alterar data automaticamente. Para agendamento real sempre usar a Agenda Geral já homologada. Quando precisar formalizar uma demanda de profissional ao Administrativo, preservar o módulo oficial **Solicitações** (/solicitacoes) e seu fluxo intacto.

**Segurança e privacidade:**
- Todas as ações de banco acessadas por novas RPCs `SECURITY DEFINER` com conta ativa, sessão, termo, papel autorizado e validação de participante para leitura, mensagens, ciência e mudanças de estado.
- Ambas as tabelas com RLS habilitado, **sem GRANT direto SELECT/INSERT/UPDATE/DELETE** a `anon` e `authenticated`; RPCs somente `authenticated` (sem execução `anon`). Diretório não inclui contas inativas, não autenticadas ou fora do ambiente.
- Produção não pode comunicar com contas de homologação: exigir equivalência `is_homologation_account`; `manuteste` usa papel simulado efetivo quando contexto de homologação está habilitado. Pacientes vinculados devem ser visíveis no contexto do remetente, sem inserir registros falsos.
- Registro independente de recibo de leitura por remetente/destinatário e respostas, sem reusar `administrative_requests`, `administrative_request_events` ou as notificações já homologadas. Os indicadores de mensagens não lidas são próprios da Comunicação, sem interferir no sino oficial de Notificações.

**Alterações versionadas no repositório principal `danielecarvalho45/caposistema`, `main`:**
- Migrações Supabase `20261119103000_create_capo_internal_communication_isolated.sql` (`4906abdd`), `20261119104000_internal_communication_identity_rpc.sql` (`83974cd1`), `20261119105500_internal_communication_homologation_effective_role.sql` (`8a2cf637`), `20261119111000_internal_communication_feedback_and_read_receipt.sql` (`2dbe9993`), `20261119112000_internal_communication_reply_origin_guard.sql` (`c7381150`), `20261119113000_internal_communication_directory_authorized_targets.sql` (`0708659d`); aplicadas com sucesso ao projeto oficial `fftebavlhbfcrvrtnrld`.
- Componente `src/features/communication/InternalCommunicationPage.tsx` (`99d7fc57`, refinamento `5a1ccb50`), CSS próprio (`93360381`, `c2405a8c`), componente de indicador `CommunicationUnreadLink.tsx` (`55618b0b`).
- Contratos tipados em `src/types/database.ts` (`14d4f265`, `0449267f`), nova rota em `src/app/route-access.ts` (`92fc701a`) e `src/app/App.tsx` (`562cb286`); menu compartilhado em `navigation-config.ts` (`2841872e`) e Gestor em `GestorShell.tsx` (`b0aefc2f`); aviso independente de mensagens no cabeçalho dos shells (`c0c1f8e7`, `08d06346`). Testes de interface/perfis escritos em `tests/unit/internal-communication.test.tsx` (`c77f1861`).
- Não foi alterado o código do módulo `src/features/requests/RequestsPage.tsx`, nem a rota `/solicitacoes`, nenhuma função de notificações existentes, Agenda Geral, bloqueios ou prontuários.

**Verificação de banco executada:** tabelas novas existem com RLS verdadeiro e sem leitura direta para `anon`/`authenticated`; cinco RPCs públicas novas negam execução a `anon` e permitem somente `authenticated`; verificado que só resposta do **destinatário** muda o estado da demanda para `respondida` e que a conclusão exige `respondida`. Consulta de conferência encontrou **zero registros** nas novas tabelas de comunicação. Falha transitória na primeira tentativa da migração de refinamento (delimitador de função sem ponto e vírgula) foi corrigida e aplicada com sucesso na tentativa seguinte, sem alterar dados reais.

**Homologação pendente:** não declarar execução de `npm run typecheck`, Vitest, build, CI, deploy Cloudflare, testes reais de login entre contas distintas e entrega de mensagens na interface como concluídos. Testar com contas reais autorizadas e ambientes isolados, comunicação sem/com paciente, profissionais ↔ profissionais somente recados, Administrativo → profissional recado e demanda, resposta, recibo de leitura, atualização de aviso, conclusão após feedback e ausência de qualquer regressão em Solicitações e Notificações. A nova ferramenta **não reabre nem substitui a manutenção congelada** de Solicitações/Notificações.

**Estado:** BANCO APLICADO E ESTRUTURA FRONTEND VERSIONADA / TESTE OPERACIONAL AUTENTICADO E HOMOLOGAÇÃO DA TITULAR PENDENTES.

**Endurecimento complementar do vínculo profissional ativo (19/11/2026):** migração Supabase `20261119115000_internal_communication_active_professional_guard.sql`, commit `b3f63cf084aa6cd46f123e7e735483c4c8986f1e`, aplicada com sucesso. O profissional remetente deve manter vínculo assistencial ativo e capacidade efetiva; Gestor/Titular e Administrativo Operacional continuam dispensados de vínculo assistencial porque exercem função administrativa. O módulo segue isolado de Solicitações/Notificações. A tentativa de acesso à clonagem Git local para compilar encontrou limitação de DNS para GitHub neste ambiente; não foi possível executar build nem testes automatizados por essa via. Não interpretar como falha de build.

**Aprimoramento de auditoria e consolidação da Matriz Funcional (19/11/2026):** migrations aplicadas e salvas em `main`: `20261119120000_internal_communication_immutable_status_events.sql` (commit `8d917f86`) cria tabela própria de eventos imutáveis com RLS e acesso direto revogado; `20261119121000_internal_communication_events_in_thread_view.sql` (commit `cdc6c8e8`) acrescenta eventos cronológicos na RPC de leitura dos participantes. Frontend da Comunicação atualizado para exibir o histórico por etapa, reforçar a verificação de destinatário e evitar consulta de autenticação redundante (`bf6bb93a`), com CSS responsivo (`9624446d`). Matriz Funcional estrutural complementada com nova **seção 19**, commit `6c0ea14505d0b160ec6eb2518ccf2d75cf361ff0`, formalizando a mesma regra para Gestor/Titular e Administrativo Operacional, mensagens diretas somente como recados e demanda formal exclusiva do Administrativo.

**Verificação final de metadados Supabase:** três tabelas de comunicação (`capo_internal_communications`, `capo_internal_communication_messages`, `capo_internal_communication_events`) com RLS ativo e sem SELECT direto por `anon` ou `authenticated`; trigger de evento `trg_capo_internal_record_status_event` instalado; RPC de leitura contém eventos e recibo de leitura; zero registros reais ou fictícios de comunicação criados na implantação. Testes de interface estão versionados, mas não executados no ambiente local por impossibilidade de acesso de rede ao GitHub (erro de DNS na tentativa de clonagem). Não assumir passagem de CI, build nem homologação autenticada. A manutenção anterior de Solicitações/Notificações continua fechada e intocada.

---

## 19/11/2026 — VERDE: correção pontual dos avisos de respostas da Comunicação Interna

**Ocorrência real informada pela Titular:** a Comunicação Interna avisava somente na criação da mensagem. Quando o profissional respondia à mensagem recebida, o Gestor/Titular ou Administrativo Operacional que a enviou não via um novo aviso no indicador da Comunicação.

**Diagnóstico verificado no GitHub e contrato Supabase:** a RPC `get_internal_communications_for_interface` já devolvia `unread` relativo à **conta autenticada** (considera `sender_read_at` para remetente original e `recipient_read_at` para destinatário original), mas os filtros de `CommunicationUnreadLink.tsx` e `InternalCommunicationPage.tsx` contavam exclusivamente `recipient_id === myAccountId`. Assim, respostas destinadas ao **remetente original** não eram contadas, e a conversa não aparecia na caixa Recebidas dele. Como `sender_read_at` de conversas recém-criadas pode estar vazio, simplesmente contar os dois lados criaria falso aviso ao próprio autor.

**VERDE explícito para correção pontual**, sem autorização para modificar outras áreas.

**Manutenção realizada no frontend, sem mudança no Supabase:**
1. `src/features/communication/communication-inbox.ts` (commit `684fef7382454462d5272fbbd575fa68d4880be8`): cálculo compartilhado de aviso de entrada que considera participante autorizado, marcador individual `unread` e **autor da última mensagem ou transição de estado** para não notificar o próprio autor; identificação de conversas com resposta recebida pelo remetente original.
2. `src/features/communication/CommunicationUnreadLink.tsx` (commit `6a892fbede12b17d1d9cd2b33eb8e035ab6a25c8`): contador passa a contar a última interação do outro participante em qualquer direção; consulta a cada 20 segundos durante aba visível, ao focar janela, ao voltar para a aba e após evento local de Comunicação Interna. Nenhuma interferência no sino oficial de Notificações.
3. `src/features/communication/InternalCommunicationPage.tsx` (commit `feea998cb92c5d52b02d3abf639f771cc029867e`): a caixa Recebidas inclui respostas que voltam ao remetente inicial; Enviadas mantém o histórico de mensagens iniciadas por ele; indicador de não lidas segue o mesmo cálculo nos dois participantes. Ações de envio, resposta e leitura disparam evento local para atualização imediata do aviso da mesma aba; a caixa aberta também sincroniza a cada 20 segundos na aba visível.
4. Teste de regressão criado `tests/unit/internal-communication-reply-notifications.test.ts` (commit `a0ec37e4f818224235e85875725a404f7991ffcb`): cenários remetente original sem falso aviso, resposta do profissional para Administrativo, resposta administrativa para profissional, mudança de estado sem texto novo, leitura e isolamento dos participantes.

**Preservação:** nenhum SQL/migration alterado nesta correção. Inalterados `administrative_requests`, `administrative_request_events`, `RequestsPage.tsx`, `NotificationsPage.tsx`, permissões, agenda, bloqueios, prontuários e isolamento real/homologação. O Gestor/Titular e o Administrativo Operacional recebem o mesmo cálculo bidirecional. O aviso da Comunicação é atualizado por eventos na própria aba e verificação periódica de até 20 segundos quando há janela visível; não afirmar push instantâneo entre sessões distintas.

**Verificações e homologação pendente:** reconsultados no GitHub os pontos alterados e o contrato da RPC no Supabase antes da manutenção. Os testes foram escritos e versionados; não declarados como executados. Confirmar em teste operacional duas contas ativas: AO/Gestor envia → profissional abre e responde → AO/Gestor vê indicador → abre Recebidas → lê (contador desaparece); Administrativo responde → profissional é avisado. Verificar também que envio inicial não notifica o próprio autor, que mensagens profissionais entre si continuam apenas recados e que `/solicitacoes` e Notificações Gerais não sofreram regressão.

**Estado:** CORREÇÃO PONTUAL VERSIONADA EM `main`; PUBLICAÇÃO E HOMOLOGAÇÃO ENTRE CONTAS AINDA NÃO CONFIRMADAS.

---

## 19/11/2026 — VERDE: isolamento de suporte técnico e notificações TI (manuteste)

**Relato da Titular:** uma notificação de suporte técnico gerada em produção apareceu no ambiente TI da conta de homologação `manuteste`. **VERDE explícito** para correção pontual do isolamento, mantendo um único Supabase e componentes compartilhados, sem apagar, mover ou alterar dados operacionais.

**Evidência consultada antes da manutenção:** chamado real do profissional Ilton, assunto “Botão de solicitação não está funcionando”, criado em 19/11/2026 às 11h26 (BRT), categoria `erro_interface`, id `d723e5c4-549a-411b-958a-59e1bd5d4f6a`, `requester_account_id` real. Dois avisos `technical_support_new` gerados: `target_role=administrador` e `target_role=administrador_tecnico`, sem destinatário individual. O aviso para TI foi marcado como lido, sem prova individual de quem o leu. A auditoria do chamado mostra passagem de pendente para `em_atendimento` pela conta real de Gestor/Titular, não por `manuteste`.

**Causa raiz:** as três RPCs de leitura de notificações permitiam `target_role='administrador_tecnico'` para notificações sem paciente mesmo em contexto de homologação; a leitura/listagem/histórico e as ações do suporte verificavam papel, mas não a origem real/homologação do **solicitante do chamado**. Assim, registros reais sem paciente podiam atravessar a separação lógica.

**Correção aplicada ao Supabase oficial** `fftebavlhbfcrvrtnrld` e versionada em `main`:
- Migration: `supabase/migrations/20261119123000_isolate_technical_support_notifications_homologation.sql`; commit GitHub `b9dcf3f52c6452c7eb2e5dd98a77a995990e95af`.
- Nova função interna `private.capo_support_ticket_visible_in_context(uuid)` compara `is_homologation_account` da conta **que abriu o chamado** com a do usuário autenticado. Para homologação, exige ainda contexto habilitado. Para produção, rejeita registros de teste.
- Aplicado filtro contextual em `get_technical_support_requests_for_interface`, `get_technical_support_requests_detailed_for_interface`, `get_technical_support_history_for_interface`, `process_technical_support_request_for_interface`, `submit_technical_support_test_for_interface`.
- Aplicado em `get_my_notifications_for_interface`, `get_my_notifications_by_state_for_interface`, `get_my_notifications_by_category_for_interface` e `update_my_notification_for_interface` às notificações `entity_type='technical_support_requests'`, cobrindo recebimento, marcação de leitura e resolução indevida entre ambientes.
- A exceção ampla para `administrador_tecnico` em avisos sem paciente foi restrita ao tipo de suporte sujeito ao **novo filtro de isolamento**.
- **Não alterar** a tabela de notificações nem o fluxo oficial de outras solicitações; preservar Gestor/Titular real no acesso ao suporte, sem concessão indevida ao `manuteste`.

**Verificação executada:** transação SQL `BEGIN READ ONLY ... ROLLBACK` com contexto de autenticação controlado: o chamado real de Ilton foi **invisível ao `manuteste`** (inclusive quando o contexto de homologação estava habilitado), e **visível à conta real de Ilton e à conta real Gestor/Titular**. O teste SQL conferiu ainda os nove contratos de RPC com proteção presente, sem escrever dados. Arquivo de regressão `tests/sql/technical_support_notifications_isolation_readonly.sql`, commit `f1030649ad7fa150cdf00d041982c8052f372216`, executado sem erro.

**Homologação operacional pendente:** confirmar em login real e manuteste na interface a ausência de avisos de produção em `Notificações` e chamados reais em `TI`; confirmar que TI em homologação pode trabalhar somente sobre chamados gerados naquele contexto. Não afirmar execução de Vitest/build, navegação autenticada e Cloudflare apenas pelos testes SQL.

**Estado:** CORREÇÃO DE SEGURANÇA APLICADA E TESTADA NO BANCO; HOMOLOGAÇÃO VISUAL PENDENTE.

---

## 19/11/2026 — VERDE: correção pontual da criação de solicitação geral no perfil Ilton

**Relato e evidência:** chamado real de suporte `d723e5c4-549a-411b-958a-59e1bd5d4f6a`, profissional Ilton, erro `Could not find the function public.create_administrative_request_for_interface(p_description, p_subject) in the schema cache`. A conta `ilton` está ativa, vinculada ao profissional ativo e possui os papéis `profissional` (principal) e `coordenador` (acumulado). A função existente no Supabase é `create_administrative_request_for_interface(p_patient_id uuid,p_subject text,p_description text)` e permite paciente `NULL`. O código em `src/lib/supabase/rpc.ts` omitia `p_patient_id` quando ausente, transmitindo `undefined`, o que fazia o PostgREST procurar uma assinatura com apenas os dois campos de texto.

**VERDE explícito da Titular:** correção pontual da criação de solicitação sem paciente, sem alterar módulos estabilizados ou autorizações do Ilton.

**Correção aplicada:** `src/lib/supabase/rpc.ts`, commit `962deda30c0d48c67473d3266e40161123307ead`, substituiu `undefined` por `null` no parâmetro `p_patient_id`. Refinamento de testabilidade no mesmo arquivo, commit `f17d9d9ddb974bb72b748e319f5b220bae358dc8`, utiliza função determinística `administrativeRequestRpcPatientId` para serializar o paciente opcional: `null` ou `undefined` → `null`; UUID fornecido → UUID preservado. **A RPC sempre recebe os três nomes de parâmetros**, mantendo o comportamento de solicitação geral e solicitação vinculada a paciente.

**Teste de regressão adicionado:** `tests/unit/administrative-request-rpc-args.test.ts`, commit `5da94fb1b457a7abb30af189a4c408c171c9317e`, cobrindo ausência e presença de paciente. O teste de interface pré-existente `tests/unit/requests-page.test.tsx` já confere envio de solicitação geral por profissional com `patientId=null`. Testes versionados, mas **sem prova de execução Vitest, build, login autenticado do Ilton ou publicação Cloudflare neste turno**; não declarar homologação funcional até teste real.

**Escopo preservado:** nenhum SQL, tabela, RLS, RPC de Supabase, registro real, solicitação existente, permissão, agenda, Comunicação Interna ou Notificação Geral alterado. `RequestsPage.tsx` permanece intacto. O chamado de Ilton permanece sujeito ao procedimento normal de TI; não marcar como resolvido antes de homologação.

**Estado:** CORREÇÃO DE CÓDIGO APLICADA EM `main`; COMPILAÇÃO/PUBLICAÇÃO E TESTE OPERACIONAL DO ILTON PENDENTES.

---

## 19/11/2026 — VERDE: quadro de avisos de manutenção no Gestor/Titular e TI

**VERDE expresso da Titular:** colocar quadro próprio de **Avisos de Manutenção** abaixo de **Atividades Recentes** na Home Gestor/Titular e disponibilizar o mesmo quadro no Painel do perfil TI. Não confundir chamados de suporte técnico com Solicitações Administrativas e não misturar ambientes reais/homologação.

**Implementação versionada em `main`:**
- `src/features/technical/MaintenanceNoticeBoard.tsx` (commit `19ebf6c9755b3351a0cc6c728244f682621ed237`): componente reutilizável que consulta `getTechnicalSupportRequests(null,100,0)` da camada CAPO protegida pelas RPCs de isolamento lógico. Somente chamados em `pendente`, `em_atendimento` e `aguardando_teste` aparecem, por data de criação mais recente. Exibe assunto, solicitante, situação, data, contador, até oito avisos e link de abertura; exibe vazio ou erro sem dados fictícios. Atualiza a cada 30 segundos enquanto aba está visível, ao focar e ao retornar à aba; permite atualização manual.
- Estilo próprio `src/features/technical/maintenance-notice-board.css` (commit `81a29840c2101242d99feb5135e2309960bc0983`) sem alterar o estilo antigo da Home ou do Painel Técnico.
- `src/features/gestor/GestorDashboard.tsx` (commit `4d1129f023c82abf116f1f5eab271155d8b41285`): quadro inserido na lateral da Home, **imediatamente depois do card Atividades Recentes**, preservados aniversário, agenda, acessos rápidos e resumo da gestão.
- `src/features/technical/TechnicalPage.tsx` (commits `61c3b99201a710653545e0ea9ab579a00e50bd13`, `630bf0fac4d3b559b8605aaf904ae834a7788ac8`): mesmo quadro no painel técnico, sem alterar comandos de execução do chamado; ao clicar abre aba Chamados e histórico, recarregando a lista. Link da Home Gestor direciona a `/tecnica?chamado=ID` para abrir a ocorrência correspondente.
- Testes de regressão versionados em `tests/unit/maintenance-notice-board.test.ts` (commit `c4f8114959264be436f04bb9be3f92b8d717a092`): estados pendentes/atendimento/aguardando teste, exclusão de resolvidos e cancelados e lista vazia.

**Invariantes:** sem criar tabela, migração, trigger ou notificação duplicada. A identificação do ambiente continua responsabilidade da RPC existente de suporte técnico, com isolamento já corrigido e verificado na manutenção anterior. Gestor/Titular real vê somente chamados do ambiente real; TI de homologação (`manuteste`) vê apenas chamados criados no ambiente de teste. Perfil TI real também vê os registros reais autorizados. Os chamados concluídos permanecem consultáveis na Área Técnica e histórico, não no quadro de pendências.

**Verificação:** foi conferida no GitHub a presença das importações, quadro nas duas telas, link de abertura, filtro de pendências e testes escritos. **Não foi comprovada execução de Vitest/build, publicação Cloudflare nem teste visual autenticado nesta manutenção**; não declarar como homologada até o teste nos dois perfis. Nenhum registro de atendimento ou de suporte foi modificado durante a implantação.

**Situação:** CÓDIGO DE INTERFACE VERSIONADO; HOMOLOGAÇÃO OPERACIONAL PENDENTE.

---

## 19/11/2026 — HOMOLOGAÇÃO OPERACIONAL: avisos de manutenção Gestor/Titular e TI

**Confirmação da Titular:** “testado ok”. O quadro de Avisos de Manutenção, implementado mediante VERDE, foi **testado e aprovado operacionalmente** no fluxo solicitado para Gestor/Titular e perfil TI. A manutenção anterior estava registrada como implementação versionada e pendente de teste visual; o presente registro atualiza o estado para **HOMOLOGADO PELA TITULAR / ENCERRADO**.

**Escopo aprovado:** quadro abaixo de `Atividades Recentes` na Home Gestor/Titular; quadro no Painel Técnico do TI; acompanhamento de chamados técnicos pendentes, em atendimento e aguardando teste, consulta do histórico e acesso ao chamado. Preservados o isolamento real/homologação, a tabela e RPC existentes, as solicitações administrativas, as notificações gerais e as rotinas previamente homologadas.

**Regra de estabilidade:** não alterar ou reconstruir essa funcionalidade homologada sem nova falha comprovada e autorização específica da Titular. Quaisquer futuras manutenções deverão ser cirúrgicas e não regressivas. Esta confirmação diz respeito ao **teste operacional informado pela Titular**; não equivale a afirmar que CI, Vitest ou build foram executados neste turno.

---

## 19/11/2026 — VERDE: cancelamentos e motivos abaixo de Faltosos na Home de todos os profissionais

**VERDE explícito da Titular:** em **todas as Homes profissionais**, acrescentar quadro de cancelamentos de consultas da data atual, com horário original, paciente, motivo, data/hora do cancelamento e responsável pelo registro, **imediatamente abaixo do card Faltosos**. Não reconstruir agenda, não manter consulta cancelada como slot ocupado, não misturar ambientes e não confundir cancelamento com falta.

**Implementação (GitHub `main`):**
- `supabase/migrations/20261119170000_professional_home_daily_cancellation_notices.sql`, commit `f9b81643ba08e97e02fd1aa5ebc5e66a9b304030`, **aplicada ao Supabase oficial**. RPC read-only `public.get_my_daily_appointment_cancellations_for_interface(p_date date)`, `SECURITY DEFINER`, exige autenticação, conta ativa, aceite do termo vigente, papel `profissional`, vínculo profissional `capo_effective_professional_id()`; filtra exclusivamente `patient_appointments.professional_id` do usuário, situação `cancelado`, data local São Paulo e `capo_patient_visible_in_current_context(patient_id)`. Retorna apenas informações pertinentes à consulta e ao cancelamento, sem permissão de escrita. `anon` sem EXECUTE.
- `src/features/agenda/ProfessionalDailyCancellations.tsx`, commit `20d4fe4f0da5dfd9390bdffd678495a1d6554692`, componente informativo com consulta da data atual `capoTodayIso()`, lista, estados de carregamento/erro/vazio e atualização com aba visível a cada 30s e ao voltar foco. Sem botões de cancelamento/remarcação.
- `src/features/agenda/professional-cancellations.css`, commit `54f65a3405d4df013f83733b7ebbbac4560bc631`: estilo discreto e responsivo.
- `src/features/agenda/AgendaPage.tsx`, commit `164e215b1dfad88d6ad0344c34f001f18896eaef`: inserido `<ProfessionalDailyCancellations />` **logo depois do indicador Faltosos**, sob `embeddedHome && isProfessional`. Como `AgendaPage embeddedHome` é compartilhado por `AssistentialPage` (Clínico Geral e demais assistenciais/psicologia/fisioterapia), `NutritionPage` e `SocialPage`, aplica-se às Homes profissionais sem mudanças isoladas em cada perfil.
- Testes versionados `tests/unit/professional-home-cancellations.test.ts`, commit `2e886b0cf709f1f6d1d638682c385d75ab556d7b`: ordenação e ausência de dados fictícios.

**Conferências realizadas:** função criada no Supabase e GitHub, estrutura da Home revisada. Ensaio SQL `READ ONLY` com identidade do clínico Ilton verificou **zero cancelamentos de outros profissionais**, sem gravar dados. Ensaio simulando login Danilo foi **recusado pela validação de termo legal**; consulta dos registros mostrou que a conta Danilo tinha **zero aceites de termo** no momento da verificação. Isso não autoriza contornar o termo nem afirmar tela homologada: ele precisará cumprir o fluxo normal do aceite antes de poder utilizar recursos protegidos. A consulta real de Dulce de 19/11 às 12h10 permanece `cancelado`, preservando `attendance_reason` e auditoria.

**Invariantes:** nenhuma alteração em `patient_appointments`, grade ativa, `get_agenda_schedule_grid_for_interface`, Notificações, Faltosos, filas, óbito, retorno, remarcações, agenda recorrente, componentes existentes, permissões ou ambiente de homologação. Nenhuma duplicação de dados, criação de segundo banco, alteração de status de consulta ou aviso automático ao profissional (este último é demanda distinta).

**Pendente de homologação:** execução automatizada de Vitest/build, publicação Cloudflare e teste visual após login/aceite do termo de cada profissional. Não declarar homologado até confirmação da Titular.


---

## 19/11/2026 — HOMOLOGAÇÃO APROVADA: Cancelamentos do Dia na Home profissional

**Manifestação da Titular:** após verificar a alteração na interface do ambiente de teste (`manuteste`), a Titular declarou expressamente: **“testado o comportamento no ambiente teste e foi aprovado”**.

**Status:** **HOMOLOGADO E APROVADO NO AMBIENTE DE TESTE; MANUTENÇÃO ENCERRADA.**

**Escopo homologado informado pela Titular:** quadro `Cancelamentos do Dia` imediatamente abaixo de `Faltosos` na lateral da agenda da Home profissional compartilhada, com informações de cancelamento e motivo, sem reocupar o slot cancelado e mantendo o histórico. A implementação utiliza a leitura individual do profissional e respeita a separação lógica entre produção e homologação.

**Proteção contra regressões:** preservar a posição do quadro, sua finalidade apenas informativa, a grade ativa, Notificações, Faltosos, prontuários, fluxos de remarcação e demais componentes já homologados. Não iniciar alterações preventivas ou reestruturação. Uma nova manutenção nesta frente exige erro concreto e autorização específica (`VERDE`) da Titular.

**Limite de evidência:** a aprovação relatada é um teste de comportamento **no ambiente de homologação**. Não equivale a afirmar testes autenticados no perfil real de cada profissional, execução de Vitest/build ou publicação Cloudflare confirmada por ferramentas neste registro. A pendência anterior de aceite do termo legal da conta Danilo não foi alterada.

---

## 19/11/2026 — VERDE: isolamento do feedback individual do suporte no sininho Gestor/Titular

**Relato e VERDE da Titular:** o sininho do Gestor/Titular exibia o feedback do chamado técnico aberto pelo clínico Ilton, apesar de o feedback ter sido produzido pelo próprio perfil Gestor e destinado ao solicitante. Houve VERDE expresso para investigar e corrigir pontualmente, sem reconstruir Notificações, suporte ou TI.

**Evidência Supabase anterior:** chamado `d723e5c4-549a-411b-958a-59e1bd5d4f6a`, estado `aguardando_teste`, feedback administrativo “por favor recarregue a pagina do capo e teste o botão novamente”. A notificação `technical_support_test_requested` tinha `user_id` do login `ilton`, `target_role='usuario'`, não havia duplicação para o Gestor. As três RPCs `get_my_notifications_for_interface`, `get_my_notifications_by_state_for_interface`, `get_my_notifications_by_category_for_interface` permitiam `or 'administrador'=any(v_roles)`, fazendo o Gestor enxergar mesmo notificações individualmente endereçadas a outro usuário. A RPC `update_my_notification_for_interface` tinha autorização ampla equivalente, permitindo potencialmente leitura/resolução indevidas.

**Implementação:** migração `supabase/migrations/20261119183000_notification_direct_recipient_guard.sql`, commit `b45636e765ca0c1575d96548d3f93f89ffac89d3`, **aplicada com sucesso ao Supabase**. Nas quatro RPCs foi acrescentada a verificação obrigatória `(n.user_id is null or n.user_id=auth.uid())` antes da autorização por papéis. Destinatários individuais ficam exclusivos; notificações institucionais sem `user_id` continuam sujeitas ao filtro de papéis, inclusive o acesso amplo legítimo do Gestor/Titular. Permanecem os filtros de paciente, ambiente de homologação e ticket de suporte já homologados. Sem alteração de estado ou exclusão de notificações, sem alteração de frontend ou fluxos do módulo TI.

**Validação realizada com identidade simulada em transação, sem persistir alterações:**
1. Consulta como `daniele` a `get_my_notifications_for_interface`, `get_my_notifications_by_state_for_interface('all')` e `get_my_notifications_by_category_for_interface('general','all')`: 0 ocorrências do feedback individual do Ilton.
2. As mesmas três consultas como `ilton`: 1 ocorrência da notificação individual.
3. Aviso institucional `technical_support_new` para `administrador`: mantido visível no Gestor.
4. Ação `update_my_notification_for_interface` como `daniele` contra o aviso individual do Ilton: **negada com SQLSTATE 42501**, testada dentro de transação revertida. Nota: uma tentativa prévia de executar ação em transação `read only` foi bloqueada por `SELECT FOR UPDATE` antes de validar a regra; repetido corretamente em transação revertida.
5. Reconsultado o registro: `read_at IS NULL`, `resolved_at IS NULL`, e as quatro RPCs contêm a guarda de destinatário.

**Limites:** testes SQL funcionais concluídos, porém testes de interface autenticada do sininho e deploy Cloudflare não foram executados neste turno. A regra já está no banco em uso, sem necessidade de implantação do frontend. Proteção contra regressões: não interferir nos Quadros de Avisos de Manutenção, Comunicação Interna, Agenda, Faltosos, nem nas notificações institucionais por papel. Acompanhamento operacional pela Titular antes de homologação visual final.


---

## 19/11/2026 — VERDE: atualização automática e protegida de versão do CAPO

**Solicitação e VERDE da Titular:** atualizar automaticamente o CAPO quando uma nova versão das telas for publicada, sem impor `Ctrl+R` e **sem interromper consultas, agendamentos, formulários ou registros assistenciais não salvos**. Preservar todos os perfis e o isolamento dos dados, sem alteração de operações de banco.

**Implementação cirúrgica em GitHub `main`:**
- `vite.config.ts`, commit `a76258717b7839a83e0bf276c5591a7618fcbe4a`: em cada build Vite, gera um identificador único `capoBuildVersion` embutido no JavaScript e publica um arquivo estático `/capo-version.json` com o mesmo ID. O servidor Cloudflare Pages precisa concluir a publicação do novo build antes que o navegador detecte a mudança.
- `src/components/system/CapoAutomaticVersionUpdate.tsx`, commit `76468f3c6701a27752068077f07f05466d08f2cb`: consulta `/capo-version.json` a cada 60s somente com aba visível e conexão disponível (`cache: no-store`), também ao voltar para a aba; compara com a versão do bundle atual. Ao detectar mudança, exibe aviso discreto `Nova versão do CAPO disponível`. **Recarga automática somente na rota Home `/`, após 120s sem interação, com aba visível, online, sem qualquer campo editado na sessão, sem editor em foco e sem diálogo/modal aberto**. Em qualquer outra tela ou sessão com edição, mantém o aviso de atualização manual; se houve edição, o clique exige confirmação explícita antes do recarregamento. A verificação não modifica dados, autenticação, agendas ou prontuários.
- `src/components/system/automatic-version-update.css`, commit `20ec8c5019fa0c5301248fbbee7b91ddea75e466`: aviso discreto e responsivo.
- `src/app/providers.tsx`, commit `5c1bac5fa383da6c4cd47dd7f0ca119054e8408c`: mecanismo único para todos os perfis, dentro de `AccessGate`; fluxo público de confirmação `/confirmar-consulta` permanece independente e não recebe atualização automática.
- `tests/unit/capo-automatic-version-update.test.ts`, commit `df3086cf4000a98c9a920e25d8784bbff310a81b`: testes de segurança de rota, tempo de ociosidade, edição, campos ativos, modal, conexão e visibilidade.

**Comportamento contratado:** atualização do Supabase entra em vigor nas próximas consultas e não depende do novo mecanismo. Atualização de frontend depende primeiro da publicação pelo Cloudflare Pages. O cliente detecta o novo manifesto e recarrega **somente em condição conservadora e segura**, preferindo a segurança de informações não salvas à atualização imediata. O aviso pode permanecer pendente até a próxima situação segura ou clique consciente do usuário. O mecanismo não promete reconhecer todo processo assíncrono ou auto-salvamento como seguro; por isso restringe a recarga automática à Home ociosa e nunca força reload nas telas assistenciais.

**Status da verificação:** código e testes foram versionados no GitHub. Ainda não há prova, neste registro, de execução automatizada de Vitest, build Vite, publicação Cloudflare ou teste operacional autenticado. Não declarar o comportamento homologado antes da verificação da Titular em produção/homologação. Manutenção nova não altera banco Supabase.


---

## 19/11/2026 — VERDE: agendamento de visita domiciliar no próprio bloqueio da Home da Assistência Social

**Autorização expressa da Titular (VERDE):** manter a Home de Assistência Social com a mesma agenda visual dos demais profissionais, retirar painel separado e textos longos de `Agendar Visita Domiciliar`, e oferecer inclusão de pacientes **diretamente no período de Visita Domiciliar previamente bloqueado**, como no fluxo de Gestão/Titular. Preservar os bloqueios, pacientes vinculados, histórico, Agenda Dia/Semana/Mês e a regra de horários coletivos.

**Inspeção prévia:** a Home `src/features/social/SocialPage.tsx` já compartilha `AgendaPage embeddedHome`; a agenda exibia adicionalmente um `SocialHomeVisits mode="schedule"` separado, com avisos desnecessários. A grade canônica usa `get_agenda_schedule_grid_for_interface` e o módulo existente `manage_social_home_visits_for_interface` é responsável por adicionar paciente ao bloqueio `visita_domiciliar`. A agenda da profissional Natália apresentou bloco ativo do dia 18/11/2026 09h–12h com um paciente (leitura anterior, sem alteração de dados).

**Mudanças cirúrgicas GitHub `main`:**
- `src/features/agenda/AgendaPage.tsx`, commits `6584b099ec22fc34466dee9a414b0fb08c9d8e4c` e `8c4192b53f0f0d09283b321d662688d03e8e779c`: removido o painel separado `SocialHomeVisits mode="schedule"` apenas do fluxo da profissional de Assistência Social; inserido botão `Adicionar paciente` diretamente no cartão de período de Visita Domiciliar exibido na agenda, com formulário compacto expandível; filtradas as linhas redundantes de bloqueio de mesmo período quando esse bloco coletivo já está representado. Dia/Semana/Mês e os demais perfis utilizam os componentes homologados sem mudanças.
- `src/features/agenda/SocialHomeVisits.tsx`, commit `81b5e4e4c6069e5389c6992794a953f64685e9f9`: acrescentadas props opcionais `onlyBlockId` (somente o bloco clicado) e `compact` (sem longas explicações e listagem duplicada). A chamada existente ao Supabase `manage_social_home_visits_for_interface`, ação `add`, permanece a mesma, com `p_block_id` do bloqueio e `p_visit_time: null`, sem agendamento paralelo.
- `src/features/agenda/agenda-page.css`, commit `e9878ef9c17f25ff644b17fbd4fa58dc4abdfa21`: formulário compacto integrado visualmente ao cartão do período.
- `tests/unit/social-home-visits.test.tsx`, commit `92f943d005c123b4694d477c6f2bad705e65767f`: acrescido cenário de inclusão de paciente somente no bloco clicado, sem ação `create`, com ausência de painel explicativo no modo compacto.

**Garantias:** nenhuma migração, atualização ou criação de registro no Supabase nesta manutenção; nenhum paciente fictício; consulta e escrita já protegidas pela RPC oficial que restringe a agenda e o contexto; o bloco continua único, coletivo e com motoristas responsáveis pela rota; ações do Gestor/Titular/Administrativo e fluxo de configuração dos bloqueios não foram modificados.

**Status:** implementação versionada em `main`. Teste unitário adicionado ao repositório, mas **não foi executado nesta sessão**; build, publicação Cloudflare e teste autenticado da Home da profissional ainda não confirmados. Solicitar à Titular teste operacional em ambiente de homologação antes de declarar aprovação/homologação.


---

## 19/11/2026 — VERDE: escolha inicial de Cadastro Novo / Cadastro Existente

**Autorização:** apresentar primeiro apenas as opções Cadastro Novo e Cadastro Existente; ao selecionar, abrir o mesmo formulário atual. Preservar integralmente dados, campos, regras, obrigatoriedades, duplicidade, oferta, permissões e RPCs.

**Código:** src/features/patients/PatientsPage.tsx, commit 0096ae0b80f604975e75d48a15a870367714ef13 (main). Seletor inicial por botões antes dos campos; título do tipo escolhido e opção de voltar à seleção. A reabertura da aba Cadastrar e a finalização dos fluxos de cadastro retornam à escolha inicial. Sem alteração nos campos, persistência ou no banco.

**Estado:** versionado em main; testes automatizados, build, publicação Cloudflare e homologação visual não confirmados. Homologação operacional em manuteste pendente.


---

## 19/11/2026 — VERDE: cartões visuais na escolha inicial do tipo de cadastro

**Pedido:** fazer a tela de escolha do cadastro no mesmo formato da demonstração aprovada: dois cartões lado a lado, com ícone, título, descrição curta e ação Selecionar. Não alterar nenhum dado, campo ou regra dos formulários.

**Implementação em main:** src/features/patients/PatientsPage.tsx commit 7f11f6142cb1d912965d683a37a04e65855317af; src/features/patients/patients-page.css commit 1a2ae61859f41f01dc3222b852eb021b6e0eee82. Botões Cadastro Novo e Cadastro Existente em cartões clicáveis, layout responsivo com uma coluna no celular; ambos abrem o formulário atual já condicionado a registrationKind.

**Invariantes:** sem mexer no formulário, dados, campos, obrigatoriedades, banco, RPCs, oferta inicial, duplicidade ou permissões. Apenas apresentação da seleção inicial. **Status:** código versionado; homologação visual, build e deploy não confirmados nesta sessão.


---

## 19/11/2026 — Ajuste pontual do bonequinho no cartão Cadastro Novo

**Solicitação da Titular:** manter o bonequinho, porém com desenho mais bonito, sem modificar as cores e definições homologadas do Manual da Interface.

**Implementação:** somente o emoji de pessoa no cartão Cadastro Novo foi substituído por SVG vetorial discreto, de linhas finas e cor herdada do tema, no arquivo src/features/patients/PatientsPage.tsx, commit 06d65cdf732fc911cab5c86d57924cfcf52d24a3. O cartão Cadastro Existente, as cores, estilos globais, formulários, regras e banco permanecem sem alteração.

**Estado:** código versionado em main; publicação Cloudflare e homologação visual pendentes de confirmação.


---

## 19/11/2026 — Homologação visual do ícone do Cadastro Novo e VERDE para Solicitações Recebidas

**Confirmação da Titular:** "DEU CERTO" referente ao novo ícone vetorial do Cadastro Novo. Manutenção visual aprovada operacionalmente e encerrada, sem mudanças na paleta nem nos formulários.

**Novo VERDE da Titular:** iniciar a tela de Solicitações pela visão **Recebidas**, e não por **Todas**, preservando os demais filtros, status, abas e procedimentos do módulo.

**Diagnóstico:** em `src/features/requests/RequestsPage.tsx` a aba `recebidas` já vinha selecionada, mas o estado inicial do filtro `status` era vazio (Todas), o que carregava solicitações de qualquer situação. O botão Recebidas também reconfigurava indevidamente o filtro para vazio.

**Correção cirúrgica no GitHub main:** commit `7083215e03699bbe7bac87cd50238188748b92bf`: status inicial `pending`, e comando Recebidas agora usa `pending`. Mantidos filtros e ações das demais abas. Teste de regressão versionado em `tests/unit/requests-page.test.tsx`, commit `42bcee41b18543a6dbc7e02a0c6510dcaef9a0fb`, confere botão Recebidas selecionado, filtro em pending e RPC invocada com pending. Nenhuma alteração de Supabase, registros ou permissões.

**Situação:** código e teste versionados; execução de Vitest/build, publicação Cloudflare e homologação operacional ainda não comprovadas. Não declarar manutenção homologada sem confirmação da Titular.


---

## 19/11/2026 — VERDE: simplificação exclusiva do descritivo da tela Transporte

**Autorização expressa da Titular:** manter o fluxo de Transporte como está — inclusive necessidade ativa, vínculo obrigatório a agendamento, PDF e permissões — e substituir somente a lista extensa “Como solicitar transporte”, considerada visualmente inadequada, por orientação breve no padrão visual existente.

**Alteração cirúrgica:** em `src/features/transport/TransportPage.tsx`, substituída somente a lista de etapas pela orientação “Solicitação de Transporte — Selecione o paciente e um agendamento válido para registrar a solicitação. A necessidade de transporte permanecerá ativa até seu cancelamento formal.” Reaproveitado o contêiner `home-ops` já usado no CAPO, sem nova paleta, CSS, componente ou comportamento. Commit `79f41593c187a562b7323027ff28221c6ea13ee4` na branch `main`.

**Preservação:** nenhum SQL, Supabase, formulário, pesquisa, consulta, agendamento, autorização, validação, PDF, salvamento ou fluxo de processamento foi modificado. **Verificação:** alteração do código registrada; build, testes automatizados, publicação Cloudflare e homologação visual ainda não confirmados.


---

## 19/11/2026 — VERDE: encaminhamento interprofissional exclusivamente para agendamento administrativo

**Decisão da Titular:** profissional encaminha paciente para outra especialidade; somente Gestor/Titular e Administrativo Operacional recebem e processam a pendência. Ao aprovar e atribuir um profissional, deve abrir a Agenda Geral com paciente, especialidade e destino preenchidos; a especialidade de destino só recebe o paciente após o agendamento real, e não uma tarefa de encaminhamento. Preservar histórico, notificações cabíveis ao solicitante, filas e componentes homologados.

**Evidência antes da manutenção:** encaminhamento de Ilton para José Luiz dos Reis, destinado a Juliana Teixeira Rios Camargo, criado às 13h25, aprovado às 13h34 e iniciado às 13h35 pelo Gestor em 19/11; sem consulta criada para o par paciente/profissional. Uma notificação indevida `referral_assigned` havia sido emitida à destinatária. Registro real não foi excluído, refeito, alterado ou agendado automaticamente.

**Banco aplicado:** migração `supabase/migrations/20261119200000_interprofessional_referral_admin_scheduling.sql` no GitHub, commit `447b48a31e90cc270aef3879432e5a9e057a6b35`, aplicada com sucesso no projeto `fftebavlhbfcrvrtnrld`. A leitura de encaminhamentos restringe a visão recebida à gestão administrativa; o destinatário não recebe nem processa a tarefa apenas por estar atribuído. O processamento de agendamento deixa de notificar a destinatária na aprovação; mantém feedback de aprovação ao solicitante. A conclusão genérica é vedada e a RPC `complete_interprofessional_referral_scheduling_for_interface(uuid,uuid)` exige agendamento efetivamente persistido e correspondente ao paciente, profissional, especialidade, ciclo e aprovação; registra vínculo `scheduled_appointment_id`, evento e aviso ao solicitante. RPC concedida somente a `authenticated`, protegida por checagem interna Gestor/AO; execução `anon` negada. As notificações anteriores permanecem para auditoria; não serão apagadas.

**Frontend versionado:** `src/features/referrals/ReferralsPage.tsx` commit `1f671c28`: aprovou/atribuiu → navegação direta à Agenda Geral, com paciente, especialidade, profissional e ID do encaminhamento; gestor/AO têm atalho para encaminhamentos já aprovados/em andamento; operações de destinatário removidas; profissional solicitante consulta os próprios enviados. `src/lib/supabase/rpc.ts` commit `fe77cb8f`: contrato tipado de vínculo de agendamento; `src/features/agenda/AgendaPage.tsx` commit `de6ec8a2`: pré-preenchimento e conclusão do encaminhamento somente após criação de consulta confirmada pela RPC; erro de vínculo informado sem afirmar que consulta não foi gravada. `tests/unit/referrals-page.test.tsx` commit `9769c340`: regressão de visões iniciais por perfil.

**Verificações:** migração retornou `success=true`; função de conclusão existe, com execução para authenticated e não para anon; código e testes versionados. **Não foram executados** build, Vitest, teste em navegador autenticado e confirmação do deploy Cloudflare. **Pendente de homologação:** validar em Gestor/AO que a aprovação abre agenda, que a marcação confirma e conclui o encaminhamento, que a notificação pós-agendamento retorna ao solicitante, que a destinatária não recebe pendência prévia e que, sem vaga, o fluxo operacional de fila permanece acessível. Não encerrar homologação sem testes.


---

## 19/11/2026 — VERDE: feedback ao solicitante após agendamento de encaminhamento

**Ocorrência real:** encaminhamento `313de7f1-e4c6-4f51-8122-9115c5fc7433` de Ilton para José Luiz dos Reis, destinado a Juliana Teixeira Rios Camargo, permaneceu `in_progress` apesar da consulta `4360b6c3-3fb7-4e4c-b38f-1b7056f2c08f` criada às 13h48 de 19/11/2026, para 23/11 às 16h30. O campo `operational_origin` dessa consulta tinha valor `ENCAMINHAMENTO ILTON`, e não estava vinculado ao encaminhamento; inexistia `referral_scheduled`.

**VERDE expresso:** corrigir vínculo real, emitir retorno ao Ilton e prevenir reincidência, preservando agendamento e auditoria.

**Implementação no GitHub `main` e Supabase:** migração `supabase/migrations/20261119202000_fix_referral_scheduled_feedback.sql`, commit `fcc8f26821f4ec19427f73acef99652db97431da`, aplicada com `success=true`. Trigger `trg_capo_complete_referral_on_appointment_insert` em INSERT de `patient_appointments` captura somente consultas novas com origem operacional de encaminhamento e correspondência **única**, encaminhamento aprovado/em andamento, mesmo paciente, profissional, especialidade e ciclo, e aprovação anterior à consulta. Se não houver correspondência única, não modifica encaminhamento; se houver, vincula, conclui, registra evento e notifica o solicitante sem duplicar aviso preexistente. A RPC explícita anterior continua disponível e idempotente. A migração também regularizou somente o par já auditado, validando todos os campos e sem recriar consulta.

**Verificação após implantação:** encaminhamento aparece `completed`, `scheduled_appointment_id=4360b6c3-3fb7-4e4c-b38f-1b7056f2c08f`; evento `completed` registrado às 13h54 de 19/11/2026 com `actor_role='sistema'`; notificação individual `referral_scheduled` ID `3530659f-f964-4ed1-aaf6-508bb9984b9b` enviada ao auth user do Ilton às 13h54, ainda sem leitura registrada. Trigger físico confirmado no Supabase. **Não foram realizados** testes de interface autenticada nem teste de criação de nova consulta após a migração; homologação preventiva do próximo caso permanece pendente. 


---

## 19/11/2026 — VERDE: aviso de atualização apenas após alteração real do frontend

**Solicitação e VERDE da Titular:** manter o aviso de atualização e a proteção contra interrupções, porém não notificar usuários por mera auditoria, consulta, relatório, alteração de Documento Mestre ou manutenção exclusivamente no banco. Atualização deve acontecer somente quando houver mudança nos arquivos utilizados pelo frontend CAPO. Não reconstruir ou alterar demais funcionalidades já homologadas.

**Diagnóstico:** `vite.config.ts` usava `Date.now()` para gerar `__CAPO_BUILD_VERSION__` e `/capo-version.json`. Assim qualquer compilação, inclusive decorrente de commit apenas documental, gerava identificador diferente e exibia `Nova versão do CAPO disponível`. O componente consulta a cada 60s e a recarga automática é condicionada à Home, inatividade de 120s, visibilidade, conexão e ausência de edição/diálogo; essa proteção permaneceu inalterada.

**Mudança controlada na branch main:** `scripts/capo-build-version.ts`, commits `8694f167` e `666e0838`, introduz hash SHA-256 determinístico truncado em 24 caracteres hexadecimais, calculado exclusivamente a partir de `src/`, `public/`, `index.html`, `package.json`, `package-lock.json`, `vite.config.ts` e do próprio gerador. Migrations, relatórios, auditorias, manuais e testes não entram no hash. `vite.config.ts`, commit `83f27c86`, deixa de usar timestamp e publica hash idêntico no bundle e no manifesto; builds sem mudança nos arquivos funcionais preservam a mesma versão, mesmo que o Cloudflare realize nova publicação. `src/components/system/CapoAutomaticVersionUpdate.tsx`, commit `3629ae54`, aceita o novo formato hexadecimal e o antigo timestamp numérico (compatibilidade da migração), preservando intervalos, proteção contra perda de dados, botão e mensagens. `tests/unit/capo-build-version.test.ts`, commit `38da3d7c`, adiciona regressões para estabilidade do hash, irrelevância de documentos/migrations/testes, e detecção de alteração real de JS/CSS/recursos públicos.

**Limites e verificação:** componente ainda usa atualização de página inteira, não hot-reload parcial em produção. Alteração exclusivamente no Supabase continua aplicável às próximas consultas e não exige download do bundle. Um primeiro aviso será normal na transição do identificador numérico antigo para o novo identificador por hash. O código foi relido na branch main; **não há comprovação de execução de testes, build, implantação Cloudflare nem inspeção dos gatilhos específicos do projeto Cloudflare Pages**. A garantia implantada é sobre o aviso no navegador: publicação documental não altera o hash nem solicita recarga. Verificar em homologação a sequência: publicação documental → sem aviso, commit de código → aviso, formulário em andamento → sem recarga automática.


---

## 19/11/2026 — VERDE: regularização de Angelo Aparecido Piva (CAPO 74) e proteção contra reagendamento duplicado

**Relato e autorização expressa:** Titular informou ter desmarcado em 18/11 a consulta de 19/11 com Ilton e reagendado Ângelo para 25/11. O paciente permaneceu na agenda de 19/11 e o profissional marcou Falta; Titular requisitou regularização, prevenção de recorrência e retirada específica da fila ativa de Faltosos.

**Evidências anteriores, sem inferências além do registro:** consulta antiga `dc4c5712-615e-4e83-bf97-358e033eb131` (19/11 11h30 BRT) estava `faltou` desde 13h35; consulta nova `3563a474-734d-4faf-b4b8-d5e79ce0fc54` (25/11 10h30 BRT) foi criada em 18/11 às 16h02 como retorno administrativo independente, sem `rescheduled_from_id`. Auditoria não apresentava UPDATE de cancelamento/remarcação anterior; somente criação da nova. A ocorrência `patient_no_show_followups` `8c675b38-eb9b-4916-9470-326d78594f51` estava `em_contato` com registro administrativo explícito de que paciente já havia sido reagendado.

**Regularização cirúrgica aplicada e consultada após gravação:** ocorrência de Faltosos alterada para `encerrado`, vinculada ao agendamento válido de 25/11 e com nota administrativa de correção; contato e histórico de falta originais foram preservados. Consulta antiga alterada de `faltou` para `remarcado`, com anotação explicativa e trilha de UPDATE. Consulta de 25/11 permaneceu `agendado` e recebeu `rescheduled_from_id` apontando para a antiga, `reschedule_origin='manual'` e justificativa administrativa. Paciente, profissional, ciclo, especialidade, cronologia e status foram validados antes das mutações. **Nenhum agendamento foi recriado ou excluído.** No banco, conferidos os dois status, os IDs vinculados, fila encerrada e transições antigas/novas na auditoria.

**Proteção preventiva no frontend `main`:** `src/features/agenda/AgendaPage.tsx` commits `da6ea09c42de97d5b286aa8ab17668e647e7c180` e `04dc831bd250590bf33baccbb32ed85537725dbd`. Antes de gravar novo agendamento administrativo, consulta o histórico autorizado do paciente; quando existe outro agendamento futuro ativo com o mesmo profissional, exige confirmação explícita de que a nova consulta é **adicional** e que as duas devem permanecer; caso substitua a anterior, instrui usar a rotina homologada de **Remarcação**, que torna a antiga `remarcado` e vincula as duas na transação. Sem consulta do histórico ou profissional validado, impede gravação; verificação é refeita no clique. O usuário pode manter dois horários legítimos (ex.: dois slots consecutivos), mas não por aceitação silenciosa. Não foi introduzido cancelamento automático de consultas distintas por apenas coincidirem paciente/profissional, preservando retornos recorrentes legítimos.

**Estado de verificação:** ajustes dos registros de produção confirmados com SELECT e audit_logs. Proteção da interface escrita no GitHub, mas **sem evidência ainda de build, Vitest, publicação Cloudflare ou teste autenticado e homologação da Titular**. Não declarar proteção totalmente homologada até conferir alerta em novo agendamento com consulta ativa, remarcação normal e possibilidade consciente de consulta adicional.


---

## 19/11/2026 — VERDE: somente rótulo do botão de Faltosos (Gestor/AO)

**Autorização:** substituir exclusivamente o texto visível do botão `Solicitar remarcação` por `Agendar` na tela administrativa de Faltosos. A Titular confirmou expressamente que o fluxo atual deve ser mantido, sem introduzir um fluxo novo para Assistência Social.

**Execução:** `src/features/no-shows/NoShowsPage.tsx`, branch `main`, commit `09246c5d812fde025c10ae3736812ef94556c9b6`: alterada uma única ocorrência do texto do botão. Não houve alteração de evento `onClick`, chamada de RPC `requestNoShowRescheduling`, permissões, banco, agendamento, filas, estados ou componentes de outros perfis.

**Comportamento preservado e ressalva funcional:** o botão agora é rotulado `Agendar`, mas continua executando a solicitação administrativa de remarcação e encaminhando-a à fila, **sem abrir a Agenda Geral diretamente**. Essa correspondência entre texto e ação foi informada à Titular antes da autorização. Nenhum teste em navegador, build ou publicação Cloudflare foi confirmado nesta etapa.


---

## 19/11/2026 — VERDE: Faltosos → Agenda do profissional → confirmação → notificação individual

**Decisão da Titular:** botão `Agendar` da fila administrativa de Faltosos deve abrir diretamente a agenda do profissional da consulta em que houve falta para remarcação; apenas depois que a nova consulta for concluída, notificar o profissional. Não criar nova consulta independente, não encerrar fila antes da confirmação e não envolver Assistência Social nessa mudança.

**Frontend:** `src/features/no-shows/NoShowsPage.tsx`, commit `87d62e57fa2d54bfacf62b52e092abfa866bb8b1`: `Agendar` vira `Link` para `/agenda` com `origin='no_show_reschedule'`, patientId, patientName, professionalId e appointmentId originais, tanto com solicitação administrativa prévia quanto sem ela; ocorrência encerrada apresenta apenas texto de histórico. Removido o acionamento da RPC de solicitação intermediária desse formulário. `src/features/agenda/AgendaPage.tsx`, commit `9483fd93c2b88ede9889c23d241507cb3eb4c4f0`: receber esses dados abre a tela oficial em modo `remarcacao`, pré-seleciona consulta e profissional, mantém a origem `faltoso`, trava alteração do tipo/agendamento original e verifica correspondência paciente/profissional antes de confirmar; usa o agendamento/remarcação, a comunicação ao paciente e as regras de vaga já existentes.

**Banco:** migração `supabase/migrations/20261119220000_notify_professional_after_no_show_rescheduling.sql` commit `f6e7b5b233efcd223c54586f4812e30e56e1703d`, aplicada com sucesso. Amplia a função `close_no_show_followup_after_reschedule()` existente sem modificar seu gatilho: após vínculo por `rescheduled_from_id` e `reschedule_origin='faltoso'`, encerra a ocorrência, registra o evento no timeline, procura a conta ativa do profissional de destino e envia **notificação individual** `no_show_rescheduled` com data/hora brasileiras e referência à nova consulta, evitando duplicidade. Notificação e encerramento ocorrem na transação de remarcação, não no clique do botão. Migração `supabase/migrations/20261119221000_enforce_no_show_same_professional.sql` commit `5325416cbe13676893a643c06f5c154a8096e103`, aplicada com sucesso, restringe a origem `faltoso` na RPC `reschedule_appointment_for_interface` a profissional idêntico ao original e exige ocorrência de Faltosos ainda ativa; não interfere nas outras origens de remarcação.

**Regressão versionada:** `tests/unit/no-shows-page.test.tsx` commit `86f9ef79f772043733e469112ea14d349cf0179e`, com cobertura de Link `Agendar` e ausência de criação de solicitação ao clicar; testes existentes recebem contexto de navegação.

**Verificação:** migrações Supabase retornaram `success=true`; existência do gatilho real e cláusulas de encerramento/notificação verificadas no banco; ocorrência já regularizada de Angelo Aparecido Piva segue `encerrado`, com consulta anterior `remarcado` e novo retorno de 25/11 às 10h30 mantido. Nenhum agendamento real de teste foi feito; **a execução de build, Vitest, navegação autenticada, entrega do aviso e publicação Cloudflare permanece pendente de homologação**. Não alterar dados de pacientes reais para teste.


---

## 19/11/2026 — VERDE: quatro abas funcionais no módulo Faltosos

**Autorização:** Titular identificou na imagem botões "Acompanhar faltas", "Contatos", "Motivo / providência" e "Remanejamento / Remarcação" aparentemente estáticos, solicitou consulta ao Documento Estrutural e Documento Base e autorizou com `VERDE` a correção pontual para cada aba exibir sua função. Referências: `CAPO_ESPECIFICACAO_FUNCIONAL_ESTRUTURAL_DA_INTERFACE_2026-09-12.md`, `CAPO_ESPECIFICACAO_ESTRUTURAL_DA_INTERFACE_2026-09-12.md` e `CAPO_MATRIZ_FUNCIONAL_DE_PERFIS_E_AUTOMACOES_2026-09-12.md`.

**Causa comprovada:** `NoShowsPage.tsx` mantinha estado `view` e alternava `setView`, mas a área à direita não utilizava o estado para selecionar os formulários; os quatro botões eram visualmente clicáveis, sem separar seus conteúdos.

**Mudança cirúrgica:** `src/features/no-shows/NoShowsPage.tsx` commit `98750a3bb4b3aa68dfce4d0b3ff41c07648f17b2`: mantém lista de ocorrências selecionáveis e resumo operacional; vista `faltas` mostra acompanhamento e histórico; `contatos` mostra WhatsApp, método, resultado, aceitação, situação e histórico; `motivo` mostra formulário de resultado/estado/próximo contato/próxima ação/observação e histórico; `remarcar` mostra somente o link Agendar para a Agenda Geral filtrada pelo profissional original, ou aviso de ocorrência encerrada. Operações existentes `registerNoShowContact`, `getNoShowContacts` e remarcação por `/agenda` não foram modificadas. Para ocorrências encerradas, os formulários de escrita deixam de aparecer, mas o histórico continua consultável. Nenhuma tabela, perfil ou permissão do Supabase foi alterada.

**Testes atualizados:** `tests/unit/no-shows-page.test.tsx` commit `a42f0c383fe95de0180c9c7720b1bb7e6ff9d303` adaptou os testes existentes à seleção de abas e acrescentou verificações de conteúdo condicional, botão Agendar exclusivo da remarcação e proteção dos registros encerrados. **Execução de testes automatizados, build, publicação Cloudflare e homologação autenticada não foram comprovados nesta etapa.** A correção é alteração de interface e precisa ser publicada antes de ser vista na tela do usuário.


---

## 19/11/2026 — VERDE: três colunas de ocorrências em Faltosos, sem filtro por situação

**Ordem da Titular:** substituir o filtro de situação na tela administrativa de Faltosos por três colunas fixas `Ocorrências novas`, `Ocorrências pendentes` e `Ocorrências encerradas`. Ao selecionar o paciente, apresentar o acompanhamento abaixo das colunas, mantendo os quatro botões funcionais anteriores, a mesma origem de dados, a remarcação e as notificações.

**Classificação preservando os estados reais:** `pendente` fica em **Novas**; `encerrado` em **Encerradas**; `em_contato`, `contatado`, `nao_localizado`, `recusou` e `remarcacao_solicitada` em **Pendentes**, mantendo os rótulos de estado específicos dentro de cada ocorrência. Essa categorização é de apresentação: não reclassifica status nem modifica banco.

**Frontend, branch main:** `src/features/no-shows/NoShowsPage.tsx` commit `40a78145a9927c7f31de27c7d5a361aac572931e` introduz as três colunas e retira `statusFilter` e o seletor `Situação/Todas`; os cartões selecionáveis carregam o mesmo registro na área de acompanhamento abaixo. Commit `365fe114085f67674b1912c38e607744c1327e4b` passa a consultar lotes de até 100 ocorrências pelo contrato existente, com `Carregar mais ocorrências` quando necessário, sem ocultar filas acima de 100 registros. `src/features/no-shows/no-shows-page.css` commit `66cbe0bb6db782bb51480ee80e0ae6fc21fdd9af` estabelece três colunas iguais em desktop, empilhamento responsivo e acompanhamento abaixo, sem alterar estilos de outras páginas. `tests/unit/no-shows-page.test.tsx` commit `91026b0db1519f47e21b7ddaea8c593a8f72bc41` adiciona cobertura de agrupamento, remoção do filtro, seleção de ocorrência encerrada e consulta sem filtro no serviço.

**Escopo:** não foram alterados Supabase, status de pacientes, ocorrências, regras de remarcação, notificações ou permissões; fluxo da Assistência Social preservado. **Pendente:** execução de testes/build, confirmação de deploy Cloudflare e homologação visual autenticada da Titular; não declarar testado ou publicado sem evidência.


---

## 19/11/2026 — VERDE: ocorrência de Faltosos em página separada, sem rolagem longa

**Solicitação:** a Titular determinou que, ao clicar no nome em uma das três colunas de Faltosos, o CAPO abra outra página de acompanhamento, para evitar formulário extenso abaixo da lista; inserir `Voltar para Faltosos`. VERDE concedido nesta conversa.

**Implementação na branch main:** `src/features/no-shows/NoShowsPage.tsx` commit `437dfd54cda553d32496db97ed7f924538b3e7e0` cria navegação por URL dentro da rota existente `/faltosos`, utilizando `?ocorrencia=<followup_id>`. A página principal mostra **apenas as três colunas** de Novas, Pendentes e Encerradas; nomes são links e não mais seletores que estendem a mesma página. Ao acessar `/faltosos?ocorrencia=...`, apresenta somente o acompanhamento da ocorrência e suas quatro abas já homologadas, ocultando as três colunas; `Voltar para Faltosos` remove o contexto e retorna à página principal. A rota existente e suas proteções de acesso são preservadas. IDs enviados por notificações via `initialContextId` continuam aceitos, e a navegação de retorno limpa `contextId` no estado. A consulta e o histórico permanecem vinculados ao mesmo `followup_id`. Commit `646bdeb941cedd58a979fdd8df45ec5c49ca963e` permite localizar ocorrências profundas em lotes de 100; commit `5a0aee66febfebe26fc96170a947c3bed68d2ebe` limita repetição automática em caso de erro de paginação.

**Estilo:** `src/features/no-shows/no-shows-page.css` commit `5135b36bcf9779c533493e39ce4eaeabaa6893e2` torna os cartões de ocorrências links e estiliza o botão Voltar, mantendo layout responsivo da lista.

**Regressões:** `tests/unit/no-shows-page.test.tsx` commit `2425bbd6624bbb4b8204a61e0180cb2aa605ecd7` atualiza seleção pelo link, verifica separação entre quadro e acompanhamento e retorno às colunas, sem mudar contratos de RPC. **Nenhuma modificação no Supabase**, nos status, nas remarcações, no disparo de notificações, nas permissões ou na Assistência Social.

**Limites:** alterações versionadas e inspecionadas no GitHub; execução de Vitest, build, publicação Cloudflare e teste visual autenticado ainda não foram confirmados. Não declarar homologação da interface sem essas evidências.


---

## 19/11/2026 — VERDE: Home Gestor/Titular — atividades reais, indicadores, diagnóstico e cadastro no alto

**Autorização expressa:** a Titular aprovou quatro adequações da Home: integrar Atividades Recentes à auditoria global, mostrar indicadores gerenciais reais, consultar o Status do Sistema e mover o botão colorido de Cadastro de Profissionais para o alto, ao lado de Equipe. Complementou durante a execução: **manter a cor e o padrão visual do CAPO**.

**Escopo e evidências:** `src/features/gestor/GestorHomeSnapshots.tsx`, commit `5ebf33ae8e614991966e987f42e6704e70f779fb`, implementa três componentes usando exclusivamente os contratos CAPO existentes `getAuditLogs` (6 eventos recentes, período até sete dias, limitado pelos controles da RPC de auditoria), `getReportsDashboard` (mês atual), `getTechnicalSystemStatus` (resumo de componentes técnicos). Todos usam loading/empty/error com mensagem explícita, botões Atualizar, recarga ao retornar à janela e revisão periódica de 60s durante página visível. A auditoria mostra ação, área, autoria, horário e resumo autorizado; leva para `/gestor/auditoria`, não para a timeline individual do paciente. Os indicadores seguem as métricas reais `patients.active_current`, `patients.registered_period`, `agenda.realized_period` e `agenda.no_show_period`, com período definido pelo relógio de Brasília; ajustes no commit `e2c307970fbe54cdda62c5f43c480b726e99bd43`. O diagnóstico exibe estado consolidado dos componentes retornados pela função canônica, com link para `/tecnica`, sem exibir status fictício.

**Integração visual:** `src/features/gestor/GestorDashboard.tsx`, commit `e1a68e44fe9513b178b42eeedc3547f71bf9a393`, substitui o link estático Atividades Recentes pelo painel real, mantendo-o abaixo de Aniversariantes e acima do quadro de manutenção; os resumos de indicadores e status são exibidos abaixo da agenda, e o atalho `Cadastrar profissional` foi movido imediatamente depois de `Equipe` no grupo superior. A rota original `/gestor/administracao` continua inalterada; não há duplicação do formulário.

**Padrão cromático CAPO:** `src/features/gestor/gestor.css`, commits `0ac053d9ab5bf2b47023f1bf1b508fabb923bb2c` e `da07af69ed14103b48dcdb31aeeab742d6b53b68`: atalho usa o mesmo azul institucional `#006bd9`, base `rgb(232 246 255 / 82%)`, fontes, arredondamentos e sombras do padrão `gestor-quick-card`; mantém distribuição superior, agenda de dois dias e coluna lateral. O resumo inferior reorganiza-se em duas colunas responsivas e preserva a lista de alterações estruturais aprovadas. `tests/unit/gestor-dashboard.test.tsx`, commit `1401164b1c68b01d7c3622ccb264a49d1ebc8e5a`, revisa asserções de atalhos, ordem Equipe/Cadastro, presença dos quadros e links aos módulos oficiais.

**Segurança e não regressão:** nenhuma tabela, permissão, função ou migration alterada; consumidas apenas RPCs oficiais com autorização e isolamento de produção/homologação. **Testes unitários, build e publicação Cloudflare não foram comprovados nesta execução; a Titular ainda não homologou o resultado visual em produção.** Não registrar como produção testada sem evidência.


---

## 19/11/2026 — VERDE: quatro contadores de pacientes na Home Gestor/Titular

**Pedido e aprovação:** incluir na Home Indicadores do Sistema as quantidades de **Pacientes cadastrados**, **Pacientes ativos**, **Aguardando resposta** e **Encerrados**, mantendo identidade visual e separação produção/homologação. VERDE expresso recebido.

**Auditoria prévia de dados (somente leitura):** `patients.status` não representa resposta à Oferta CAPO, portanto não se pode inferir espera pelo status `ativo`. A espera é registrada em `patient_active_searches` com `search_type` `initial` ou `offer_rescue`, `flow_status='ativo'`, `closed_at is null` e `accepted_service is distinct from true`. As duas filas podem ter o mesmo paciente (2 sobreposições observadas), devendo usar `DISTINCT patient_id`. Consulta pontual a pacientes reais, excluindo `is_test`, retornou **84 cadastrados, 45 ativos fora da fila de resposta, 38 aguardando resposta e 1 encerrado por óbito** (valores sujeitos a variação em produção). Encerrados inclui `status` encerrado/inativo/óbito e/ou marcação `deceased`; a categoria de óbito não deve reaparecer como ativa.

**Implementação:** migration `supabase/migrations/20261119230000_home_patient_status_counts.sql`, commit `8cca3cb91e43865414ffed6110b58047fe3d9bb8`, aplicada ao projeto `fftebavlhbfcrvrtnrld` com sucesso. Cria RPC `get_home_patient_status_counts_for_interface()` somente leitura, `SECURITY DEFINER`, com sessão autenticada, conta ativa, termo vigente e papel administrador verificados dentro do banco. Isola `patients.is_test` conforme `capo_is_homologation_account()`; `anon` sem permissão, `authenticated` com execução sujeita às verificações internas. Um paciente aparece uma vez no total e é classificado por status atual e Oferta/Resgate em aberto; nenhum dado pessoal individual é devolvido.

**Frontend:** `src/lib/supabase/rpc.ts`, commit `d5e0fd52e8c9349ad833c40ce2f0cbcc8d9ecc28`, adiciona método oficial da RPC sem filtros controlados pelo cliente; `src/features/gestor/GestorHomeSnapshots.tsx`, commit `9c68847aa6687f8f56ada3115f410a62ba4645e3`, substitui o resumo genérico do mês pelo quadro de quatro totais solicitados, mantendo fonte de dados, atualização e cartão no padrão existente do CAPO. O relatório gerencial completo permanece acessível pelo link. Teste de contrato acrescentado a `tests/unit/rpc-team-management.test.ts`, commit `a8db373ec71287ad1534066c65e381f0568dd4c2`.

**Verificações:** migration retornou `success=true`; função existe no Supabase e possui `SECURITY DEFINER`, `authenticated` pode executar, `anon` não. A regra de contagem foi reproduzida com SELECT antes de aplicar e confirmou a separação dos 84 pacientes. **Pendente:** execução local de Vitest/build e teste autenticado de tela/deploy Cloudflare; não declarar a interface homologada sem evidências. Os contadores de encerrados incluem óbito como encerramento administrativo do cadastro e não equivalem automaticamente a encerramento de uma especialidade.


---

## 19/11/2026 — VERDE retomado: ampliar Agenda da Home, mover alterações aprovadas e incluir Encaminhamentos

**Sequência de autorização:** após aprovação visual da disposição da Home Gestor/Titular, a Titular declarou `PARE`, e nenhuma gravação foi feita naquela etapa. Em seguida, solicitou integrar ao mesmo escopo o botão colorido `Encaminhamentos`, sempre respeitando as cores da logomarca, os ícones e o design CAPO. A Titular emitiu um novo **VERDE** autorizando explicitamente a execução conjunta.

**Mudanças pontuais, branch main:**
- `src/features/gestor/GestorDashboard.tsx`, commit `22f7a55a4e7fbab77094873893c25619a793b703`: insere `Encaminhamentos` em **Acessos rápidos**, na sequência de Solicitações, usando a classe institucional existente `gestor-quick-green`, ícone `clipboard` já disponível e a rota existente `/encaminhamentos` (sem criação de fluxo paralelo). Move o artigo existente `gestor-approved-agenda-changes` de `gestor-summary-grid` para a coluna lateral `gestor-side-stack`, **imediatamente após `MaintenanceNoticeBoard`**, preservando integralmente a lógica `getAgendaChangeRequests('aprovada')`, os estados de carregamento/vazio/erro, `Atualizar solicitações` e `Efetivar alteração aprovada`. Quadro não duplicado: aparece só uma vez. Mantém `Aniversariantes`, `AuditRecentActivities`, `MaintenanceNoticeBoard` e, abaixo do quadro central, `HomeIndicatorSummary` e `HomeTechnicalStatus`.
- `src/features/gestor/gestor.css`, commit `2845a78f72aec8af9a2eb351a9516b47573deb7a`: amplia a área horizontal da Agenda de dois dias úteis no desktop com grid da Home Gestor/Titular `minmax(0,3.2fr) minmax(285px,.9fr)`, mantendo a lateral compacta e os espaços legíveis. Para larguras de até 1150px, empilha as áreas sem forçar painel lateral estreito. Garante quebra adequada de controles do quadro deslocado. CSS escopado a `.gestor-dashboard` para não modificar o painel do Administrativo Operacional e preserva as classes e cores institucionais atuais.
- `tests/unit/gestor-dashboard.test.tsx`, commits `a6538eb945e8026a437c44552052e422d741c9fd` e `987a551b1514945b0f8b2eb74f9a347659afaabf`: novas asserções para rota e cor do atalho Encaminhamentos; artigo de alterações aprovadas único e presente na lateral depois do componente `.capo-maintenance-notices`; ausência de duplicação do quadro no resumo inferior; agenda ainda visível.

**Preservação:** nenhum schema, migration ou registro de pacientes alterado; nenhuma modificação nas regras de agendamento, atendimento, bloqueios, remanejamento, notificações, autorização de aprovações ou fluxo de Encaminhamentos. CSS usa apenas paleta e padrões de cartões já usados pelo CAPO.

**Limites verificáveis:** alterações gravadas no GitHub `main` e inspecionada estrutura JSX, mas ainda não houve execução demonstrada de Vitest/build, publicação Cloudflare ou homologação visual autenticada. Não declarar essas etapas concluídas sem evidência.


---

## 19/11/2026 — VERDE: Agenda Geral preenche o espaço vertical livre da Home Gestor/Titular

**Autorização:** a Titular solicitou eliminar o grande espaço em branco abaixo da Agenda Geral de dois dias úteis na Home do Gestor/Titular: **"não deixar buracos, expandir até preencher o buraco atual"**, com organização também do conteúdo interno, sem criar horários nem consultas fictícias. A Titular emitiu **VERDE**.

**Implementação cirúrgica no frontend:** `src/features/gestor/gestor.css`, commit `40a60b8c643bef853432af5866bab1a1c473eae5`. Em desktops com largura superior a 1150px, a grade principal da Home Gestor/Titular passa a estender seus itens até a altura da coluna lateral; o componente existente `capo-two-day-home` passa a organizar cabeçalho, grade de dois dias e rodapé com flexbox; as duas colunas acompanham essa altura; as listas de consultas e os cartões reais podem ocupar o espaço vertical sem o antigo limite interno de 415px; a disponibilidade livre real, inclusive a mensagem de ausência de horários, ocupa a área restante usando o esquema cromático institucional já adotado pelo CAPO. O ajuste não gera slots adicionais nem registros duplicados. Em telas com até 1150px, a Home mantém o comportamento responsivo previamente existente, sem forçar preenchimento artificial em dispositivos estreitos.

**Preservação:** estilos estritamente sob `.gestor-dashboard`; sem tocar em `AdministrativeTwoDayAgenda.tsx` ou `DailyTeamAgendaRows.tsx`, regras de horários, confirmação, avisos, remarcação, cancelamento, registros reais, Supabase, Administração Operacional, manutenção ou indicadores. O quadro de alterações aprovadas continua abaixo dos avisos de manutenção na lateral; o atalho Encaminhamentos permanece no topo.

**Verificação e limites:** modificação registrada na branch `main` e inspecionada; **execução de testes automatizados, build, publicação Cloudflare e homologação visual autenticada não foram confirmados**. Monitorar em telas grandes com agendas muito cheias ou vazias para assegurar legibilidade.


---

## 19/11/2026 — VERDE: Renovação de Receita, continuidade médica e acompanhamento AO/Gestor

**Decisão aprovada:** corrigir a continuidade do fluxo entre a ação médica `Recebido` e a decisão `Receita pronta` / `Necessita consulta`, preservando retorno automático ao Administrativo Operacional (AO) e visibilidade ao Gestor/Titular, sem gerar duplicações. A Titular autorizou **VERDE** após confronto com a Matriz Funcional de 12/09/2026, seções 11.3, 14.9 e 18.10, e histórico 28.28, 28.35, 28.58.

**Evidência de produção antes da intervenção, somente leitura:** no dia 19/11/2026 uma solicitação real destinada a Ilton foi criada em `awaiting_medical`, aviso individual registrado/lido e ação `medical_started` executada pelo login real de Ilton. Permaneceu em `medical_in_progress`, sem `medical_outcome`, `medical_returned_at` ou `medical_processed_by`. A conta estava ativa com perfil principal `profissional`, adicional `coordenador`, primeiro acesso concluído e capability `renovacao_receita`. Não se constatou erro de login ou de autorização.

**Causa no frontend:** `RenewalPrescriptionPage.tsx` iniciava o filtro médico em `awaiting_medical` e, após confirmar `start` no banco, executava `loadItems()` mantendo esse filtro. A solicitação passava para `medical_in_progress` e desaparecia da lista de recebidas, interrompendo a continuidade sem avisar como encontrar a próxima etapa.

**Correção na branch main:** `src/features/renewals/RenewalPrescriptionPage.tsx`, commit `e5f727efc72d8d91c4b604732ece5ef46821910d`: depois de a RPC confirmar `start`, a tela preserva a identificação da solicitação, muda para `Em andamento`, exibe imediatamente os campos e as ações de decisão médica, e faz nova consulta oficial ao banco pela mudança do filtro. No erro, mantém comportamento anterior e apresenta mensagem. As decisões `renewed` e `needs_consult` e suas validações permanecem inalteradas. `tests/unit/renewal-prescription-page.test.tsx`, commit `570213e27cd48285828f4b94aeb86f9e9d42fdb1`: inclui regressão `Recebido → Em andamento → decisões disponíveis`, proteção da separação de controles por perfil e consulta de casos `awaiting_admin` nos papéis `administrador` e `administrativo_operacional`; corrige seleção do filtro no teste preexistente para `medical_in_progress`.

**Notificações e papel administrativo (sem migração):** a RPC existente `manage_prescription_renewal_medical_for_interface` gera **um único aviso** dirigido a `administrativo_operacional` quando a decisão médica é registrada, com tipo `prescription_renewal_ready` ou `prescription_renewal_needs_consult`, entidade `prescription_renewal_requests` e vínculo da solicitação; a mesma solicitação passa para `awaiting_admin`. A RPC de leitura `get_my_notifications_for_interface` e as versões por estado/categoria incluem `or 'administrador'=any(v_roles)` na regra de autorização, de modo que o Gestor/Titular também lê os avisos gerais administrativos existentes, respeitado o isolamento e a visibilidade do paciente. O frontend `App.tsx` mapeia a entidade para `/receita`. **Não se cria outro aviso duplicado nem se altera banco/permissões.** Isso difere da hipótese inicial de que o Gestor não receberia: o código real da consulta de notificações demonstra que já recebe a notificação de AO em sua visão autorizada.

**Preservação:** nenhuma alteração no registro real do Ilton, em pacientes, termos, Auth, permissões, decisão clínica, conteúdo da prescrição, procedimentos de atendimento, agendamento, contato com pacientes, isolamento de homologação ou Supabase.

**Limites:** inspeção do código e das RPCs concluída. Testes automatizados foram acrescidos, **mas execução Vitest/build, validação visual autenticada em Ilton/AO/Gestor e publicação Cloudflare ainda não comprovadas**; não declarar a correção homologada na produção sem essas evidências.


---

## 19/11/2026 — VERDE: calendário oficial de feriados não conta como dia útil na Home administrativa

**Autorização:** a Titular solicitou reconhecer feriados nacionais, de Minas Gerais e do município de Pouso Alegre para que, em particular, o bloqueio de agendas feito em 20/11/2026 não seja interpretado como um dia útil no quadro de dois dias da Home do Gestor/Titular e do Administrativo Operacional. **VERDE** recebido. Bloqueio anterior, justificativa e agendamentos reais intocados.

**Confronto prévio:** `src/features/home/AdministrativeTwoDayAgenda.tsx` calculava dia útil considerando somente sábado e domingo, causando exibição de feriados na Home. Buscas no repositório identificaram esse cálculo `nextBusinessDay` como ponto concreto de dependência da regra de dia útil. O banco já tem o tipo de exceção `feriado` para bloqueios reais de agenda; esse mecanismo não deve ser substituído nem ativado automaticamente apenas pelo calendário.

**Implementação versionada:**
- `src/lib/calendar/capo-holidays.ts`, commits `60e9aadcba79ed20ba8436087f9fca8ed314c985` e `fa076d6535e761c1b8a1be1b82560411c4363950`: utilitário compartilhável com `capoHolidaysForYear`, `capoHolidayOn`, `capoIsBusinessDay`, `capoNextBusinessDay`. Combina datas nacionais fixas, Paixão de Cristo (data móvel), feriados municipais (Corpus Christi móvel, Senhor Bom Jesus em 06/08 e São Paulo da Cruz/Emancipação em 19/10). Tiradentes em 21/04 também é Data Magna de Minas Gerais: uma única data contada como não útil, sem duplicidade. Computus gregoriano calcula datas móveis por ano, inclusive viradas. Fonte principal municipal: Lei Ordinária Pouso Alegre 5.070/2011, arts. 1º e 2º, https://www.legislador.com.br/legisladorweb.asp?ID=122&WCI=LeiTexto&aaLei=2011&inEspecieLei=1&nrLei=5070 ; feriados nacionais 2026 e distinção de pontos facultativos: https://agenciagov.ebc.com.br/noticias/202512/confira-o-calendario-oficial-de-feriados-nacionais-e-pontos-facultativos-em-2026 ; 20/11 Lei 14.759/2023. Pontos facultativos do município ou do estado **não são automaticamente feriados nem bloqueios CAPO**.
- `src/features/home/AdministrativeTwoDayAgenda.tsx`, commit `310692172a21a70c8a14c15717227f5bd0066da0`: usa utilitário para selecionar os dois próximos dias úteis na Home administrativa compartilhada, sem alterar RPCs, slots, horários nem banco. Em 19/11/2026 mostra 19/11 + 23/11; em 20/11/2026 apresenta 23/11 + 24/11; sábados/domingos continuam ignorados.
- `tests/unit/administrative-two-day-home.test.tsx`, commit `d3023a5772f3804f94498fcaaf736bc2a4c2cd2a`: ajusta expectativa antiga que considerava 20/11 útil e cobre feriados nacionais, feriados municipais móveis/fixos, Data Magna MG, pontos facultativos e fim de semana.

**Não escalar indevidamente:** o VERDE não autoriza cancelar/agendar/remanejar pacientes automaticamente, criar bloqueios gerais, modificar o calendário das grades profissionais ou alterar a governança de dispensa. O cálculo visual da Home não substitui a grade real (que permanece consultável em Agenda Geral), nem impõe calendário de pontos facultativos não homologados. O utilitário agora está disponível para outras funções que explicitamente necessitem de *dia útil*, mas a integração atual foi restrita ao consumidor identificado e aprovado.

**Verificação:** arquivos inspecionados e gravados no GitHub `main`; testes unitários escritos, porém sua execução, build, deploy Cloudflare e homologação autenticada ainda não foram confirmados.


---

## 19/11/2026 — VERDE — correção auditável de confirmação manual registrada por engano

**Ocorrência:** Gestor/Titular informou ter confirmado manualmente uma consulta por engano e pediu solução para corrigir a confirmação sem cancelar o agendamento. Foram aprovados os resultados **Confirmação pendente**, **Paciente avisado — aguardando resposta** e **Contato realizado — sem resposta**, exigência de motivo, preservação do histórico, segurança do link individual do paciente e disponibilidade para **Gestor/Titular e AO**. **VERDE** explícito nesta conversa.

**Confronto técnico:** o botão `Confirmar` da Home administrativa executava `register_appointment_previsit_contact_for_interface` (e para familiar `register_family_psychology_previsit_contact_for_interface`), gravando `confirmou` em histórico append-only e encerrando automaticamente `appointment_confirmation_unanswered` pelo gatilho `capo_close_unanswered_on_manual_confirmation`. Não havia API própria para desfazer a confirmação manual. Essa confirmação prévia **não** altera `patient_appointments.attendance_status`, não confirma presença profissional e não inicia atendimento.

**Supabase — migration real aplicada** `supabase/migrations/20261119170000_correct_manual_previsit_confirmation.sql` (commits `eca3fb89730775244b13acec8682fa2f2f82cef8` e `b686511bc946e49ae15a93fe46aaaa82ded9a832`): a função autenticada `public.correct_manual_previsit_confirmation_for_interface(uuid,text,text,text)`, `SECURITY DEFINER` com checagem de termo, conta ativa e papel administrativo, validação de paciente/ambiente com `capo_assert_patient_write_context`, consulta ainda agendada e último evento `confirmou`. Impede corrigir confirmação efetuada por link individual (`decision=comparecera`). Exige motivo de 5 a 500 caracteres e insere **novo** evento de contato `correcao_pendente`, `avisado` ou `sem_resposta`, sem atualizar nem excluir o anterior. Tabela `capo_manual_confirmation_corrections` audita agendamento, origem, contato anterior, resultado anterior/novo, justificativa, ator e horário; RLS habilitada, sem permissões diretas `authenticated`/anon. Novo aviso operacional de confirmação pendente só é gerado se havia alerta `appointment_confirmation_unanswered` histórico encerrado e não há outro alerta ativo para a mesma consulta/entidade; o aviso anterior fica preservado. A função não altera consulta, presença, ausência, notificações individuais de outros fluxos ou resultado do paciente no link.

**Frontend — interface compartilhada:** `ManualConfirmationCorrection.tsx` (commits `ba3286da5d3fa820afdb44502e9f7493f5abbcf9`, `2a0b78b4f9ce15db819f8891fa8875a8a4b2bd16`, `3b0945e2c2ce3c32e040cdbc28e667407aa79847`) e `manual-confirmation-correction.css` (`ab0a84b8aa053bb7b4efccf9e12e6d0cfe6d27fb`). Exibe botão `Corrigir confirmação` somente quando há confirmação manual vigente, campos de resultado e motivo obrigatório, `Salvar correção` e `Voltar`. `DailyTeamAgendaRows.tsx` (commit `5b46efd07d27744b585dd08a7e3cb7bddaf81198`) na Home administrativa e `AgendaPage.tsx` (commit `155f4351fc13479b5704b6da09ae2abb53f35293`) na Agenda Geral, incluindo Familiar/Cuidador. `agenda-page.css` foi limpo de estilos duplicados (`0eeb017e65545e8375ce96e7c5e355e513d900cc`). Estado corrigido é exibido de modo claro. Botão nunca aplica atualização local em caso de erro da RPC.

**Testes de regressão adicionados:** `tests/unit/manual-confirmation-correction.test.tsx` (commit `cda824205976fb002206bbdc5350ddda48f65cf6`) com casos de motivo obrigatório, confirmação positiva do backend e falha de autorização/resposta pelo link. **Execução dos testes/build não confirmada**; homologação real e publicação Cloudflare pendentes.

**Verificação física:** confirmação de existência da nova RPC (`SECURITY DEFINER`), permissão de EXECUTE para `authenticated` e não para `anon`, constraints dos dois históricos ampliadas, tabela de auditoria com RLS ativo e consulta da leitura atual `last_notice_result` no familiar. Antes de homologação nenhum evento de correção real foi escrito; o erro relatado pela Titular **não foi corrigido automaticamente** por não se saber qual agendamento deve ser retificado. Nenhum dado real de consulta, paciente ou familiar foi modificado durante a implantação.

**Restrições:** Não reabrir os módulos gerais de notificações, confirmações pelo link, cancelamento/remanejamento, agenda bloqueada homologada, perfis profissionais ou isolamento de manutenção; somente corrigir a confirmação manual com autorização administrativa. Registro da confirmação anterior é intocável; confirmação pelo paciente via link tem prioridade e não pode ser revertida administrativamente.


---

## 19/11/2026 — VERDE: Nutrição, primeira consulta de 60 minutos sem alterar a marcação na interface

**Autorização e regra:** a Titular configurou a grade da nutricionista Juliana Teixeira Rios Camargo para 30 minutos em todos os períodos ativos e autorizou (**VERDE**) uma implementação cirúrgica: `Primeiro atendimento no CAPO` e `Primeiro atendimento na especialidade` em **Nutrição** devem ocupar **60 minutos**, reservando automaticamente dois horários consecutivos de 30 minutos, enquanto `Retorno` mantém a duração normal da grade (30 minutos no calendário atual). O Administrativo permanece selecionando os mesmos dados, tipo e um único horário inicial, no mesmo formulário e botão `Confirmar agendamento`. Nenhuma segunda linha de paciente é criada.

**Constatação prévia física (Supabase + GitHub):** especialidade da Juliana = `Nutrição`; configurações ativas: seg/qua 13h10–17h30 (30 minutos), ter/qui 07h10–12h (30 minutos); bloqueios e intervalos existentes preservados. O frontend `src/features/agenda/AgendaPage.tsx` já envia o `appointmentType` escolhido para `getRpcService().createAppointment`, que chama a RPC canônica `create_appointment_for_interface`. O banco já possuía a RPC segura `create_extended_appointment_for_interface`, que valida dois horários livres contíguos e insere **uma única** linha de `patient_appointments` com `appointment_end` explícito. Os gatilhos `trg_capo_prevent_professional_overlap` e `trg_capo_prevent_patient_overlap` continuam impedindo ocupações concorrentes; `get_available_appointment_slots` preserva os bloqueios, intervalos, exceções e agendamentos vigentes. A remarcação `reschedule_appointment_for_interface` chama a mesma RPC canônica de criação com o tipo original.

**Manutenção aplicada diretamente no Supabase por migration, espelhada no GitHub `main`:** `supabase/migrations/20261119183000_nutrition_first_consultation_60_minutes.sql`, commit `31b494d4acfdb4fec89331d4096c38a47e9734b7`. Conserva a assinatura e todas as condições da função existente `create_appointment_for_interface` e acrescenta, logo após resolver a especialidade, **apenas** o encaminhamento para primeira consulta de Nutrição (tipos normalizados `primeiro_capo`, `primeiro_especialidade`, `primeira_consulta`). Verifica a disponibilidade do horário escolhido na grade oficial. Se a duração do slot é 30 minutos, retorna o resultado de `create_extended_appointment_for_interface(...,2)`, que garante dois slots de 30 minutos e registra um único atendimento de 60 minutos; se uma grade legítima já oferecer slot de 60 minutos, utiliza a função simples existente, sem duplicar a duração; para outra duração incompatível, recusa o agendamento e solicita revisão da grade. **Nenhum desvio se aplica a `retorno` ou às outras especialidades.** Como a remarcação usa `create_appointment_for_interface` com o tipo original, preserva 60 minutos nas primeiras consultas de Nutrição futuras, inclusive com troca de horário, sem alterar a própria RPC de remarcação.

**Interface e demais funcionalidades intocadas:** nenhum arquivo de frontend foi alterado; permanecem formulário original, pesquisa, oferta CAPO, aviso WhatsApp, retorno, agendamento adicional, confirmação, presença/falta, remanejamentos, cancelamento, histórico, protocolos de bloqueio, configuração da grade e isolamento de `manuteste`. As duas células consecutivas ficam ocupadas por **um único agendamento** no banco. Se apenas uma vaga de 30 minutos estiver disponível, a RPC recusa o agendamento inicial com mensagem sobre necessidade de dois horários livres; não reserva parcialmente. Histórico anterior, incluindo consultas de primeira vez já criadas com 30 minutos antes desta regra, **não é regravado retroativamente**. Um retorno antigo de 60 minutos também permanece preservado no histórico; a nova regra orienta **novos** agendamentos pela grade atual de 30 minutos.

**Verificações:** `pg_get_functiondef` confirma a nova ramificação e assinatura original no Supabase. Reconsulta de `agenda_configs` confirmou grade ativa de 30 minutos. Reconsulta estatística de `patient_appointments` confirmou agendamentos anteriores com tempos de 30/60 minutos mantidos, sem migração de pacientes; nenhuma linha real foi criada, remarcada ou alterada para o teste. Testes de contrato **somente-leitura** registrados em `tests/sql/nutrition-first-consultation-readonly.sql`, commits `0bb9849e9357a371dd3eb187ee75cb1f2c5a83ce` e `9436615fdbde897f42b5643a641c16202f349d7b`: **7 de 7 verificações SQL passaram** (incluindo criação estendida, escopo de tipos, duração do retorno, sobreposição e remarcação). Esses testes são estruturais, **não equivalem a um teste autenticado de reserva real**.

**Limitações de homologação:** execução Vitest/build, implantação Cloudflare e prova de ponta a ponta com conta administrativa em ambiente de homologação ainda não foram confirmadas. Recomenda-se verificar dois horários livres, um segundo horário ocupado, intervalo/bloqueio entre eles, retorno normal, remarcação de primeira consulta, mensagem WhatsApp e visão profissional sem duplicação. Manutenção permanece **implementada e auditada**, mas não declarada homologada sem prova da Titular.


---

## 19/11/2026 — VERDE: adequação pontual de três primeiras consultas já agendadas na Nutrição (23/11/2026)

**Autorização:** a Titular, após investigação que identificou três agendamentos futuros de 30 minutos na agenda da nutricionista Juliana Teixeira Rios Camargo, determinou intervenção **cirúrgica** e autorizou com **VERDE** a ampliação para 60 minutos, sem remarcação ou alteração dos dados originais.

**Escopo exato:** `patient_appointments` de 23/11/2026, profissional `a15e4860-82be-44cf-965c-2d76fb66c062`, especialidade Nutrição. Agendamentos: `dc002413-f8b6-47af-9123-0721353da9a6` (primeiro CAPO, 13h10–14h10), `ab2f1060-d3a3-4179-bd68-89968b08a69e` (primeiro especialidade, 14h10–15h10) e `4360b6c3-3fb7-4e4c-b38f-1b7056f2c08f` (primeiro especialidade, 16h30–17h30). Antes da alteração, cada um tinha 30 minutos de duração, todos status `agendado`.

**Execução controlada:** SQL transacional no Supabase `fftebavlhbfcrvrtnrld`, com bloqueio consultivo por profissional/data compatível com proteção da agenda, validação obrigatória de exatamente três registros alvo, especialidade, status, dia, duração inicial, grade ativa de 30 minutos, ausência de sobreposição com agendamentos do paciente/profissional, ausência de bloqueios/intervalos e ausência de exceções de agenda. Para cada registro, aplicado **somente** `UPDATE public.patient_appointments SET appointment_end = appointment_date + interval '60 minutes'`, mantendo os demais campos sem mutação explícita. Atualização de todos os três na mesma transação, com `RAISE EXCEPTION` e rollback em qualquer falha. Triggers de validação, sobreposição e auditoria permanecem atuantes.

**Prova pós-gravação:** consulta `SELECT` confirmou os três registros com início original, fim respectivamente 14h10, 15h10 e 17h30, duração exatamente **60 minutos**, tipos intactos e status **agendado**. Verificação dos registros em `audit_logs` comprovou existência de entradas `UPDATE` para os três identificadores. Não foram criados novos agendamentos nem modificados os registros cancelados/remarcados/passados. A interface, as grades, os bloqueios, mensagens WhatsApp e regras de demais especialidades não foram alterados.

**Status:** correção de dados aplicada e verificada no banco real. A conferência visual autenticada da agenda profissional e do Administrativo ainda depende de homologação pela Titular; não confundir prova SQL com homologação de interface.


---

## 19/11/2026 — VERDE: grade Nutrição — segunda vaga de consulta 60 min sem duplicar paciente

**Problema reportado e confirmado:** após adequação cirúrgica dos três agendamentos de primeira consulta da nutricionista Juliana Teixeira Rios Camargo em 23/11/2026, a interface mostrou o mesmo paciente nos dois blocos de 30 minutos. A tabela `public.patient_appointments` já continha **um único registro por consulta**. A RPC canônica `public.get_agenda_schedule_grid_for_interface` selecionava por sobreposição temporal a mesma consulta no primeiro e segundo slot e repetia `appointment_id`, `patient_id`, `patient_name` e `appointment_type`; por isso a interface repetia também as ações em cada slot. A Titular autorizou a correção cirúrgica específica com **VERDE**.

**Correção aplicada no Supabase e registrada no GitHub `main`:** migration `supabase/migrations/20261119194000_nutrition_grid_continuation_without_duplicate_patient.sql`, commit `baa1f965895c21ee1436489307b05c040d7cc4cf`. Substituída somente a projeção dos dados do agendamento na CTE `normal_rows` da função canônica, introduzindo `nutrition_continuation` após o join de pacientes/familiares. Critério rigoroso: agendamento de especialidade **Nutrição** (`specialties.name` = Nutrição, normalizado), duração real de **60 minutos**, grade de **30 minutos**, paciente já iniciado antes do início do slot atual, consulta ainda vigente no slot e não pertencente a grupo psicológico. No primeiro bloco, os dados completos do paciente e o identificador original continuam presentes. No segundo bloco, mantém `slot_status='agendado'`, mas retorna `appointment_id=null`, `patient_id=null`, `appointment_type=null` e `patient_name='Continuação do atendimento'`. Como o contrato de status e a assinatura da RPC não mudaram, os componentes existentes renderizam a continuação ocupada sem oferecer agendamento ou duplicar ações. O banco segue impedindo sobreposição pela duração real registrada.

**Não alterado:** nenhuma linha em `patient_appointments`, nenhum horário de começo/fim, duração configurada, disponibilidade, agendamento de retorno, WhatsApp, bloqueios, remanejamentos, permissões, isolamento de teste, outras especialidades ou frontend. Preservadas todas as CTEs de grade, grupos, família, bloqueios e exceções fora da projeção específica acima.

**Validação executada:** migration Supabase retornou `success:true`. Teste SQL somente-leitura registrado em `tests/sql/nutrition-grid-continuation-readonly.sql`, commit `913b462499125a4a90d3eb15cee0267d2c70557a`. **10 de 10 verificações passaram**: status agendado intacto, continuação sem identificador repetido, rótulo correto, filtro exclusivo de Nutrição, primeiros slots de 13h10/16h30 preservados, retorno de 15h10 preservado, segundos slots de 13h40/14h40/17h00 projetados sem identificador. Os horários do teste são reais do dia 23/11/2026 e a verificação usa leitura do banco e contrato atual da função, **não** uma sessão autenticada da UI. Não foi gravado paciente fictício.

**Estado:** correção de projeção do banco aplicada e validada estruturalmente. Homologação visual autenticada nas vistas Dia, Semana, Mês, Home administrativo e Home profissional permanece pendente da Titular. Não afirmar build, publicação Cloudflare ou teste de ponta a ponta sem evidência.


---

## 19/11/2026 — VERDE — Nutrição: confirmação em Minha Agenda abre Plano Alimentar do paciente

**Regra institucional ratificada pela Titular:** o **registro clínico é realizado no VIVVER**, não no CAPO. No CAPO, após clicar em **Confirmado** na agenda profissional, deve ser registrada a presença e apresentado automaticamente o **Plano Alimentar do mesmo paciente**, sem exigir nova pesquisa. Respeitar a Matriz Funcional 12/09 (§3.2), o comportamento da Home já implementado e a integridade dos registros nutricionais; preservar todas as demais áreas do sistema.

**Diagnóstico anterior:** `src/features/nutrition/NutritionPage.tsx` já recebia `onConfirmed` da agenda incorporada à Home e consultava `get_nutrition_context_for_interface(patient_id)`, selecionando o paciente. Entretanto, a rota isolada `/agenda` em `src/app/App.tsx` só redirecionava confirmações para `/atuacao` (Clínico Geral e assistenciais padrão) e `/assistencia-social`, sem callback correspondente para Nutrição. O Supabase dispõe de `update_appointment_attendance_for_interface`, `get_professional_appointment_context_for_interface` e `get_nutrition_context_for_interface`, todos mantendo autenticação, termo legal e escopo profissional. Não foi alterado registro clínico nem integração VIVVER.

**Execução cirúrgica aprovada com VERDE:**
- `src/app/App.tsx`, commit `4a4e43ecc3d275594d18ec54cf66c56c6ac61124`: acrescentado **somente** ramo de profissional `nutricao` no `onConfirmed` da rota `/agenda`, encaminhando `confirmedAppointmentId` para `/nutricao`. Os dois ramos assistenciais preexistentes e os demais perfis permanecem inalterados.
- `src/features/nutrition/NutritionPage.tsx`, commits `4ef791aed4250288497bf4ddccfebc9b079bfb75` e `992eca42b535d4b141624e810a593f4792871395`: a tela de Nutrição lê **somente o ID da consulta**, reconsulta a RPC `getProfessionalAppointmentContext` para obter dados do banco e exige situação `confirmado`, profissional igual ao efetivo na sessão e especialidade Nutrição, antes de chamar o método já existente `selectNutritionPatient`. Este consulta `getNutritionContext` e carrega o Plano Alimentar. O `scrollIntoView` passou para `useEffect` após `patientId` e `planLoaded`, garantindo que a seção condicional esteja no DOM na Home. Falhas de autorização/consulta apresentam mensagem, sem abrir plano de outro paciente. Não se passa conteúdo clínico por parâmetros de URL nem se cria prontuário CAPO.
- `tests/unit/nutrition-confirmed-appointment.test.tsx`, commit `43aeb4420f503732dc9c8ac21cfcc5769dbbc5be`: regressões versionadas para agendamento confirmado, revalidação por RPC, seleção do mesmo paciente, bloqueio de consulta agendada sem presença, de outro profissional, de outra especialidade, de erro de autorização e de navegação sem ID.

**Verificação de escopo:** 12 verificações estruturais de inspeção de código com resultado verdadeiro para manutenção dos outros redirecionamentos, acionamento exclusivo de Nutrição no perfil profissional, uso exclusivo do ID do agendamento, confirmação e especialidade revalidadas, escopo de profissional, consulta nutricional pelo banco, rolagem após renderização, Home intacta, testes negativos presentes e ausência de mutação de atendimento na tela de Nutrição. Função SQL `get_professional_appointment_context_for_interface` conferida por leitura, comprovando exigência de conta ativa, termo legal, papel profissional e agendamento do profissional vinculado.

**Limitação honesta:** o teste Vitest foi escrito, **não executado nesta sessão**, pois não há checkout local do repositório e o acesso Git direto não está disponível neste runtime; o commit consultado não possuía status de CI publicado na API do GitHub (`statuses=[]`). Não houve sessão autenticada de homologação nem prova de deploy Cloudflare; não afirmar homologação de tela. A validação operacional pela Titular deverá usar profissional de Nutrição e dados permitidos, confirmando uma consulta real apenas quando ocorrer atendimento real, e conferir que a Home e `/agenda` abrem o mesmo Plano Alimentar sem pesquisa.

**Sem alterações:** Supabase, `patient_appointments`, planos existentes, grade de 30/60 min, bloqueios, faltosos, confirmações por link e WhatsApp, retornos, agenda da Psicologia, Administrativo, Home de outros perfis, VIVVER, isolamento de `manuteste` e regra de aviso automático de atualização.


---

## 19/11/2026 — VERDE: reformulação documental do Plano Alimentar da Nutrição e PDF em coluna única

**Origem:** Titular enviou imagem do modelo institucional de Plano Alimentar da Nutricionista, com assinatura/identificação profissional, data e cidade, identificação do paciente, refeições e orientações em coluna única. Aprovou previamente modelo textual com os campos editáveis de café da manhã, almoço, sobremesa do almoço, lanche da tarde, jantar, sobremesa do jantar, hidratação, suplementação nutricional, outras orientações, orientações para tratamento oncológico e observações complementares, além de título editável. **VERDE expressamente concedido.** Todos os textos das seções são livres e não recebem dietas nem recomendações pré-preenchidas. Identificação do paciente e autoria profissional permanecem automáticas pelo banco.

**Escopo e integridade:** alterações aditivas e cirúrgicas em Nutrição, sem mudanças na agenda, presença, confirmação, fluxo VIVVER, regras de acesso dos demais perfis, protocolos de bloqueio, produção/homologação ou mecanismo de aviso de versão. Planos e documentos anteriores preservados. Os novos PDFs representam uma revisão documental gerada a partir do plano salvo, não um segundo plano.

**Supabase aplicado:**
- `supabase/migrations/20261119210500_nutrition_documental_plan_free_text.sql` (commit `f404c657f63d33004bba5f445085918d3928fed6`, aplicada com `success:true`): adicionadas exclusivamente cinco colunas opcionais em `nutrition_plans` — `dessert_lunch`, `dessert_dinner`, `oncology_guidance`, `additional_notes`, `document_title` — mantendo os sete campos anteriores intactos. Nova RPC `save_nutrition_plan_detailed_for_interface` reutiliza as regras validadas da RPC clássica (sessão/termo, autoria de Nutricionista ativa, paciente/ciclo real, escopo, histórico de planos, limites de 5000 caracteres e autorização por profissional) e grava os novos campos junto dos anteriores em uma única transação. A RPC antiga continua íntegra, para compatibilidade. `get_nutrition_context_for_interface` retorna os novos campos do plano atual e histórico. `create_nutrition_document_for_interface` fotografa o conteúdo dos 12 campos em `plan_snapshot`, com `template_version='2'`, identificações e CRN/registro profissional obtidos no banco, mantendo autoria/revisão.
- `supabase/migrations/20261119213000_nutrition_management_documental_snapshot.sql` (commit `f944e70b6b541910cdaa05884549424592bf2ad4`, aplicada com `success:true`): a geração gerencial de documento pela autorização já existente utiliza **o mesmo snapshot completo**, sem dar permissão ao Administrativo para editar plano. Versões anteriores permanecem disponíveis.

**Frontend no GitHub `main`:**
- `src/lib/supabase/rpc.ts` (commit `f4eaf1b2b9822385f679b2bf2082c263b131812c`): método `saveDetailedNutritionPlan` em paralelo ao antigo.
- `src/features/nutrition/NutritionPage.tsx` (commits `0ddc2cd7ea05eafc0f69add8de43c9aa4f09df2a`, `8eece73259ad33aacd7d8796b0d899758b8af170`, `888ed87cbb96f091017a370fc7b013911f8b5573`): edição documental em coluna única, 11 seções de `textarea` livre com `maxLength=5000`, título textual editável, prévia em formato de documento, identificação CAPO/CMS lida de `getNutritionContext`, conteúdo corrente/histórico recuperado do banco, salvar via RPC nova e recarregar plano real. O PDF oficial permanece gerado a partir do **snapshot imutável** da revisão no banco: cabeçalho institucional, serviço, autora/registro, data/cidade, paciente/Nº CAPO/CMS, título, seções com texto e quebras digitados, autoria/revisão, rodapé e páginas pelo gerador CAPO existente. Não são inseridas refeições-modelo. Bloqueada a emissão de PDF com alterações ainda não salvas (`planDirty`); solicitar salvar antes de gerar, evitando divergência entre formulário e PDF. O acesso a planos de outro profissional permanece sem edição.
- `src/features/nutrition/nutrition-document.css` (commit `6341bd8a1a0af928d3bab848f4aba1d9adeb39d6`): estilo isolado para uma coluna documental, responsivo, impressão e área de prévia; sem alterações CSS globais.

**Testes/evidências:** `tests/unit/nutrition-documental-plan.test.tsx` (commit `4c1b5be5a5b56f38c3ec31cc5048946bc20e31dc`) adiciona cenários de formulário digitável, ligação do paciente da agenda, campos extras, prévia e bloqueio de PDF não salvo; **testes Vitest ainda não executados** nesta sessão, sem status de CI disponível. `tests/sql/nutrition-documental-plan-readonly.sql` (commit `f5005177c3a704e6a0bb4b3822f25389ddb5ad5e`) foi efetivamente executado no Supabase: **11/11 verificações de leitura passaram** (cinco colunas, contrato antigo, nova RPC com autoria e escopo, limites, contexto, snapshots profissional e gerencial, versão 2 e nenhuma gravação artificial de plano).

**Pendência de homologação:** publicar/confirmar publicação Cloudflare e realizar teste operacional autenticado na conta da Nutricionista, preferencialmente com dados seguros no contexto `manuteste` isolado: abrir paciente, digitar múltiplas linhas em cada campo, pré-visualizar, salvar, recarregar, emitir PDF, verificar quebra de páginas/cabeçalho/rodapé, registrar e consultar PDF gerencial, manter autoria/revisão e verificar continuidade de planos históricos. Não afirmar PDF visual conferido ou publicação concluída sem evidência.



---

## 19/11/2026 — VERDE — Nutrição: corrigir alinhamento justificado e excesso de texto operacional no PDF

**Relato da Titular:** a imagem do PDF nutricional emitido demonstrou texto muito pequeno, concentrado em coluna estreita à esquerda, cabeçalho de informações repetidas e rodapé gerado automaticamente com nome/cargo da conta de homologação. A Titular ratificou que o Plano Alimentar deve acompanhar o modelo documental entregue pela Nutricionista (arquivo de referência enviado na conversa), mantendo **uma coluna, mas texto dos parágrafos realmente justificado entre as margens**, com fonte legível, autoria somente uma vez no cabeçalho, rodapé minimalista e preservação integral dos textos digitados. Autorização expressa **VERDE**.

**Constatação:** `buildCapoDocumentPdf` em `src/lib/pdf/capo-document-pdf.ts` coloca cada linha em coordenada horizontal constante 45 e adiciona rodapé operacional `capoPdfFooter` com nome e função da conta emissora, inclusive `manuteste`. Corrigir esse gerador global mudaria relatórios e documentos já homologados. O método anterior `buildNutritionPdf` de `NutritionPage.tsx` entregava arrays de strings já quebradas por número de caracteres, sem formatação tipográfica, à rotina geral, fazendo as linhas ficarem apenas alinhadas à esquerda, jamais justificadas.

**Correção cirúrgica exclusivamente do PDF Nutrição:**
- `src/lib/pdf/nutrition-document-pdf.ts`, commits `9338da186cd3c98a41079b959ec76d764ad23e53` e `5c6e62d00700a7a140654860a695549ede849a7c`: criado renderizador próprio A4 que reutiliza exatamente o timbre oficial CAPO, mas não utiliza nem modifica `buildCapoDocumentPdf` nem `capoPdfFooter`. Margens de corpo de 55 a 540 pontos, fonte Helvetica 11,25 pt com entrelinha 17 pt. Quebra de linhas pelos comprimentos tipográficos da fonte Helvetica; justificação real por operador PDF `Tw`, calculando o espaçamento entre palavras para distribuir os parágrafos até a margem direita. Última linha e quebras manuais de parágrafo não são justificadas; evita espaçamento exagerado quando há poucas palavras. Títulos das refeições em negrito e alinhados à esquerda; cabeçalho institucional com timbre, profissional e registro uma única vez, cidade/data, identificação do paciente e título do documento; seções em fluxo vertical e quebra automática entre páginas, sem truncamento intencional; rodapé somente `Página X de Y`. Mantida a codificação PDF Latin-1/WinAnsi e integridade dos separadores binários de objetos e streams. Nenhum dado fictício é inserido em documentos reais.
- `src/features/nutrition/NutritionPage.tsx`, commit `12422b26b5ef898c1ecae25d6e05664312df1768`: rotas de emissão profissional e gerencial passam a usar `buildNutritionDocumentPdf(officialDocument)` a partir da mesma revisão/snapshot obtida do Supabase, removendo apenas a antiga montagem de linhas específica da Nutrição; o frontend, o formulário, o salvamento, o registro de versão, o upload e as entregas continuam inalterados.
- `tests/unit/nutrition-document-justification.test.ts`, commit `09123fe75538a026fdf2fd339cd4de35de414517`: criados testes para linhas intermediárias justificadas, última linha não justificada, respeito às quebras manuais, assinatura PDF A4 com timbre e só paginação, ausência de repetição da homologação, e documentos longos multipágina sem descartar orientações.

**Conferências efetuadas:** inspeção no GitHub `main` confirmou renderizador isolado, margens 55–540, `Tw` com espaçamento calculado, quebras manuais preservadas, rodapé sem `capoPdfFooter`, geração profissional e gerencial ambas com o renderizador próprio e ausência de alteração do fluxo no Supabase. Nenhuma migração nesta manutenção. O commit mais recente não apresentava status de CI disponível (`statuses=[]`), e os testes unitários adicionados ainda **não foram efetivamente executados** por esta sessão; a inspeção estrutural não constitui prova de renderização visual autenticada.

**Pendente:** confirmação da publicação do build no Cloudflare, execução do Vitest/compilação e homologação visual do PDF emitido pela conta profissional autorizada, incluindo parágrafos extensos, listas curtas, página 2+, cabeçalho, rodapé e acentos. Proteger conteúdo clínico no VIVVER e privacidade das revisões/autorizações existentes. Não afirmar que a publicação ocorreu sem evidência.


---

## 19/11/2026 — VERDE: salvar/atualizar Plano Alimentar no ambiente isolado `manuteste`

**Relato:** Titular observou que após o redesenho do formulário Nutrição não conseguia salvar e atualizar o plano **no ambiente de teste**. Investigação anterior identificou chamadas HTTP 200 da RPC antiga `save_nutrition_plan_for_interface` por volta de 20h25 e nenhuma chamada observada à nova RPC `save_nutrition_plan_detailed_for_interface` nos logs recentes. Não houve comprovação de que o navegador já estivesse usando a nova publicação, nem erro HTTP específico que permitisse atribuir exclusivamente a falha à permissão ou ao código. **VERDE** concedido para correção cirúrgica.

**Diagnóstico Supabase, exclusivamente leitura de dados protegidos do teste:** `manuteste` é conta ativa de homologação, com contexto simulado `profissional`, Nutrição, profissional ativo, paciente de teste ativo com ciclo aberto, um plano atual pertencente ao profissional simulado e escopo nutricional. A simulação de identidade com `set_config('request.jwt.claim.sub',auth_user_id_manuteste,true)`, dentro de transação revertida, confirmou `has_accepted_current_legal_term=true`, papel profissional, contexto de homologação e escopo de paciente; `get_nutrition_context_for_interface` retornou plano, paciente e `current_plan.owned_by_me=true`. A nova RPC havia sido criada com `proacl=null`, implicando `EXECUTE` para `PUBLIC`/anon, ao contrário do contrato antigo apenas para `authenticated`.

**Correções executadas:**
- Migration `supabase/migrations/20261119224000_nutrition_plan_save_rpc_grant.sql`, commit `e53ebcd1c36a7d473c2eefb9a575c71a30fbc95e`: `REVOKE ALL ... FROM PUBLIC, anon`, `GRANT EXECUTE ... TO authenticated` no contrato exato da nova RPC (13 argumentos). Migração aplicada (`success:true`) e conferida: `authenticated_execute=true`, `anon_execute=false`. Não alterada regra de autenticação, perfil, ciclo, escopo nem qualquer registro clínico.
- `src/features/nutrition/NutritionPage.tsx`, commit `09817d8064556db7518edee8739a8cb32cdfe702`: mensagens de bloqueio do salvamento mais explícitas; indicador “Salvando plano…” durante a chamada; exibição do erro real da RPC e tratamento de exceções com `try/catch/finally`; só declara sucesso quando a RPC retorna `success===true` e `plan_id` válido e a recarga do contexto passa; se a gravação retorna falha, não limpa nem descarta os textos digitados e não libera PDF desatualizado. Mantém bloqueio para plano pertencente a outro profissional. Nenhum outro componente, layout ou PDF alterado.
- `tests/unit/nutrition-documental-plan.test.tsx`, commit `280e83a74240600f58fffb685d2c0f8a75518892`: adequados dados de confirmação ao contrato `plan_id`; acrescentados cenários de falha RPC preservando rascunho, ausência de `plan_id` não interpretada como sucesso e bloqueio de edição de plano de terceiro.

**Teste executado de verdade no Supabase:** transação SQL com identidade da conta `manuteste` e paciente selecionado em `homologation_contexts`, invocando a RPC `save_nutrition_plan_detailed_for_interface` com os valores atuais do único plano da homologação e então **`ROLLBACK`**. Resultado devolvido: `accepted=true`, `action='updated'`, `confirmed_plan_id=true`. Nova leitura confirmou que nenhum `document_title` persistiu e nenhum plano real foi alterado. A transação de teste não criou consultas, planos nem PDFs e não contaminou dados de produção.

**Limite importante:** o teste SQL prova que a RPC consegue atualizar o plano sob o contexto de homologação quando chamada, mas **não comprova o clique no navegador, a publicação do frontend ou o funcionamento em sessão UI**. Como não se observou uma chamada HTTP à RPC nova durante as tentativas recentes, o bloqueio inicial pode envolver versão frontend servida/cached ou seleção de paciente; por isso as mensagens foram tornadas explícitas, mas a origem exata da falha de interface ainda depende da homologação autenticada. Testes Vitest incluídos, sem execução confirmada por CI nesta sessão.

**Condições preservadas:** ambiente de homologação isolado, banco de produção e pacientes reais, autoria nutricional, plano e histórico, geração de PDF documental justificado, restrições de consulta e permissões de demais perfis; nenhum ajuste no mecanismo de aviso de versão já homologado.


---

## 19/11/2026 — VERDE: regra estrutural “Uma função, um clique, uma tela” — Planejamento Alimentar

**Solicitação e autorização da Titular:** impedir que o clique no atalho **Planejamento Alimentar** ou a confirmação da consulta estenda a Home da Nutricionista com um formulário documental longo. A Home deve permanecer objetiva, com Acessos Rápidos, Agenda, Aniversariantes e demais avisos homologados. **Um clique no atalho abre uma tela própria** para o Plano Alimentar, nos mesmos moldes de navegação separada já exigidos no Cadastro. Regra de governança da interface: **“Uma função, um clique, uma tela”**. Usar como referência para alterações futuras, sem refatorar indiscriminadamente módulos já homologados. VERDE expresso concedido.

**Causa verificada no código antes da correção:** `src/features/nutrition/NutritionPage.tsx` compartilhava as seções de Home e edição do plano sob o mesmo `isNutritionProfessional`; a expressão `(!homeOnly || patientId)` permitia renderizar o formulário completo na Home após selecionar/confirmar paciente, deixando a página longa. Mesmo no módulo `/nutricao`, atalhos e Agenda eram renderizados junto ao formulário. Confirmação da agenda embutida chamava `selectNutritionPatient` na própria Home, criando expansão, embora o atalho já apontasse para `/nutricao`. Esta era a regressão de navegação a eliminar.

**Correção cirúrgica aplicada, sem banco/SQL:**
- `src/features/nutrition/NutritionPage.tsx`, commit `329a0b3e2cbcdb23d658d1d4028896d11af2bdd8`: `homeOnly` agora exibe **exclusivamente** atalhos, agenda e aniversariantes; condicionais das entregas/consulta gerencial não renderizam na Home. O módulo `/nutricao` exibe **exclusivamente** Planejamento Alimentar e recursos gerenciais já autorizados (por perfil), sem duplicar os cartões de atalhos ou a agenda. O atalho navega para `/nutricao` com `returnTo='/'`. Confirmar presença pela agenda incorporada da Home navega para `/nutricao` com o ID de agendamento e retorno à Home; o componente deixa de abrir diretamente o paciente abaixo da agenda. Já em `/nutricao`, a lógica existente revalida agendamento, especialidade e autoria no Supabase antes de carregar o mesmo paciente. Botão `Voltar` retorna à Home pelo atalho ou à agenda quando esta for a origem.
- `src/app/App.tsx`, commit `a0f93f91b7ddeb40b2e61f64a9f29613e4a263cc`: quando a presença é confirmada na rota `/agenda`, conserva a navegação existente ao módulo Nutrição, acrescentando apenas `returnTo='/agenda'` para preservar retorno ao ponto de origem.
- `tests/unit/nutrition-documental-plan.test.tsx`, commit `1dad534157cd42a4e83352a706fe9e4b79d18fe9`: rota dupla Home/`/nutricao` simulada em `MemoryRouter` com cenário de atalho → tela exclusiva → voltar e confirmação pela Home → validação do atendimento → tela própria. Testes existentes de digitação, salvamento e bloqueio de plano de outro profissional adaptados para a rota correta.

**Invariantes preservadas:** os mesmos componentes e regras valem para perfil real de Nutrição e `manuteste`; dados de teste permanecem isolados dos reais; nenhuma duplicação de banco ou de formulário; preservados RPCs de salvar/atualizar, autorizações, autoria, PDF justificado, revisão, agenda, confirmado/falta, histórico, notificações e funções homologadas dos demais perfis. Nenhuma migração ou alteração de dados nesta manutenção.

**Verificações estruturais de leitura do GitHub `main`:** 11/11 contratos de presença conferidos: condicionais Home e rota própria, gesto de atalho, navegação na confirmação, retorno à origem, revalidação profissional/situação, conservação do salvamento/PDF e atualização de testes. **Não afirmar execução de Vitest/build ou publicação Cloudflare** com base somente na leitura de código. Homologação visual em perfil Nutrição e `manuteste` pendente; confirmar Home não expandida, um clique no atalho, confirmação na agenda, preenchimento, salvamento, PDF e retorno correto.



---

## 23/11/2026 — VERDE — Assistência Social: botão “Iniciar atendimento” sem efeito no `manuteste`

**Relato e governança:** a Titular relatou estar em homologação no perfil de Assistência Social; agendou uma consulta e pressionou o botão **Iniciar atendimento**, sem conseguir abrir o acompanhamento. Autorização expressa **VERDE** concedida após o relato; antes do VERDE ocorreu apenas investigação, sem manutenção.

**Evidências observadas no Supabase:** conta `manuteste` com simulação ativa de `profissional` da especialidade **Assistência Social**. Agendamento novo da mesma especialidade em 23/11/2026 para o profissional simulado; o paciente desse agendamento tem `patients.is_test=true`, mas seu ID não corresponde ao `homologation_contexts.test_patient_id` selecionado anteriormente. Em 23/11 às 12h50 UTC os registros de gateway mostraram chamadas à RPC `update_appointment_attendance_for_interface` com HTTP **403**. A função realiza `capo_assert_patient_write_context`, que permite, para conta de homologação com contexto ativo, escrita somente quando `is_test=true` **e** ID igual ao paciente selecionado. Portanto o agendamento de teste era visualizado no contexto, mas o clique Iniciar sofria bloqueio de isolamento. Não se tratou de ausência de agenda, falta de vínculo profissional ou paciente real. A proteção não deve ser removida.

**Medidas tomadas:**
1. Sincronizado o `homologation_contexts.test_patient_id` de `manuteste` com o **paciente is_test=true da consulta de hoje**, chamando a RPC existente `set_homologation_context_for_interface` sob identidade autenticada da conta de homologação, preservando papel/profissional/especialidade simulados, fornecendo motivo explícito e produzindo auditoria própria. Nenhuma consulta ou registro clínico alterado. Essa seleção de paciente de teste é uma mudança de **contexto técnico**, não mudança de dados reais.
2. **Teste transacional efetivamente executado:** `update_appointment_attendance_for_interface` para a consulta de hoje sob o mesmo contexto retornou `attendance_status='confirmado'`, e a transação foi encerrada com **ROLLBACK**. O agendamento não ficou confirmado por esse teste, para que a Titular possa testar o clique real.
3. Em `src/features/agenda/AgendaPage.tsx`, commit `74180063f657c3d7deb739f33ee86936a4140e94`, incluída pré-validação **somente para `is_homologation_account` com perfil profissional de Assistência Social e ação `confirmado`**. Se o paciente do agendamento selecionado divergir do paciente atual no contexto, verifica primeiro `getHomologationOptions().test_patients` (somente pacientes explicitamente marcados como teste); preserva `professional_id`, `specialty_id` e `role_code`, seleciona o paciente por `setHomologationContext` com justificativa auditável, depois chama a RPC de confirmação original, sem contornar o isolamento. Para paciente não identificado, paciente real, profissional divergente ou contexto inválido, não tenta confirmar e mostra aviso orientativo. A funcionalidade **não altera** ações para perfis reais nem faltas, outros profissionais ou outras especialidades. Não foi alterada qualquer função SQL, tabela, política RLS, estrutura de agenda ou fluxo de atendimento já homologado.

**Limite:** conferência estrutural de integração no GitHub e prova SQL de confirmação sob contexto de teste realizados; não houve execução de Vitest/build de interface, publicação Cloudflare comprovada ou clique real autenticado pós-publicação. O botão na interface ainda necessita homologação operacional da Titular, inclusive para novo paciente de teste, preservando isolamento e auditabilidade.

**Regra preservada:** mesma agenda e comportamento base em `manuteste` e nos perfis reais; a sincronização automática da seleção de paciente é **exceção específica do ambiente de homologação**, para manter a invariante de escrita de paciente teste selecionado. Produção não recebe alteração de comportamento.


---

## 23/11/2026 — VERDE — Assistência Social: transporte de contexto e indicador de vulnerabilidade

**Ocorrência e autorização:** após confirmar a presença e iniciar pela Agenda, a tela de Acompanhamento Social exibiu `Resposta inválida de get_professional_appointment_context_for_interface: RPC não cadastrada na camada CAPO`. A Titular apontou também a necessidade de preservar a marcação de vulnerabilidade operacional e concedeu **VERDE** específico para esta correção.

**Investigação documental e física:** Matriz Funcional §9.2 prevê Agenda → paciente confirmado → contexto do paciente → acompanhamento, sinalizações e providências; Manual da Interface §17.1 prevê níveis verde/amarelo/vermelho, com compartilhamento mínimo e sem Estudo Social no CAPO. Em `src/features/social/SocialPage.tsx`, já existiam a abertura do paciente a partir do contexto validado, leitura e gravação de vulnerabilidade; `src/lib/supabase/rpc.ts` expunha `getProfessionalAppointmentContext` mas não incluía a operação na whitelist do `createSupabaseTransport`. As RPCs `get_social_vulnerability_indicator_for_interface` e `set_social_vulnerability_indicator_for_interface` já estavam autorizadas. A seleção iniciava indevidamente em verde antes da leitura do indicador.

**Correções cirúrgicas realizadas na branch `main`:**
1. `src/lib/supabase/rpc.ts`: acrescentado exclusivamente o caso `get_professional_appointment_context_for_interface` ao grupo existente do transporte validado, sem mudar assinatura ou segurança; commit `fca9c0c7c450b0bf7b16e313e88b3a5676bd0d29`.
2. `src/features/social/SocialPage.tsx`: indicador inicial vazio e reiniciado ao selecionar outro agendamento; leitura de nível existente continua preservada; salvar exige seleção explícita, sem assumir `verde` para paciente sem avaliação; commit `2e80e4f677933bafbdbc4c414a82b5b32c1693cf`.
3. `tests/unit/social-confirmed-appointment.test.tsx`: teste acrescido para paciente sem indicador previamente carregado, botão salvar inicialmente desabilitado e escolha/salvamento explícitos de `amarelo`; commit `f3fa4dda35d3a6a790552f89a531b1bcd319ba48`.

**Preservação:** nenhum SQL/migration/RLS/ACL ou dado de paciente modificado; acompanhamento social, familiares, luto, retorno, fechamento, nutrição e segregação produção/`manuteste` permanecem com os mesmos contratos. Não foi criada nova função ou fluxo paralelo.

**Limites de validação:** os arquivos foram conferidos por leitura estática do GitHub após versionamento. Teste de regressão escrito, mas não declarar Vitest/typecheck/build/CI/deploy Cloudflare ou clique autenticado como executados sem evidência específica. Homologação operacional pendente: confirmar Agenda → Iniciar → paciente correto e nível existente ou vazio; salvar e recarregar a classificação autorizada no `manuteste`, sem vazamento de dados reais; observar sinalização mínima para Nutrição. A atualização da whitelist não garante por si só autorização backend, que permanece independente.

**Status:** CORREÇÃO PONTUAL VERSIONADA NA MAIN; HOMOLOGAÇÃO OPERACIONAL PENDENTE.


---

## 23/11/2026 — VERDE — correção pontual de presença confirmada indevidamente: Luiz Aparecido Martinez

**Ocorrência e autorização:** a Titular informou ter clicado por engano no início/confirmação da consulta da Nutrição do paciente real **Luiz Aparecido Martinez** (profissional **Juliana Teixeira Rios Camargo**), marcada para **23/11/2026 às 13h10 (America/Sao_Paulo)**, e solicitou regularização para posterior remarcação. Autorizou expressamente **VERDE**. A consulta tinha ID `dc002413-f8b6-47af-9123-0721353da9a6`, presença `confirmado` desde 11h22 locais, sem motivo/notas de atendimento. A confirmação indevida estava preservada no histórico `audit_logs`.

**Investigação obrigatória:** a RPC `update_appointment_attendance_for_interface` aceita `confirmado`, `realizado`, `faltou` e `cancelado`, sem ação de reversão para `agendado`. A função `reschedule_appointment_for_interface` permite `confirmado` → `remarcado` apenas quando um novo horário válido é escolhido e executado por Administrativo autorizado; nenhum novo horário foi fornecido. A correção anterior de confirmação manual de pré-visita é outro fluxo e não resolve presença assistencial.

**Execução pontual e auditável no Supabase oficial:** após pré-check da identidade exata do paciente real, profissional, consulta, estado `confirmado` e timestamp da confirmação, operação transacional única restaurou `attendance_status='agendado'`, limpou os metadados de presença indevida `attendance_updated_at` e `attendance_updated_by` e manteve a data, horário, tipo, profissional, ciclo, especialidade e vínculo original. A trigger `trg_audit_patient_appointments` gravou o diff imutável de `confirmado` para `agendado`; também foi inserido evento explícito `CORRECAO_CONFIRMACAO_INDEVIDA` na tabela `audit_logs` com `old_data`, `new_data`, motivo e a autorização VERDE. Como a intervenção SQL foi feita sem sessão autenticada do usuário final, a autoria operacional não foi atribuída artificialmente; a descrição registra a autorização expressa da Titular e a natureza técnica da execução. O histórico anterior `agendado` → `confirmado` permanece intacto.

**Pós-check físico:** `patient_appointments.attendance_status='agendado'`, campos `attendance_updated_at`/`attendance_updated_by` nulos; auditoria contém o evento técnico e atualização automática, além da confirmação original. Nenhum horário novo, falta, atendimento realizado, cancelamento, mudança de agenda ou alteração em outros pacientes foi criado.

**Pendência:** atendimento ainda está **agendado para 23/11 às 13h10**. Gestor/AO deve selecionar horário efetivamente disponível e executar a **remarcação canônica**, que preserva histórico e gera o novo agendamento conforme as regras existentes. Não declarar remarcação efetuada, comunicação ao paciente, publicação, testes automatizados ou homologação de interface como realizados.

**Escopo:** correção excepcional de dado real explicitamente autorizada; sem mudança em contratos RPC, RLS, módulos homologados, frontend ou isolamento de `manuteste`.


---

## 23/11/2026 — VERDE — visualização mensal da Home profissional: sete colunas acessíveis

**Ocorrência:** a Titular enviou captura da Home da Nutrição em visualização **Mês / novembro de 2026**, com grade cortada horizontalmente após quinta-feira e mostrando inicialmente apenas as semanas de 26/10 e 02/11. Solicitou expressamente verificar impacto nos demais profissionais e deu **VERDE** para adequar todos onde o erro fosse compartilhado.

**Causa confirmada no código `main`:** `HomeScheduleGrid` em `src/features/agenda/AgendaPage.tsx` calcula corretamente 42 datas (6 linhas × 7 colunas), preservando filtro por profissional e período. O CSS posterior de `src/features/agenda/agenda-page.css`, seção §28.214, força `grid-template-columns: repeat(7,minmax(128px,1fr))` e `overflow-x:auto` tanto na semana como no mês. O mínimo total de 896 px, incompatível com a largura efetiva da Home com indicadores laterais, causa corte parcial/rolagem lateral da grade, agravado pelos cabeçalhos extensos. O componente `AgendaPage embeddedHome` é reutilizado pela Nutrição, Assistência Social e `AssistentialPage` dos demais profissionais: risco transversal. Isso não é perda de dados de agendamento.

**Alteração cirúrgica aprovada e aplicada no GitHub `main`:**
- `src/features/agenda/AgendaPage.tsx`: apenas para visualização mensal, `Intl.DateTimeFormat` usa `weekday:'short'` em vez de `long`; vistas diária/semanal permanecem inalteradas. Commit `e9efe95a2fcc179c1d34d451610afe66e9fd7576`.
- `src/features/agenda/agenda-page.css`: regras adicionais restritas a `.agenda-home-card .agenda-schedule-grid--month` sobrescrevem `minmax(128px,1fr)` por `repeat(7,minmax(0,1fr))`, `width:100%` e `overflow-x:visible`, com espaçamento compacto, títulos/ações quebrando linhas e lista interna de horários por dia com altura máxima e rolagem vertical. Inclui ajuste de espaçamento para tela até 760px. Sem mexer na vista semanal, Agenda Geral ou grades do backend. Commit `a071e84898d69feddb604ed86ec978d627c6c9f8`.

**Restrições preservadas:** calendário com 42 datas; todos os slots/horários reais continuam carregados e acessíveis, sem ocultar as ações; bloqueios, presença/falta, retorno, cancelamento e permissões permanecem intactos. Nenhuma alteração no Supabase, RLS, pacientes ou agendamentos. O mesmo componente CSS compartilhado atende às Homes profissionais de Nutrição, Assistência Social e demais especialidades.

**Validação:** leitura posterior dos dois arquivos `main` confirma as edições; consulta de status combinado do último commit não retornou verificações de CI. **Não há evidência de build, teste Vitest, publicação no Cloudflare ou inspeção autenticada visual desktop/mobile após a mudança**. Homologação pendente: Nutrição/Home/Mês de novembro exibindo segunda a domingo e 6 semanas, inclusive 23/11; conferir largura, rolagem por dia e acesso aos botões; repetir em Assistência Social, Psicologia/Fisioterapia/Clínico e telas mobile/tablet; verificar Dia/Semana inalterados. Não declarar aprovado antes do teste pela Titular.


---

## 23/11/2026 — VERDE — ampliação pontual da logo do CAPO no menu lateral

**Autorização e escopo:** Titular pediu logo institucional maior e mais visível na mesma posição do início da página após login; autorizou **VERDE**. Não alterar a logo da autenticação, PDFs ou timbres; manter o cabeçalho/sidebar homologados e a proporção do arquivo original.

**Verificação:** `src/components/shell/AppShell.tsx` usa `.app-brand img` e `src/features/gestor/GestorShell.tsx` usa `.gestor-brand img`, ambos com `/assets/capo-logo.jpg`. Os estilos tinham `width:170px;max-height:86px`; sidebars de 248px em desktop, 220px em telas menores e navegação lateral móvel.

**Correção mínima em `main`:** `src/components/shell/app-shell.css` aumentou somente a imagem do menu para `width:205px;max-width:100%;height:auto;max-height:105px`, mantendo centralização e `object-fit:contain` (commit `4dc3eade73e1ed51c2a1fb1007aa2193872e7dce`). `src/features/gestor/gestor.css` aplicou os mesmos valores à logo no menu Gestor/Titular (commit `6bc5044ca46faecaa0d34ccc93023b10582079f3`). Os limites `max-width:100%` evitam exceder o espaço disponível na sidebar responsiva; nenhuma mudança de layout, posição ou ativo de imagem.

**Verificação e limites:** releitura dos dois CSS no `main` confirmou exatamente os novos valores. Não houve alteração no banco, login, rotas, autorização, dados de pacientes, PDFs ou tela de autenticação. **Build, testes visuais autenticados (desktop/mobile) e publicação do Cloudflare não comprovados nesta etapa**; homologação visual ainda necessária.


---

## 23/11/2026 — VERDE — ampliar logo lateral para ocupar toda a largura do espaço reservado

**Solicitação e autorização:** após a ampliação inicial de 170px para 205px, a Titular relatou que a logo ainda parecia pequena e solicitou ocupação quase integral do espaço reservado no topo esquerdo do sistema; concedeu novo **VERDE** específico. Manter o mesmo lugar, não deformar a imagem nem deslocar menus e ações.

**Diagnóstico físico:** imagem `public/assets/capo-logo.jpg` verificada no GitHub: JPEG com dimensões intrínsecas **1536 × 1024 px (proporção 3:2)**. Os estilos de `.app-brand img` e `.gestor-brand img` mantinham `max-height:105px`, reduzindo a largura visual efetiva para aproximadamente 157,5px, apesar de `width:205px`; o espaço lateral ainda tinha 8px de preenchimento de cada lado.

**Correção pontual na branch `main`:** `src/components/shell/app-shell.css` commit `26c9fbbbb9535d7e9ab0c13b23c456441bcb951b` e `src/features/gestor/gestor.css` commit `a5cc1b15a6d06385af0b3b519ce27c4d46427f20`. Nas duas versões do menu, somente a marca visual passou a `width:100%; max-width:100%; min-width:0; height:auto; max-height:none; object-fit:contain`; a faixa superior teve seu padding lateral reduzido a zero e o padding inferior a 12px. A logo ocupa a largura disponível com proporção preservada, flexível também quando o botão de fechar menu estiver visível no mobile. Não foi trocado, recortado nem modificado o arquivo de imagem.

**Preservação:** larguras das sidebars, navegação, botões de fechar, logo do login, PDFs/timbres, dados e acessos no Supabase permanecem inalterados. Releitura dos dois CSS após commit confirmou as declarações. **Ainda não foram executados testes de build ou validações visuais autenticadas em desktop/mobile, nem confirmado deploy Cloudflare.** A Titular deverá homologar a percepção do tamanho da logo na interface publicada.


---

## 23/11/2026 — VERDE — especialidade profissional legível abaixo do nome no cabeçalho

**Solicitação/autorização:** Titular pediu que abaixo do nome do profissional na página inicial apareça sua especialidade em tamanho legível. Deu **VERDE** específico. Escopo restrito ao cabeçalho compartilhado; não alterar perfis administrativos, gestão, dados, agendamentos, telas clínicas, logotipos ou estrutura homologada.

**Implementação `main`:** em `src/components/shell/AppShell.tsx`, o texto `.app-user-caption` abaixo do nome usa a especialidade efetiva somente quando `primary_context.code==='profissional'`. Prioriza `primary_specialty_name`, depois especialidade marcada como principal em `specialties`, depois a especialidade única, e, quando habilitada homologação, o nome da especialidade simulada como último recurso. Se não houver especialidade validada, permanece o rótulo anterior; outros contextos (administrador/AO/coordenador) seguem exibindo o papel original. Commit `2705cfd9da24837f2a93b9a34dda22a1db442035`. Em `src/components/shell/app-shell.css`, legenda passou a fonte `0.9rem`, peso `600`, `line-height:1.35` e quebra de texto responsiva, mantendo a posição imediatamente abaixo do nome. Commit `c54186ba70c5a826357bc0e6202ba660c35a0dca`.

**Cobertura adicionada:** `tests/unit/shell-layout-contract.test.tsx` passou a verificar especialidade de Clínica Geral no contexto profissional, preservação do rótulo Administrador quando a mesma conta está no contexto administrativo, e especialidade simulada Nutrição no ambiente de homologação (commit `6d6ba6988269f324ce075e665eb1bfafeae0661e`).

**Validação/limites:** arquivos versionados no GitHub `main`, sem mudanças no Supabase. **Execução de Vitest/build, publicação Cloudflare e homologação visual autenticada não foram confirmadas nesta etapa**. Após publicação, conferir nos perfis profissionais, na Home/mobile e no contexto de homologação que a especialidade correta é exibida, sem quebra do cabeçalho.


---

## 23/11/2026 — VERDE — corrigir tamanho efetivo da especialidade sob nome profissional

**Solicitação e autorização:** após a manutenção que passou a exibir a especialidade abaixo do nome profissional, a Titular relatou que ainda ficou pequena; aprovou novo **VERDE** para exibição com fonte de 18px no cabeçalho compartilhado, mantendo posição e demais elementos.

**Causa técnica:** `src/components/shell/app-shell.css` continha uma regra antiga de cabeçalho compacto, mais abaixo da primeira definição, `.app-user-caption{margin-top:3px;font-size:10px;font-weight:400}`, que sobrescrevia o `font-size:0.9rem; font-weight:600` introduzido na manutenção anterior. Em `@media(max-width:520px)` havia também `.app-user-caption{display:none}`. Assim, a especialidade aparecia a apenas 10px em desktop e ficava oculta em telas pequenas, embora o novo valor existisse no CSS.

**Correção mínima no GitHub `main`:** `src/components/shell/AppShell.tsx` adicionou a classe condicional `app-user-caption--specialty` somente quando há especialidade validada no contexto profissional (commit `7910ae9a58f59b968f413cb9469a2e943d011e6f`). `src/components/shell/app-shell.css` ganhou, ao final do arquivo, uma regra mais específica `.app-user .app-user-caption--specialty` com `display:block; font-size:18px; font-weight:600; line-height:1.25` e quebra responsiva (commit `c88ad3cb9929db009da56de8f03d7d7a3f0e235c`). Isso prevalece sobre a regra legada de 10px e o ocultamento em mobile sem alterar o rótulo de papel dos perfis administrativos. Nenhuma alteração em dados ou permissões.

**Cobertura:** assertions em `tests/unit/shell-layout-contract.test.tsx` passam a verificar a classe exclusiva da especialidade em Clínica Geral e Nutrição de homologação, e sua ausência no contexto Administrativo (commit `2cfed784ad3d54335d479b40d04bc0fec6311c63`).

**Verificação/pendências:** alterações realizadas em arquivos versionados no `main`. **Execução de testes Vitest/build, deploy Cloudflare e homologação visual autenticada desktop/mobile ainda não confirmados**. Testar o tamanho real da especialidade abaixo do nome em Nutrição e outros profissionais e preservar a hierarquia do cabeçalho.


---

## 23/11/2026 — VERDE — saudações automáticas e forma de tratamento no cadastro profissional

**Autorização e redação final:** Titular aprovou VERDE para substituir o “Olá” fixo da Home por cumprimento automático conforme o horário de Brasília e para permitir ao Gestor/Titular escolher no cadastro a forma de tratamento feminino, masculino ou não informado. Posteriormente esclareceu expressamente a redação final: “Seja bem-vindo ao sistema de agendamento do CAPO” / “Seja bem-vinda ao sistema de agendamento do CAPO”. A saudação completa é “Bom dia!/Boa tarde!/Boa noite! Seja bem-vindo(a) ao sistema de agendamento do CAPO.” Para tratamento não informado: “Bom dia!/Boa tarde!/Boa noite! Boas-vindas ao sistema de agendamento do CAPO.”

**Banco Supabase oficial:** criada a coluna `public.professionals.greeting_treatment` do tipo texto anulável, com CHECK restrito a `feminino`, `masculino` ou NULL. Os 13 cadastros existentes permaneceram com NULL (nenhum gênero atribuído por presunção). Criadas as funções `get_professional_greeting_treatment_for_interface(uuid default null)` e `set_professional_greeting_treatment_for_interface(uuid,text)`, com autenticação, termo vigente, contexto efetivo da homologação para leitura de si mesmo, e alteração de terceiros exclusiva para papel administrador ativo. `anon` sem EXECUTE, `authenticated` com EXECUTE condicionado às verificações internas. SQL versionado em `supabase/migrations/20261123163000_professional_greeting_treatment.sql`, commit `6a8691e4b0280674d854a507ec371711e2e669a9`, e executado no banco oficial. Consultas posteriores confirmaram CHECK e grants.

**Interface:** `src/lib/supabase/rpc.ts` dispõe operações de leitura/gravação da preferência (commit `34e9f8a95113d55b4c951d838ece3782abd3c3f4`). Em `src/features/gestor/GestorTeamPage.tsx`, o formulário de cadastro/edição contém seletor “Forma de tratamento na saudação” (não informado/feminino/masculino), lê a escolha para profissional existente e a salva e verifica em operação específica após concluir o cadastro principal; serviços injetáveis para preservar testes existentes (commits `d4579ebd9e0faa6e5828ec80030c4209fdd81905`, `65d39c113b28fd485b3f18fd17b89166bf171bc5`, `9a3e423494b7da0cce6f35520e9357f8c1106d47`). Se o salvamento da preferência não for confirmado, a interface não declara êxito completo. A confirmação do cadastro e a preferência são duas operações diferentes.

**Saudações:** `src/components/shell/useCapoGreeting.ts` implementa leitura da escolha do profissional efetivo, saudação pela hora local convertida para America/Sao_Paulo (até 11h59 Bom dia, até 17h59 Boa tarde, após 18h Boa noite), atualização periódica a cada 60 segundos, fallback neutro e textos finais aprovados (commits `00de28a04abff2c7c9a15b0142d3e872fd19efd1`, `6ee628bb77fa51806c5bbc35d6410575f039436e`, `48a89aec3b624c1295d22d9226484d4378240c13`). `src/components/shell/AppShell.tsx` e `src/features/gestor/GestorShell.tsx` passaram a exibir cumprimento dinâmico no mesmo local, inclusive perfis de gestão (commits `0c276237e549671c4df35401873ce6a4d699e871`, `1317a5cca074f765131a708e08b92a06e00518e3`). Não foi alterada a mensagem institucional secundária nem os elementos visuais da Home.

**Testes e limites:** adicionados casos unitários para manhã/tarde/noite, masculino/feminino/neutro e atualizada a expectativa textual em `tests/unit/App.test.tsx` (commits `62d4ea7eda1414b75c911476d4e4ef789491a142`, `45f244d011982c15bb8367dccba4bd260b0fb857`). Não há comprovação nesta manutenção de execução de Vitest/build, publicação Cloudflare ou teste autenticado dos fluxos de cadastro e Home. A seleção continua pendente para os cadastros atuais, e isso é intencional. Não declarar homologado antes da validação funcional.


### 23/11/2026 — ajuste de capitalização da saudação institucional

A Titular especificou a denominação **“Sistema de Agendamento do CAPO”** para o texto das boas-vindas. Mantidas as variantes autorizadas “Seja bem-vindo”/“Seja bem-vinda”, a forma neutra para ausência de configuração e o cumprimento automático conforme o horário. Alterado apenas o texto nas strings de `src/components/shell/useCapoGreeting.ts` (commit `b815826aa444b6b850ab590fa0eef5755b9e623b`) e nas expectativas dos testes `tests/unit/capo-greeting.test.ts` (commit `feb68412c42d926dcb30ea7384585c54eee56e18`) e `tests/unit/App.test.tsx` (commit `36dcb4e17090815b85ad234fe2fad286b580366c`). Nenhuma alteração de banco ou comportamento. Publicação e homologação seguem sem confirmação.


---

## 23/11/2026 — VERDE — ajuste visual da saudação com girassol natural

**Escopo autorizado:** após aprovar a representação de um girassol natural no modelo visual, a Titular autorizou **VERDE** para diminuir “Bom dia!/Boa tarde!/Boa noite!” (18px), dispor “Seja bem-vinda/bem-vindo ao Sistema de Agendamento do CAPO.” na linha seguinte com fonte menor (16px), ampliar “Tenha um ótimo dia de trabalho!” para aproximadamente 17px, e incluir o girassol. **Proibição expressa:** não mexer no coração nem na posição, tamanho, estilo ou texto de “Cuidar hoje. Mais possibilidades amanhã.”. Ajuste exclusivamente visual: não resolve, neste VERDE, eventual gravação da forma de tratamento dos profissionais.

**Arquivos versionados na branch `main`:** `public/assets/capo-girassol-natural.svg` contém a miniatura do girassol natural recortado da referência visual aprovada, em imagem incorporada ao SVG, sem dependência de URL externa (commit `e733330d8f5c93a2c9f7db3e1f825117687cc20c`). `src/components/shell/AppShell.tsx` (commit `9d692b550110ba9bdefaaab80b2ed6d7fd491502`) e `src/features/gestor/GestorShell.tsx` (commit `f6a78a9451a3c8d796a6e56a491758a9e7af6ce7`) dividem a saudação automática já existente em duas partes (“Bom dia!” e texto bem-vindo[a]) usando spans dentro do heading original, preservam a mensagem de trabalho com ponto convertido para exclamação e acrescentam imagem de girassol decorativa com texto alternativo vazio. Não houve modificações no JSX do coração nem do lema.

**Estilização:** `src/components/shell/app-shell.css` (commit `929f5fbb16a0b2b65d5a2e7af1f6b1f08023b89d`) e `src/features/gestor/gestor.css` (commit `70c50246868506aff555291606b3fd6cc7680cb1`) acrescentam estilos APENAS ao texto da saudação, com primeira linha 18px, segunda 16px, mensagem de trabalho 17px (16px em mobile), girassol 30×39px, quebra de linha e `min-width:0` para respeitar o espaço disponível. As regras `.app-welcome-heart`, `.gestor-welcome-heart`, `.app-slogan-approved` e `.gestor-slogan-approved` não foram alteradas.

**Verificação:** reconsulta ao GitHub `main` confirmou ambas as Homes apontando para o mesmo recurso do girassol, CSS correspondente, e conteúdo literal do slogan preservado. A hora, as formas de tratamento e suas permissões não foram alteradas. **Build, testes automatizados, deploy Cloudflare e conferência visual com navegador autenticado não foram executados/confirmados nesta etapa.** Testar na Home dos profissionais e Gestor/Titular, em desktop/mobile, antes de homologar. O problema independente relatado anteriormente de tratamento neutro após atualizar cadastro não integra esta autorização visual e permanece por verificar/corrigir mediante autorização específica.


---

## 23/11/2026 — VERDE — desbloqueio do salvamento da forma de tratamento no cadastro

**Ocorrência e autorização:** Titular informou que o novo seletor de forma de tratamento para a saudação no cadastro profissional não estava salvando e, após diagnóstico, autorizou **VERDE** expresso para correção pontual. Já estava demonstrado que os 13 registros profissionais consultados no Supabase ainda apresentavam `greeting_treatment IS NULL` e, por isso, a Home continuava neutra. Não se presume gênero pelo nome nem se atualiza nenhum cadastro real sem seleção efetiva.

**Causa confirmada:** `src/lib/supabase/rpc.ts` já expunha `getProfessionalGreetingTreatment` e `setProfessionalGreetingTreatment`, e as duas funções correspondentes existiam no Supabase, com permissões restritas. Entretanto, `createSupabaseTransport` emprega um switch de RPCs explicitamente liberadas e **não continha** `get_professional_greeting_treatment_for_interface` nem `set_professional_greeting_treatment_for_interface`. A chamada era recusada como `RPC não cadastrada na camada CAPO` antes de chegar ao banco. O formulário `GestorTeamPage.tsx` já tratava o sucesso/erro e tinha leitura e gravação implementadas; a falta de transporte impedia o fluxo.

**Correção no GitHub `main`:** incluídas exclusivamente essas duas operações no grupo de RPCs confirmadas de `createSupabaseTransport`, imediatamente antes da consulta de endereço profissional; a função de transporte foi exportada para permitir seu teste direto. Nenhuma mudança nas regras do Supabase, nas funções de banco, nos dados de profissionais, nas demais permissões ou no layout visual da saudação. Commit `247707e607ad4b0736d69ae398cf0bfe716d08ba`.

**Regressão:** `tests/unit/supabase-rpc.test.ts` ganhou casos com transporte real da camada CAPO e cliente Supabase simulado verificando encaminhamento de leitura, gravação `feminino` e opção neutra `null`, com retorno `success`. Commit `06d9bcb96753b9c0f4d531ca01f08ba7f3cc9a45`. Releitura dos arquivos `main` confirmou a presença dos dois `case`s, testes e fluxos já existentes no formulário.

**Limites de validação:** **não foi realizado teste autenticado real de salvar/reabrir o cadastro no navegador nem execução de Vitest/build; publicação no Cloudflare também não foi comprovada nesta etapa.** A ausência de alteração de dados nesta manutenção é intencional. Após publicar, selecionar Feminino ou Masculino em um profissional real pelo Gestor/Titular, salvar, fechar/reabrir o cadastro e conferir a Home do próprio profissional, inclusive após recarregar a página. A lógica do banner, girassol, coração, lema “Cuidar hoje. Mais possibilidades amanhã.” e agendas permaneceu inalterada.


---

## 23/11/2026 — VERDE — gravação independente da forma de tratamento do profissional

**Relato e autorização:** mesmo após liberação das RPCs da forma de tratamento, a Titular informou que selecionar Feminino/Masculino no cadastro de profissional ainda não persistia. Após investigação, concedeu **VERDE** para corrigir o fluxo isolado, sem alterar dados profissionais de produção, rotinas assistenciais, agendas, permissões, ícone de girassol, coração ou lema institucional.

**Evidências anteriores à correção:** consulta somente leitura à tabela `public.professionals` retornou 13 registros com `greeting_treatment IS NULL`. Consultas agregadas aos logs recentes do Supabase mostraram RPCs de leitura `get_professional_greeting_treatment_for_interface` com HTTP 200, mas nenhuma chamada POST identificada para `set_professional_greeting_treatment_for_interface` no período examinado. Leitura do formulário confirmou que a gravação da preferência estava na cauda do `saveProfile`, depois de validação geral, atualização cadastral, credenciais e endereço: operações independentes podiam interromper a operação antes de chegar à preferência.

**Correção pontual em `src/features/gestor/GestorTeamPage.tsx`:** foi introduzido o comando `Salvar forma de tratamento` (somente para profissional selecionado existente) com `type=button`, desvinculado do envio do formulário cadastral completo. Realiza `setGreetingTreatment(professionalId, escolhido)` e depois `getGreetingTreatment(professionalId)`, só informa sucesso quando a leitura do banco coincide com a escolha; erros explicitamente apresentados e operação protegida contra duplo clique. Se o usuário alterar unicamente o seletor e acionar o botão geral `Salvar alterações`, a operação é encaminhada ao mesmo fluxo isolado antes das demais validações. A leitura é renovada ao selecionar/reabrir o mesmo profissional, e o estado da escolha persistida é distinguido do valor ainda não salvo. Commit principal `181838e73e7087129cee00c9a3bacdfc00de285d`; ajuste de releitura `eb1bb3a4b2b980043848d858149efc5dca1f29fc`.

**Testes de regressão:** `tests/unit/gestor-team-page.test.tsx` possui casos de persistência isolada com leitura posterior e confirmação, ausência de chamada à atualização geral do perfil, reapresentação da escolha e falha de gravação sem falso positivo (commits `a17f775669880517b7719b9653fa3018fc0e64aa` e `81ea33110d421b1d37c5aa12a1edf1d8bde838ea`).

**Restrições e homologação:** nenhuma escrita em registro de profissional real foi feita durante a manutenção; o formato do campo e as funções do banco permanecem os mesmos. **Ainda não foi confirmado build/Vitest, publicação no Cloudflare, execução autenticada de clique/salvamento no navegador, nem uso final na Home de profissional.** Homologar pelo Gestor/Titular: selecionar profissional → alterar forma de tratamento → `Salvar forma de tratamento` → mensagem de sucesso após releitura → selecionar novamente profissional → observar escolha persistida → entrar na Home desse profissional e conferir a concordância. Não marcar como homologado antes do teste funcional.


---

## 23/11/2026 — VERDE — restauração do tamanho original do lema institucional

**Autorização:** Titular solicitou que “Cuidar hoje. Mais possibilidades amanhã.” voltasse ao tamanho e à proximidade originais do coração, sem modificar a saudação, girassol ou demais componentes; concedeu VERDE.

**Diagnóstico:** nos arquivos `src/components/shell/app-shell.css` e `src/features/gestor/gestor.css` havia uma regra original `.app-slogan-approved` / `.gestor-slogan-approved` com fonte **23px**, `min-width:310px`, `padding-right:28px` e responsividade de **20px** abaixo de 820px, mas um bloco posterior sobrepunha a fonte com **18px**, `min-width:255px` e `padding-right:10px`. Esse sobrescrito diminuía o lema e alterava sua ocupação de espaço junto ao coração.

**Correção pontual:** removidos somente os blocos CSS posteriores de sobrescrita do lema, fazendo prevalecer os estilos originais de 23px (20px em tela intermediária). O coração, seu posicionamento `right:31%`, `top:-10px`, formato e cor não foram alterados. Também não houve modificação no JSX da saudação, no girassol ou nas funções de cadastro. Commits `879e776ede2f9cc8568ce4cf34d0972940affd7d` e `2b6db240e75278dafda694d9556e118e3f292eeb`, na branch `main`.

**Validação:** comparação e alteração dos arquivos do GitHub concluída. Não há confirmação, nesta etapa, de publicação do Cloudflare ou verificação visual autenticada; conferir Home profissional e Gestor/Titular em desktop e mobile antes da homologação.


---

## 23/11/2026 — VERDE — remarcação e cancelamento direcionados da Home para a Agenda

**Ocorrência:** após correção de confirmação manual registrada por engano, a Titular relatou que não conseguia remarcar nem cancelar a consulta do paciente Luiz Aparecido Martinez na agenda de Nutrição. Investigação read-only em 23/11 identificou consulta original do dia 23/11/2026, 13h10–14h10, situação `agendado`, profissional Juliana Teixeira Rios Camargo, com ciclo assistencial `ativo`, especialidade vinculada ao ciclo, e confirmação anterior `confirmou` seguida da correção `correcao_pendente`. A consulta específica não foi alterada nesta manutenção.

**Diagnóstico funcional:** na Home administrativa, `DailyTeamAgendaRows.tsx` ocultava/desabilitava a remarcação quando a confirmação prévia era positiva ou a consulta auxiliar dos avisos apresentava erro. Isso não deve impedir uma ação administrativa sobre um agendamento ainda ativo, pois a validação canônica é feita pela Agenda/banco. A navegação `home_reschedule_appointment` em `AgendaPage.tsx` identificava paciente, profissional e agendamento, mas deixava `movementKind` vazio, exigindo escolha manual adicional; `home_cancel_appointment` preparava o formulário mais abaixo na página, sem trazê-lo à visualização. Os comandos exigem ação humana, e não executam mutações automáticas ao navegar.

**VERDE autorizado:** corrigir pontualmente ambos os comandos para todos os pacientes preservando histórico, isolamentos e proteções, sem cancelar/remarcar Luiz automaticamente.

**Alterações na branch `main`:**
- `src/features/home/DailyTeamAgendaRows.tsx`: habilita encaminhamento “Remarcar” para slots ativos `agendado` com agendamento e paciente/familiar, independentemente do resultado de aviso/confirmação prévia e de falha de consulta auxiliar. A Agenda segue aplicando controles administrativos, elegibilidade e vagas; preservar “Confirmar” como ação separada. Commits `4f544db737fca8a9c20643b9a0d31db24ead5d00` e `529c41eb3aad061ee75cc5f8bc4988c84db69519`.
- `src/features/agenda/AgendaPage.tsx`: origem `home_reschedule_appointment` seleciona por padrão a movimentação `remarcacao` e mantém a consulta original selecionada; ao abrir remarcação ou cancelamento o formulário correspondente recebe referência e é trazido à área visível via `scrollIntoView` (compatível com ausência da API em teste); cancelamento continua exigindo motivo com mínimo de 5 caracteres e confirmação explícita. Fluxos existentes, histórico, escolha de novo horário e WhatsApp não foram alterados. Commits `367751310469addf8196c212905ba8b19fad649d` e `de055a27f72da6999c261fd5772f13a1d62d9fff`.
- Testes de regressão escritos em `tests/unit/daily-team-agenda.test.tsx`: confirmação prévia via link deixa a remarcação disponível; `correcao_pendente` não impede remarcação nem cancelamento; familiar mantém sua rota canônica. Commit `8725e95f74d565b0a179acb9ef2b116e0ab364d5`.
- Testes de integração da página escritos em `tests/unit/AgendaPage.test.tsx`: entrada com navegação da Home abre a remarcação pré-selecionada sem efetuá-la e cancelamento abre com confirmação desabilitada até informar motivo. Commit `dd909c87a4250b8c378769e233867e1187cc68a6`.

**Verificação:** arquivos do GitHub reconsultados em `main` confirmam a presença das alterações e dos casos de teste. **Execução do Vitest, build, publicação Cloudflare e operação autenticada de ponta a ponta não foram confirmadas**. O banco não recebeu escrita, e a situação da consulta do Luiz não foi alterada. Homologação requer navegar pela Home Gestor/Titular (e AO), acionar Remarcar e Cancelar em consulta ativa real sem confirmar ação final, conferir paciente, profissional, data e tipo de movimentação; realizar gravações somente se forem ações reais autorizadas. Conferir responsividade mobile e que nenhuma confirmação prévia indevidamente desabilita a remarcação.


---

## 23/11/2026 — VERDE — identificação visual dos intervalos da sexta-feira na Psicologia

**Solicitação e VERDE:** a Titular não conseguia criar/visualizar o bloqueio de almoço às sextas-feiras na agenda mista da psicóloga Scheilla Maria Beraldo Nadalini e exigiu preservação integral dos itens já corrigidos, testados e homologados. Foi autorizada somente correção cirúrgica da apresentação/seleção dos intervalos, sem reconstrução de agendas, grupos, bloqueios ou remanejamentos. Antes da mudança, foram conferidos o Manual Técnico Integrado v5, Documento Mestre, código atual e banco Supabase.

**Prova física read-only:** configuração ativa da sexta-feira `1f320285-2d2a-403b-ac99-c7cb75837549`, vigência desde 12/11/2026, 08h10–17h10, `weekday=5`; bloqueio recorrente `f38a95fb-ab08-4711-bd1b-4ce4925cbe8d`, tipo `alimentacao`, 12h00–13h30, ativo; grupo `arte terapia`, 13h30–17h00, ativo e 8 vagas. Terça-feira utiliza configuração separada `7174bc50-7ccc-4efe-8044-bcfa6c63622f`. Uma imagem anteriormente enviada correspondia à terça-feira 24/11/2026. A RPC `get_agenda_configuration_for_interface` já inclui blocos por configuração, e `save_agenda_recurring_interval_for_interface` rejeita sobreposição: não era adequado criar um segundo almoço, alterar a função homologada ou gravar algo no banco. A grade e a RPC de disponibilidade já escolhem a configuração pelo dia da semana.

**Diagnóstico na interface:** `OwnAgendaManager.tsx` selecionava por padrão a primeira configuração ativa (terça), de modo que os intervalos da sexta não apareciam na lista até trocar manualmente o padrão. Um novo almoço sobreposto era rejeitado corretamente pelo banco, mas a interface não orientava a escolher o dia e identificar a existência do bloqueio.

**Mudança mínima na branch main:** `src/features/agenda/OwnAgendaManager.tsx` commit `0e29839f28d7480c64ed0135111f4d406adde3be` acrescentou `Consultar intervalos do dia` (Segunda a Domingo), que seleciona a configuração ativa do dia com início de vigência mais recente; mostra nome resumido do padrão, horários, quantidade de intervalos e aviso `Almoço já cadastrado neste padrão`; a lista de intervalos existentes permanece íntegra. Antes de enviar um novo intervalo semanal, detecta localmente sobreposição com os intervalos já retornados para o padrão/dia escolhido e apresenta horário e tipo já registrados, sem duplicar. Validações/autorizações do banco permanecem autoridade final. A escolha de um ou vários dias de aplicação, as funções de gravação e a composição da agenda mista não foram alteradas.

**Regressão proposta:** `tests/unit/OwnAgendaManager.test.tsx` commit `204e9cafaa00dff674b8cc866cd52b4a11013e78` inclui teste com configurações de terça e sexta, almoço existente e grupo adjacente; confere seleção de sexta, exibição de almoço e não envio de gravação duplicada.

**Limites de verificação:** releitura do GitHub `main` confirmou componentes e teste incluídos. Não houve escrita SQL em registros de produção nem mudança no grupo ou nos participantes. **Ainda não foi comprovada execução de Vitest/build, deploy Cloudflare ou homologação autenticada visual na sexta-feira 27/11/2026.** Para homologar: Gestor/Titular → configuração de agenda da Scheilla → `Consultar intervalos do dia` → `Sexta-feira` → conferir almoço existente 12h–13h30 e grupo de 13h30–17h; não clicar em qualquer operação de remoção ou gravação de pacientes. Conferir também que terça mantém seus intervalos separados.


---

## 23/11/2026 — VERDE — busca e agendamento de Familiar/Cuidador na Agenda

**Solicitação e VERDE:** a Titular informou que familiares/cuidadores anteriormente cadastrados não eram encontrados na busca de pacientes em `Agenda → Novo Agendamento`, apesar de correção anterior, e autorizou correção definitiva sem regressão, seguindo o Manual Base/Técnico v5 e o Documento Mestre. Deve permanecer a identidade própria do familiar, vínculo com o paciente oncológico, porta de entrada Psicologia, proibição de atendimento pelo psicólogo que acompanha o paciente vinculado, agenda oficial compartilhada, notificações e WhatsApp.

**Diagnóstico físico (antes do reparo):** `AgendaPage.tsx` chamava exclusivamente `searchReferralPatients` na busca de novo agendamento; a RPC segura `search_family_caregivers_in_patient_search_for_interface` já existia no Supabase e era usada na busca geral de pacientes, mas não na Agenda. A criação ordinária `createAppointment` requer `patient_id` de `patients`, que **não corresponde** a `family_member_id` do familiar. Agendamento familiar já possui a RPC canônica `create_family_psychology_appointment_for_interface`, fila `family_psychology_waiting_list`, retorno familiar `create_family_psychology_return_for_interface`, profissionais elegíveis e disponibilidade compartilhada. Amostra apenas agregada do banco antes da intervenção: 6 familiares, 5 vínculos ativos, 4 consultas familiares, 4 itens de fila `scheduled` e zero `waiting`; não modificar esses dados reais.

**Correção autorizada e aplicada ao Supabase:** migration `family_agenda_booking_context_scoped_20261123`, espelhada em `supabase/migrations/20261123190000_family_agenda_booking_context_scoped.sql` (commit `07de74e342c758f9389725d0058a273e8e3d0c52`). Nova RPC somente leitura `get_family_agenda_booking_context_for_interface(uuid)`: valida sessão e termo, conta ativa, perfil Gestor ou AO, visibilidade de familiar e paciente no contexto e vínculo ativo; retorna identidade própria, vínculo, situação da fila e última consulta familiar no escopo, sem trocar UUIDs ou expor dados de outro contexto. `EXECUTE` confirmado para `authenticated`, negado para `anon`. Nenhuma tabela nem registro real foram alterados.

**Frontend em `main`:**
- `src/features/agenda/AgendaPage.tsx`, commits `8448a9ad474c64bf747f7a1e281d8c44400af350` e `18ebb261c30bb83ec6c69c32b7022bbb8ba23230`: pesquisa em paralelo pacientes ordinários e familiares pela RPC já existente; mostra os dois tipos separados e com CAPO/CMS e paciente vinculado. Preserva ambiguidade quando nome de paciente e familiar coincide, evitando seleção automática errada. Ao selecionar familiar, não preenche `appointmentPatientId`, direciona a especialidade Psicologia, mantém mesmo seletor de profissional e vagas da Agenda e não permite invocar `createAppointment` convencional; usa painel familiar próprio.
- `src/features/agenda/FamilyAgendaBookingPanel.tsx`, commits `6b1602b7516a4a0380c1c703611e6e5dce9cce2f` e `5c950b71fa4b854aa0b17fdec7a4ba09a5b261f0`: consulta contexto autorizado; quando houver agendamento ativo, informa data sem criar duplicidade; quando consulta anterior permitir retorno, reutiliza `FamilyPsychologyReturnAction` e a RPC de retorno existente; para fila `waiting` valida primeiro candidato elegível/prioridade e vaga na RPC de fila, só então chama `createFamilyPsychologyAppointment`, que grava na agenda oficial, preservando a proibição de psicólogo incompatível; familiar sem fila pode ser incluído mediante clique explícito pelo contrato existente; disponibiliza acesso à fila canônica `/fila`; após gravação, prepara aviso de primeira consulta de Psicologia via mesma aba WhatsApp CAPO, com verificação de telefone/endereço e mensagem sem envio automático. Sem criação de nova agenda, nem novas inserções pela navegação.
- Regressões novas em `tests/unit/family-agenda-booking.test.tsx` (commit `9977cd5cac3c5d39a17b1c7991df67ce87dbc06a`): consulta familiar já ativa não é duplicada; prioridade incorreta bloqueia criação; elegível envia ID da fila à RPC própria; atendimento realizado utiliza o fluxo de retorno.

**Proteções e limites:** não houve INSERT/UPDATE/DELETE sobre pacientes, familiares, consultas, agenda ou fila reais; não foram alteradas as funções de grade, bloqueio, grupo, remanejamento, notificações, histórico ou isolamento de homologação. Banco recebeu somente a nova RPC de leitura. Todos os novos agendamentos exigem ação explícita e são sujeitos aos bloqueios transacionais existentes. Teste de permissões da nova RPC confirmado via `has_function_privilege`. Inspeção dos arquivos GitHub `main` concluída; **execução efetiva do Vitest/build, Cloudflare deploy e teste autenticado de ponta a ponta ainda não comprovados**. Homologar em perfil Gestor/AO: pesquisar familiar pelo primeiro nome (mínimo 3 letras), CAPO/CMS; selecionar resultado tipo familiar; confirmar que histórico `agendado` não permite duplicar, primeira consulta utiliza fila + psicólogo elegível + vaga, retorno utiliza ação própria, consulta aparece na grade oficial e WhatsApp só é preparado após gravação.


**Complemento de prevenção de regressões (23/11/2026):** commits `c96683125d58db92634a56877993b6445e45d8ae`, `fddf4762df7e3883905b4b14bd9a59684d02f1bf` e `4cd0abeaf2c4479505814b2f30ad838f025472ab`: o agendamento familiar mantém a observação administrativa, oferece navegação para consulta já existente na agenda oficial, trata fila pausada sem inserir item duplicado, diferencia erro de aviso de erro de gravação e preserva a seleção por identidade ao trocar familiar. Contrato tipado `src/types/database.ts` atualizado para reconhecer a nova RPC (commit `5b5d953c15d4c54218cfcdaada58468fb1bb9822`). Confirmado por SELECT após as mudanças que permanecem 6 familiares, 5 vínculos ativos, 4 consultas familiares e 4 registros de fila. A correção e os testes foram escritos, mas a execução de build/Vitest e o fluxo autenticado no Cloudflare permanecem pendentes de confirmação; não declarar homologação.


---

## 23/11/2026 — VERDE — retorno do familiar na vaga da Agenda Geral sem alterar primeira consulta

**Regra homologada e protegida:** Titular confirmou que criação de vínculo familiar/cuidador, entrada automática na fila de Psicologia e primeiro agendamento pela fila já foram testados e estão homologados. Proibido alterar esse fluxo, prioridades, elegibilidade, ligação familiar-paciente ou seus dados. O novo VERDE autorizou **somente o agendamento normal de retornos** de familiar/cuidador pela vaga previamente clicada na Agenda Geral, preservando a possibilidade de retorno pelo próprio psicólogo e a existência de históricos com novos vínculos.

**Conferência:** Manual Técnico Integrado v5 e Documento Mestre reabertos; `AgendaPage.tsx` possuía pesquisa específica de familiar, porém o campo Tipo mostrava apenas `Familiar/Cuidador — Psicologia` e a ação de retorno dentro de `FamilyAgendaBookingPanel` chamava um formulário separado de nova data/vaga, ignorando a vaga previamente selecionada. O componente existente `FamilyPsychologyReturnAction` e a RPC já homologada `create_family_psychology_return_for_interface(p_previous_appointment_id, p_slot_start)` permitem retorno administrativo e profissional somente após atendimento familiar `confirmado` ou `realizado`, validam disponibilidade e incompatibilidade de psicólogo, e gravam a consulta na mesma agenda com referência à anterior. No `HomeScheduleGrid`, o psicólogo já tinha a ação `Agendar retorno` ligada à consulta familiar, que foi mantida.

**Ajustes mínimos, sem SQL de escrita ou alterações em funções existentes:**
- `src/features/agenda/FamilyPsychologyReturnAction.tsx` commit `b23f2875194b6781d2b293f9b232cf5f8fb0d8d9`: opção `presetSlot` para usar diretamente a vaga selecionada da Agenda Geral, com botão padrão `Confirmar agendamento`; sem `presetSlot`, permanece a ação profissional original `Agendar retorno`, com busca de data e horário próprios.
- `src/features/agenda/FamilyAgendaBookingPanel.tsx` commit `ad4adee8053a42b6a957924d62efcd30d1622bf3`: comunica ao formulário se é `Retorno`, consulta ativa ou `Primeiro atendimento — fila de Psicologia`; somente para retorno de consulta elegível, profissional da consulta anterior selecionado e vaga válida, oferece `Confirmar agendamento` dentro do mesmo formulário da Agenda. Quando profissional for diferente ou não houver vaga, exibe instrução sem gravar. Fluxo de primeira consulta pela fila **não foi modificado**.
- `src/features/agenda/AgendaPage.tsx` commit `a7f6a6937962c06a93dde4d447c3738d8440c450`: passa a exibir o tipo real proveniente do contexto familiar no campo `Tipo`, preservando os campos e vaga já selecionados.
- `src/types/database.ts` commit `27e6c246bea54761a40952b7b9007140a5ec50c3`: declara a assinatura tipada da RPC familiar de retorno **já existente**, sem alterar função no banco.
- `tests/unit/family-agenda-booking.test.tsx` commit `7ca2896c68f6769edd044fab2efa284066a31bbc`: novos casos de retorno com vaga selecionada e psicólogo incompatível.
- `tests/unit/family-agenda-return-preset-slot.test.tsx` commit `f8c1e5b2d3a0a220c02a930b2f7cb831a966a445`: testa envio exato de consulta familiar anterior + vaga à RPC de retorno, preservação da ação antiga do profissional e bloqueio antes de consulta elegível.

**Sem regressões intencionais:** não foram alteradas `family_psychology_waiting_list`, `patient_family_links`, `family_members`, consultas reais, tabelas de agendamento, agenda recorrente, bloqueios, grupos, notificações, WhatsApp ou isolamento de homologação. Não foi criada agenda paralela; a RPC de retorno existente continua a única autoridade para salvar. **Não há execução de Vitest, TypeScript/build, Cloudflare deploy, nem homologação autenticada comprovados nesta interação**; não declarar testado/aprovado em produção sem confirmação da Titular. Homologar com Gestor/AO: clicar vaga livre na agenda oficial, pesquisar familiar com atendimento `realizado` ou `confirmado`, escolher psicólogo anterior, conferir `Tipo = Retorno` e `Confirmar agendamento`, verificar registro e mensagem; com psicólogo: na consulta familiar, `Agendar retorno`, conferir data/vaga e funcionamento inalterado. Não realizar agendamentos reais por testes automáticos.

---

## 23/11/2026 — VERDE — consolidação cirúrgica do retorno Familiar/Cuidador com preservação da primeira consulta

**Definição funcional da Titular:** familiar/cuidador cadastrado pelo Gestor/Titular ou Assistência Social, sempre vinculado ao paciente oncológico, com CAPO próprio, especialidade Psicologia exclusiva, vedação ao psicólogo que acompanha o paciente de origem; primeiro agendamento permanece na fila de Psicologia (homologado); os agendamentos seguintes, retornos, remarcações e avisos devem seguir o padrão do paciente oncológico, respeitada a identidade familiar própria. Psicólogos não têm celular institucional: retorno é agendado pelo profissional e aviso fica com Administrativo.

**Diagnóstico confirmado, somente leitura:** no Supabase, os quatro agendamentos familiares existentes estavam com `attendance_status='agendado'`, sem retornos. `create_family_psychology_return_for_interface` exige `confirmado` ou `realizado`; `FamilyAgendaBookingPanel` classificava também consultas passadas ainda `agendado` como consulta ativa, impedindo continuação. Esses dados não provam que consultas ocorreram e NÃO devem ser confirmados automaticamente.

**Correções autorizadas na branch `main`:**
- `src/features/agenda/FamilyAgendaBookingPanel.tsx` commit `11acd795eba9a09b6fbc23f318b03425fec5b4e2`: distingue consulta agendada futura de consulta passada ainda não confirmada; para esta última apresenta **Confirmar presença da consulta anterior**, ação EXPLÍCITA do usuário autorizado que chama a RPC existente `update_family_psychology_attendance_for_interface`; após confirmação validada, consulta o contexto atualizado e disponibiliza retorno na vaga escolhida. Se não houve comparecimento, instrui falta/remarcação, sem falsa presença; impede reinserção indevida na fila, preservando primeira consulta homologada.
- `src/features/agenda/FamilyPsychologyReturnAction.tsx` commit `66b83fe6d2f0584201164ee5137c6bf7e0fe0e7d`: propriedade aditiva `notifyAdministrativeOnly`; quando ativada, após criar retorno, a ação profissional não abre WhatsApp e informa encaminhamento ao Administrativo. Administração mantém ação existente de preparar comunicação.
- `src/features/agenda/AgendaPage.tsx` commit `1385a56458bfdf1e5f6c68c5e018f8281896368e`: passa `notifyAdministrativeOnly={isProfessional}` somente ao retorno familiar da agenda profissional.
- Supabase: migração `notify_administrative_on_professional_family_psychology_returns_20261123` aplicada com retorno `success=true`, espelhada em `supabase/migrations/20261123210000_notify_admin_on_professional_family_return.sql` (commit `afa3a5fea13f7c34df34a62b9ed1ebd5e18969ed`). Gatilho aditivo `trg_capo_notify_admin_professional_family_return` cria notificação ao perfil `administrativo_operacional` somente ao INSERT de `appointment_kind='retorno'` pelo profissional; usa tipo `family_psychology_return_notice`, entidade `family_psychology_appointment` vinculada ao paciente de origem pelas regras de isolamento existentes. Não muda primeira consulta nem fila.
- `tests/unit/family-agenda-booking.test.tsx` commit `aec4915253a3b96ad4bb2033b92817cb67978c48`: teste de regressão para presença passada pendente, confirmação explícita e disponibilização do botão de retorno após resposta positiva da RPC; conserva testes da fila e do profissional incompatível.

**Verificação realizada:** leitura do trigger no banco confirmou ativo; EXECUTE direto na função de trigger negado para `anon` e `authenticated`; quatro consultas familiares permaneceram registradas e nenhum retorno foi criado pela manutenção. **Limites:** não foram executados Vitest, build TypeScript, deploy Cloudflare, nem homologação visual com contas reais; não foi enviada notificação de teste, mensagem WhatsApp ou feito agendamento real. A notificação ao Administrativo é criada ao salvar retorno profissional efetivamente, não retroativamente. A fila de avisos específica, a resolução pelo marcador `Paciente avisado`, o fluxo de luto (mínimo dois meses e alta da psicóloga) e todas as variantes de remarcação devem ser submetidos à homologação operacional antes de afirmar paridade completa com o fluxo oncológico. Não alterar vinculados/óbito/luto por implicação nesta etapa.

**Homologação a realizar:** na Agenda Geral, localizar familiar cuja consulta de data anterior permaneça `agendado`; somente se a presença efetivamente ocorreu clicar em Confirmar presença da consulta anterior, selecionar vaga futura do mesmo psicólogo elegível e verificar Tipo Retorno e Confirmar agendamento; no perfil da psicóloga confirmar consulta e criar retorno, checar notificação no Administrativo sem WhatsApp profissional; conferir aviso administrativo e histórico, preservação da fila, grupo, isolamento teste/produção e bloqueio de profissional incompatível.


---

## 24/11/2026 — VERDE — Nutrição real Juliana: salvamento e geração do Plano Alimentar

**Relato e autorização:** Nutricionista Juliana Teixeira Rios Camargo tentou preencher e gerar Plano Alimentar real; conteúdo não foi salvo e não houve geração do documento. Titular concedeu VERDE para correção cirúrgica, preservando formulário documental, PDF e demais funções homologadas.

**Investigação somente leitura:** Juliana ativa, uma conta ativa com perfil `profissional`; três agendamentos `confirmado` da especialidade Nutrição, todos com `nutrition_professional_has_patient_scope(...)=true`, pacientes ativos e ciclos abertos. Zero `nutrition_plans` e zero `nutrition_plan_documents` atribuídos à Juliana antes da manutenção. Contratos `get_nutrition_context_for_interface`, `save_nutrition_plan_detailed_for_interface`, `create_nutrition_document_for_interface` existem com permissão EXECUTE para `authenticated`. Nos logs recentes do Supabase havia chamadas HTTP 200 de leitura `get_nutrition_context_for_interface` e nenhuma evidência de chamadas correspondentes de salvamento ou de geração no intervalo consultado. Essa ausência **não prova** por si só a causa do bloqueio de clique, implantação ou navegador. O histórico de 19/11/2026 já documentava RPC de salvamento testada com ROLLBACK em homologação, mas sem comprovação E2E no navegador real.

**Problema de interface confirmado no código:** o botão `Gerar documento nutricional oficial` era habilitado somente com `planLoaded`, mesmo sem `nutrition_plans` persistido (`current_plan=null`), permitindo tentativa de criação sem plano. O fluxo de salvar validava sucesso da RPC e releitura do contexto, mas não conferia se a releitura trazia efetivamente o plano e o conteúdo digitado: podia limpar o rascunho após recarga antiga/inconsistente. A geração do PDF não possuía `try/catch/finally` global, podendo deixar o estado de carregamento travado diante de erro lançado pelo gerador, armazenamento ou transporte.

**Alterações autorizadas exclusivamente no GitHub `main`:**
- `src/features/nutrition/NutritionPage.tsx` commit `24616eaaf49b8deac5d1e663d380ce5d93d67dc3`: valida `plan_id` da releitura e correspondência dos 12 campos do plano com o digitado antes de declarar sucesso/limpar `planDirty`; em divergência mantém o rascunho e impede PDF desatualizado. Recuperação por `try/catch/finally` no fluxo PDF para erro inesperado não deixar `busy` preso.
- Mesmo arquivo commit `de06fae2128835e116dc1936111fcee4c6470844`: estado `savedPlanId` derivado do plano atual confirmado no banco, limpo ao trocar paciente e definido somente após validação de salvamento; **Gerar documento nutricional oficial** fica indisponível quando não existe plano salvo. Instrução clara para preencher e salvar antes de emitir PDF. Mantém o fluxo prévio de salvar separado do de gerar, sem criação automática de documentos.
- `tests/unit/nutrition-documental-plan.test.tsx` commits `75988ea695e5372ed2c5ab14270ecc237038233e` e `ff782c2aa25b2ed0cc95124a21e20828e0c9df48`: cenários de releitura fiel e liberação de PDF; plano ausente bloqueia PDF; releitura divergente preserva rascunho; erro assíncrono de documento restitui botão e informa erro. Testes escritos; execução CI/Vitest não comprovada.

**Proteções:** sem alterações no Supabase, SQL, registros reais, pacientes, vínculos, escopo de profissionais, agendamentos, termos, armazenamento ou PDF/layout. Os planos/documentos de Juliana continuam ausentes após investigação; **nenhum plano foi inventado ou salvo em nome dela**.

**Homologação operacional pendente:** conferir publicação do novo frontend no Cloudflare; acessar login real da Juliana, selecionar paciente da Nutrição confirmado, preencher ao menos uma orientação, clicar `Salvar / atualizar plano`, verificar mensagem `Plano alimentar salvo e conferido no banco` e registro em `nutrition_plans`; em seguida emitir PDF oficial, validar `nutrition_plan_documents`, caminho Storage e PDF legível. Se botão Salvar ainda não executar chamada, coletar texto exato mostrado e comportamento da seleção/contexto para identificar impedimento não observado em logs. Não afirmar resolução E2E apenas com commits.


---

## 24/11/2026 — VERDE — mensagens de agendamento, retorno, remarcação e remanejamento com nome e especialidade

**Relato da Titular:** mensagens reais de remarcação estavam chegando sem a identificação do profissional. Regra funcional já cobrada nas manutenções: mostrar sempre **nome real do profissional e especialidade**, tanto para retorno quanto remarcação; estender a todos os avisos operacionais pertinentes, incluindo remanejamento, agendamento inicial, Psicologia em grupo e Familiar/Cuidador. Autorização expressa VERDE.

**Causa confirmada no GitHub `main`:** `movementWhatsAppMessage` em `src/features/agenda/appointment-communication.ts` incluía nome profissional apenas opcionalmente no retorno e nenhum nome/especialidade em remarcação ou remanejamento. Agendamento inicial (`appointmentNoticeMessage`) tinha especialidade, mas não o nome do profissional. Vários chamadores de Agenda, grupos, vínculo e bloqueio nem transmitiam ambos os campos.

**Alterações autorizadas, somente frontend:**
- `src/features/agenda/appointment-communication.ts` commit `367286ad39977d1fe9935c056deaefb4d5791d5c`: `CommunicationContact` passa a exigir `professionalName` e `specialtyName`; as três mensagens exibem linhas `Profissional` e `Especialidade`. Dados ausentes provocam erro claro na preparação, nunca identificação inventada.
- `src/features/agenda/AgendaPage.tsx` commits `763499086c93cf8e02ff5622325c7ba511a7f8cd`, `60eefd5e8d469f6418126b754d8bbd16f29f1ec0`, `1f99f41af7323fbd5a12e3cb6763e9ef26db4f80`, `3300f523d6cdcb9b63934b679cb12602e4cd0957`, `ee4c910113bcd11ce15e59eade71bab5beff5cbc`: acrescenta profissional/especialidade do catálogo real em novo agendamento, retorno administrativo, remarcação/remanejamento, Psicologia grupo e familiar/cuidador; mensagens pendentes em vez de cartões com identificador não confirmado; não modifica agendamento após gravação nem gera nova consulta para tentar o aviso.
- `src/features/agenda/FamilyPsychologyReturnAction.tsx` commit `d1c82e619666a001b9bd04aa8bb58e679ac4c5f9`: identifica especialidade Psicologia no retorno familiar, preservando regra de comunicação pelo Administrativo.
- `src/features/agenda/FamilyLinkRebookingAction.tsx` commit `f381c6840bcf784b42181fdd03c7a7070b6ea47a`: identifica Psicologia na remarcação do familiar cancelada pelo link, nome obtido do contexto autorizado.
- `src/features/agenda/OwnAgendaManager.tsx` commits `4c02cee2f5feb80446f021aecf58214dd7dd3e19`, `4a2b933e3a6743e9c8264b45e8a273dc1499dc54`: no remanejamento do bloqueio estrutural, inclui nome/especialidade do registro atingido, com alternativa do perfil profissional somente quando identidade coincide; sem identidade completa, deixa aviso pendente e não renderiza mensagem inválida.
- `tests/unit/appointment-communication.test.ts` commit `472e73df84502fd3d52a59f9707a9b2b81eb58ce`: atualiza os cenários de todos os tipos de movimentação para exigir ambas as identificações e adiciona bloqueio quando qualquer campo estiver vazio.

**Restrições preservadas:** nenhum SQL, migração, alteração de dado real, prontuário, status, agenda, fila, permissões, bloqueio, cancelamento ou mecanismo de WhatsApp executado. O texto acolhedor, a data anterior e nova, a saudação e assinatura mantêm o padrão anterior. WhatsApp continua aberto para envio manual e sem declaração falsa de entrega. **Testes unitários foram escritos/atualizados, mas não há prova de execução Vitest, TypeScript/build, Cloudflare deploy ou homologação autenticada nas diferentes agendas.**

**Homologação requerida:** publicar/confirmar nova versão frontend; no Gestor/AO preparar em conta autorizada mensagens de retorno, remarcação e remanejamento com profissional/especialidade reais e horário atualizado; verificar grupo Psicologia, familiar/cuidador e aviso inicial; em cadastro faltante confirmar aviso pendente sem texto genérico. Não executar remarcações reais meramente para teste.


## Manutenção 27/11/2026 — retorno profissional pela Home (Psicologia / Sheila)

**VERDE autorizado pela Titular.** Relato: após presença confirmada, ações e formulário de retorno na Home da psicóloga aparecem desconfigurados; retorno deve abrir a própria agenda com paciente já identificado. Matriz Funcional de 12/09/2026, linhas 803 e 1134, confirma disponibilidade da própria agenda e abertura direta com contexto preenchido. Os dois arquivos de especificação estrutural referenciados pela Matriz retornaram 404 nos caminhos consultados; leitura integral destes não confirmada.

**Causa identificada em leitura estática:** prepareProfessionalReturn em AgendaPage.tsx abria formulário dentro da Home embutida e deslocava o scroll. Correção pontual commit dc043bd7b329a4594e0bba419c331acad6452c2e, backup backup/retorno-profissional-home-2026-11-27: navegação da Home profissional para /agenda com ID da consulta e data; destino consulta agenda autorizada do próprio profissional, exige presença confirmada e recupera paciente da resposta oficial antes de reutilizar o fluxo existente de retorno, consumindo a origem da navegação. Grade de retorno existente exibe horários livres, ocupados e bloqueados, com seleção restrita a vagas disponíveis. Componente compartilhado, portanto ação normal de retorno pela Home dos profissionais que o utilizam recebe o mesmo encaminhamento; ações específicas de grupo e familiar/cuidador não foram modificadas. Sem mudança de Supabase, RPC, permissões, dados ou CSS global.

**Homologação ABERTA:** conferir no manuteste Psicologia, depois Sheila em uso operacional legítimo; Home → confirmação → Agendar retorno → /agenda → paciente e especialidade corretos → mudar data → selecionar vaga livre → confirmar → verificar retorno e inexistência de duplicidade. Conferir alinhamento visual, grupo, familiar/cuidador e demais perfis que compartilham a Home. Leitura de código não comprova build, Vitest, deploy Cloudflare ou teste autenticado. Não declarar homologado antes de evidência.


## Manutenção 27/11/2026 — pesquisa cadastral profissional (Sheila / Psicologia)

VERDE autorizado. Relato: busca de pacientes no atalho Pacientes e em Encaminhamentos não funciona conforme fluxo. Diagnóstico somente leitura: RPC search_patients_for_interface autoriza apenas administração/coordenação; search_my_patients_for_interface exige vínculo atual ou agendamento próprio e comparação de nome não normalizada; search_patients_for_professional_interface já autoriza perfil profissional, conta ativa e termo vigente, aplica capo_patient_visible_in_current_context (isolamento real/teste) e capo_name_matches_terms. A criação de encaminhamento mantém suas verificações de capacidade, paciente ativo, ciclo aberto e destino administrativo.

Backup backup/busca-profissional-2026-11-27. Correção na main: rpc.ts 1a96ebe81117eaf47998b5838a06fbf64923649f acrescenta adaptador searchAssistentialDirectory para RPC profissional existente, preservando parser e busca restrita searchMyAssistentialPatients; integração assistencial 65b264a112c0a8259c948672405aee9f56ed5dbf passa a utilizá-lo; AssistentialPage e1ad8678176db93c718431271decedf6cef818f3 ajusta identificação cadastral e permite número CAPO de um dígito; ReferralsPage 0c221ad702941d2f33aa3b48ef1395538ec9397e utiliza searchProfessionalPatients e informa resultado vazio. Testes adaptados bc35348ee1e3067e0bb725d83e6badc2c51a6809, 8316420cf4b1a4c1355ddd5f8e2c40e3034c0cfc e d0b3592a280dfa461457b192a1baa2b71f21f7ad. Nenhuma alteração no Supabase, permissões, dados, grupos, nutrição, encerramentos ou criação de solicitação. Solicitações recebem paciente pelo contexto do atalho; tela de solicitação geral não tem busca própria. A busca para adicionar paciente ao grupo permanece administrativa. A consulta cadastral não constitui autorização para acesso clínico ou alterações; ações continuam sujeitas ao backend existente.

Homologação ABERTA: validar em manuteste Psicologia e no uso autorizado da Sheila; nome parcial e acentos, número CAPO e CMS; localizar paciente sem vínculo prévio; selecionar e encaminhar ao Administrativo; verificar solicitação contextual, ações restritas e isolamento real/teste. Não foram executados Vitest, build, sessão autenticada nem confirmado deploy Cloudflare nesta execução. Não declarar todas as operações testadas ou homologadas.


## 27/11/2026 — VERDE — interface profissional e homologação exclusivamente via manuteste

Diretriz permanente autorizada pela Titular: as correções transversais devem alcançar produção e homologação pelo mesmo código e banco, mantendo isolamento de registros. Homologação de Psicologia será realizada pelo manuteste, em contexto profissional Psicologia e configuração mista equivalente à da Scheilla (individual/grupo), sem depender de login real. Não copiar pacientes ou consultas reais. Validar configuração simulada antes de testar. Usar os 71 itens do levantamento como roteiro de auditoria; não equivalem a 71 defeitos. Grupos homologados em 26/11, bloqueios e familiar cuidador protegidos, sem reconstrução.

Backup backup/interface-profissional-manuteste-2026-11-27. Etapa inicial de interface: AssistentialPage.tsx commit d8b71f884e256d34e8009b0c6a71b58764186f08: Home encaminha confirmação para /atuacao com ID do atendimento, reutilizando consulta de contexto existente; atalhos, agenda e aniversariantes ficam na Home; /atuacao apresenta pesquisa, resumo já existente e links de retorno à Home/agenda, sem duplicar agenda. Compartilhado por perfis assistenciais padrão e clínico geral; nutrição e assistência social não alteradas. AgendaPage.tsx commit 5f63c25423dedeaf5b7d9f38342b786355e296dc: duas ações individuais de retorno recebem classes já usadas na semana, sem mudança em grupos. Teste App.test.tsx adaptado no commit 908f9d9a4e1c6282d01c257cfb9ca36cb24fe9d4. Nenhuma escrita no Supabase, permissões ou dados. Verificar possíveis efeitos da navegação após confirmar participante do grupo, não modificar a lógica do grupo homologado sem diagnóstico e autorização específica. 

Homologação ABERTA: configuração mista do manuteste ainda não confirmada nesta execução; build, Vitest, publicação e teste autenticado não comprovados. Conferir Home, atendimento por rota, retorno pela agenda, pesquisa/encaminhamento, navegação e visual em desktop/mobile; depois demais itens de regressão e segurança. Não declarar auditoria integral concluída. Nenhum teste com pacientes reais.


## 27/11/2026 — VERDE — Homologação Psicólogo 2 com grupo

Criado exclusivamente no Supabase o perfil fictício Homologação — Psicólogo 2 com grupo (username interno homolog_psicologia_2_grupo, is_homologation_profile=true), para uso pelo login manuteste. Modelo funcional: Scheilla, sem copiar identidade, senha, contatos, pacientes, familiares, consultas, histórico, exceções pontuais ou dados clínicos. Utiliza o mesmo frontend e RPCs; nenhum perfil real nem primeiro perfil Homologação — Psicologia alterado. Configuração recorrente reproduzida: terça 08:10–17:00, sexta 08:10–17:10, duração individual 60 min, intervalos, estudo de caso e almoço conforme modelo; sexta Arteterapia 13:30–17:00, capacidade 8, modalidade mista. Endereço fictício de homologação. Especialidade e capacidade efetiva de encaminhamento interprofissional reproduzidas. Gravação transacional, com validações de origem real ativa, conta manuteste ativa e destino exclusivo, sem criação de login separado. Consulta posterior confirmou perfil ativo de homologação, duas agendas, nove blocos recorrentes, grupo misto de oito vagas, capacidade de encaminhamento e zero consultas/contas próprias. RPC existente get_homologation_options_for_interface seleciona dinamicamente profissionais ativos marcados como homologação. Não foi testada a seleção na sessão autenticada, renderização, agendamento, recorrência nem isolamento ponta a ponta nesta execução. Homologação ABERTA: selecionar novo perfil em manuteste, usar apenas pacientes fictícios e executar roteiro dos 71 itens, sem modificar grupo real congelado. Nenhuma mudança de código funcional ou esquema do banco nesta etapa.


## 27/11/2026 — Seleção automática do paciente fictício no atendimento profissional
VERDE da Titular. Psicólogo 2 com grupo: consulta de 27/11 às 13h30, agendada, paciente fictício diferente do contexto selecionado. Aplicada migração Supabase `select_fictitious_patient_for_own_professional_attendance_20261127`, sucesso confirmado. Função privada `capo_select_test_patient_for_own_attendance(uuid,uuid)` seleciona via RPC auditada existente somente conta ativa de homologação, contexto profissional habilitado, próprio profissional fictício ativo e paciente is_test=true. Integrada às RPCs de presença/falta de paciente individual/grupo e familiar antes da proteção original de escrita, que permanece intacta. Sem acesso direto à função privada por anon/authenticated. Verificação estrutural das duas RPCs concluída; não houve confirmação efetiva do agendamento nem teste autenticado de ponta a ponta nesta execução. Homologação aberta; retorno, solicitações e encaminhamentos após atendimento dependem de verificação própria. Nenhum dado real ou configuração de agenda/grupo alterado. Backup GitHub `backup/confirmacao-homologacao-2026-11-27`.


## 27/11/2026 — VERDE — Fluxo funcional exclusivo Scheilla: retornos individuais e Arteterapia

**Autorização da Titular:** fluxo consolidado e aprovado nesta data. Abrangência exclusiva da psicóloga Scheilla Maria Beraldo Nadalini e do perfil fictício equivalente Homologação — Psicólogo 2 com grupo (`homolog_psicologia_2_grupo`). Não estender a outras psicólogas, especialidades ou familiar cuidador. Backup preventivo: `backup/fluxo-scheilla-2026-11-27`. A autorização anterior de recorrência geral de grupos é substituída por este escopo restrito.

### Etapa 1 — primeira consulta individual
Ao confirmar presença de primeira consulta, abrir automaticamente escolha de periodicidade Semanal (7 dias) ou Quinzenal (14 dias, mesmo dia da semana). A psicóloga seleciona e confirma o retorno; manter o horário da consulta de origem. Persistir a periodicidade vinculada ao acompanhamento daquele paciente com aquela profissional. Gerar somente o próximo atendimento, não uma série antecipada. Não inferir periodicidade em registros antigos sem evidência.

### Etapa 2 — pacientes individuais em acompanhamento
Exibir seletor discreto Semanal / Quinzenal junto ao paciente, conforme modelo aprovado. Manter periodicidade persistida selecionada. Na rotina, um clique em Confirmar presença registra o atendimento e agenda o próximo retorno automaticamente no mesmo dia da semana e horário, conforme 7 ou 14 dias. Alterar periodicidade com um clique antes de confirmar; a escolha passa a valer para os próximos retornos. Não abrir janela adicional quando o horário estiver disponível. Para pacientes preexistentes sem periodicidade registrada, é necessário definir a periodicidade antes de automatizar; não presumir a frequência clínica. Falta mantém fluxo vigente.

### Etapa 3 — Arteterapia
Por participante, seletor Grupo (padrão) / Individual / Encerramento. Confirmar presença com Grupo selecionado gera somente a próxima sessão semanal do mesmo grupo na agenda oficial; não duplicar reserva já existente. Individual + Confirmar registra presença e abre agenda individual da própria Scheilla para escolha de vaga, sem reservar próximo grupo. Encerramento + Confirmar registra presença e abre fluxo oficial de encerramento da especialidade, sem gerar retorno, sem encerrar automaticamente o ciclo geral CAPO. Não incluir Cancelar nesse fluxo profissional; preservar cancelamento administrativo. Falta permanece no fluxo de faltosos. Preservar grupo, capacidade, grade, intervalos, bloqueios e visual homologados, exceto comandos específicos autorizados.

### Restrições, conflitos e comunicação
Não sobrepor consultas nem ignorar bloqueios, intervalos, capacidade, ciclo ativo, alta, óbito ou permissões. Se houver retorno já agendado, não duplicar. Se o horário individual estiver ocupado ou bloqueado, oferecer alternativa pela agenda oficial; sessão de grupo bloqueada/lotada deve gerar pendência administrativa, sem reserva inválida. Encerramento interrompe recorrência. Reutilizar contratos, histórico e auditoria existentes; não criar agenda paralela. Retornos seguem comunicação administrativa vigente, com profissional, especialidade, paciente, data/hora; psicóloga não envia WhatsApp. Isolamento obrigatório de dados, notificações e solicitações entre produção e homologação no mesmo banco. Testar somente pacientes fictícios em manuteste. Preservar todas as outras funções e perfis homologados.

### Critérios de homologação
Primeira consulta semanal/quinzenal; retorno automático 7/14 dias; alteração de periodicidade em ambos os sentidos; Arteterapia com recorrência semanal, transição individual e encerramento; falta; horário ocupado; bloqueio; grupo lotado; duplicidade; comunicação administrativa; isolamento; ausência de regressão no familiar cuidador e demais perfis. Conferir persistência após recarga, permissões no banco e auditoria. Homologação operacional da Titular obrigatória antes do fechamento.

**Estado:** especificação funcional autorizada e registrada. Implementação, testes, build e publicação ainda pendentes nesta etapa. Não declarar funcionalidade homologada apenas com este registro.


### Execução parcial — fundação de periodicidade
Migração `scheilla_followup_preferences_foundation_20261127` aplicada com sucesso: tabela privada `private.capo_scheilla_followup_preferences`, chave por acompanhamento de especialidade e profissional, frequência restrita a 7/14 dias, escopo restrito aos IDs verificados Scheilla e Psicólogo 2, responsável e data de atualização, RLS habilitada e revogação de acesso direto a public/anon/authenticated. Nenhuma periodicidade presumida, nenhum agendamento modificado. Esta fundação não ativa recorrência. Pendentes RPCs com validação de contexto e ciclo, integração da agenda, recorrência individual/grupo, conflitos, comunicação, testes e publicação. Homologação aberta.


### Execução parcial — RPC de continuidade individual
Migração `scheilla_individual_followup_rpc_20261127` aplicada. RPC `capo_scheilla_individual_followup(uuid,integer)` exige sessão profissional autenticada, termo, atendimento próprio confirmado/realizado, escopo dos dois perfis, isolamento, paciente ativo e acompanhamento ativo sob responsabilidade profissional. Persiste 7/14 dias, verifica retorno futuro existente, calcula mesmo horário local, consulta disponibilidade e reutiliza create_appointment_for_interface. Retorna choose_interval/existing/unavailable/scheduled. A função não foi ligada à interface, não houve execução em paciente, e comunicação administrativa, alternativas, Arteterapia e testes permanecem pendentes. Não declarar homologada.


### Execução parcial — recorrência Arteterapia
Migração `scheilla_artetherapy_recurrence_rpc_20261127` aplicada. RPC `capo_scheilla_artetherapy_followup(uuid)` exige atendimento próprio confirmado/realizado, grupo Arteterapia, perfil autorizado, paciente ativo, ciclo e especialidade ativos, isolamento e responsabilidade profissional. Próxima sessão em 7 dias, evita duplicidade e reaproveita as validações do contrato administrativo em função privada especializada, sem alterar o contrato original nem seus privilégios. Função privada sem acesso direto a anon/authenticated; RPC pública sem acesso anon. Retorno estruturado scheduled/existing/unavailable. Pendentes integração da interface (grupo/individual/encerramento), comunicação e pendências administrativas, testes de capacidade/bloqueio/isolamento e publicação. Nenhum agendamento executado. Homologação aberta.


## 30/11/2026 — VERDE — Grade exclusiva do Psicólogo 2 com grupo (Manuteste)
Titular autorizou grade simplificada exclusivamente para homologação, proibida qualquer alteração na agenda real. Transação Supabase conferiu ID e flag fictícia, ausência de pacientes reais e de novos agendamentos futuros incompatíveis; preservou as grades anteriores com término em 29/11/2026 e criou duas configurações vigentes desde 30/11/2026: terça 08:00–17:00 individual 60 min, almoço 12:00–13:00; sexta 08:00–17:00 mista, individual pela manhã 60 min, almoço 12:00–13:00 e grupo Arteterapia 13:00–17:00, 8 vagas, novo grupo vinculado à nova configuração. Exceção de janela em 04/12/2026 (08:10–17:00) preserva retorno fictício existente 08:10–09:10; nessa data a grade matinal é excepcional. Os três agendamentos de teste permaneceram sem alterações. Verificação posterior confirmou as duas grades, blocos, capacidade e igualdade do hash da configuração real da Scheilla antes/depois. Nenhuma escrita em profissionais reais ou outros perfis. Para novos testes da recorrência, utilizar grupo e horários da nova grade; os atendimentos anteriores permanecem históricos, vinculados à configuração antiga, e a recorrência pelo ID antigo não deve ser considerada validada nesta transição. Teste operacional autenticado ainda pendente.


## 30/11/2026 — Continuidade autorizada — iniciar atendimento futuro no Psicólogo 2
Titular relatou impossibilidade de iniciar atendimento de 04/12 no Manuteste. Diagnóstico: update_appointment_attendance_for_interface bloqueava confirmação/realização/falta antecipada sem exceção de homologação. Migração homolog_psicologo2_future_attendance_20261130 aplicada: exceção somente conta ativa de homologação com contexto habilitado, perfil profissional próprio Psicólogo 2 fictício ativo e paciente is_test=true; preservadas autorização, seleção auditada de paciente, demais validações e bloqueio temporal real. Abrange individual/grupo na RPC de paciente; familiar cuidador e demais perfis não modificados. Sem alterar dados, datas ou status de consultas. Conferência estrutural da RPC efetuada, teste autenticado ainda pendente. Correções frontend anteriores: 906a866a3f4bc9ac33b8ad5e05bd8f8b36c8dbd8 (atalhos para AO homologação); bb1117c11604f14b58a3295faae6da0777aff715 (modal primeira consulta e reconhecimento pela grade); build/publicação não confirmados. Teste CAPO 5 evidenciou agendamento, remarcação, retorno semanal salvo e solicitação administrativa, mas classificação de primeira consulta adicional ainda requer revisão. Homologação aberta.


## 30/11/2026 — VERDE — Nutrição: alteração pontual do horário de atendimento
Relato: Juliana não consegue alterar somente o horário de 01/12/2026. Diagnóstico: grade vigente 07:10–12:00, duração-base 30 min, intervalo 10:10–10:30, sem consultas ativas ou exceções nessa data na leitura. RPC create_agenda_period_for_interface rejeitava sobreposição com intervalos recorrentes e considerava todo atendimento do dia afetado por horário provisório. Migração nutrition_temporary_hours_preserve_intervals_20261130 aplicada: exclusivamente Juliana e homolog_nutricao, ação horario_provisorio; preserva intervalos recorrentes compatíveis, calcula segmentos livres e alinhamento da grade, identifica atendimentos incompatíveis incluindo duração integral e retorna IDs afetados; mantém autorização, conflitos pontuais, transação e demais ações/perfis. Interface OwnAgendaManager.tsx commit 9b21975ff67f54c3e309152bcba3901017237cb8 filtra lista de remanejamento pelos IDs retornados quando disponíveis, mantendo comportamento anterior dos demais fluxos. Backup frontend backup/nutricao-horario-provisorio-2026-11-30. Verificação estrutural da RPC e ausência de EXECUTE anon confirmadas. Nenhum horário da Juliana, consulta ou configuração semanal alterado; não houve teste de gravação autenticado, build ou publicação comprovada. Homologação aberta: testar dia único e período com intervalo em homolog_nutricao, consultas de 30/60 minutos compatíveis/incompatíveis, dia seguinte intacto, e operação legítima da Juliana. Não declarar funcionamento integral confirmado.


## 30/11/2026 — VERDE — Horário temporário e abertura de data extra com café/almoço opcionais
Titular aprovou modelo com ícones clicáveis Café e Almoço, campos ocultos até seleção, opcionais, no formulário de Alterar horário do dia e Exceção de data, sem substituir os comandos independentes de Café/Almoço nem o padrão semanal. Backup frontend backup/agenda-temporaria-intervalos-2026-11-30. Migração temporary_agenda_optional_breaks_extra_date_20261130 aplicada: RPC capo_save_temporary_agenda_with_breaks autentica conta/termo, papel próprio ou admin, isolamento, período, justificativa e horários; grava exceção e intervalos selecionados em transação, preserva histórico e demais bloqueios; seleção explícita substitui intervalo do mesmo tipo na data, ausência de seleção preserva intervalos existentes e não exige novo. Exceção de data abre atendimento_extra em dia sem atendimento semanal, utilizando duração do padrão vigente; dia semanal usa Alterar horário do dia. Adequações em get_available_appointment_slots, get_agenda_schedule_grid_for_interface e dois triggers de duração para reconhecer data extra e substituição pontual de intervalos. Conflitos de consultas e grupo protegido interrompem gravação; nenhum paciente é remarcado automaticamente. Frontend OwnAgendaManager.tsx commit a99a3bb9199c39a2abc068352d98bddaf1dc4d96 usa RPC nova somente nos dois comandos, mantendo as demais ações na RPC original. Nenhum horário real ou fictício alterado nesta implantação. Homologação aberta: testar sem intervalos, café, almoço, ambos, troca pontual, conflito, data extra, duração Nutrição, agendamento real apenas em uso legítimo, isolamento e regressões de todos os perfis. Build/publicação e execução autenticada não comprovados; não declarar homologado. A possibilidade de alterar café/almoço posteriormente dentro de horário provisório pelo comando independente permanece sujeita à validação anterior e não foi ampliada nesta etapa.


## 30/11/2026 — VERDE — Regra de reconhecimento do horário oficial por data
Titular determinou que alteração de horário e abertura excepcional sejam consideradas janelas oficiais da data para operações de agenda, em produção e homologação, sem alterar padrão permanente ou permissões. Diagnóstico: create_agenda_period_for_interface planejava bloqueios e intervalos pelo horário semanal, ignorando exceções positivas. Migração agenda_effective_windows_for_dated_operations_20261130 aplicada; nova função privada capo_agenda_effective_windows(uuid,date) resolve janela semanal com substituição pontual, atendimento extra e exclusão de fechamento integral; operações pontuais da RPC existente usam interseção dessas janelas, preservam validações de conflito, remanejamento e transação; ignoram intervalos recorrentes explicitamente substituídos naquela data. Nenhuma ampliação de papéis autorizados. Backup SQL reversível na branch backup/agenda-vigente-data-2026-11-30, commit 3b6b54c475ca22adef5eb1db056d6068a0e5ac65, audit/rollback_agenda_vigente_20261130.sql. Leitura confirmou Juliana em 01/12 das 13:10 às 17:30 e 08/12 no padrão 07:10–12:00; homolog_nutricao manteve sua grade própria. Teste SQL reversível com contexto profissional fictício de Nutrição do manuteste, claims de sessão simulados e rollback de subtransação: alteração de horário 08/12 para 13–17, café 14–14:20, bloqueio 15:30–16, abertura extra 07/12 13–17, almoço 14–14:20, todos retornaram success=true; data extra exibiu três vagas disponíveis e três livres na grade. Nenhum registro real manipulado, nenhum teste persistente pretendido. Teste de browser e efetivo agendamento/remarcação/retorno não realizados; funções de vagas e grade já reconheciam exceções após manutenção anterior. Gestão de visita domiciliar e outros fluxos especializados não alterados nesta correção; não declarar auditoria integral nem homologação concluída. Nenhuma alteração frontend nesta etapa; correção de banco não exige novo deploy. Homologação operacional aberta.


### 30/11/2026 — HOMOLOGAÇÃO E FECHAMENTO — Reconhecimento do horário oficial por data
Gestora/Titular informou expressamente que o teste na tela do Gestor funcionou e autorizou o fechamento desta alteração como HOMOLOGADA. Escopo fechado: reconhecimento da janela temporária ou excepcional como horário oficial da data para os ajustes pontuais de agenda, conforme migração agenda_effective_windows_for_dated_operations_20261130 e testes reversíveis registrados acima. Preservar padrão semanal, permissões, isolamento, remanejamento, demais funcionalidades e estética. Aplicar Regra Suprema: não reconstruir nem modificar o comportamento homologado, salvo correção pontual de erro mediante autorização específica. Evidência operacional informada pela Titular limita-se à tela do Gestor; testes SQL no perfil fictício profissional registrados anteriormente. Não declarar testes independentes de agendamento, remarcação, retorno ou demais fluxos especializados que não foram executados. Esta homologação encerra a alteração solicitada, sem fechar pendências independentes de outros módulos.


## 30/11/2026 — Especificação consolidada PENDENTE — Psicólogo 2 com grupo / Sheila (Scheilla): continuidade individual

**Escopo e autorização:** registro documental solicitado pela Titular, sem VERDE de implementação desta revisão. Complementa e atualiza a proposta individual de 27/11 nas divergências aqui explicitadas; não modifica o fluxo homologado de Arteterapia, familiar cuidador ou outros profissionais. Abrangência futura exclusiva da Scheilla e do perfil fictício equivalente `homolog_psicologia_2_grupo`; utilizar Manuteste para homologação antes de uso real. Status PENDENTE de implementação e homologação.

### Regra de decisão ao iniciar atendimento individual
Após registrar o início/presença conforme fluxo existente, consultar acompanhamento ativo da especialidade, profissional, ciclo atual, preferência de frequência e próxima consulta válida. A classificação primeira consulta/retorno não determina sozinha a programação. Paciente que nunca foi atendido na especialidade: primeira consulta. Paciente já atendido, inclusive após encerramento e posterior retorno ao atendimento, permanece classificado como retorno; novo ciclo não herda automaticamente frequência anterior. Preservar histórico. Pacientes antigos classificados como retorno, mas sem frequência definida no ciclo atual, devem poder definir programação; manter remarcação disponível. Não presumir frequência a partir da existência de histórico.

### Tela A — sem programação definida
Abrir quatro botões 3D, cores suaves CAPO, ícones, nesta ordem (duas colunas):
| Semanal | Quinzenal |
| --- | --- |
| Data específica | Encerramento |

- Semanal: um clique agenda somente a próxima consulta, exatamente 7 dias depois da consulta atual, mesmo horário, e salva frequência semanal para o ciclo atual.
- Quinzenal: um clique agenda somente a próxima consulta, exatamente 14 dias depois, mesmo horário, e salva frequência quinzenal.
- Data específica: abrir seleção da data e horários efetivamente disponíveis na agenda oficial da própria profissional; confirmar uma única reserva. Não presumir frequência semanal/quinzenal pela escolha de uma data isolada.
- Encerramento: abrir processo oficial de encerramento do atendimento no CAPO já existente, conforme escopo e etapas do acompanhamento; não encerrar automaticamente todo o ciclo geral nem gerar retorno.
- Se já houver próxima consulta válida, impedir novo agendamento duplicado; permitir remarcação legítima e definição de frequência quando ausente. Não substituir consulta existente silenciosamente.

### Tela B — programação existente e próximo retorno registrado
Reconhecer frequência do ciclo atual. No início de cada retorno, se não houver próxima consulta válida, tentar gerar somente a próxima, em 7 ou 14 dias, no mesmo horário da consulta atual, conforme preferência. Se existir próxima consulta válida, reutilizar registro, sem duplicação. Exibir data/hora efetivamente registrada e frequência. Em vez de botão Agendar retorno inativo, mostrar quatro botões na ordem:
| OK | Remarcar |
| --- | --- |
| Alterar frequência | Encerramento |

- OK (primeiro botão, verde suave, ícone de confirmação): fechar imediatamente a aba/modal e retornar à tela anterior; não gravar novo retorno, modificar frequência, alterar consulta ou duplicar notificações.
- Remarcar: abrir fluxo de remarcação da consulta pertinente, mantendo histórico e comunicação administrativa existente; disponível também para retornos antigos sem frequência.
- Alterar frequência: alternar semanal/quinzenal, persistir no ciclo atual, verificar disponibilidade e próxima reserva existente; não duplicar nem mudar consulta sem seguir fluxo autorizado.
- Encerramento: abrir processo existente, não gerar retorno adicional. Se o próximo horário automático estiver indisponível, informar claramente e permitir escolher alternativa real; não mostrar confirmação de agendamento inexistente.

### Proteções e validação futura
Reutilizar a fundação de periodicidade e RPCs existentes, sem criar agendas paralelas. Banco e interface devem impedir duplicidade por paciente/profissional/ciclo, respeitar bloqueios, horário oficial vigente da data, permissões e isolamento. Não gerar série infinita de reservas. Manter faltosos, grupo Arteterapia, familiar cuidador, outros perfis, padrão semanal e fluxos administrativos/notificações protegidos. Validar primeira consulta, retorno antigo sem frequência, retorno após encerramento, frequência semanal/quinzenal, data específica, conflito de vaga, próxima consulta preexistente, remarcação, alternância, encerramento e OK fechando a aba sem efeitos adicionais. Testar em Manuteste, verificar build/publicação e registrar evidências antes de homologar. Nenhum código, banco, agenda ou configuração alterados neste registro.


### 30/11/2026 — VERDE — implementação da continuidade individual nos dois perfis
Titular confirmou que Remarcar é solicitação ao Administrativo, não remarcação direta da psicóloga; permissões administrativas preservadas. Backup `backup/psicologo2-continuidade-ok-2026-11-30`. Migração `scheilla_individual_continuity_ok_20261130` aplicada após correção de terminador SQL (primeira tentativa rejeitada sem aplicação); SQL versionado em audit/psicologo2_continuidade_20261130.sql. Nova RPC restrita aos dois profissionais, reutilizando validações de sessão, contexto, paciente, ciclo, grade, preferência e bloqueio; retorna próxima consulta individual válida, permite data específica, solicita remarcação deduplicada ao Administrativo sem alterar a consulta. Commit frontend 95b9737b763878db68be0149eb44efdcce74aab7 em AgendaPage.tsx: decisão pela programação do ciclo, tela de quatro ações, OK primeiro fecha sem escrita, data específica consulta vagas, encerramento encaminha rota existente. Sem alteração direta em dados reais, grupos, familiar cuidador ou permissões de remarcação. Validação estrutural da instalação e privilégios realizada; build, deploy e teste autenticado ainda NÃO comprovados. Classificação automática de novo agendamento administrativo após encerramento e consistência de duplicidades fora da nova RPC ainda exigem verificação; não declarar homologação completa. Homologação ABERTA.


### 30/11/2026 — Aprovação operacional no Manuteste — continuidade individual Psicólogo 2 com grupo
Gestora/Titular informou expressamente: “testado no manuteste e ok”. Registrar aprovação operacional do fluxo individual apresentado nesta manutenção, no perfil fictício Psicólogo 2 com grupo, conforme implementação imediatamente anterior. Preservar layout, OK em primeiro lugar, definição de frequência, data específica, solicitação de remarcação exclusivamente ao Administrativo e encaminhamento ao encerramento, sem reconstrução. A evidência é o relato da Titular, sem discriminação de cada cenário de teste; não inferir validação independente de todos os critérios, classificação após encerramento, duplicidades fora da RPC ou teste na conta real de Sheila. Não alterar código, banco, dados ou agendas por este registro. Aplicar Regra Suprema ao comportamento aprovado; pendências independentes permanecem abertas até validação específica.


### 30/11/2026 — VERDE — Feedback de solicitações administrativas no Manuteste
Titular constatou que remarcação solicitada pelo Psicólogo 2 chegou ao Administrativo, mas aceite não retornou feedback. Diagnóstico: notify_admin_request procurava login direto do profissional; simulados não possuem login individual. Amostra histórica de transições ao processamento: produção 1/1 com aviso, homologação 0/3. Correção transversal restrita a feedback de solicitações de profissionais fictícios: usa conta de homologação ativa autora do evento created, não o contexto administrativo atual nem login real. As três RPCs de leitura e a RPC de atualização aplicam guard adicional privado para exigir contexto profissional simulado correspondente ao solicitante; não altera fluxo de produção, avisos de entrada, estados, permissões administrativas, agenda, grupos ou interface. Migração homolog_admin_request_feedback_20261130 aplicada com sucesso; SQL audit/feedback_solicitacoes_manuteste_20261130.sql (bb4be5eb16e4c8ead9ae270b72d59397b67825e0), rollback audit/rollback_feedback_solicitacoes_manuteste_20261130.sql (d96177eee2d196c0cb7f15ae962bd847e44b4b2f), backup/feedback-solicitacoes-manuteste-2026-11-30. Teste SQL reversível no contexto ativo de Psicólogo 2 da conta Manuteste: inserção temporária de aviso e leitura por sininho, categoria e estado retornaram true; rollback efetuado. Recuperação pontual do aviso de aceite faltante somente da remarcação fictícia já aceita, com autoria e paciente de teste verificados e sem duplicar. Não houve teste autenticado no navegador, transição nova pelo Administrativo ou teste negativo dinâmico em outro contexto nesta execução; homologação operacional aberta. Não declarar validação de todos os perfis reais. Nenhum frontend alterado.


### 01/12/2026 — VERDE — Aceite imediato na fila de Resgate da Oferta CAPO
Relato: paciente na fila de Resgate não conseguia liberar início de ciclo antes da próxima tentativa. Investigação: exemplo de cadastro real ativo sem ciclo, Oferta Inicial 13/11, Resgate 25/11, próximo contato 10/12, sem aceite. Duplo bloqueio: botão desabilitado por next_contact_at e RPC register_offer_rescue_contact_for_interface bloqueava todos os resultados por 15 dias. Além disso, navegação para Agenda após aceite estava restrita ao modo oferta, excluindo resgate. VERDE expresso recebido. Correção restrita: RPC passa a exigir prazo de 15 dias somente para resultados diferentes de aceitou; preserva 72h da Oferta Inicial, registro humano confirmado, papéis, contexto, bloqueio por paciente, histórico, recusa, ausência de resposta e abertura de ciclo existente. Interface ActiveSearchPage.tsx libera botão Registrar aceite da Oferta CAPO antes do vencimento, permite apenas aceite nessa janela e encaminha à Agenda após sucesso também no modo resgate. Backup backup/resgate-aceite-imediato-2026-12-01; rollback SQL audit/rollback_resgate_aceite_imediato_20261201.sql (65336d2115ea2588bd8ea5476dafb3349948f502); SQL audit/resgate_aceite_imediato_20261201.sql (cb554bf6c65bb1600f1cda5b02ed65af16c249e5); migração offer_rescue_immediate_acceptance_20261201 aplicada com sucesso; frontend b3676f4ea8513e1ad68967d266d8d2d262f206c9. Sem registro automático de aceite, abertura de ciclo ou alteração direta em pacientes. Verificação técnica da definição instalada e privilégios; build, publicação e teste operacional autenticado ainda não comprovados. Homologação aberta para Gestor/Titular e AO, produção e Manuteste. Preservar demais filas e fluxos homologados.


### 01/12/2026 — Homologação operacional — aceite antecipado na fila de Resgate
Titular relatou impedimento para liberar início de ciclo em cadastro antigo na fila de Resgate. Diagnóstico inicial identificou bloqueio temporal de 15 dias; na conferência seguinte, a RPC register_offer_rescue_contact_for_interface já continha a exceção p_outcome<>'aceitou' e ActiveSearchPage.tsx já permitia Registrar aceite da Oferta CAPO antes do vencimento, mantendo restrições para demais resultados. Não se repetiu alteração de código ou banco nesta intervenção. Titular confirmou em teste operacional: “deu certo”. Homologado o aceite antecipado no cenário testado; preservar prazo de 15 dias para busca ativa, histórico, abertura de ciclo pelo aceite expresso, navegação para agendamento e isolamento de ambientes. Aplicar Regra Suprema ao comportamento aprovado. Não inferir validação individual de todos os demais cenários nem confirmação independente do deploy. Frente pontual encerrada; futuras intervenções somente em caso de defeito comprovado e VERDE.


### 01/12/2026 — VERDE e homologação operacional — data e horário da vaga na fila de Familiar Cuidador
Titular solicitou que a vaga liberada para familiar/cuidador informe psicóloga, data e horário. VERDE recebido. Diagnóstico: gatilhos de aviso de vaga por cancelamento/remarcação de consulta e atendimento extra emitiam mensagem genérica e a rota /fila transportava somente o ID da fila. Backup backup/familiar-vaga-data-hora-2026-12-01; rollback SQL audit/rollback_familiar_vaga_20261201.sql (c160e69cae68fbcbbe6419a855b933a63a237aec). Migração family_vacancy_notice_slot_20261201 aplicada com sucesso, SQL audit/familiar_vaga_data_hora_20261201.sql (741bf0678ded7141e4d7d32fb13fafb4b54dc2e3): metadados privados vinculados ao aviso específico, registro de profissional/data/horário ou janela extra, escopo de ambientes, consulta autenticada de disponibilidade na agenda oficial. App.tsx (34716d743429cce1d358e2190fed83e6f7cb1c9b) mantém ID do aviso no encaminhamento; QueuePage.tsx (7aa7271a14c5bffd5919b735accc44cb59a33f84) exibe nome, data e hora em fuso local e revalida disponibilidade; vaga indisponível ou aviso antigo sem metadados não recebe horário inventado. Preservados fluxo de agendamento, prioridade, elegibilidade e incompatibilidade do psicólogo. Sem alteração de consultas existentes. A verificação técnica posterior teve falha de conexão; não há comprovação independente de build/deploy nem de todos os cenários. Titular informou expressamente “ja testei e pode homologar” em 01/12/2026. Homologado o comportamento operacional apresentado no cenário testado pela Titular; aplicar Regra Suprema, proteger interface e fluxo aprovados, encerrar esta frente pontual. Não inferir teste separado de todos os cenários, perfis e ambientes. Futuras alterações somente para defeito comprovado com VERDE. Nenhuma nova alteração funcional realizada neste registro.
