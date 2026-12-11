-- CAPO | Correção pontual 14/12/2026: a abertura urgente CAPO da Juliana
-- foi salva, mas a reserva semanal Estomaterapia ocultava a grade e vetava a inserção.
-- Somente exceções explicitamente alocadas ao CAPO podem sobrepor a reserva de segunda.
-- Preserva integridade, agenda externa, consultas anteriores, RLS, auditoria e isolamento.
CREATE TABLE IF NOT EXISTS private.capo_monday_capo_exception_allocations(
 exception_id uuid PRIMARY KEY REFERENCES public.agenda_exceptions(id) ON DELETE RESTRICT,
 professional_id uuid NOT NULL REFERENCES public.professionals(id),
 target_date date NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.capo_monday_capo_exception_allocations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.capo_monday_capo_exception_allocations FROM PUBLIC,anon,authenticated;
INSERT INTO private.capo_monday_capo_exception_allocations(exception_id,professional_id,target_date)
SELECT e.id,c.professional_id,e.exception_date
FROM public.agenda_exceptions e JOIN public.agenda_configs c ON c.id=e.agenda_config_id
WHERE e.id='d04084d4-a5ce-4a31-8841-9157c475e3c3'::uuid
 AND e.is_active AND e.exception_type='atendimento_extra'
 AND e.exception_date='2026-12-14'::date
 AND e.start_time='08:10'::time AND e.end_time='09:10'::time
 AND c.professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
ON CONFLICT(exception_id) DO NOTHING;
DO $verify$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM private.capo_monday_capo_exception_allocations
 WHERE exception_id='d04084d4-a5ce-4a31-8841-9157c475e3c3'::uuid)
 THEN RAISE EXCEPTION 'Janela de urgência CAPO divergente: nenhuma liberação aplicada'; END IF;
END $verify$;

CREATE OR REPLACE FUNCTION public.get_available_appointment_slots(p_professional_id uuid, p_date date)
 RETURNS TABLE(professional_id uuid, slot_date date, slot_time time without time zone, slot_start timestamp with time zone, slot_end timestamp with time zone, duration_minutes integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
    v_own_professional_id uuid;
begin
    if auth.uid() is null then
        raise exception 'Usuário não autenticado.' using errcode='42501';
    end if;

    if not public.has_accepted_current_legal_term() then
        raise exception 'É necessário aceitar o termo vigente.' using errcode='42501';
    end if;

    select public.capo_effective_professional_id()
      into v_own_professional_id
    from public.user_accounts ua
    where ua.auth_user_id=auth.uid()
      and ua.is_active=true
    limit 1;

    if not (
        public.has_app_role('administrador')
        or public.has_app_role('administrativo_operacional')
        or public.has_app_role('coordenador')
        or (
            public.has_app_role('profissional')
            and v_own_professional_id=p_professional_id
        )
    ) then
        raise exception 'Perfil sem autorização para consultar esta agenda.' using errcode='42501';
    end if;

    if not private.capo_professional_visible_in_current_context(p_professional_id) then
        raise exception 'Profissional fora do ambiente autorizado.' using errcode='42501';
    end if;

    if p_date is null then
        raise exception 'A data é obrigatória.' using errcode='22023';
    end if;

    if p_date < (now() at time zone 'America/Sao_Paulo')::date and not private.capo_temporal_homologation_allowed() then
        raise exception 'Não é permitido consultar vagas em data passada.' using errcode='22023';
    end if;

    -- SAD: segundas da Juliana ficam exclusivas enquanto houver link externo ativo.
    if p_professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
      and extract(dow from p_date)=1
      and exists(select 1 from private.sad_partner_links sl
        where sl.professional_id=p_professional_id and sl.enabled and sl.revoked_at is null)
    and not exists(select 1 from private.capo_monday_capo_exception_allocations al
          JOIN public.agenda_exceptions ae ON ae.id=al.exception_id
          WHERE al.professional_id=p_professional_id AND al.target_date=p_date
            AND ae.is_active AND ae.exception_type='atendimento_extra'
            AND ae.exception_date=p_date)
    then return; end if;

    return query
    with config as (
        select ac.id,ac.professional_id,ac.appointment_duration_minutes,ac.start_time,ac.end_time
        from public.agenda_configs ac
        
        where ac.professional_id=p_professional_id
          and ac.is_active=true
          and ac.start_date<=p_date
          and (ac.end_date is null or ac.end_date>=p_date)
          and ac.appointment_duration_minutes>0
        and (exists(select 1 from public.agenda_weekdays aw where aw.agenda_config_id=ac.id and aw.is_active and aw.weekday=extract(dow from p_date)::integer)
          or exists(select 1 from public.agenda_exceptions ae where ae.agenda_config_id=ac.id and ae.exception_date=p_date and ae.is_active and ae.exception_type='atendimento_extra'))
        order by exists(select 1 from public.agenda_weekdays aw where aw.agenda_config_id=ac.id and aw.is_active and aw.weekday=extract(dow from p_date)::integer) desc,ac.start_date desc,ac.created_at desc
        limit 1
    ),
    base_window as (
        select
            c.id agenda_config_id,
            c.professional_id,
            c.appointment_duration_minutes,
            coalesce(
              (
                select ae.start_time
                from public.agenda_exceptions ae
                where ae.agenda_config_id=c.id
                  and ae.exception_date=p_date
                  and ae.exception_type='alteracao_horario'
                  and ae.is_active=true
                  and ae.start_time is not null
                  and ae.end_time is not null
                order by ae.created_at desc
                limit 1
              ),
              c.start_time
            ) window_start,
            coalesce(
              (
                select ae.end_time
                from public.agenda_exceptions ae
                where ae.agenda_config_id=c.id
                  and ae.exception_date=p_date
                  and ae.exception_type='alteracao_horario'
                  and ae.is_active=true
                  and ae.start_time is not null
                  and ae.end_time is not null
                order by ae.created_at desc
                limit 1
              ),
              c.end_time
            ) window_end
        from config c
        where exists(
          select 1 from public.agenda_weekdays aw
          where aw.agenda_config_id=c.id
            and aw.weekday=extract(dow from p_date)::integer
            and aw.is_active=true
        )
        and not exists(
          select 1 from public.agenda_exceptions ae
          where ae.agenda_config_id=c.id
            and ae.exception_date=p_date
            and ae.exception_type in ('cancelamento','bloqueio','feriado')
            and ae.is_active=true
            and ae.start_time is null
            and ae.end_time is null
        )
    ),
    extra_windows as (
        select c.id,c.professional_id,c.appointment_duration_minutes,ae.start_time,ae.end_time
        from config c
        join public.agenda_exceptions ae
          on ae.agenda_config_id=c.id
         and ae.exception_date=p_date
         and ae.exception_type='atendimento_extra'
         and ae.is_active=true
         and ae.start_time is not null
         and ae.end_time is not null
    ),
    windows as (
        select * from base_window
        union
        select * from extra_windows
    ),
    recurring_blockers as (
        select
          w.agenda_config_id,
          w.professional_id,
          w.window_start,
          w.window_end,
          greatest(ab.start_time,w.window_start) block_start,
          least(ab.end_time,w.window_end) block_end
        from windows w
        join public.agenda_blocks ab
          on ab.agenda_config_id=w.agenda_config_id
         and ab.is_active=true
         and (
           ab.specific_date=p_date
           or (
             ab.specific_date is null
             and ab.weekday=extract(dow from p_date)::integer
           )
         )
         and not (ab.specific_date is null and exists(select 1 from public.agenda_exceptions ae where ae.agenda_config_id=ab.agenda_config_id and ae.exception_date=p_date and ae.is_active and ((ab.block_type='intervalo' and ae.replace_coffee) or (ab.block_type='alimentacao' and ae.replace_lunch))))
         and ab.end_time>w.window_start
         and ab.start_time<w.window_end
    ),
    segment_starts as (
        select
          w.agenda_config_id,
          w.professional_id,
          w.appointment_duration_minutes,
          w.window_start,
          w.window_end,
          w.window_start segment_start
        from windows w
        where w.window_end>w.window_start

        union

        select
          w.agenda_config_id,
          w.professional_id,
          w.appointment_duration_minutes,
          w.window_start,
          w.window_end,
          rb.block_end segment_start
        from windows w
        join recurring_blockers rb
          on rb.agenda_config_id=w.agenda_config_id
         and rb.professional_id=w.professional_id
         and rb.block_end<w.window_end
    ),
    free_segments as (
        select
          s.agenda_config_id,
          s.professional_id,
          s.appointment_duration_minutes,
          s.segment_start,
          least(
            s.window_end,
            coalesce((
              select min(rb.block_start)
              from recurring_blockers rb
              where rb.agenda_config_id=s.agenda_config_id
                and rb.professional_id=s.professional_id
                and rb.block_start>=s.segment_start
            ),s.window_end)
          ) segment_end
        from segment_starts s
        where not exists(
          select 1
          from recurring_blockers rb
          where rb.agenda_config_id=s.agenda_config_id
            and rb.professional_id=s.professional_id
            and s.segment_start>=rb.block_start
            and s.segment_start<rb.block_end
        )
    ),
    generated_slots as (
        select
            fs.agenda_config_id,
            fs.professional_id,
            fs.appointment_duration_minutes,
            gs.slot_local,
            gs.slot_local+make_interval(mins=>fs.appointment_duration_minutes) slot_local_end
        from free_segments fs
        cross join lateral generate_series(
            (p_date+fs.segment_start)::timestamp,
            (p_date+fs.segment_end)::timestamp-make_interval(mins=>fs.appointment_duration_minutes),
            make_interval(mins=>fs.appointment_duration_minutes)
        ) gs(slot_local)
        where fs.segment_end>fs.segment_start
          and (fs.segment_start+make_interval(mins=>fs.appointment_duration_minutes))::time<=fs.segment_end
    ),
    valid_slots as (
        select
            g.*,
            g.slot_local at time zone 'America/Sao_Paulo' slot_start_tz,
            g.slot_local_end at time zone 'America/Sao_Paulo' slot_end_tz
        from generated_slots g
        where not exists(
          select 1 from public.agenda_exceptions ae
          where ae.agenda_config_id=g.agenda_config_id
            and ae.exception_date=p_date
            and ae.exception_type in ('cancelamento','bloqueio','feriado')
            and ae.is_active=true
            and ae.start_time is not null
            and ae.end_time is not null
            and g.slot_local::time<ae.end_time
            and g.slot_local_end::time>ae.start_time
        )
    )
    select distinct
        v.professional_id,
        p_date,
        v.slot_local::time,
        v.slot_start_tz,
        v.slot_end_tz,
        v.appointment_duration_minutes
    from valid_slots v
    where not exists(
        select 1
        from public.patient_appointments pa
        where pa.professional_id=v.professional_id
          and lower(coalesce(pa.attendance_status,'')) not in ('cancelado','cancelada','remarcado','remarcada')
          and pa.appointment_date<v.slot_end_tz
          and pa.appointment_end>v.slot_start_tz
    )
    and not exists(
        select 1
        from public.family_psychology_appointments fa
        where fa.professional_id=v.professional_id
          and fa.attendance_status not in ('cancelado','remarcado')
          and fa.appointment_date<v.slot_end_tz
          and fa.appointment_end>v.slot_start_tz
    )
    and (
      NOT (p_professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
        AND extract(dow from p_date)=1
        AND EXISTS(select 1 from private.sad_partner_links sl
          where sl.professional_id=p_professional_id and sl.enabled and sl.revoked_at is null))
      OR EXISTS (
        SELECT 1 FROM private.capo_monday_capo_exception_allocations al
          JOIN public.agenda_exceptions ae ON ae.id=al.exception_id
          WHERE al.professional_id=p_professional_id AND al.target_date=p_date
            AND ae.is_active AND ae.exception_type='atendimento_extra'
            AND ae.exception_date=p_date
          AND ae.agenda_config_id=v.agenda_config_id
          AND v.slot_local::time>=ae.start_time
          AND v.slot_local_end::time<=ae.end_time
      )
    )
    AND NOT EXISTS (
      SELECT 1 FROM private.sad_external_appointments sa
      WHERE sa.professional_id=v.professional_id
        AND sa.status IN ('agendado','confirmado','faltou')
        AND sa.start_at<v.slot_end_tz AND sa.end_at>v.slot_start_tz
    )
    order by 4;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.sad_guard_capo_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
DECLARE v_date date;
BEGIN
 IF lower(coalesce(NEW.attendance_status,'')) IN
 ('cancelado','cancelada','remarcado','remarcada') THEN RETURN NEW; END IF;
 -- Um atendimento CAPO já marcado não perde a possibilidade de presença, falta ou cancelamento.
 IF TG_OP='UPDATE' AND OLD.professional_id=NEW.professional_id
  AND OLD.appointment_date=NEW.appointment_date
  AND OLD.appointment_end IS NOT DISTINCT FROM NEW.appointment_end
 THEN RETURN NEW;END IF;
 v_date:=(NEW.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.professional_id::text||':'||v_date::text,0));
 IF NEW.professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
  AND extract(dow FROM v_date)=1
  AND EXISTS(SELECT 1 FROM private.sad_partner_links
   WHERE enabled AND revoked_at IS NULL AND professional_id=NEW.professional_id)
 AND NOT EXISTS (
  SELECT 1 FROM private.capo_monday_capo_exception_allocations al
  JOIN public.agenda_exceptions ae ON ae.id=al.exception_id
  WHERE al.professional_id=NEW.professional_id AND al.target_date=v_date
    AND ae.is_active AND ae.exception_type='atendimento_extra'
    AND ae.exception_date=v_date
    AND (NEW.appointment_date AT TIME ZONE 'America/Sao_Paulo')::time>=ae.start_time
    AND (coalesce(NEW.appointment_end,NEW.appointment_date+interval '60 min')
      AT TIME ZONE 'America/Sao_Paulo')::time<=ae.end_time
 )
 THEN RAISE EXCEPTION 'Segunda-feira reservada ao estabelecimento SAD. Utilize o fluxo externo SAD.'
  USING ERRCODE='23505';END IF;
 IF EXISTS(SELECT 1 FROM private.sad_external_appointments a
  WHERE a.professional_id=NEW.professional_id AND a.status IN ('agendado','confirmado','faltou')
   AND a.start_at<coalesce(NEW.appointment_end,NEW.appointment_date+interval '30 min')
   AND a.end_at>NEW.appointment_date)
 THEN RAISE EXCEPTION 'Horário reservado ao atendimento externo SAD.' USING ERRCODE='23505';END IF;
 RETURN NEW;
END;$function$
;

CREATE OR REPLACE FUNCTION private.sad_available_slots(p_professional_id uuid, p_date date)
 RETURNS TABLE(slot_start timestamp with time zone, slot_end timestamp with time zone, base_minutes integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
 WITH cfg AS (
  SELECT c.* FROM public.agenda_configs c
  JOIN public.agenda_weekdays aw ON aw.agenda_config_id=c.id
   AND aw.weekday=1 AND aw.is_active
  WHERE c.professional_id=p_professional_id AND c.is_active AND c.start_date<=p_date
   AND (c.end_date IS NULL OR c.end_date>=p_date)
   AND c.appointment_duration_minutes>0
  ORDER BY c.start_date DESC,c.created_at DESC LIMIT 1
 ), win AS (
  SELECT c.id,c.appointment_duration_minutes AS minutes,
    coalesce((SELECT ae.start_time FROM public.agenda_exceptions ae
      WHERE ae.agenda_config_id=c.id AND ae.exception_date=p_date
       AND ae.exception_type='alteracao_horario' AND ae.is_active
       AND ae.start_time IS NOT NULL AND ae.end_time IS NOT NULL
      ORDER BY ae.created_at DESC LIMIT 1),c.start_time) AS start_t,
    coalesce((SELECT ae.end_time FROM public.agenda_exceptions ae
      WHERE ae.agenda_config_id=c.id AND ae.exception_date=p_date
       AND ae.exception_type='alteracao_horario' AND ae.is_active
       AND ae.start_time IS NOT NULL AND ae.end_time IS NOT NULL
      ORDER BY ae.created_at DESC LIMIT 1),c.end_time) AS end_t
  FROM cfg c
  UNION ALL
  SELECT c.id,c.appointment_duration_minutes,ae.start_time,ae.end_time
  FROM cfg c JOIN public.agenda_exceptions ae ON ae.agenda_config_id=c.id
   AND ae.exception_date=p_date AND ae.exception_type='atendimento_extra'
   AND ae.is_active AND ae.start_time IS NOT NULL AND ae.end_time IS NOT NULL
 ), blockers AS (
  SELECT w.id,ab.start_time,ab.end_time FROM win w
  JOIN public.agenda_blocks ab ON ab.agenda_config_id=w.id
    AND ab.is_active AND (ab.specific_date=p_date OR
      (ab.specific_date IS NULL AND ab.weekday=1))
    AND NOT (ab.specific_date IS NULL AND EXISTS(
      SELECT 1 FROM public.agenda_exceptions e WHERE e.agenda_config_id=ab.agenda_config_id
       AND e.exception_date=p_date AND e.is_active AND
       ((ab.block_type='intervalo' AND e.replace_coffee) OR
        (ab.block_type='alimentacao' AND e.replace_lunch))
    ))
 ), segments AS (
  SELECT w.*,w.start_t AS seg_start FROM win w
  UNION ALL
  SELECT w.*,b.end_time FROM win w JOIN blockers b ON b.id=w.id
    WHERE b.end_time>w.start_t AND b.end_time<w.end_t
 ), free_segments AS (
  SELECT s.*,least(s.end_t,coalesce(
     (SELECT min(b.start_time) FROM blockers b
      WHERE b.id=s.id AND b.start_time>=s.seg_start),s.end_t)) AS seg_end
  FROM segments s
  WHERE NOT EXISTS(SELECT 1 FROM blockers b WHERE b.id=s.id
    AND s.seg_start>=b.start_time AND s.seg_start<b.end_time)
 ), generated AS (
  SELECT fs.id,fs.minutes,
    g.s AS start_local,g.s+make_interval(mins=>fs.minutes) AS end_local
  FROM free_segments fs CROSS JOIN LATERAL generate_series(
    (p_date+fs.seg_start)::timestamp,
    (p_date+fs.seg_end)::timestamp-make_interval(mins=>fs.minutes),
    make_interval(mins=>fs.minutes)
  ) g(s) WHERE fs.seg_end>fs.seg_start
 )
 SELECT DISTINCT (g.start_local AT TIME ZONE 'America/Sao_Paulo'),
  (g.end_local AT TIME ZONE 'America/Sao_Paulo'),g.minutes
 FROM generated g
 WHERE extract(dow FROM p_date)=1 AND p_date >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
  AND g.start_local AT TIME ZONE 'America/Sao_Paulo'>now()
  AND NOT EXISTS (
   SELECT 1 FROM public.agenda_exceptions ae WHERE ae.agenda_config_id=g.id
   AND ae.exception_date=p_date AND ae.is_active
   AND ae.exception_type IN ('cancelamento','bloqueio','feriado')
   AND ((ae.start_time IS NULL AND ae.end_time IS NULL)
     OR (ae.start_time<g.end_local::time AND ae.end_time>g.start_local::time))
  )
  AND NOT EXISTS (
   SELECT 1 FROM public.patient_appointments a WHERE a.professional_id=p_professional_id
   AND lower(coalesce(a.attendance_status,'')) NOT IN
    ('cancelado','cancelada','remarcado','remarcada')
   AND a.appointment_date<g.end_local AT TIME ZONE 'America/Sao_Paulo'
   AND a.appointment_end>g.start_local AT TIME ZONE 'America/Sao_Paulo'
  )
  AND NOT EXISTS (
   SELECT 1 FROM public.family_psychology_appointments a WHERE a.professional_id=p_professional_id
   AND lower(coalesce(a.attendance_status,'')) NOT IN
    ('cancelado','cancelada','remarcado','remarcada')
   AND a.appointment_date<g.end_local AT TIME ZONE 'America/Sao_Paulo'
   AND a.appointment_end>g.start_local AT TIME ZONE 'America/Sao_Paulo'
  )
 AND NOT EXISTS (
    SELECT 1 FROM private.capo_monday_capo_exception_allocations al
    JOIN public.agenda_exceptions ae ON ae.id=al.exception_id
    WHERE al.professional_id=p_professional_id AND al.target_date=p_date
      AND ae.is_active AND ae.exception_type='atendimento_extra'
      AND ae.exception_date=p_date
      AND g.start_local::time<ae.end_time AND g.end_local::time>ae.start_time
  )
 ORDER BY 1;
$function$
;
