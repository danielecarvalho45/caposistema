-- CAPO: atendimento individual solicitado desde faltosos da Arteterapia.
-- Não altera o vínculo com o grupo nem transforma a falta histórica em presença.
CREATE OR REPLACE FUNCTION public.book_arteterapia_no_show_individual_for_interface(
  p_appointment_id uuid, p_slot_start timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','pg_temp'
AS $function$
DECLARE
 v_old public.patient_appointments%rowtype;
 v_followup uuid;
 v_new jsonb;
 v_new_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(),false)
 THEN RAISE EXCEPTION 'Sessão não autorizada.' USING ERRCODE='42501'; END IF;
 IF NOT (public.has_app_role('administrador') OR public.has_app_role('administrativo_operacional'))
 THEN RAISE EXCEPTION 'Somente Administrativo pode agendar faltosos da Arteterapia.' USING ERRCODE='42501'; END IF;
 IF p_slot_start IS NULL OR (p_slot_start<=now() AND NOT private.capo_temporal_homologation_allowed())
 THEN RAISE EXCEPTION 'Selecione horário futuro válido.' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_old FROM public.patient_appointments WHERE id=p_appointment_id FOR UPDATE;
 IF v_old.id IS NULL OR v_old.psychology_group_block_id IS NULL OR v_old.attendance_status<>'faltou'
 THEN RAISE EXCEPTION 'Falta de grupo não elegível para atendimento individual.' USING ERRCODE='22023'; END IF;
 PERFORM public.capo_assert_patient_write_context(v_old.patient_id);
 SELECT ns.id INTO v_followup FROM public.patient_no_show_followups ns
 WHERE ns.appointment_id=v_old.id AND ns.patient_id=v_old.patient_id AND ns.active_search_status<>'encerrado'
 FOR UPDATE;
 IF v_followup IS NULL THEN RAISE EXCEPTION 'Ocorrência de falta já encerrada ou indisponível.' USING ERRCODE='22023'; END IF;
 -- A função canônica verifica grade individual, ciclo, autorização, bloqueios e conflitos.
 v_new := public.create_appointment_for_interface(
   v_old.patient_id,v_old.professional_id,p_slot_start,'retorno',NULL,'faltoso_arteterapia_individual');
 v_new_id := (v_new->>'appointment_id')::uuid;
 IF v_new_id IS NULL THEN RAISE EXCEPTION 'Agendamento individual não confirmado.'; END IF;
 -- Atualização dispara trigger existente que encerra a pendência somente após reserva.
 -- Não modifica consulta original faltou nem vínculo psychology_group_block_id.
 UPDATE public.patient_appointments
 SET rescheduled_from_id=v_old.id,reschedule_origin='faltoso',
     reschedule_reason='Atendimento individual solicitado; participação no grupo preservada',
     updated_at=clock_timestamp()
 WHERE id=v_new_id AND psychology_group_block_id IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reserva individual inválida.'; END IF;
 RETURN jsonb_build_object('success',true,'appointment_id',v_new_id,
   'appointment_date',v_new->>'appointment_date','group_preserved',true);
END;
$function$;
REVOKE ALL ON FUNCTION public.book_arteterapia_no_show_individual_for_interface(uuid,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.book_arteterapia_no_show_individual_for_interface(uuid,timestamptz) TO authenticated;
