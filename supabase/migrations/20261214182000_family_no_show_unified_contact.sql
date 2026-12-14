-- CAPO — exibir faltosos familiares na fila geral, com contato próprio autorizado.
-- A RPC existente continua restrita ao Administrativo e preserva filas/dados.
CREATE OR REPLACE FUNCTION public.get_family_no_shows_for_interface()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'auth', 'pg_temp'
AS $function$
BEGIN
 PERFORM private.capo_assert_family_no_show_operator();
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object(
  'appointment_id',a.id,
  'family_name',fm.full_name,
  'family_member_id',a.family_member_id,
  'family_phone',fm.phone,
  'professional_name',pr.full_name,
  'professional_id',a.professional_id,
  'appointment_date',a.appointment_date,
  'followup_status',f.status,
  'contact_notes',f.contact_notes,
  'new_appointment_id',f.new_appointment_id
 ) ORDER BY a.appointment_date DESC)
 FROM private.capo_family_no_show_followups f
 JOIN public.family_psychology_appointments a ON a.id=f.appointment_id
 JOIN public.family_members fm ON fm.id=a.family_member_id
 JOIN public.professionals pr ON pr.id=a.professional_id
 WHERE f.status <> 'reagendado'
  AND public.capo_patient_visible_in_current_context(a.source_patient_id)
  AND private.capo_professional_visible_in_current_context(a.professional_id)
 ),'[]'::jsonb);
END;$function$;
REVOKE ALL ON FUNCTION public.get_family_no_shows_for_interface() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_family_no_shows_for_interface() TO authenticated;
