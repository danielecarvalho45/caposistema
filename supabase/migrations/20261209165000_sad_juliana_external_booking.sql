-- CAPO | SAD Juliana | Infraestrutura isolada, reversível, sem inserção em public.patients.
-- Todas as tabelas privadas: somente RPCs com autorização e Edge Function service_role.
CREATE TABLE IF NOT EXISTS private.sad_partner_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 professional_id uuid NOT NULL REFERENCES public.professionals(id),
 partner_label text NOT NULL DEFAULT 'SAD',
 token_hash text NOT NULL UNIQUE,
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 created_by uuid
);
CREATE TABLE IF NOT EXISTS private.sad_external_patients (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 patient_name text NOT NULL CHECK (length(btrim(patient_name)) BETWEEN 3 AND 160),
 cms text NOT NULL UNIQUE CHECK (cms ~ '^[0-9]{5,20}$'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS private.sad_external_appointments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 patient_id uuid NOT NULL REFERENCES private.sad_external_patients(id),
 professional_id uuid NOT NULL REFERENCES public.professionals(id),
 start_at timestamptz NOT NULL,
 end_at timestamptz NOT NULL,
 kind text NOT NULL CHECK(kind IN ('primeira_consulta','retorno')),
 status text NOT NULL DEFAULT 'agendado' CHECK(status IN ('agendado','confirmado','faltou','cancelado','remarcado')),
 return_from_id uuid REFERENCES private.sad_external_appointments(id),
 agenda_block_id uuid UNIQUE REFERENCES public.agenda_blocks(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 created_via text NOT NULL CHECK(created_via IN ('sad_externo','juliana_interno')),
 CHECK (end_at>start_at)
);
CREATE INDEX IF NOT EXISTS sad_external_appointments_professional_slot_idx
 ON private.sad_external_appointments(professional_id,start_at,end_at)
 WHERE status IN ('agendado','confirmado','faltou');
CREATE INDEX IF NOT EXISTS sad_external_appointments_patient_idx
 ON private.sad_external_appointments(patient_id,start_at);
ALTER TABLE private.sad_partner_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.sad_external_patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.sad_external_appointments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.sad_partner_links,private.sad_external_patients,
 private.sad_external_appointments FROM PUBLIC,anon,authenticated;

-- Juliana: segunda-feira, sem interferir nos dias de pacientes CAPO.
-- Fonte dinâmica da grade real; primeira consulta Nutrição: 60 min; retorno: 30 min.
CREATE OR REPLACE FUNCTION private.sad_available_slots(p_professional_id uuid,p_date date)
RETURNS TABLE(slot_start timestamptz,slot_end timestamptz,base_minutes integer)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','pg_temp'
AS $body$
 WITH cfg AS (
  SELECT c.* FROM public.agenda_configs c
  JOIN public.agenda_weekdays aw ON aw.agenda_config_id=c.id
   AND aw.weekday=1 AND aw.is_active
  WHERE c.professional_id=p_professional_id AND c.is_active AND c.start_date<=p_date
   AND (c.end_date IS NULL OR c.end_date>=p_date)
   AND c.appointment_duration_minutes>0
  ORDER BY c.start_date DESC,c.created_at DESC LIMIT 1
 ), win AS (
  SELECT c.id,c.appointment_duration_minutes AS minutes,
    coalesce((SELECT ae.start_time FROM public.agenda_exceptions ae
      WHERE ae.agenda_config_id=c.id AND ae.exception_date=p_date
       AND ae.exception_type='alteracao_horario' AND ae.is_active
       AND ae.start_time IS NOT NULL AND ae.end_time IS NOT NULL
      ORDER BY ae.created_at DESC LIMIT 1),c.start_time) AS start_t,
    coalesce((SELECT ae.end_time FROM public.agenda_exceptions ae
      WHERE ae.agenda_config_id=c.id AND ae.exception_date=p_date
       AND ae.exception_type='alteracao_horario' AND ae.is_active
       AND ae.start_time IS NOT NULL AND ae.end_time IS NOT NULL
      ORDER BY ae.created_at DESC LIMIT 1),c.end_time) AS end_t
  FROM cfg c
  UNION ALL
  SELECT c.id,c.appointment_duration_minutes,ae.start_time,ae.end_time
  FROM cfg c JOIN public.agenda_exceptions ae ON ae.agenda_config_id=c.id
   AND ae.exception_date=p_date AND ae.exception_type='atendimento_extra'
   AND ae.is_active AND ae.start_time IS NOT NULL AND ae.end_time IS NOT NULL
 ), blockers AS (
  SELECT w.id,ab.start_time,ab.end_time FROM win w
  JOIN public.agenda_blocks ab ON ab.agenda_config_id=w.id
    AND ab.is_active AND (ab.specific_date=p_date OR
      (ab.specific_date IS NULL AND ab.weekday=1))
    AND NOT (ab.specific_date IS NULL AND EXISTS(
      SELECT 1 FROM public.agenda_exceptions e WHERE e.agenda_config_id=ab.agenda_config_id
       AND e.exception_date=p_date AND e.is_active AND
       ((ab.block_type='intervalo' AND e.replace_coffee) OR
        (ab.block_type='alimentacao' AND e.replace_lunch))
    ))
 ), segments AS (
  SELECT w.*,w.start_t AS seg_start FROM win w
  UNION ALL
  SELECT w.*,b.end_time FROM win w JOIN blockers b ON b.id=w.id
    WHERE b.end_time>w.start_t AND b.end_time<w.end_t
 ), free_segments AS (
  SELECT s.*,least(s.end_t,coalesce(
     (SELECT min(b.start_time) FROM blockers b
      WHERE b.id=s.id AND b.start_time>=s.seg_start),s.end_t)) AS seg_end
  FROM segments s
  WHERE NOT EXISTS(SELECT 1 FROM blockers b WHERE b.id=s.id
    AND s.seg_start>=b.start_time AND s.seg_start<b.end_time)
 ), generated AS (
  SELECT fs.id,fs.minutes,
    g.s AS start_local,g.s+make_interval(mins=>fs.minutes) AS end_local
  FROM free_segments fs CROSS JOIN LATERAL generate_series(
    (p_date+fs.seg_start)::timestamp,
    (p_date+fs.seg_end)::timestamp-make_interval(mins=>fs.minutes),
    make_interval(mins=>fs.minutes)
  ) g(s) WHERE fs.seg_end>fs.seg_start
 )
 SELECT DISTINCT (g.start_local AT TIME ZONE 'America/Sao_Paulo'),
  (g.end_local AT TIME ZONE 'America/Sao_Paulo'),g.minutes
 FROM generated g
 WHERE extract(dow FROM p_date)=1 AND p_date >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
  AND g.start_local AT TIME ZONE 'America/Sao_Paulo'>now()
  AND NOT EXISTS (
   SELECT 1 FROM public.agenda_exceptions ae WHERE ae.agenda_config_id=g.id
   AND ae.exception_date=p_date AND ae.is_active
   AND ae.exception_type IN ('cancelamento','bloqueio','feriado')
   AND ((ae.start_time IS NULL AND ae.end_time IS NULL)
     OR (ae.start_time<g.end_local::time AND ae.end_time>g.start_local::time))
  )
  AND NOT EXISTS (
   SELECT 1 FROM public.patient_appointments a WHERE a.professional_id=p_professional_id
   AND lower(coalesce(a.attendance_status,'')) NOT IN
    ('cancelado','cancelada','remarcado','remarcada')
   AND a.appointment_date<g.end_local AT TIME ZONE 'America/Sao_Paulo'
   AND a.appointment_end>g.start_local AT TIME ZONE 'America/Sao_Paulo'
  )
  AND NOT EXISTS (
   SELECT 1 FROM public.family_psychology_appointments a WHERE a.professional_id=p_professional_id
   AND lower(coalesce(a.attendance_status,'')) NOT IN
    ('cancelado','cancelada','remarcado','remarcada')
   AND a.appointment_date<g.end_local AT TIME ZONE 'America/Sao_Paulo'
   AND a.appointment_end>g.start_local AT TIME ZONE 'America/Sao_Paulo'
  )
 ORDER BY 1;
$body$;
REVOKE ALL ON FUNCTION private.sad_available_slots(uuid,date) FROM PUBLIC,anon,authenticated;

-- Checagem obrigatória na escrita canônica: a presença do bloco marca a grade,
-- e este trigger também barra uma confirmação concorrente que já passou da listagem.
CREATE OR REPLACE FUNCTION private.sad_guard_capo_booking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','pg_temp'
AS $body$
DECLARE v_date date;
BEGIN
 IF lower(coalesce(NEW.attendance_status,'')) IN
 ('cancelado','cancelada','remarcado','remarcada') THEN RETURN NEW; END IF;
 v_date:=(NEW.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.professional_id::text||':'||v_date::text,0));
 IF EXISTS(SELECT 1 FROM private.sad_external_appointments a
  WHERE a.professional_id=NEW.professional_id AND a.status IN ('agendado','confirmado','faltou')
   AND a.start_at<coalesce(NEW.appointment_end,NEW.appointment_date+interval '30 min')
   AND a.end_at>NEW.appointment_date)
 THEN RAISE EXCEPTION 'Horário reservado ao atendimento externo SAD.' USING ERRCODE='23505';
 END IF;
 RETURN NEW;
END;$body$;
REVOKE ALL ON FUNCTION private.sad_guard_capo_booking() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS trg_capo_sad_guard_patient_booking ON public.patient_appointments;
CREATE TRIGGER trg_capo_sad_guard_patient_booking
 BEFORE INSERT OR UPDATE OF appointment_date,appointment_end,professional_id,attendance_status
 ON public.patient_appointments FOR EACH ROW EXECUTE FUNCTION private.sad_guard_capo_booking();
DROP TRIGGER IF EXISTS trg_capo_sad_guard_family_booking ON public.family_psychology_appointments;
CREATE TRIGGER trg_capo_sad_guard_family_booking
 BEFORE INSERT OR UPDATE OF appointment_date,appointment_end,professional_id,attendance_status
 ON public.family_psychology_appointments FOR EACH ROW EXECUTE FUNCTION private.sad_guard_capo_booking();

-- Token de acesso permanente de alta entropia, só retornado uma vez ao administrador.
CREATE OR REPLACE FUNCTION public.issue_sad_juliana_link_for_interface()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','extensions','pg_temp'
AS $body$
DECLARE v_token text;v_professional uuid:='a15e4860-82be-44cf-965c-2d76fb66c062';
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_accepted_current_legal_term()
  OR NOT public.has_app_role('administrador')
  OR NOT EXISTS(SELECT 1 FROM public.user_accounts WHERE auth_user_id=auth.uid() AND is_active)
 THEN RAISE EXCEPTION 'Apenas o gestor autenticado pode emitir o link SAD.' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM private.sad_partner_links WHERE professional_id=v_professional AND enabled)
 THEN RAISE EXCEPTION 'Já existe link SAD ativo. Revogue antes de emitir outro.' USING ERRCODE='23505';END IF;
 v_token:=encode(extensions.gen_random_bytes(32),'hex');
 INSERT INTO private.sad_partner_links(professional_id,token_hash,created_by)
 VALUES(v_professional,encode(extensions.digest(v_token,'sha256'),'hex'),auth.uid());
 RETURN v_token;
END;$body$;
REVOKE ALL ON FUNCTION public.issue_sad_juliana_link_for_interface() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.issue_sad_juliana_link_for_interface() TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_sad_juliana_link_for_interface()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $body$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_accepted_current_legal_term()
   OR NOT public.has_app_role('administrador')
 THEN RAISE EXCEPTION 'Operação restrita à gestão CAPO.' USING ERRCODE='42501';END IF;
 UPDATE private.sad_partner_links SET enabled=false,revoked_at=now()
 WHERE professional_id='a15e4860-82be-44cf-965c-2d76fb66c062' AND enabled;
 RETURN FOUND;
END;$body$;
REVOKE ALL ON FUNCTION public.revoke_sad_juliana_link_for_interface() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.revoke_sad_juliana_link_for_interface() TO authenticated;

CREATE OR REPLACE FUNCTION public.sad_link_status_for_interface()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $body$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_accepted_current_legal_term()
   OR NOT public.has_app_role('administrador')
 THEN RAISE EXCEPTION 'Operação restrita à gestão CAPO.' USING ERRCODE='42501';END IF;
 RETURN coalesce((SELECT jsonb_build_object('active',true,'created_at',created_at)
 FROM private.sad_partner_links
 WHERE professional_id='a15e4860-82be-44cf-965c-2d76fb66c062' AND enabled
 ORDER BY created_at DESC LIMIT 1),'{"active":false}'::jsonb);
END;$body$;
REVOKE ALL ON FUNCTION public.sad_link_status_for_interface() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sad_link_status_for_interface() TO authenticated;

-- Serviço Edge somente: não abre RPCs de pacientes SAD para anon/authenticated.
CREATE OR REPLACE FUNCTION public.sad_public_slots_for_edge(p_token text,p_date date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;v_rows jsonb;
BEGIN
 IF current_setting('request.jwt.claim.role',true) IS DISTINCT FROM 'service_role' THEN
  RAISE EXCEPTION 'Acesso restrito ao serviço.' USING ERRCODE='42501';END IF;
 IF p_token !~ '^[a-f0-9]{64}$' OR p_date IS NULL
  OR extract(dow FROM p_date)<>1 OR p_date<(now() AT TIME ZONE 'America/Sao_Paulo')::date
  OR p_date>(now() AT TIME ZONE 'America/Sao_Paulo')::date+120
 THEN RAISE EXCEPTION 'Link ou data inválidos.' USING ERRCODE='22023'; END IF;
 SELECT professional_id INTO v_professional
 FROM private.sad_partner_links
 WHERE token_hash=encode(extensions.digest(p_token,'sha256'),'hex')
 AND enabled AND revoked_at IS NULL LIMIT 1;
 IF v_professional IS NULL THEN
  RAISE EXCEPTION 'Link SAD indisponível.' USING ERRCODE='42501';END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('start',slot_start,'end',slot_end,'minutes',base_minutes)
 ORDER BY slot_start),'[]'::jsonb) INTO v_rows
 FROM private.sad_available_slots(v_professional,p_date);
 RETURN jsonb_build_object('date',p_date,'slots',v_rows);
END;$body$;
REVOKE ALL ON FUNCTION public.sad_public_slots_for_edge(text,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_public_slots_for_edge(text,date) TO service_role;

CREATE OR REPLACE FUNCTION private.sad_book_core(
 p_professional uuid,p_patient_name text,p_cms text,p_start timestamptz,p_kind text,
 p_source text,p_return_from uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','pg_temp'
AS $body$
DECLARE v_date date;v_slot record;v_extra record;v_end timestamptz;v_patient uuid;
 v_block uuid;v_id uuid;v_cfg uuid;v_minutes integer;
BEGIN
 v_date:=(p_start AT TIME ZONE 'America/Sao_Paulo')::date;
 IF extract(dow FROM v_date)<>1 OR p_kind NOT IN ('primeira_consulta','retorno')
  OR p_professional<>'a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
  OR v_date<(now() AT TIME ZONE 'America/Sao_Paulo')::date
  OR p_start<=now()
  OR length(btrim(coalesce(p_patient_name,''))) NOT BETWEEN 3 AND 160
  OR p_cms !~ '^[0-9]{5,20}$'
 THEN RAISE EXCEPTION 'Dados do agendamento SAD inválidos.' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_professional::text||':'||v_date::text,0));
 SELECT * INTO v_slot FROM private.sad_available_slots(p_professional,v_date)
 WHERE slot_start=p_start LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Este horário não está disponível.' USING ERRCODE='23505';END IF;
 v_minutes:=CASE WHEN p_kind='primeira_consulta' THEN 60 ELSE v_slot.base_minutes END;
 v_end:=p_start+make_interval(mins=>v_minutes);
 IF v_minutes>v_slot.base_minutes THEN
  SELECT * INTO v_extra FROM private.sad_available_slots(p_professional,v_date)
   WHERE slot_start=v_slot.slot_end AND slot_end=v_end LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Primeira consulta exige dois horários consecutivos livres.' USING ERRCODE='23505';END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM private.sad_external_appointments a
  WHERE a.professional_id=p_professional AND a.status IN ('agendado','confirmado','faltou')
   AND a.start_at<v_end AND a.end_at>p_start)
 THEN RAISE EXCEPTION 'Horário SAD já reservado.' USING ERRCODE='23505';END IF;
 IF p_kind='retorno' THEN
  SELECT patient_id INTO v_patient FROM private.sad_external_appointments
  WHERE id=p_return_from AND professional_id=p_professional;
  IF v_patient IS NULL OR NOT EXISTS(SELECT 1 FROM private.sad_external_patients
   WHERE id=v_patient AND cms=p_cms) THEN
   RAISE EXCEPTION 'Retorno SAD sem paciente vinculado.' USING ERRCODE='22023';END IF;
 ELSE
  INSERT INTO private.sad_external_patients(patient_name,cms)
  VALUES(btrim(p_patient_name),p_cms)
  ON CONFLICT(cms) DO UPDATE SET patient_name=excluded.patient_name
  RETURNING id INTO v_patient;
 END IF;
 SELECT c.id INTO v_cfg FROM public.agenda_configs c
 JOIN public.agenda_weekdays w ON w.agenda_config_id=c.id
   AND w.weekday=1 AND w.is_active
 WHERE c.professional_id=p_professional AND c.is_active
 AND c.start_date<=v_date AND (c.end_date IS NULL OR c.end_date>=v_date)
 ORDER BY c.start_date DESC,c.created_at DESC LIMIT 1;
 IF v_cfg IS NULL THEN RAISE EXCEPTION 'Grade de segunda-feira indisponível.';END IF;
 INSERT INTO public.agenda_blocks(agenda_config_id,specific_date,start_time,end_time,
  block_type,description,is_active,requires_admin_action,admin_action_status)
 VALUES(v_cfg,v_date,(p_start AT TIME ZONE 'America/Sao_Paulo')::time,
  (v_end AT TIME ZONE 'America/Sao_Paulo')::time,
  'bloqueio','SAD — horário reservado; gestão pelo fluxo SAD',true,false,'nao_necessaria')
 RETURNING id INTO v_block;
 INSERT INTO private.sad_external_appointments(patient_id,professional_id,start_at,end_at,
  kind,return_from_id,agenda_block_id,created_via)
 VALUES(v_patient,p_professional,p_start,v_end,p_kind,p_return_from,v_block,p_source)
 RETURNING id INTO v_id;
 RETURN jsonb_build_object('ok',true,'appointment_id',v_id,'date',v_date,
  'start',p_start,'end',v_end,'kind',p_kind);
END;$body$;
REVOKE ALL ON FUNCTION private.sad_book_core(uuid,text,text,timestamptz,text,text,uuid)
 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.sad_book_for_edge(
 p_token text,p_patient_name text,p_cms text,p_start timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;v_date date;
BEGIN
 IF current_setting('request.jwt.claim.role',true) IS DISTINCT FROM 'service_role' OR p_token !~ '^[a-f0-9]{64}$' THEN
  RAISE EXCEPTION 'Token inválido.' USING ERRCODE='42501';END IF;
 v_date:=(p_start AT TIME ZONE 'America/Sao_Paulo')::date;
 IF v_date>(now() AT TIME ZONE 'America/Sao_Paulo')::date+120
 THEN RAISE EXCEPTION 'Data além do período de agendamento.' USING ERRCODE='22023';END IF;
 SELECT professional_id INTO v_professional FROM private.sad_partner_links
 WHERE enabled AND revoked_at IS NULL AND token_hash=encode(extensions.digest(p_token,'sha256'),'hex');
 IF v_professional IS NULL THEN RAISE EXCEPTION 'Link SAD indisponível.' USING ERRCODE='42501';END IF;
 RETURN private.sad_book_core(v_professional,p_patient_name,p_cms,p_start,'primeira_consulta','sad_externo');
END;$body$;
REVOKE ALL ON FUNCTION public.sad_book_for_edge(text,text,text,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_book_for_edge(text,text,text,timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.get_sad_juliana_appointments_for_interface(p_start_date date,p_end_date date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $body$
DECLARE v_p uuid:='a15e4860-82be-44cf-965c-2d76fb66c062';
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_accepted_current_legal_term()
  OR (NOT public.has_app_role('administrador')
   AND NOT public.has_app_role('administrativo_operacional')
   AND NOT public.has_app_role('coordenador')
   AND NOT (public.has_app_role('profissional') AND public.capo_effective_professional_id()=v_p))
 THEN RAISE EXCEPTION 'Acesso SAD não autorizado.' USING ERRCODE='42501';END IF;
 IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date<p_start_date
  OR p_end_date-p_start_date>62 THEN
  RAISE EXCEPTION 'Período inválido.' USING ERRCODE='22023';END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'patient_name',p.patient_name,
  'cms',p.cms,'start',a.start_at,'end',a.end_at,'kind',a.kind,'status',a.status,
  'return_from_id',a.return_from_id) ORDER BY a.start_at)
  FROM private.sad_external_appointments a JOIN private.sad_external_patients p ON p.id=a.patient_id
  WHERE a.professional_id=v_p AND
   (a.start_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN p_start_date AND p_end_date),
  '[]'::jsonb);
END;$body$;
REVOKE ALL ON FUNCTION public.get_sad_juliana_appointments_for_interface(date,date)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_sad_juliana_appointments_for_interface(date,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_sad_juliana_return_for_interface(
 p_source_id uuid,p_start timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $body$
DECLARE v_p uuid:='a15e4860-82be-44cf-965c-2d76fb66c062';
 v_name text;v_cms text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_accepted_current_legal_term()
  OR NOT (
   public.has_app_role('administrador')
   OR public.has_app_role('administrativo_operacional')
   OR public.has_app_role('coordenador')
   OR (public.has_app_role('profissional') AND public.capo_effective_professional_id()=v_p)
  ) THEN RAISE EXCEPTION 'Retorno SAD não autorizado.' USING ERRCODE='42501';END IF;
 SELECT p.patient_name,p.cms INTO v_name,v_cms
 FROM private.sad_external_appointments a
 JOIN private.sad_external_patients p ON p.id=a.patient_id
 WHERE a.id=p_source_id AND a.professional_id=v_p;
 IF v_cms IS NULL THEN RAISE EXCEPTION 'Agendamento SAD original não encontrado.' USING ERRCODE='22023';END IF;
 RETURN private.sad_book_core(v_p,v_name,v_cms,p_start,'retorno','juliana_interno',p_source_id);
END;$body$;
REVOKE ALL ON FUNCTION public.create_sad_juliana_return_for_interface(uuid,timestamptz)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_sad_juliana_return_for_interface(uuid,timestamptz)
 TO authenticated;
