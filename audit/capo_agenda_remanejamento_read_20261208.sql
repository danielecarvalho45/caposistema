-- CAPO 08/12/2026: leitura autorizada e dinâmica das consultas afetadas.
-- Nenhuma duplicação de cadastro ou dados clínicos; somente referência ao agendamento original.
CREATE OR REPLACE FUNCTION public.get_agenda_remanejamento_request_for_interface(p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private','auth','pg_temp'
AS $capo$
DECLARE v_professional_id uuid; v_result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(),false) THEN
  RAISE EXCEPTION 'Sessão e termo vigente obrigatórios.' USING ERRCODE='42501'; END IF;
 IF NOT (public.has_app_role('administrador') OR public.has_app_role('administrativo_operacional')
  OR public.has_app_role('coordenador')) THEN
  RAISE EXCEPTION 'Detalhes do remanejamento restritos ao Administrativo autorizado.' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL THEN RAISE EXCEPTION 'Solicitação não informada.' USING ERRCODE='22023'; END IF;
 SELECT ar.requesting_professional_id INTO v_professional_id
 FROM public.administrative_requests ar WHERE ar.id=p_request_id
  AND private.capo_request_visible_in_context(ar.id);
 IF NOT FOUND OR NOT private.capo_professional_visible_in_current_context(v_professional_id) THEN
  RAISE EXCEPTION 'Solicitação não localizada ou fora do ambiente autorizado.' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object(
  'is_agenda_remanejamento_request',
    EXISTS(SELECT 1 FROM private.capo_agenda_remanejamento_blocks b WHERE b.request_id=p_request_id),
  'blocks',coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'block_id',ab.id,'date',ab.specific_date,'start_time',ab.start_time,'end_time',ab.end_time,
      'type',ab.block_type,'reason',ab.description
    ) ORDER BY ab.specific_date,ab.start_time)
    FROM private.capo_agenda_remanejamento_blocks b
    JOIN public.agenda_blocks ab ON ab.id=b.block_id
    WHERE b.request_id=p_request_id
  ),'[]'::jsonb),
  'items',coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'appointment_id',items.appointment_id,'kind',items.kind,
      'patient_id',items.patient_id,'name',items.name,
      'professional_id',v_professional_id,
      'original_start',items.original_start,'original_end',items.original_end,
      'resolved',items.resolved
    ) ORDER BY items.original_start,items.name)
    FROM (
      SELECT i.patient_appointment_id as appointment_id,
        CASE WHEN pa.psychology_group_block_id IS NOT NULL THEN 'grupo' ELSE 'individual' END AS kind,
        pa.patient_id,coalesce(pt.full_name,'Paciente não disponível') AS name,
        i.original_start,i.original_end,
        (lower(coalesce(pa.attendance_status,'agendado')) IN ('cancelado','cancelada','remarcado','remarcada')) AS resolved
      FROM private.capo_agenda_remanejamento_items i
      JOIN public.patient_appointments pa ON pa.id=i.patient_appointment_id
      LEFT JOIN public.patients pt ON pt.id=pa.patient_id
        AND public.capo_patient_visible_in_current_context(pt.id)
      WHERE i.request_id=p_request_id AND i.patient_appointment_id IS NOT NULL
      UNION ALL
      SELECT i.family_appointment_id,'familiar'::text,NULL::uuid,
        coalesce(fm.full_name,'Familiar não disponível'),
        i.original_start,i.original_end,
        (lower(coalesce(fa.attendance_status,'agendado')) IN ('cancelado','cancelada','remarcado','remarcada')) AS resolved
      FROM private.capo_agenda_remanejamento_items i
      JOIN public.family_psychology_appointments fa ON fa.id=i.family_appointment_id
      LEFT JOIN public.family_members fm ON fm.id=fa.family_member_id
      WHERE i.request_id=p_request_id AND i.family_appointment_id IS NOT NULL
    ) items
  ),'[]'::jsonb)
 ) INTO v_result;
 RETURN v_result;
END;$capo$;
REVOKE ALL ON FUNCTION public.get_agenda_remanejamento_request_for_interface(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_agenda_remanejamento_request_for_interface(uuid) TO authenticated;