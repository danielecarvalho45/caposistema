BEGIN;

CREATE TABLE IF NOT EXISTS private.capo_danilo_followup_preferences (
  cycle_specialty_id uuid NOT NULL REFERENCES public.patient_care_cycle_specialties(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.professionals(id),
  interval_days integer NOT NULL CHECK (interval_days IN (7, 14)),
  updated_by uuid NOT NULL REFERENCES public.user_accounts(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cycle_specialty_id, professional_id),
  CHECK (professional_id IN ('050e2fc4-f71b-4364-b887-e12c979d5f6f', '8d6cd14a-37fc-4d56-9aa7-71ffada2e3e8'))
);

ALTER TABLE private.capo_danilo_followup_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.capo_danilo_followup_preferences FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.capo_danilo_individual_continuity(
  p_appointment_id uuid,
  p_interval_days integer DEFAULT NULL,
  p_specific_start timestamptz DEFAULT NULL,
  p_request_reschedule boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  source public.patient_appointments%ROWTYPE;
  next_visit public.patient_appointments%ROWTYPE;
  actor_id uuid;
  actor_is_test boolean;
  professional uuid := public.capo_effective_professional_id();
  cycle_specialty uuid;
  days integer;
  target_start timestamptz;
  target_end timestamptz;
  created jsonb;
  allow_test_dates boolean;
  request_subject constant text := 'Remarcação de retorno Fisioterapia';
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(), false)
     OR NOT coalesce(public.has_app_role('profissional'), false) THEN
    RAISE EXCEPTION 'Sessão não autorizada.' USING ERRCODE = '42501';
  END IF;

  SELECT id, is_homologation_account INTO actor_id, actor_is_test
  FROM public.user_accounts WHERE auth_user_id = auth.uid() AND is_active;

  allow_test_dates := coalesce(private.capo_temporal_homologation_allowed(), false);
  IF actor_id IS NULL OR professional IS NULL
     OR NOT coalesce(private.capo_professional_visible_in_current_context(professional), false)
     OR NOT (
       (professional = '050e2fc4-f71b-4364-b887-e12c979d5f6f' AND actor_is_test IS FALSE)
       OR (professional = '8d6cd14a-37fc-4d56-9aa7-71ffada2e3e8' AND actor_is_test IS TRUE AND allow_test_dates)
     ) THEN
    RAISE EXCEPTION 'Perfil fora do fluxo de Fisioterapia.' USING ERRCODE = '42501';
  END IF;

  SELECT a.* INTO source
  FROM public.patient_appointments a
  JOIN public.patients p ON p.id = a.patient_id
  WHERE a.id = p_appointment_id AND a.professional_id = professional
    AND a.specialty_id = '0195a09f-c515-4036-9610-33ad2b8b78e5'
    AND a.psychology_group_block_id IS NULL
    AND a.appointment_type IN ('primeiro_capo', 'primeiro_especialidade', 'primeira_consulta', 'retorno')
    AND a.attendance_status IN ('confirmado', 'realizado')
    AND p.is_test IS NOT DISTINCT FROM actor_is_test
    AND p.status = 'ativo' AND NOT p.deceased
  FOR UPDATE OF p;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Atendimento fora do fluxo autorizado.' USING ERRCODE = '42501';
  END IF;

  PERFORM private.capo_select_test_patient_for_own_attendance(source.patient_id, professional);
  PERFORM public.capo_assert_patient_write_context(source.patient_id);

  PERFORM 1 FROM public.patient_appointments a
  WHERE a.id = source.id AND a.patient_id = source.patient_id AND a.professional_id = professional
    AND a.care_cycle_id = source.care_cycle_id AND a.specialty_id = source.specialty_id
    AND a.appointment_date = source.appointment_date AND a.psychology_group_block_id IS NULL
    AND a.appointment_type = source.appointment_type AND a.attendance_status IN ('confirmado', 'realizado')
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Atendimento alterado. Recarregue a agenda.' USING ERRCODE = '22023';
  END IF;

  SELECT cs.id INTO cycle_specialty
  FROM public.patient_care_cycle_specialties cs
  JOIN public.patient_care_cycles c ON c.id = cs.care_cycle_id
  WHERE c.id = source.care_cycle_id AND c.patient_id = source.patient_id AND c.status = 'ativo'
    AND cs.specialty_id = source.specialty_id AND cs.status = 'ativa'
    AND cs.current_responsible_professional_id = professional
  FOR UPDATE OF cs, c;

  IF cycle_specialty IS NULL THEN
    RAISE EXCEPTION 'Acompanhamento ativo não localizado.' USING ERRCODE = '22023';
  END IF;

  IF (p_interval_days IS NOT NULL AND p_interval_days NOT IN (7, 14))
     OR (p_interval_days IS NOT NULL AND p_specific_start IS NOT NULL)
     OR (p_request_reschedule AND (p_interval_days IS NOT NULL OR p_specific_start IS NOT NULL)) THEN
    RAISE EXCEPTION 'Ação de continuidade inválida.' USING ERRCODE = '22023';
  END IF;

  SELECT f.interval_days INTO days FROM private.capo_danilo_followup_preferences f
  WHERE f.cycle_specialty_id = cycle_specialty AND f.professional_id = professional;

  IF p_interval_days IS NOT NULL THEN
    days := p_interval_days;
    INSERT INTO private.capo_danilo_followup_preferences AS f
      (cycle_specialty_id, professional_id, interval_days, updated_by)
    VALUES (cycle_specialty, professional, days, actor_id)
    ON CONFLICT (cycle_specialty_id, professional_id) DO UPDATE
      SET interval_days = excluded.interval_days, updated_by = excluded.updated_by, updated_at = now()
      WHERE f.interval_days IS DISTINCT FROM excluded.interval_days;
  END IF;

  SELECT a.* INTO next_visit FROM public.patient_appointments a
  WHERE a.patient_id = source.patient_id AND a.professional_id = professional
    AND a.care_cycle_id = source.care_cycle_id AND a.specialty_id = source.specialty_id
    AND a.psychology_group_block_id IS NULL
    AND a.appointment_type IN ('primeiro_capo', 'primeiro_especialidade', 'primeira_consulta', 'retorno')
    AND a.attendance_status IN ('agendado', 'confirmado')
    AND a.appointment_date > source.appointment_date
    AND (allow_test_dates OR a.appointment_date > now())
  ORDER BY a.appointment_date, a.id LIMIT 1
  FOR UPDATE;

  IF p_request_reschedule THEN
    IF next_visit.id IS NULL THEN
      RAISE EXCEPTION 'Não existe retorno para remarcar.' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.administrative_requests r
      WHERE r.source_appointment_id = next_visit.id AND r.subject = request_subject
        AND r.status IN ('pending', 'in_progress')
    ) THEN
      PERFORM public.create_administrative_request_from_appointment_for_interface(
        next_visit.id, request_subject,
        'Solicitação do fisioterapeuta para remarcar a consulta de ' ||
        to_char(next_visit.appointment_date AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') ||
        '. Contatar paciente e realizar remarcação pelo fluxo administrativo.'
      );
    END IF;
    RETURN jsonb_build_object('status', 'requested', 'appointment_id', next_visit.id,
      'appointment_date', next_visit.appointment_date, 'interval_days', days);
  END IF;

  IF next_visit.id IS NOT NULL THEN
    RETURN jsonb_build_object('status', CASE WHEN days IS NULL THEN 'choose_interval' ELSE 'existing' END,
      'appointment_id', next_visit.id, 'appointment_date', next_visit.appointment_date, 'interval_days', days);
  END IF;

  IF days IS NULL AND p_specific_start IS NULL THEN
    RETURN jsonb_build_object('status', 'choose_interval');
  END IF;

  target_start := coalesce(p_specific_start,
    ((source.appointment_date AT TIME ZONE 'America/Sao_Paulo') + make_interval(days => days))
      AT TIME ZONE 'America/Sao_Paulo');

  SELECT s.slot_end INTO target_end
  FROM public.get_available_appointment_slots(
    professional, (target_start AT TIME ZONE 'America/Sao_Paulo')::date
  ) s WHERE s.slot_start = target_start LIMIT 1;

  IF target_start <= source.appointment_date OR (target_start <= now() AND NOT allow_test_dates)
     OR target_end IS NULL THEN
    RETURN jsonb_build_object('status', 'unavailable', 'interval_days', days, 'target', target_start);
  END IF;

  BEGIN
    created := public.create_appointment_for_interface(
      source.patient_id, professional, target_start, 'retorno', NULL, 'retorno_profissional');
    IF (created->>'care_cycle_id')::uuid IS DISTINCT FROM source.care_cycle_id
       OR (created->>'specialty_id')::uuid IS DISTINCT FROM source.specialty_id THEN
      RAISE EXCEPTION 'Acompanhamento alterado. Recarregue a agenda.';
    END IF;
    IF (created->>'appointment_end')::timestamptz IS DISTINCT FROM target_end THEN
      RAISE EXCEPTION 'Duração diferente da grade oficial.' USING ERRCODE = 'P0001';
    END IF;
  EXCEPTION WHEN exclusion_violation OR unique_violation THEN
    RETURN jsonb_build_object('status', 'unavailable', 'interval_days', days, 'target', target_start);
  WHEN raise_exception THEN
    IF SQLERRM IN (
      'Este horário já está ocupado na agenda do profissional.',
      'Paciente indisponível neste período. Já existe outro atendimento no CAPO que coincide com o horário selecionado.',
      'Duração diferente da grade oficial.',
      'Não foi encontrada duração válida para a agenda deste profissional.'
    ) THEN
      RETURN jsonb_build_object('status', 'unavailable', 'interval_days', days, 'target', target_start);
    END IF;
    RAISE;
  WHEN SQLSTATE '22023' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.get_available_appointment_slots(
        professional, (target_start AT TIME ZONE 'America/Sao_Paulo')::date
      ) s WHERE s.slot_start = target_start
    ) THEN
      RETURN jsonb_build_object('status', 'unavailable', 'interval_days', days, 'target', target_start);
    END IF;
    RAISE;
  END;

  RETURN jsonb_build_object('status', 'scheduled', 'interval_days', days,
    'appointment_id', created->>'appointment_id', 'appointment_date', target_start);
END;
$function$;

REVOKE ALL ON FUNCTION public.capo_danilo_individual_continuity(uuid, integer, timestamptz, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.capo_danilo_individual_continuity(uuid, integer, timestamptz, boolean)
  TO authenticated;

COMMIT;
