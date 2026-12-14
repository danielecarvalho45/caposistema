-- CAPO: assegurar valor aceito pelo CHECK de notifications.status ('resolvido').
-- Sem converter grupo em individual; sem alterar a RPC de consultas individuais.
CREATE OR REPLACE FUNCTION public.rebook_group_patient_link_cancellation_for_interface(
 p_appointment_id uuid, p_new_date date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','pg_temp'
AS $function$
DECLARE
 v_old public.patient_appointments%rowtype;
 v_account uuid;
 v_new jsonb;
 v_new_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(),false)
    OR NOT (public.has_app_role('administrador') OR public.has_app_role('administrativo_operacional'))
 THEN RAISE EXCEPTION 'Remarcação pelo link exclusiva do Administrativo.' USING ERRCODE='42501'; END IF;
 SELECT id INTO v_account FROM public.user_accounts
 WHERE auth_user_id=auth.uid() AND is_active LIMIT 1;
 IF v_account IS NULL THEN RAISE EXCEPTION 'Conta administrativa inativa.' USING ERRCODE='42501'; END IF;
 IF p_appointment_id IS NULL OR p_new_date IS NULL THEN
 RAISE EXCEPTION 'Informe consulta original e data.' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_old FROM public.patient_appointments WHERE id=p_appointment_id FOR UPDATE;
 IF v_old.id IS NULL OR v_old.psychology_group_block_id IS NULL
    OR v_old.appointment_type<>'grupo' OR v_old.attendance_status<>'cancelado'
    OR NOT EXISTS (
      SELECT 1 FROM public.appointment_confirmation_links l
      WHERE l.appointment_id=v_old.id AND l.decision='nao_comparecera'
    )
    OR NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.notification_type='appointment_patient_reschedule'
        AND n.entity_type='patient_appointments'
        AND n.entity_id=v_old.id AND n.resolved_at IS NULL
    )
 THEN RAISE EXCEPTION 'Cancelamento do grupo pelo link não está pendente.' USING ERRCODE='22023'; END IF;
 PERFORM public.capo_assert_patient_write_context(v_old.patient_id);
 IF p_new_date=(v_old.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date
 THEN RAISE EXCEPTION 'Escolha sessão posterior diferente da cancelada.' USING ERRCODE='22023'; END IF;
 IF EXISTS (
    SELECT 1 FROM public.patient_appointments pa
    WHERE pa.rescheduled_from_id=v_old.id
      AND pa.attendance_status NOT IN ('cancelado','remarcado')
 ) THEN RAISE EXCEPTION 'Esta solicitação já possui nova reserva ativa.' USING ERRCODE='22023'; END IF;
 -- Evitar duplicar o mesmo participante em uma sessão já reservada, inclusive
 -- quando outra rotina antecipou a recorrência da Arteterapia.
 IF EXISTS (
   SELECT 1 FROM public.patient_appointments pa
   WHERE pa.patient_id=v_old.patient_id
     AND pa.psychology_group_block_id=v_old.psychology_group_block_id
     AND (pa.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date=p_new_date
     AND pa.attendance_status NOT IN ('cancelado','remarcado')
 ) THEN RAISE EXCEPTION 'Paciente já possui participação ativa nessa sessão do grupo.' USING ERRCODE='22023'; END IF;
 -- Reserva canônica valida grupo existente, grade, bloqueios, capacidade, paciente,
 -- contexto e horários. Falha reverte toda a transação e mantém notificação aberta.
 v_new:=public.book_psychology_group_participant_for_interface(
    v_old.psychology_group_block_id,p_new_date,v_old.patient_id);
 v_new_id:=(v_new->>'appointment_id')::uuid;
 IF v_new_id IS NULL OR NOT coalesce((v_new->>'success')::boolean,false)
 THEN RAISE EXCEPTION 'Nova sessão coletiva não confirmada.' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS (
    SELECT 1 FROM public.patient_appointments a
    WHERE a.id=v_new_id AND a.patient_id=v_old.patient_id
      AND a.professional_id=v_old.professional_id
      AND a.psychology_group_block_id=v_old.psychology_group_block_id
      AND a.care_cycle_id=v_old.care_cycle_id AND a.specialty_id=v_old.specialty_id
 ) THEN RAISE EXCEPTION 'Nova participação não preservou os vínculos originais.'; END IF;
 UPDATE public.patient_appointments
 SET rescheduled_from_id=v_old.id,
     reschedule_origin='paciente_link',
     reschedule_reason='Remarcação de sessão coletiva cancelada pelo link',
     updated_at=clock_timestamp()
 WHERE id=v_new_id;
 UPDATE public.notifications
 SET status='resolvido',resolved_at=clock_timestamp(),resolved_by=v_account,
     read_at=coalesce(read_at,clock_timestamp()),
     notes=concat_ws(E'\n',nullif(notes,''),'Nova participação coletiva vinculada: '||v_new_id::text)
 WHERE notification_type='appointment_patient_reschedule'
    AND entity_type='patient_appointments' AND entity_id=v_old.id
    AND resolved_at IS NULL;
 RETURN jsonb_build_object('success',true,'previous_appointment_id',v_old.id,
    'new_appointment_id',v_new_id,'group_id',v_old.psychology_group_block_id,
    'notification_resolved',true);
END;
$function$;
REVOKE ALL ON FUNCTION public.rebook_group_patient_link_cancellation_for_interface(uuid,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rebook_group_patient_link_cancellation_for_interface(uuid,date) TO authenticated;
