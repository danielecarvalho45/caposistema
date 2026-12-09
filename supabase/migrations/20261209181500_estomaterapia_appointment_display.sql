-- Alteração visual/administrativa isolada: identificação do parceiro Estomaterapia na agenda.
-- Não altera profissionais, pacientes, horários, bloqueios nem regras de disponibilidade.
CREATE OR REPLACE FUNCTION private.sad_book_core(
 p_professional uuid,p_patient_name text,p_cms text,p_start timestamptz,p_kind text,
 p_source text,p_return_from uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','pg_temp'
AS $body$
DECLARE v_date date;v_slot record;v_end timestamptz;v_patient uuid;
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
 -- SAD: todas as consultas, inclusive primeira e retorno, ocupam exatamente um bloco de 30 min.
 IF v_slot.base_minutes<>30 OR v_slot.slot_end<>p_start+interval '30 minutes' THEN
  RAISE EXCEPTION 'Grade SAD exige horários de 30 minutos.' USING ERRCODE='22023';
 END IF;
 v_minutes:=30;
 v_end:=p_start+interval '30 minutes';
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
  'bloqueio','Estomaterapia — horário reservado; gestão pelo fluxo Estomaterapia',true,false,'nao_necessaria')
 RETURNING id INTO v_block;
 INSERT INTO private.sad_external_appointments(patient_id,professional_id,start_at,end_at,
  kind,return_from_id,agenda_block_id,created_via)
 VALUES(v_patient,p_professional,p_start,v_end,p_kind,p_return_from,v_block,p_source)
 RETURNING id INTO v_id;
 RETURN jsonb_build_object('ok',true,'appointment_id',v_id,'date',v_date,
  'start',p_start,'end',v_end,'kind',p_kind);
END;$body$;

REVOKE ALL ON FUNCTION private.sad_book_core(uuid,text,text,timestamptz,text,text,uuid) FROM PUBLIC,anon,authenticated;
