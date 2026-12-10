-- CAPO | Falta de Familiar/Cuidador — continuação administrativa, para toda Psicologia.
-- Não altera a lógica de pacientes CAPO nem dos atendimentos externos Estomaterapia.
CREATE TABLE IF NOT EXISTS private.capo_family_no_show_followups (
 appointment_id uuid PRIMARY KEY REFERENCES public.family_psychology_appointments(id),
 status text NOT NULL DEFAULT 'pendente'
   CHECK(status IN ('pendente','contatado','reagendado')),
 contact_notes text,
 contacted_at timestamptz,
 contacted_by uuid REFERENCES public.user_accounts(id),
 new_appointment_id uuid UNIQUE REFERENCES public.family_psychology_appointments(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.capo_family_no_show_followups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.capo_family_no_show_followups FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.capo_family_no_show_capture()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','pg_temp'
AS $f$
BEGIN
 IF NEW.attendance_status='faltou'
    AND (TG_OP='INSERT' OR OLD.attendance_status IS DISTINCT FROM 'faltou') THEN
  INSERT INTO private.capo_family_no_show_followups(appointment_id)
   VALUES(NEW.id) ON CONFLICT(appointment_id) DO NOTHING;
 END IF;
 RETURN NEW;
END;$f$;
REVOKE ALL ON FUNCTION private.capo_family_no_show_capture() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS trg_capo_family_no_show_capture ON public.family_psychology_appointments;
CREATE TRIGGER trg_capo_family_no_show_capture
AFTER INSERT OR UPDATE OF attendance_status ON public.family_psychology_appointments
FOR EACH ROW EXECUTE FUNCTION private.capo_family_no_show_capture();
INSERT INTO private.capo_family_no_show_followups(appointment_id)
SELECT id FROM public.family_psychology_appointments WHERE attendance_status='faltou'
ON CONFLICT(appointment_id) DO NOTHING;

CREATE OR REPLACE FUNCTION private.capo_assert_family_no_show_operator()
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','auth','pg_temp'
AS $f$
DECLARE v_account uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(),false)
   OR NOT (public.has_app_role('administrador') OR public.has_app_role('administrativo_operacional')) THEN
   RAISE EXCEPTION 'Operação exclusiva do Administrativo autorizado.' USING ERRCODE='42501';
 END IF;
 SELECT id INTO v_account FROM public.user_accounts
 WHERE auth_user_id=auth.uid() AND is_active=true LIMIT 1;
 IF v_account IS NULL THEN RAISE EXCEPTION 'Conta não autorizada.' USING ERRCODE='42501'; END IF;
 RETURN v_account;
END;$f$;
REVOKE ALL ON FUNCTION private.capo_assert_family_no_show_operator() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.get_family_no_shows_for_interface()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
BEGIN
 PERFORM private.capo_assert_family_no_show_operator();
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
  'appointment_id',a.id,'family_name',fm.full_name,'family_member_id',a.family_member_id,
  'professional_name',pr.full_name,'professional_id',a.professional_id,
  'appointment_date',a.appointment_date,'followup_status',f.status,
  'contact_notes',f.contact_notes,'new_appointment_id',f.new_appointment_id
 ) ORDER BY a.appointment_date DESC)
 FROM private.capo_family_no_show_followups f
 JOIN public.family_psychology_appointments a ON a.id=f.appointment_id
 JOIN public.family_members fm ON fm.id=a.family_member_id
 JOIN public.professionals pr ON pr.id=a.professional_id
 WHERE f.status <> 'reagendado'
  AND public.capo_patient_visible_in_current_context(a.source_patient_id)
  AND private.capo_professional_visible_in_current_context(a.professional_id)
 ),'[]'::jsonb);
END;$f$;
REVOKE ALL ON FUNCTION public.get_family_no_shows_for_interface() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_family_no_shows_for_interface() TO authenticated;

CREATE OR REPLACE FUNCTION public.contact_family_no_show_for_interface(p_appointment_id uuid,p_notes text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
DECLARE v_account uuid; v_patient uuid;
BEGIN
 v_account:=private.capo_assert_family_no_show_operator();
 SELECT a.source_patient_id INTO v_patient FROM public.family_psychology_appointments a
 WHERE a.id=p_appointment_id AND a.attendance_status='faltou';
 IF v_patient IS NULL THEN RAISE EXCEPTION 'Falta familiar não localizada.' USING ERRCODE='22023'; END IF;
 PERFORM public.capo_assert_patient_write_context(v_patient);
 IF length(btrim(coalesce(p_notes,'')))<3 OR length(p_notes)>500 THEN
  RAISE EXCEPTION 'Informe resultado do contato administrativo (3 a 500 caracteres).' USING ERRCODE='22023';
 END IF;
 UPDATE private.capo_family_no_show_followups SET status='contatado',
  contact_notes=btrim(p_notes),contacted_at=now(),contacted_by=v_account,updated_at=now()
 WHERE appointment_id=p_appointment_id AND status IN ('pendente','contatado');
 IF NOT FOUND THEN RAISE EXCEPTION 'Ocorrência familiar já resolvida.' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('success',true);
END;$f$;
REVOKE ALL ON FUNCTION public.contact_family_no_show_for_interface(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.contact_family_no_show_for_interface(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.rebook_family_no_show_for_interface(
 p_appointment_id uuid,p_new_slot_start timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
DECLARE v_old public.family_psychology_appointments%rowtype;
 v_account uuid; v_end timestamptz;v_new uuid;v_status text;
BEGIN
 v_account:=private.capo_assert_family_no_show_operator();
 SELECT * INTO v_old FROM public.family_psychology_appointments
 WHERE id=p_appointment_id FOR UPDATE;
 IF v_old.id IS NULL OR v_old.attendance_status<>'faltou' THEN
  RAISE EXCEPTION 'A remarcação de faltosos exige falta registrada.' USING ERRCODE='22023';
 END IF;
 PERFORM public.capo_assert_patient_write_context(v_old.source_patient_id);
 SELECT status INTO v_status FROM private.capo_family_no_show_followups
 WHERE appointment_id=v_old.id FOR UPDATE;
 IF v_status NOT IN ('pendente','contatado') OR v_status IS NULL THEN
  RAISE EXCEPTION 'Falta já resolvida ou indisponível.' USING ERRCODE='22023';
 END IF;
 IF p_new_slot_start IS NULL OR p_new_slot_start<=clock_timestamp() THEN
  RAISE EXCEPTION 'Selecione horário futuro.' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.patient_family_links l WHERE l.id=v_old.family_link_id
  AND l.unlinked_at IS NULL) OR
  v_old.professional_id=public.capo_family_psychology_ineligible_professional(v_old.family_link_id)
 THEN RAISE EXCEPTION 'Vínculo familiar ou profissional incompatível.' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM public.family_psychology_appointments later
  WHERE later.family_member_id=v_old.family_member_id
   AND later.source_patient_id=v_old.source_patient_id
   AND later.appointment_date>v_old.appointment_date
   AND later.attendance_status IN ('agendado','confirmado','realizado')) THEN
  RAISE EXCEPTION 'Já existe acompanhamento posterior. Verifique o histórico.' USING ERRCODE='22023';
 END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_old.professional_id::text,0));
 SELECT slot_end INTO v_end FROM public.get_available_appointment_slots(
  v_old.professional_id,(p_new_slot_start AT TIME ZONE 'America/Sao_Paulo')::date
 ) WHERE slot_start=p_new_slot_start LIMIT 1;
 IF v_end IS NULL THEN RAISE EXCEPTION 'Horário indisponível na agenda oficial.' USING ERRCODE='22023'; END IF;
 INSERT INTO public.family_psychology_appointments(
  waiting_list_id,family_link_id,family_member_id,source_patient_id,
  professional_id,specialty_id,appointment_date,appointment_end,attendance_status,
  general_notes,created_by,appointment_kind,return_from_id,rescheduled_from_id,reschedule_reason
 ) VALUES(
  v_old.waiting_list_id,v_old.family_link_id,v_old.family_member_id,v_old.source_patient_id,
  v_old.professional_id,v_old.specialty_id,p_new_slot_start,v_end,'agendado',
  v_old.general_notes,v_account,v_old.appointment_kind,v_old.return_from_id,
  v_old.id,'Remarcação administrativa após falta'
 ) RETURNING id INTO v_new;
 UPDATE private.capo_family_no_show_followups SET status='reagendado',
   new_appointment_id=v_new,updated_at=now() WHERE appointment_id=v_old.id;
 UPDATE public.family_psychology_waiting_list SET scheduled_appointment_id=v_new,
   updated_at=now() WHERE id=v_old.waiting_list_id
   AND scheduled_appointment_id IS DISTINCT FROM v_new;
 RETURN jsonb_build_object('success',true,'appointment_id',v_new,
  'professional_id',v_old.professional_id,'new_slot_start',p_new_slot_start);
END;$f$;
REVOKE ALL ON FUNCTION public.rebook_family_no_show_for_interface(uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rebook_family_no_show_for_interface(uuid,timestamptz) TO authenticated;
