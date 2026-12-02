-- Executar pelo fluxo autorizado após reverter o frontend.
-- Preserva preferências, consultas e solicitações registradas para auditoria e eventual reativação.
BEGIN;
DROP FUNCTION IF EXISTS public.capo_danilo_individual_continuity(uuid, integer, timestamptz, boolean);
COMMIT;

-- Se for necessário remover a tabela, exportar e verificar seu conteúdo
-- antes de executar separadamente: DROP TABLE private.capo_danilo_followup_preferences;
