-- CAPO 08/12/2026: correção cirúrgica da vigência da agenda contínua.
-- Somente cinco configurações semanais ATIVAS com término definido são tornadas
-- permanentes. Mantém início, dias, horas, duração, intervalos, bloqueios e histórico.
-- Não reativa agendas inativas, não converte configuração de data única,
-- não modifica consultas, pacientes, profissionais nem funções existentes.
-- Conferência prévia: nenhum conflito semanal com outra configuração ativa.
BEGIN;
DO $guard$
DECLARE
  v_matches integer;
  v_conflicts integer;
BEGIN
  SELECT count(*) INTO v_matches
  FROM public.agenda_configs ac
  JOIN public.professionals p ON p.id=ac.professional_id
  WHERE ac.is_active AND p.status='ativo' AND p.is_professional
    AND p.is_homologation_profile IS DISTINCT FROM true
    AND (ac.id, ac.end_date) IN (
      ('dbf4cbcc-ddc0-49b4-9b14-23db0089c1a5'::uuid, '2026-12-31'::date),
      ('02415df5-1564-4d09-bc20-c7211b851365'::uuid, '2026-12-31'::date),
      ('70227829-59a3-4349-9939-b016b2640e49'::uuid, '2026-12-31'::date),
      ('50260eb1-97bc-401b-975f-362dba98c465'::uuid, '2027-03-31'::date),
      ('7174bc50-7ccc-4efe-8044-bcfa6c63622f'::uuid, '2027-05-31'::date)
    );
  IF v_matches<>5 THEN
    RAISE EXCEPTION 'CAPO: vigências divergentes do diagnóstico (esperado 5, encontrado %). Nenhuma alteração aplicada.',v_matches;
  END IF;
  SELECT count(*) INTO v_conflicts
  FROM public.agenda_configs a
  JOIN public.agenda_weekdays aw ON aw.agenda_config_id=a.id AND aw.is_active
  JOIN public.agenda_configs b ON b.professional_id=a.professional_id AND b.id<>a.id AND b.is_active
  JOIN public.agenda_weekdays bw ON bw.agenda_config_id=b.id AND bw.is_active AND bw.weekday=aw.weekday
  WHERE a.id IN (
    'dbf4cbcc-ddc0-49b4-9b14-23db0089c1a5'::uuid,
    '02415df5-1564-4d09-bc20-c7211b851365'::uuid,
    '70227829-59a3-4349-9939-b016b2640e49'::uuid,
    '50260eb1-97bc-401b-975f-362dba98c465'::uuid,
    '7174bc50-7ccc-4efe-8044-bcfa6c63622f'::uuid
  )
    AND b.start_date <= COALESCE(a.end_date,'infinity'::date)
    AND (b.end_date IS NULL OR b.end_date>=a.start_date);
  IF v_conflicts<>0 THEN
    RAISE EXCEPTION 'CAPO: sobreposição de configurações semanais (%). Nenhuma alteração aplicada.',v_conflicts;
  END IF;
END $guard$;
UPDATE public.agenda_configs ac
SET end_date=NULL, updated_at=clock_timestamp()
WHERE ac.is_active AND (ac.id,ac.end_date) IN (
  ('dbf4cbcc-ddc0-49b4-9b14-23db0089c1a5'::uuid,'2026-12-31'::date),
  ('02415df5-1564-4d09-bc20-c7211b851365'::uuid,'2026-12-31'::date),
  ('70227829-59a3-4349-9939-b016b2640e49'::uuid,'2026-12-31'::date),
  ('50260eb1-97bc-401b-975f-362dba98c465'::uuid,'2027-03-31'::date),
  ('7174bc50-7ccc-4efe-8044-bcfa6c63622f'::uuid,'2027-05-31'::date)
);
DO $verify$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.agenda_configs
  WHERE id IN (
    'dbf4cbcc-ddc0-49b4-9b14-23db0089c1a5'::uuid,
    '02415df5-1564-4d09-bc20-c7211b851365'::uuid,
    '70227829-59a3-4349-9939-b016b2640e49'::uuid,
    '50260eb1-97bc-401b-975f-362dba98c465'::uuid,
    '7174bc50-7ccc-4efe-8044-bcfa6c63622f'::uuid
  ) AND end_date IS NULL AND is_active;
  IF v_count<>5 THEN RAISE EXCEPTION 'CAPO: conferência de permanência falhou (%/5); revertendo.',v_count; END IF;
END $verify$;
COMMIT;
-- Rollback pontual, somente com nova autorização e confirmação dos identificadores:
-- end_date original dos três primeiros: 2026-12-31;
-- Jaqueline: 2027-03-31; Scheilla: 2027-05-31.
