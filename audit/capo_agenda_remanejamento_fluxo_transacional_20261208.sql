-- CAPO 08/12/2026 — bloqueio imediato e solicitação transacional de remanejamento.
-- Somente blocos pontuais (bloqueio, reunião, atividade, relatório).
-- Contratos de grupo, familiar, histórico, autorizações e RLS preservados.
BEGIN;
CREATE OR REPLACE FUNCTION private.capo_create_agenda_remanejamento_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private','auth','pg_temp'
AS $capo$
DECLARE v_professional_id uuid; v_professional_name text; v_count integer;
        v_request_id uuid; v_group_id text;
BEGIN
 IF NOT NEW.is_active OR NEW.specific_date IS NULL
  OR NEW.block_type NOT IN ('bloqueio','reuniao','atividade','relatorio') THEN RETURN NEW; END IF;
 SELECT ac.professional_id,p.full_name INTO v_professional_id,v_professional_name
 FROM public.agenda_configs ac JOIN public.professionals p ON p.id=ac.professional_id
 WHERE ac.id=NEW.agenda_config_id;
 SELECT count(*) INTO v_count FROM (
   SELECT pa.appointment_date,pa.appointment_end FROM public.patient_appointments pa
   WHERE pa.professional_id=v_professional_id
     AND lower(coalesce(pa.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
   UNION ALL
   SELECT fa.appointment_date,fa.appointment_end FROM public.family_psychology_appointments fa
   WHERE fa.professional_id=v_professional_id
     AND lower(coalesce(fa.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
 ) ap
 WHERE (ap.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date=NEW.specific_date
  AND (ap.appointment_date AT TIME ZONE 'America/Sao_Paulo')::time<NEW.end_time
  AND (ap.appointment_end AT TIME ZONE 'America/Sao_Paulo')::time>NEW.start_time
  AND ap.appointment_end>clock_timestamp();
 IF v_count=0 THEN RETURN NEW; END IF;
 v_group_id:=pg_catalog.current_setting('capo.agenda_group_request',true);
 IF pg_catalog.current_setting('capo.agenda_group_active',true)='true'
  AND nullif(v_group_id,'') IS NOT NULL THEN
   SELECT ar.id INTO v_request_id
   FROM public.administrative_requests ar
   JOIN private.capo_agenda_remanejamento_blocks rb ON rb.request_id=ar.id
   JOIN public.agenda_blocks ab ON ab.id=rb.block_id
   JOIN public.agenda_configs ac ON ac.id=ab.agenda_config_id
   WHERE ar.id=v_group_id::uuid AND ar.status='pending'
    AND ac.professional_id=v_professional_id LIMIT 1;
 END IF;
 IF v_request_id IS NULL THEN
  INSERT INTO public.administrative_requests(requesting_professional_id,subject,description,status)
  VALUES(v_professional_id,
   'Remanejamento de agenda — '||v_professional_name,
   'Bloqueio de agenda. Tipo: '||NEW.block_type||'; período: '||
    to_char(NEW.specific_date,'DD/MM/YYYY')||' '||
    to_char(NEW.start_time,'HH24:MI')||'–'||to_char(NEW.end_time,'HH24:MI')||
    '; motivo: '||coalesce(nullif(btrim(NEW.description),''),'não informado')||
    '. Remanejar consultas vinculadas antes da conclusão.',
    'pending') RETURNING id INTO v_request_id;
  IF pg_catalog.current_setting('capo.agenda_group_active',true)='true' THEN
   PERFORM pg_catalog.set_config('capo.agenda_group_request',v_request_id::text,true);
  END IF;
 END IF;
 INSERT INTO private.capo_agenda_remanejamento_blocks(request_id,block_id)
 VALUES(v_request_id,NEW.id);
 INSERT INTO private.capo_agenda_remanejamento_items(request_id,patient_appointment_id,original_start,original_end)
 SELECT v_request_id,pa.id,pa.appointment_date,pa.appointment_end
 FROM public.patient_appointments pa
 WHERE pa.professional_id=v_professional_id
  AND lower(coalesce(pa.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
  AND (pa.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date=NEW.specific_date
  AND (pa.appointment_date AT TIME ZONE 'America/Sao_Paulo')::time<NEW.end_time
  AND (pa.appointment_end AT TIME ZONE 'America/Sao_Paulo')::time>NEW.start_time
  AND pa.appointment_end>clock_timestamp()
 ON CONFLICT DO NOTHING;
 INSERT INTO private.capo_agenda_remanejamento_items(request_id,family_appointment_id,original_start,original_end)
 SELECT v_request_id,fa.id,fa.appointment_date,fa.appointment_end
 FROM public.family_psychology_appointments fa
 WHERE fa.professional_id=v_professional_id
  AND lower(coalesce(fa.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
  AND (fa.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date=NEW.specific_date
  AND (fa.appointment_date AT TIME ZONE 'America/Sao_Paulo')::time<NEW.end_time
  AND (fa.appointment_end AT TIME ZONE 'America/Sao_Paulo')::time>NEW.start_time
  AND fa.appointment_end>clock_timestamp()
 ON CONFLICT DO NOTHING;
 UPDATE public.agenda_blocks SET requires_admin_action=true,admin_action_status='aguardando',
  updated_at=clock_timestamp() WHERE id=NEW.id;
 RETURN NEW;
END;$capo$;
REVOKE ALL ON FUNCTION private.capo_create_agenda_remanejamento_request() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER trg_capo_agenda_remanejamento_request
AFTER INSERT ON public.agenda_blocks
FOR EACH ROW EXECUTE FUNCTION private.capo_create_agenda_remanejamento_request();

-- Proteger o texto da função original contra substituição em estado inesperado.
DO $patch$
DECLARE f text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO f FROM pg_proc p
 JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='create_agenda_block_for_interface';
 IF md5(f)<>'5f914a5eb6f3327dfb77e7dc4b72909f' THEN
  RAISE EXCEPTION 'Contrato create_agenda_block divergiu: abortado'; END IF;
 f:=replace(f,'v_id uuid; v_is_admin boolean;','v_id uuid; v_is_admin boolean; v_request_id uuid;');
 f:=replace(f,'if v_affected_count>0 then'||
 chr(10)||'    return jsonb_build_object(',
 'if v_affected_count>0 AND (p_specific_date IS NULL OR p_block_type NOT IN (''bloqueio'',''reuniao'',''atividade'',''relatorio'')) then'||
 chr(10)||'    return jsonb_build_object(');
 f:=replace(f,
 '  return jsonb_build_object(''success'',true,''block_id'',v_id,''affected_appointments'',v_affected_count,''message'',''Bloqueio registrado com sucesso.'');',
 '  select request_id into v_request_id from private.capo_agenda_remanejamento_blocks where block_id=v_id limit 1;'||
 chr(10)||'  return jsonb_build_object(''success'',true,''block_id'',v_id,''remanejamento_request_id'',v_request_id,''affected_appointments'',v_affected_count,''message'',case when v_request_id is not null then ''Bloqueio realizado. Solicitação de remanejamento enviada ao Administrativo Operacional.'' else ''Bloqueio registrado com sucesso.'' end);');
 IF position('remanejamento_request_id' in f)=0 THEN RAISE EXCEPTION 'Alteração incompleta de create_agenda_block'; END IF;
 EXECUTE f;

 SELECT pg_get_functiondef(p.oid) INTO f FROM pg_proc p
 JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='create_agenda_period_for_interface';
 IF md5(f)<>'4b51ad2e2e4256aaa8fad96748e78eda' THEN
  RAISE EXCEPTION 'Contrato create_agenda_period divergiu: abortado'; END IF;
 f:=replace(f,'  v_affected_ids jsonb := ''[]''::jsonb;',
 '  v_affected_ids jsonb := ''[]''::jsonb;'||chr(10)||'  v_remanejamento_request_id uuid;');
 f:=replace(f,'IF v_affected_total>0 THEN',
 'IF v_affected_total>0 AND p_entry_type NOT IN (''bloqueio'',''reuniao'',''atividade'',''relatorio'') THEN');
 f:=replace(f,'  v_count:=0;'||chr(10)||'  FOR v_row IN SELECT value FROM jsonb_array_elements(v_plan) LOOP',
 '  IF p_entry_type IN (''bloqueio'',''reuniao'',''atividade'',''relatorio'') THEN'||
 chr(10)||'    PERFORM pg_catalog.set_config(''capo.agenda_group_active'',''true'',true);'||
 chr(10)||'    PERFORM pg_catalog.set_config(''capo.agenda_group_request'','''',true);'||
 chr(10)||'  END IF;'||
 chr(10)||'  v_count:=0;'||chr(10)||'  FOR v_row IN SELECT value FROM jsonb_array_elements(v_plan) LOOP');
 f:=replace(f,'  RETURN jsonb_build_object(''success'',true,''created_count'',v_count,',
 '  IF p_entry_type IN (''bloqueio'',''reuniao'',''atividade'',''relatorio'') THEN'||
 chr(10)||'    v_remanejamento_request_id:=nullif(pg_catalog.current_setting(''capo.agenda_group_request'',true),'''')::uuid;'||
 chr(10)||'    PERFORM pg_catalog.set_config(''capo.agenda_group_active'','''',true);'||
 chr(10)||'    PERFORM pg_catalog.set_config(''capo.agenda_group_request'','''',true);'||
 chr(10)||'  END IF;'||
 chr(10)||'  RETURN jsonb_build_object(''success'',true,''remanejamento_request_id'',v_remanejamento_request_id,''affected_appointments'',v_affected_total,''created_count'',v_count,');
 IF position('v_remanejamento_request_id' in f)=0 THEN RAISE EXCEPTION 'Alteração incompleta de create_agenda_period'; END IF;
 EXECUTE f;
END;$patch$;
COMMIT;