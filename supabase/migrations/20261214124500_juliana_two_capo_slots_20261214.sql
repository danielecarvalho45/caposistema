-- CAPO | 14/12/2026 — autorização da titular para duas vagas excepcionais na
-- segunda-feira de Juliana, preservando o horário de 13:10 já agendado.
-- Vagas de 30 min: 13:40–14:10 e 14:10–14:40 (America/Sao_Paulo).
-- Mantém o SAD ativo e autoriza apenas esta janela exclusiva CAPO.
DO $guard$
DECLARE v_exception_id uuid;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('CAPO:Juliana:2026-12-14',0)
  );

  IF NOT EXISTS(
    SELECT 1 FROM public.agenda_configs ac
    WHERE ac.id='8a592d0f-a44c-4b55-b379-9b4fc86c2c77'::uuid
      AND ac.professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
      AND ac.is_active AND ac.appointment_duration_minutes=30
      AND ac.start_date<='2026-12-14'::date
      AND (ac.end_date IS NULL OR ac.end_date>='2026-12-14'::date)
  ) THEN
    RAISE EXCEPTION 'Configuração de 30 min da Juliana divergente; nenhuma vaga criada.';
  END IF;

  IF EXISTS(
    SELECT 1 FROM public.patient_appointments pa
    WHERE pa.professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
      AND lower(coalesce(pa.attendance_status,'')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
      AND pa.appointment_date<('2026-12-14 14:40'::timestamp AT TIME ZONE 'America/Sao_Paulo')
      AND pa.appointment_end>('2026-12-14 13:40'::timestamp AT TIME ZONE 'America/Sao_Paulo')
  ) OR EXISTS (
    SELECT 1 FROM private.sad_external_appointments sa
    WHERE sa.professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
      AND sa.status IN ('agendado','confirmado','faltou')
      AND sa.start_at<('2026-12-14 14:40'::timestamp AT TIME ZONE 'America/Sao_Paulo')
      AND sa.end_at>('2026-12-14 13:40'::timestamp AT TIME ZONE 'America/Sao_Paulo')
  ) THEN
    RAISE EXCEPTION 'Período 13:40–14:40 já ocupado no CAPO ou SAD; nenhuma vaga criada.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.agenda_exceptions ae
    WHERE ae.agenda_config_id='8a592d0f-a44c-4b55-b379-9b4fc86c2c77'::uuid
      AND ae.exception_date='2026-12-14'::date AND ae.is_active
      AND ae.exception_type IN ('bloqueio','cancelamento','feriado')
      AND (ae.start_time IS NULL OR
           (ae.start_time<'14:40'::time AND ae.end_time>'13:40'::time))
  ) OR EXISTS (
    SELECT 1 FROM public.agenda_blocks b
    WHERE b.agenda_config_id='8a592d0f-a44c-4b55-b379-9b4fc86c2c77'::uuid
      AND b.is_active AND (b.specific_date='2026-12-14'::date OR
        (b.specific_date IS NULL AND b.weekday=1))
      AND b.start_time<'14:40'::time AND b.end_time>'13:40'::time
  ) THEN
    RAISE EXCEPTION 'Bloqueio de agenda existente no período; nenhuma vaga criada.';
  END IF;

  SELECT ae.id INTO v_exception_id
  FROM public.agenda_exceptions ae
  WHERE ae.agenda_config_id='8a592d0f-a44c-4b55-b379-9b4fc86c2c77'::uuid
    AND ae.exception_date='2026-12-14'::date AND ae.exception_type='atendimento_extra'
    AND ae.start_time='13:40'::time AND ae.end_time='14:40'::time AND ae.is_active
  LIMIT 1;

  IF v_exception_id IS NULL THEN
    INSERT INTO public.agenda_exceptions(
      agenda_config_id,exception_date,exception_type,start_time,end_time,description,
      is_active,created_at,updated_at
    ) VALUES (
      '8a592d0f-a44c-4b55-b379-9b4fc86c2c77'::uuid,
      '2026-12-14'::date,'atendimento_extra','13:40'::time,'14:40'::time,
      'CAPO: duas vagas excepcionais de 30 minutos em 14/12/2026, solicitadas pela titular; SAD preservado.',
      true,clock_timestamp(),clock_timestamp()
    ) RETURNING id INTO v_exception_id;
  END IF;

  INSERT INTO private.capo_monday_capo_exception_allocations(
    exception_id,professional_id,target_date
  ) VALUES (
    v_exception_id,'a15e4860-82be-44cf-965c-2d76fb66c062'::uuid,'2026-12-14'::date
  ) ON CONFLICT(exception_id) DO NOTHING;

  IF NOT EXISTS (
    SELECT 1 FROM private.capo_monday_capo_exception_allocations al
    WHERE al.exception_id=v_exception_id
      AND al.professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
      AND al.target_date='2026-12-14'::date
  ) THEN
    RAISE EXCEPTION 'Vínculo da exceção CAPO/SAD não aplicado; operação cancelada.';
  END IF;
END
$guard$;