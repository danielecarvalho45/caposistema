-- CAPO | Faltosos SAD: fluxo operacional próprio; não cria fila de busca ativa CAPO.
-- A origem é exclusivamente private.sad_external_appointments.status='faltou'.
CREATE TABLE private.sad_absence_followups (
  appointment_id uuid PRIMARY KEY REFERENCES private.sad_external_appointments(id),
  status text NOT NULL DEFAULT 'pendente'
    CHECK (status IN ('pendente','contato_registrado','reagendado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  contacted_at timestamptz,
  resolved_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.sad_absence_followups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.sad_absence_followups FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.sad_enqueue_absence()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','private','public','pg_temp'
AS $body$
BEGIN
 IF NEW.status='faltou' AND OLD.status IS DISTINCT FROM 'faltou' THEN
   INSERT INTO private.sad_absence_followups(appointment_id)
    VALUES(NEW.id) ON CONFLICT(appointment_id) DO NOTHING;
 END IF;
 RETURN NEW;
END;$body$;
REVOKE ALL ON FUNCTION private.sad_enqueue_absence() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER trg_sad_absence_route
 AFTER UPDATE OF status ON private.sad_external_appointments
 FOR EACH ROW EXECUTE FUNCTION private.sad_enqueue_absence();

-- Reconcilia faltas já registradas, sem alterar agendamentos ou auditoria.
INSERT INTO private.sad_absence_followups(appointment_id)
 SELECT id FROM private.sad_external_appointments WHERE status='faltou'
 ON CONFLICT(appointment_id) DO NOTHING;

-- O link existente identifica a equipe SAD. Nomes só aparecem nessa listagem SAD.
CREATE FUNCTION public.sad_absences_for_edge(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 RETURN jsonb_build_object('absences',coalesce((
   SELECT jsonb_agg(jsonb_build_object(
      'appointment_id',q.appointment_id,'patient_name',q.patient_name,
      'start',q.start_at,'kind',q.kind,'status',q.status
   ) ORDER BY q.start_at DESC,q.appointment_id)
   FROM (
     SELECT f.appointment_id,p.patient_name,a.start_at,a.kind,f.status
     FROM private.sad_absence_followups f
     JOIN private.sad_external_appointments a ON a.id=f.appointment_id
     JOIN private.sad_external_patients p ON p.id=a.patient_id
     WHERE a.professional_id=v_professional AND a.status='faltou'
     ORDER BY (f.status='pendente') DESC,a.start_at DESC,a.id
     LIMIT 150
   ) q
 ),'[]'::jsonb));
END;$body$;
REVOKE ALL ON FUNCTION public.sad_absences_for_edge(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_absences_for_edge(text) TO service_role;

-- O administrativo SAD confirma que tratou administrativamente a falta.
-- Não modifica 'faltou' no histórico nem insere paciente no CAPO.
CREATE FUNCTION public.sad_absence_contact_for_edge(p_token text,p_appointment_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 UPDATE private.sad_absence_followups f
 SET status='contato_registrado',contacted_at=now(),resolved_at=now(),updated_at=now()
 FROM private.sad_external_appointments a
 WHERE a.id=f.appointment_id
  AND a.professional_id=v_professional AND a.status='faltou'
  AND f.appointment_id=p_appointment_id AND f.status='pendente';
 IF NOT FOUND THEN
   RAISE EXCEPTION 'Falta SAD não encontrada ou já tratada.' USING ERRCODE='22023';
 END IF;
 RETURN jsonb_build_object('ok',true,'status','contato_registrado');
END;$body$;
REVOKE ALL ON FUNCTION public.sad_absence_contact_for_edge(text,uuid)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_absence_contact_for_edge(text,uuid) TO service_role;

-- Reagendamento de faltoso SAD pela mesma agenda; registro da falta é mantido.
CREATE FUNCTION public.sad_absence_rebook_for_edge(
 p_token text,p_appointment_id uuid,p_new_start timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE v_professional uuid;v_old private.sad_external_appointments%rowtype;
 v_patient private.sad_external_patients%rowtype;v_new jsonb;
 v_day date;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 SELECT a.* INTO v_old FROM private.sad_external_appointments a
 JOIN private.sad_absence_followups f ON f.appointment_id=a.id
 WHERE a.id=p_appointment_id AND a.professional_id=v_professional
 AND a.status='faltou' AND f.status='pendente';
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Falta SAD não encontrada ou já tratada.' USING ERRCODE='22023';
 END IF;
 v_day:=(p_new_start AT TIME ZONE 'America/Sao_Paulo')::date;
 IF p_new_start IS NULL OR p_new_start<=now()
  OR extract(dow FROM v_day)<>1
  OR v_day>(now() AT TIME ZONE 'America/Sao_Paulo')::date+120
 THEN RAISE EXCEPTION 'Escolha uma segunda-feira disponível.' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM private.sad_absence_followups WHERE appointment_id=p_appointment_id
  AND status='pendente' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pendência SAD já tratada.' USING ERRCODE='23505'; END IF;
 SELECT * INTO v_patient FROM private.sad_external_patients WHERE id=v_old.patient_id;
 v_new:=private.sad_book_core(v_professional,v_patient.patient_name,v_patient.cms,
  p_new_start,v_old.kind,'sad_externo_remanejamento',v_old.return_from_id);
 UPDATE private.sad_absence_followups SET status='reagendado',
  resolved_at=now(),updated_at=now() WHERE appointment_id=p_appointment_id;
 RETURN v_new||jsonb_build_object('status','agendado','absence_routed',true);
END;$body$;
REVOKE ALL ON FUNCTION public.sad_absence_rebook_for_edge(text,uuid,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_absence_rebook_for_edge(text,uuid,timestamptz)
 TO service_role;
