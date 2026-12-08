-- CAPO 08/12/2026 — indicação visual de pendências reais de remanejamento na agenda.
-- Uso restrito ao contexto profissional e administrativo autorizado; até 62 dias.
CREATE OR REPLACE FUNCTION public.get_agenda_remanejamento_pending_for_interface(
  p_start_date date,p_end_date date,p_professional_id uuid DEFAULT NULL
) RETURNS TABLE(
  request_id uuid,appointment_id uuid,professional_id uuid,professional_name text,
  patient_id uuid,patient_name text,kind text,slot_date date,
  original_start timestamptz,original_end timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private','auth','pg_temp'
AS $capo$
DECLARE v_caller_professional_id uuid; v_general boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(),false)
 THEN RAISE EXCEPTION 'Sessão e aceite do termo obrigatórios.' USING ERRCODE='42501'; END IF;
 IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date<p_start_date
  OR p_end_date-p_start_date>62
 THEN RAISE EXCEPTION 'Período inválido (máximo 63 dias).' USING ERRCODE='22023'; END IF;
 SELECT public.capo_effective_professional_id() INTO v_caller_professional_id
 FROM public.user_accounts ua WHERE ua.auth_user_id=auth.uid() AND ua.is_active LIMIT 1;
 v_general:=public.has_app_role('administrador') OR public.has_app_role('administrativo_operacional')
  OR public.has_app_role('coordenador');
 IF NOT (v_general OR (public.has_app_role('profissional') AND v_caller_professional_id IS NOT NULL
  AND (p_professional_id IS NULL OR p_professional_id=v_caller_professional_id))) THEN
  RAISE EXCEPTION 'Sem permissão para consultar a agenda.' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 WITH linked AS (
   SELECT DISTINCT ON (i.request_id,coalesce(i.patient_appointment_id,i.family_appointment_id))
     i.request_id,i.patient_appointment_id,i.family_appointment_id,i.original_start,i.original_end,
     ac.professional_id,pro.full_name AS professional_name
   FROM private.capo_agenda_remanejamento_items i
   JOIN public.administrative_requests ar ON ar.id=i.request_id AND ar.status IN ('pending','in_progress')
   JOIN private.capo_agenda_remanejamento_blocks rb ON rb.request_id=i.request_id
   JOIN public.agenda_blocks ab ON ab.id=rb.block_id AND ab.is_active
   JOIN public.agenda_configs ac ON ac.id=ab.agenda_config_id
   JOIN public.professionals pro ON pro.id=ac.professional_id
   WHERE (i.original_start AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN p_start_date AND p_end_date
     AND (p_professional_id IS NULL OR ac.professional_id=p_professional_id)
     AND (v_general OR ac.professional_id=v_caller_professional_id)
     AND private.capo_request_visible_in_context(ar.id)
     AND private.capo_professional_visible_in_current_context(ac.professional_id)
   ORDER BY i.request_id,coalesce(i.patient_appointment_id,i.family_appointment_id),ab.created_at
 )
 SELECT l.request_id,pa.id,l.professional_id,l.professional_name,pa.patient_id,
   coalesce(pt.full_name,'Paciente não disponível'),CASE WHEN pa.psychology_group_block_id IS NULL THEN 'individual' ELSE 'grupo' END,
   (l.original_start AT TIME ZONE 'America/Sao_Paulo')::date,l.original_start,l.original_end
 FROM linked l
 JOIN public.patient_appointments pa ON pa.id=l.patient_appointment_id
 LEFT JOIN public.patients pt ON pt.id=pa.patient_id AND public.capo_patient_visible_in_current_context(pt.id)
 WHERE lower(coalesce(pa.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
 UNION ALL
 SELECT l.request_id,fa.id,l.professional_id,l.professional_name,NULL::uuid,
   coalesce(fm.full_name,'Familiar não disponível'),'familiar'::text,
   (l.original_start AT TIME ZONE 'America/Sao_Paulo')::date,l.original_start,l.original_end
 FROM linked l
 JOIN public.family_psychology_appointments fa ON fa.id=l.family_appointment_id
 LEFT JOIN public.family_members fm ON fm.id=fa.family_member_id
 WHERE lower(coalesce(fa.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada');
END;$capo$;
REVOKE ALL ON FUNCTION public.get_agenda_remanejamento_pending_for_interface(date,date,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_agenda_remanejamento_pending_for_interface(date,date,uuid) TO authenticated;