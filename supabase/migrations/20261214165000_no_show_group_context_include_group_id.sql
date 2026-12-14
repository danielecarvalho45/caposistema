-- Retorna somente identificador do grupo já vinculado ao agendamento autorizado.
CREATE OR REPLACE FUNCTION public.get_no_show_group_context_for_interface(p_appointment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
DECLARE v_record public.patient_appointments%rowtype;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(),false)
 THEN RAISE EXCEPTION 'Sessão não autorizada.' USING ERRCODE='42501'; END IF;
 IF NOT (public.has_app_role('administrador') OR public.has_app_role('administrativo_operacional'))
 THEN RAISE EXCEPTION 'Somente Administrativo pode consultar faltosos do grupo.' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_record FROM public.patient_appointments
 WHERE id=p_appointment_id;
 IF v_record.id IS NULL OR NOT public.capo_patient_visible_in_current_context(v_record.patient_id)
 THEN RAISE EXCEPTION 'Agendamento fora do contexto permitido.' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('is_group',v_record.psychology_group_block_id IS NOT NULL,
   'appointment_id',v_record.id,'group_id',v_record.psychology_group_block_id,'attendance_status',v_record.attendance_status);
END;
$function$
;
