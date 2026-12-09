-- CAPO SAD: listagem operacional mínima pelo link existente (sem código adicional).
-- Somente token longo e revogável do parceiro; não disponibilizar CMS ou comprovantes na listagem.
CREATE FUNCTION public.sad_partner_appointments_for_edge(
  p_token text,p_start_date date,p_end_date date
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;
BEGIN
 v_professional := private.sad_assert_external_service(p_token);
 IF p_start_date IS NULL OR p_end_date IS NULL
  OR p_end_date<p_start_date OR p_end_date-p_start_date>62
  OR p_start_date<(now() AT TIME ZONE 'America/Sao_Paulo')::date
  OR p_end_date>(now() AT TIME ZONE 'America/Sao_Paulo')::date+120
 THEN RAISE EXCEPTION 'Período SAD inválido.' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object(
  'appointments',coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'id',q.id,'patient_name',q.patient_name,
      'start',q.start_at,'end',q.end_at,'kind',q.kind,'status',q.status
    ) ORDER BY q.start_at,q.id)
    FROM (
      SELECT a.id,p.patient_name,a.start_at,a.end_at,a.kind,a.status
      FROM private.sad_external_appointments a
      JOIN private.sad_external_patients p ON p.id=a.patient_id
      WHERE a.professional_id=v_professional
       AND a.status='agendado'
       AND a.start_at>now()
       AND (a.start_at AT TIME ZONE 'America/Sao_Paulo')::date
           BETWEEN p_start_date AND p_end_date
      ORDER BY a.start_at,a.id
      LIMIT 150
    ) q
  ),'[]'::jsonb));
END;$body$;
REVOKE ALL ON FUNCTION public.sad_partner_appointments_for_edge(text,date,date)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_partner_appointments_for_edge(text,date,date)
 TO service_role;

-- Remarcação por ID, apenas de consulta SAD futura agendada da Juliana.
-- Mesma transação, bloqueios, horários e histórico do remanejamento por comprovante.
CREATE FUNCTION public.sad_partner_reschedule_by_id_for_edge(
 p_token text,p_appointment_id uuid,p_new_start timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;v_old private.sad_external_appointments%rowtype;
 v_patient private.sad_external_patients%rowtype;v_new jsonb;
 v_old_day date;v_new_day date;v_lock1 text;v_lock2 text;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 SELECT * INTO v_old FROM private.sad_external_appointments
  WHERE id=p_appointment_id AND professional_id=v_professional;
 IF NOT FOUND THEN RAISE EXCEPTION 'Agendamento SAD não localizado.' USING ERRCODE='22023'; END IF;
 v_old_day:=(v_old.start_at AT TIME ZONE 'America/Sao_Paulo')::date;
 v_new_day:=(p_new_start AT TIME ZONE 'America/Sao_Paulo')::date;
 IF p_new_start IS NULL OR v_new_day=v_old_day OR extract(dow FROM v_new_day)<>1
  OR v_new_day>(now() AT TIME ZONE 'America/Sao_Paulo')::date+120
  OR p_new_start<=now()
 THEN RAISE EXCEPTION 'Escolha outra segunda-feira disponível.' USING ERRCODE='22023'; END IF;
 v_lock1:=v_professional::text||':'||least(v_old_day,v_new_day)::text;
 v_lock2:=v_professional::text||':'||greatest(v_old_day,v_new_day)::text;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_lock1,0));
 PERFORM pg_advisory_xact_lock(hashtextextended(v_lock2,0));
 SELECT * INTO v_old FROM private.sad_external_appointments
  WHERE id=p_appointment_id AND professional_id=v_professional FOR UPDATE;
 IF NOT FOUND OR v_old.status<>'agendado' OR v_old.start_at<=now() THEN
   RAISE EXCEPTION 'O agendamento foi alterado ou já não pode ser remarcado.'
    USING ERRCODE='23505';
 END IF;
 SELECT * INTO v_patient FROM private.sad_external_patients WHERE id=v_old.patient_id;
 v_new:=private.sad_book_core(v_professional,v_patient.patient_name,v_patient.cms,
   p_new_start,v_old.kind,'sad_externo_remanejamento',v_old.return_from_id);
 UPDATE private.sad_external_appointments
  SET status='remarcado',reschedule_reason='Remarcação pelo Administrativo SAD (link)',
   updated_at=now() WHERE id=v_old.id;
 UPDATE public.agenda_blocks SET is_active=false,updated_at=now()
  WHERE id=v_old.agenda_block_id;
 UPDATE private.sad_external_appointments SET rescheduled_from_id=v_old.id
  WHERE id=(v_new->>'appointment_id')::uuid;
 UPDATE private.sad_booking_receipts
  SET appointment_id=(v_new->>'appointment_id')::uuid WHERE appointment_id=v_old.id;
 RETURN v_new||jsonb_build_object('status','agendado','rescheduled',true);
END;$body$;
REVOKE ALL ON FUNCTION public.sad_partner_reschedule_by_id_for_edge(text,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_partner_reschedule_by_id_for_edge(text,uuid,timestamptz)
 TO service_role;
