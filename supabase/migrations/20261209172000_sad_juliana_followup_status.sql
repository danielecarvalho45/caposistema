-- Complemento do SAD: presença, falta, cancelamento e remarcação com histórico.
ALTER TABLE private.sad_external_appointments
 ADD COLUMN IF NOT EXISTS reschedule_reason text;

CREATE OR REPLACE FUNCTION private.sad_assert_internal_access()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_accepted_current_legal_term()
  OR NOT EXISTS(SELECT 1 FROM public.user_accounts ua WHERE ua.auth_user_id=auth.uid() AND ua.is_active)
  OR NOT (
   public.has_app_role('administrador')
   OR public.has_app_role('administrativo_operacional')
   OR public.has_app_role('coordenador')
   OR (public.has_app_role('profissional') AND public.capo_effective_professional_id()='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid)
  )
 THEN RAISE EXCEPTION 'Sem permissão para administrar agenda SAD.' USING ERRCODE='42501'; END IF;
END;$f$;
REVOKE ALL ON FUNCTION private.sad_assert_internal_access() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.update_sad_juliana_status_for_interface(p_id uuid,p_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
DECLARE v_record private.sad_external_appointments%rowtype;
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF p_status NOT IN ('confirmado','faltou','cancelado') THEN
  RAISE EXCEPTION 'Situação inválida.' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_record FROM private.sad_external_appointments
 WHERE id=p_id AND professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
 FOR UPDATE;
 IF NOT FOUND OR v_record.status<>'agendado' THEN
  RAISE EXCEPTION 'Apenas atendimento SAD agendado pode ter sua situação alterada.' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(v_record.professional_id::text||':'||
  (v_record.start_at AT TIME ZONE 'America/Sao_Paulo')::date::text,0));
 UPDATE private.sad_external_appointments SET status=p_status,updated_at=now()
 WHERE id=p_id;
 IF p_status='cancelado' AND v_record.agenda_block_id IS NOT NULL THEN
  UPDATE public.agenda_blocks SET is_active=false,updated_at=now()
  WHERE id=v_record.agenda_block_id;
 END IF;
 RETURN jsonb_build_object('ok',true,'status',p_status);
END;$f$;
REVOKE ALL ON FUNCTION public.update_sad_juliana_status_for_interface(uuid,text)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_sad_juliana_status_for_interface(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reschedule_sad_juliana_for_interface(
 p_id uuid,p_start timestamptz,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
DECLARE v_record private.sad_external_appointments%rowtype;
 v_name text;v_cms text;v_new jsonb;
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 THEN
  RAISE EXCEPTION 'Informe o motivo da remarcação.' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_record FROM private.sad_external_appointments
 WHERE id=p_id AND professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid FOR UPDATE;
 IF NOT FOUND OR v_record.status NOT IN ('agendado','confirmado') THEN
  RAISE EXCEPTION 'O atendimento SAD não pode ser remarcado.' USING ERRCODE='22023'; END IF;
 SELECT patient_name,cms INTO v_name,v_cms FROM private.sad_external_patients WHERE id=v_record.patient_id;
 v_new:=private.sad_book_core(
  v_record.professional_id,v_name,v_cms,p_start,v_record.kind,'juliana_interno',
  CASE WHEN v_record.kind='retorno' THEN v_record.return_from_id ELSE NULL END);
 UPDATE private.sad_external_appointments SET status='remarcado',updated_at=now(),
  reschedule_reason=btrim(p_reason) WHERE id=p_id;
 UPDATE public.agenda_blocks SET is_active=false,updated_at=now()
 WHERE id=v_record.agenda_block_id;
 RETURN v_new;
END;$f$;
REVOKE ALL ON FUNCTION public.reschedule_sad_juliana_for_interface(uuid,timestamptz,text)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reschedule_sad_juliana_for_interface(uuid,timestamptz,text) TO authenticated;

-- Retorno deve derivar de atendimento efetivamente confirmado, como fluxo CAPO.
CREATE OR REPLACE FUNCTION public.create_sad_juliana_return_for_interface(
 p_source_id uuid,p_start timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
DECLARE v_p uuid:='a15e4860-82be-44cf-965c-2d76fb66c062';
 v_name text;v_cms text;
BEGIN
 PERFORM private.sad_assert_internal_access();
 SELECT p.patient_name,p.cms INTO v_name,v_cms
 FROM private.sad_external_appointments a
 JOIN private.sad_external_patients p ON p.id=a.patient_id
 WHERE a.id=p_source_id AND a.professional_id=v_p AND a.status='confirmado';
 IF v_cms IS NULL THEN
  RAISE EXCEPTION 'Para marcar retorno, confirme primeiro o atendimento SAD original.' USING ERRCODE='22023';END IF;
 RETURN private.sad_book_core(v_p,v_name,v_cms,p_start,'retorno','juliana_interno',p_source_id);
END;$f$;
REVOKE ALL ON FUNCTION public.create_sad_juliana_return_for_interface(uuid,timestamptz)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_sad_juliana_return_for_interface(uuid,timestamptz) TO authenticated;
