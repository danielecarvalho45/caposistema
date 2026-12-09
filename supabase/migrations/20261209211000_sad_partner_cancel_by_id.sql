-- CAPO SAD: cancelamento administrativo pela lista do link já autorizado.
-- Preserva o comportamento de cancelamento existente e libera a vaga na agenda.
CREATE FUNCTION public.sad_partner_cancel_by_id_for_edge(
 p_token text,p_appointment_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;v_old private.sad_external_appointments%rowtype;
 v_day date;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 SELECT * INTO v_old FROM private.sad_external_appointments
 WHERE id=p_appointment_id AND professional_id=v_professional;
 IF NOT FOUND THEN RAISE EXCEPTION 'Agendamento SAD não localizado.' USING ERRCODE='22023'; END IF;
 v_day:=(v_old.start_at AT TIME ZONE 'America/Sao_Paulo')::date;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_professional::text||':'||v_day::text,0));
 SELECT * INTO v_old FROM private.sad_external_appointments
  WHERE id=p_appointment_id AND professional_id=v_professional FOR UPDATE;
 IF NOT FOUND OR v_old.status<>'agendado' OR v_old.start_at<=now() THEN
  RAISE EXCEPTION 'Este agendamento não pode mais ser cancelado.' USING ERRCODE='23505';
 END IF;
 UPDATE private.sad_external_appointments SET status='cancelado',updated_at=now()
 WHERE id=v_old.id;
 UPDATE public.agenda_blocks SET is_active=false,updated_at=now()
 WHERE id=v_old.agenda_block_id;
 RETURN jsonb_build_object('ok',true,'status','cancelado','appointment_id',v_old.id);
END;$body$;
REVOKE ALL ON FUNCTION public.sad_partner_cancel_by_id_for_edge(text,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_partner_cancel_by_id_for_edge(text,uuid) TO service_role;
