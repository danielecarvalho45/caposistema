-- CAPO: corrigir identificação do parceiro (Serviço de Estomaterapia).
-- Somente metadados do parceiro ativo e padrão futuro; tokens/hashes, links e agendas inalterados.
ALTER TABLE private.sad_partner_links
 ALTER COLUMN partner_label SET DEFAULT 'Serviço de Estomaterapia';

UPDATE private.sad_partner_links
 SET partner_label='Serviço de Estomaterapia'
 WHERE professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
   AND enabled=true AND revoked_at IS NULL
   AND partner_label IS DISTINCT FROM 'Serviço de Estomaterapia';
