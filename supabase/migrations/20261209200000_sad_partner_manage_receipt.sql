-- CAPO | SAD — comprovante externo para consulta, cancelamento e remarcação sem enumerar pacientes.
-- Tokens de operação não são persistidos em claro. Sem tocar em public.patients.
ALTER TABLE private.sad_external_appointments
 ADD COLUMN IF NOT EXISTS rescheduled_from_id uuid REFERENCES private.sad_external_appointments(id);
ALTER TABLE private.sad_external_appointments
 DROP CONSTRAINT IF EXISTS sad_external_appointments_created_via_check;
ALTER TABLE private.sad_external_appointments
 ADD CONSTRAINT sad_external_appointments_created_via_check
 CHECK (created_via IN ('sad_externo','juliana_interno','sad_externo_remanejamento'));

CREATE TABLE IF NOT EXISTS private.sad_booking_receipts (
 appointment_id uuid PRIMARY KEY REFERENCES private.sad_external_appointments(id),
 receipt_hash text NOT NULL UNIQUE,
 issued_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.sad_booking_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.sad_booking_receipts FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.sad_assert_external_service(p_token text)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_id uuid;
BEGIN
 IF coalesce(
  nullif(current_setting('request.jwt.claim.role',true),''),
  nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role',''
 ) IS DISTINCT FROM 'service_role' THEN
  RAISE EXCEPTION 'Operação restrita ao serviço externo.' USING ERRCODE='42501';
 END IF;
 IF p_token IS NULL OR p_token !~ '^[a-f0-9]{64}$' THEN
  RAISE EXCEPTION 'Link SAD inválido.' USING ERRCODE='42501';
 END IF;
 SELECT professional_id INTO v_id FROM private.sad_partner_links
 WHERE token_hash=encode(extensions.digest(p_token,'sha256'),'hex')
  AND enabled AND revoked_at IS NULL;
 IF v_id IS NULL OR v_id<>'a15e4860-82be-44cf-965c-2d76fb66c062'::uuid THEN
  RAISE EXCEPTION 'Link SAD indisponível.' USING ERRCODE='42501';
 END IF;
 RETURN v_id;
END;$body$;
REVOKE ALL ON FUNCTION private.sad_assert_external_service(text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.sad_resolve_receipt(
 p_receipt text,p_cms text,p_professional uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_id uuid;
BEGIN
 IF p_receipt IS NULL OR p_receipt !~ '^[a-f0-9]{48}$'
   OR p_cms IS NULL OR p_cms !~ '^[0-9]{5,20}$' THEN
  RAISE EXCEPTION 'Comprovante ou CMS inválido.' USING ERRCODE='22023';
 END IF;
 SELECT a.id INTO v_id FROM private.sad_booking_receipts r
 JOIN private.sad_external_appointments a ON a.id=r.appointment_id
 JOIN private.sad_external_patients p ON p.id=a.patient_id
 WHERE r.receipt_hash=encode(extensions.digest(p_receipt,'sha256'),'hex')
 AND a.professional_id=p_professional AND p.cms=p_cms;
 IF v_id IS NULL THEN
  RAISE EXCEPTION 'Agendamento SAD não localizado para este comprovante e CMS.'
    USING ERRCODE='22023';
 END IF;
 RETURN v_id;
END;$body$;
REVOKE ALL ON FUNCTION private.sad_resolve_receipt(text,text,uuid) FROM PUBLIC,anon,authenticated;

-- O protocolo só é devolvido quando a reserva transacional efetivamente foi salva.
CREATE OR REPLACE FUNCTION public.sad_book_for_edge(
 p_token text,p_patient_name text,p_cms text,p_start timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;v_date date;v_new jsonb;v_receipt text;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 v_date:=(p_start AT TIME ZONE 'America/Sao_Paulo')::date;
 IF v_date>(now() AT TIME ZONE 'America/Sao_Paulo')::date+120
 THEN RAISE EXCEPTION 'Data além do período de agendamento.' USING ERRCODE='22023';END IF;
 v_new:=private.sad_book_core(
  v_professional,p_patient_name,p_cms,p_start,'primeira_consulta','sad_externo');
 v_receipt:=encode(extensions.gen_random_bytes(24),'hex');
 INSERT INTO private.sad_booking_receipts(appointment_id,receipt_hash)
 VALUES((v_new->>'appointment_id')::uuid,
  encode(extensions.digest(v_receipt,'sha256'),'hex'));
 RETURN v_new||jsonb_build_object('receipt',v_receipt,'status','agendado');
END;$body$;
REVOKE ALL ON FUNCTION public.sad_book_for_edge(text,text,text,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_book_for_edge(text,text,text,timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.sad_appointment_status_for_edge(
 p_token text,p_receipt text,p_cms text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;v_id uuid;v_payload jsonb;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 v_id:=private.sad_resolve_receipt(p_receipt,p_cms,v_professional);
 SELECT jsonb_build_object(
  'appointment_id',a.id,'patient_name',p.patient_name,
  'start',a.start_at,'end',a.end_at,'kind',a.kind,'status',a.status,
  'created_at',a.created_at,'can_manage',(
   a.status='agendado' AND a.start_at>now()
  )) INTO v_payload
 FROM private.sad_external_appointments a
 JOIN private.sad_external_patients p ON p.id=a.patient_id WHERE a.id=v_id;
 RETURN v_payload;
END;$body$;
REVOKE ALL ON FUNCTION public.sad_appointment_status_for_edge(text,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_appointment_status_for_edge(text,text,text)
 TO service_role;

CREATE OR REPLACE FUNCTION public.sad_cancel_for_edge(
 p_token text,p_receipt text,p_cms text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;v_id uuid;v_old private.sad_external_appointments%rowtype;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 v_id:=private.sad_resolve_receipt(p_receipt,p_cms,v_professional);
 -- Bloqueio transacional do profissional/data antes de alterar qualquer horário.
 SELECT * INTO v_old FROM private.sad_external_appointments WHERE id=v_id;
 PERFORM pg_advisory_xact_lock(hashtextextended(
  v_professional::text||':'||(v_old.start_at AT TIME ZONE 'America/Sao_Paulo')::date::text,0));
 SELECT * INTO v_old FROM private.sad_external_appointments WHERE id=v_id FOR UPDATE;
 IF v_old.status<>'agendado' OR v_old.start_at<=now() THEN
  RAISE EXCEPTION 'Este agendamento não pode mais ser cancelado pelo link.'
    USING ERRCODE='22023';
 END IF;
 UPDATE private.sad_external_appointments SET status='cancelado',updated_at=now()
 WHERE id=v_old.id;
 UPDATE public.agenda_blocks SET is_active=false,updated_at=now()
 WHERE id=v_old.agenda_block_id;
 RETURN jsonb_build_object('ok',true,'status','cancelado',
  'appointment_id',v_old.id,'start',v_old.start_at);
END;$body$;
REVOKE ALL ON FUNCTION public.sad_cancel_for_edge(text,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_cancel_for_edge(text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.sad_reschedule_for_edge(
 p_token text,p_receipt text,p_cms text,p_new_start timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;v_id uuid;v_old private.sad_external_appointments%rowtype;
 v_p private.sad_external_patients%rowtype;v_new jsonb;
 v_old_day date;v_new_day date;v_lock1 text;v_lock2 text;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 v_id:=private.sad_resolve_receipt(p_receipt,p_cms,v_professional);
 SELECT * INTO v_old FROM private.sad_external_appointments WHERE id=v_id;
 v_old_day:=(v_old.start_at AT TIME ZONE 'America/Sao_Paulo')::date;
 v_new_day:=(p_new_start AT TIME ZONE 'America/Sao_Paulo')::date;
 IF v_new_day=v_old_day OR extract(dow FROM v_new_day)<>1
  OR v_new_day>(now() AT TIME ZONE 'America/Sao_Paulo')::date+120
 THEN RAISE EXCEPTION 'Escolha outra segunda-feira disponível.'
  USING ERRCODE='22023'; END IF;
 -- Lock determinístico de ambas as datas, impedindo deadlock e dupla reserva.
 v_lock1:=v_professional::text||':'||least(v_old_day,v_new_day)::text;
 v_lock2:=v_professional::text||':'||greatest(v_old_day,v_new_day)::text;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_lock1,0));
 PERFORM pg_advisory_xact_lock(hashtextextended(v_lock2,0));
 SELECT * INTO v_old FROM private.sad_external_appointments WHERE id=v_id FOR UPDATE;
 IF v_old.status<>'agendado' OR v_old.start_at<=now() THEN
  RAISE EXCEPTION 'Este agendamento não pode mais ser remarcado pelo link.'
    USING ERRCODE='22023';END IF;
 SELECT * INTO v_p FROM private.sad_external_patients WHERE id=v_old.patient_id;
 -- O núcleo aplica as mesmas regras da agenda; somente o canal muda.
 v_new:=private.sad_book_core(v_professional,v_p.patient_name,v_p.cms,
   p_new_start,v_old.kind,'sad_externo_remanejamento',v_old.return_from_id);
 UPDATE private.sad_external_appointments SET status='remarcado',
  reschedule_reason='Remarcação solicitada pelo estabelecimento SAD',
  updated_at=now() WHERE id=v_old.id;
 UPDATE public.agenda_blocks SET is_active=false,updated_at=now()
 WHERE id=v_old.agenda_block_id;
 UPDATE private.sad_external_appointments
 SET rescheduled_from_id=v_old.id WHERE id=(v_new->>'appointment_id')::uuid;
 UPDATE private.sad_booking_receipts SET appointment_id=(v_new->>'appointment_id')::uuid
 WHERE appointment_id=v_old.id;
 RETURN v_new||jsonb_build_object('status','agendado','rescheduled',true);
END;$body$;
REVOKE ALL ON FUNCTION public.sad_reschedule_for_edge(text,text,text,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_reschedule_for_edge(text,text,text,timestamptz)
 TO service_role;
