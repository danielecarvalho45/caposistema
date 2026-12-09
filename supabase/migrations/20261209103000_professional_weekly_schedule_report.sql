-- CAPO — relatório gerencial da grade semanal de todos os profissionais.
-- Leitura autenticada; dados exclusivamente operacionais. Não altera agendas.
CREATE OR REPLACE FUNCTION public.get_professional_weekly_schedule_report_for_interface(
 p_reference_date date DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private','auth','pg_temp'
AS $capo$
DECLARE v_month_start date; v_month_end date; v_rows jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(),false) THEN
  RAISE EXCEPTION 'Sessão e aceite do termo vigente obrigatórios.' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.user_accounts ua WHERE ua.auth_user_id=auth.uid() AND ua.is_active) THEN
  RAISE EXCEPTION 'Conta ativa não localizada.' USING ERRCODE='42501'; END IF;
 IF NOT (public.has_app_role('administrador') OR public.has_app_role('coordenador')) THEN
  RAISE EXCEPTION 'Relatório restrito à gestão e coordenação.' USING ERRCODE='42501'; END IF;
 IF p_reference_date IS NULL OR p_reference_date < '2020-01-01'::date
    OR p_reference_date > '2100-12-31'::date THEN
  RAISE EXCEPTION 'Data de referência inválida.' USING ERRCODE='22023'; END IF;
 v_month_start:=date_trunc('month',p_reference_date)::date;
 v_month_end:=(v_month_start + interval '1 month - 1 day')::date;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'professional_name',q.full_name,'specialty_names',q.specialties,'start_date',q.start_date,
  'end_date',q.end_date,'start_time',q.start_time,'end_time',q.end_time,
  'duration_minutes',q.appointment_duration_minutes,'weekdays',q.weekdays,
  'intervals',q.intervals
 ) ORDER BY q.full_name,q.start_time,q.start_date),'[]'::jsonb) INTO v_rows
 FROM (
  SELECT p.full_name,c.id,c.start_date,c.end_date,c.start_time,c.end_time,
   c.appointment_duration_minutes,
   coalesce((SELECT jsonb_agg(s.name ORDER BY s.name)
     FROM public.professional_specialties ps
     JOIN public.specialties s ON s.id=ps.specialty_id AND s.is_active
     WHERE ps.professional_id=p.id),'[]'::jsonb) AS specialties,
   coalesce((SELECT jsonb_agg(w.weekday ORDER BY w.weekday)
     FROM public.agenda_weekdays w WHERE w.agenda_config_id=c.id AND w.is_active),'[]'::jsonb) weekdays,
   coalesce((SELECT jsonb_agg(jsonb_build_object(
     'weekday',b.weekday,'start_time',b.start_time,'end_time',b.end_time,
     'type',b.block_type
    ) ORDER BY b.weekday,b.start_time)
    FROM public.agenda_blocks b
    JOIN public.agenda_weekdays w ON w.agenda_config_id=c.id
      AND w.weekday=b.weekday AND w.is_active
    WHERE b.agenda_config_id=c.id AND b.is_active AND b.specific_date IS NULL
      AND b.block_type IN ('intervalo','alimentacao')
   ),'[]'::jsonb) intervals
  FROM public.agenda_configs c
  JOIN public.professionals p ON p.id=c.professional_id
  WHERE p.status='ativo' AND p.is_professional
    AND p.is_homologation_profile IS DISTINCT FROM true
    AND c.is_active AND c.start_date<=v_month_end
    AND (c.end_date IS NULL OR c.end_date>=v_month_start)
    AND private.capo_professional_visible_in_current_context(p.id)
    AND EXISTS(SELECT 1 FROM public.agenda_weekdays w
      WHERE w.agenda_config_id=c.id AND w.is_active)
 ) q;
 RETURN jsonb_build_object('reference_month',to_char(v_month_start,'YYYY-MM'),
  'generated_at',clock_timestamp(),'schedules',v_rows);
END;$capo$;
REVOKE ALL ON FUNCTION public.get_professional_weekly_schedule_report_for_interface(date)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_professional_weekly_schedule_report_for_interface(date)
 TO authenticated;
COMMENT ON FUNCTION public.get_professional_weekly_schedule_report_for_interface(date)
 IS 'CAPO: relatório somente leitura da programação semanal cadastrada, autorizado à gestão/coordenação.';
