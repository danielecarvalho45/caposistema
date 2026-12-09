-- SAD Juliana: reservando segunda-feira para SAD enquanto o link estiver ativo.
-- Não altera nem impede presença/falta/cancelamento de agendamentos CAPO anteriores.
CREATE OR REPLACE FUNCTION private.sad_guard_capo_booking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','pg_temp'
AS $f$
DECLARE v_date date;
BEGIN
 IF lower(coalesce(NEW.attendance_status,'')) IN
 ('cancelado','cancelada','remarcado','remarcada') THEN RETURN NEW; END IF;
 -- Um atendimento CAPO já marcado não perde a possibilidade de presença, falta ou cancelamento.
 IF TG_OP='UPDATE' AND OLD.professional_id=NEW.professional_id
  AND OLD.appointment_date=NEW.appointment_date
  AND OLD.appointment_end IS NOT DISTINCT FROM NEW.appointment_end
 THEN RETURN NEW;END IF;
 v_date:=(NEW.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.professional_id::text||':'||v_date::text,0));
 IF NEW.professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
  AND extract(dow FROM v_date)=1
  AND EXISTS(SELECT 1 FROM private.sad_partner_links
   WHERE enabled AND revoked_at IS NULL AND professional_id=NEW.professional_id)
 THEN RAISE EXCEPTION 'Segunda-feira reservada ao estabelecimento SAD. Utilize o fluxo externo SAD.'
  USING ERRCODE='23505';END IF;
 IF EXISTS(SELECT 1 FROM private.sad_external_appointments a
  WHERE a.professional_id=NEW.professional_id AND a.status IN ('agendado','confirmado','faltou')
   AND a.start_at<coalesce(NEW.appointment_end,NEW.appointment_date+interval '30 min')
   AND a.end_at>NEW.appointment_date)
 THEN RAISE EXCEPTION 'Horário reservado ao atendimento externo SAD.' USING ERRCODE='23505';END IF;
 RETURN NEW;
END;$f$;
REVOKE ALL ON FUNCTION private.sad_guard_capo_booking() FROM PUBLIC,anon,authenticated;

-- O fluxo interno de retorno SAD consulta a grade SAD, não a oferta CAPO para
-- novos pacientes, garantindo os mesmos 30 minutos e as mesmas indisponibilidades.
CREATE OR REPLACE FUNCTION public.get_sad_juliana_available_slots_for_interface(p_date date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
DECLARE v_date date;
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF p_date IS NULL OR extract(dow FROM p_date)<>1
  OR p_date < (now() AT TIME ZONE 'America/Sao_Paulo')::date
  OR p_date > (now() AT TIME ZONE 'America/Sao_Paulo')::date+120
 THEN RAISE EXCEPTION 'Data SAD inválida.' USING ERRCODE='22023';END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
  'professional_id','a15e4860-82be-44cf-965c-2d76fb66c062',
  'slot_date',p_date,'slot_start',slot_start,'slot_end',slot_end,
  'slot_time',to_char(slot_start AT TIME ZONE 'America/Sao_Paulo','HH24:MI'),
  'duration_minutes',base_minutes) ORDER BY slot_start)
  FROM private.sad_available_slots('a15e4860-82be-44cf-965c-2d76fb66c062',p_date)),
 '[]'::jsonb);
END;$f$;
REVOKE ALL ON FUNCTION public.get_sad_juliana_available_slots_for_interface(date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_sad_juliana_available_slots_for_interface(date) TO authenticated;
