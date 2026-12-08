-- CAPO: intervalos de cafe/alimentacao nao conflitam com bloqueios operacionais pontuais.
-- Preserva regras de grupo, consultas afetadas, substituicao de bloqueio geral e ACL.
CREATE OR REPLACE FUNCTION public.create_agenda_block_for_interface(p_agenda_config_id uuid, p_weekday integer, p_specific_date date, p_start_time time without time zone, p_end_time time without time zone, p_block_type text, p_description text DEFAULT NULL::text, p_confirm_overlap boolean DEFAULT false, p_confirm_affected boolean DEFAULT false, p_reschedule_instructions text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_professional_id uuid; v_caller_professional_id uuid; v_overlap_count integer; v_affected_count integer:=0; v_id uuid; v_is_admin boolean;
begin
  if auth.uid() is null then raise exception 'Sessão inválida.'; end if;
  if not coalesce(public.has_accepted_current_legal_term(),false) then raise exception 'Aceite do termo vigente obrigatório.' using errcode='42501'; end if;
  select public.capo_effective_professional_id() into v_caller_professional_id from public.user_accounts ua where ua.auth_user_id=auth.uid() and ua.is_active=true limit 1;
  if not found then raise exception 'Conta ativa não localizada.'; end if;
  select ac.professional_id into v_professional_id from public.agenda_configs ac where ac.id=p_agenda_config_id and ac.is_active=true;
  if not found then raise exception 'Configuração ativa não localizada.'; end if;
  if not private.capo_professional_visible_in_current_context(v_professional_id) then
    raise exception 'Profissional fora do ambiente autorizado.' using errcode='42501';
  end if;
  v_is_admin:=public.has_app_role('administrador');
  if p_weekday is not null and not v_is_admin then raise exception 'Bloqueio recorrente é alteração estrutural e deve ser solicitado à Coordenação.' using errcode='42501'; end if;
  if p_specific_date is not null and not v_is_admin and v_professional_id is distinct from v_caller_professional_id then raise exception 'Acesso permitido somente à própria agenda.'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_agenda_config_id::text,0));
  if p_block_type not in ('intervalo','atividade','bloqueio','reuniao','relatorio','alimentacao','outro') then raise exception 'Tipo de bloqueio inválido.'; end if;
  if (p_weekday is null)=(p_specific_date is null) then raise exception 'Informe somente um dia da semana ou uma data específica.'; end if;
  if p_start_time is null or p_end_time is null or p_end_time<=p_start_time then raise exception 'Horário do bloqueio inválido.'; end if;
  if p_block_type='outro' and length(btrim(coalesce(p_description,'')))=0 then raise exception 'Descreva o bloqueio do tipo outro.'; end if;
  select count(*) into v_overlap_count from public.agenda_blocks ab where ab.agenda_config_id=p_agenda_config_id and ab.is_active=true and ab.weekday is not distinct from p_weekday and ab.specific_date is not distinct from p_specific_date and ab.start_time<p_end_time and ab.end_time>p_start_time
    and not (p_specific_date is not null and p_block_type in ('bloqueio','reuniao','atividade','relatorio') and ab.block_type in ('intervalo','alimentacao'));
  if v_overlap_count>0 and not p_confirm_overlap then return jsonb_build_object('success',false,'requires_overlap_confirmation',true,'message','Já existe bloqueio nesse período. Confirme para manter os dois registros.'); end if;
  if p_specific_date is not null then select count(*) into v_affected_count from public.patient_appointments pa where pa.professional_id=v_professional_id and (pa.appointment_date at time zone 'America/Sao_Paulo')::date=p_specific_date and (pa.appointment_date at time zone 'America/Sao_Paulo')::time<p_end_time and (pa.appointment_end at time zone 'America/Sao_Paulo')::time>p_start_time and lower(coalesce(pa.attendance_status,'agendado')) not in ('cancelado','remarcado'); end if;
  -- Uma justificativa não substitui o remanejamento efetivo.
  -- Considerar consultas oncológicas e de familiares da Psicologia.
  select count(*) into v_affected_count
  from (
    select pa.appointment_date, pa.appointment_end
      from public.patient_appointments pa
     where pa.professional_id=v_professional_id
       and lower(coalesce(pa.attendance_status,'agendado')) not in ('cancelado','cancelada','remarcado','remarcada')
    union all
    select fa.appointment_date, fa.appointment_end
      from public.family_psychology_appointments fa
     where fa.professional_id=v_professional_id
       and lower(coalesce(fa.attendance_status,'agendado')) not in ('cancelado','cancelada','remarcado','remarcada')
  ) booked
  where (
      p_specific_date is not null
      and (booked.appointment_date at time zone 'America/Sao_Paulo')::date=p_specific_date
      or p_weekday is not null
      and booked.appointment_date>=clock_timestamp()
      and extract(dow from booked.appointment_date at time zone 'America/Sao_Paulo')::integer=p_weekday
    )
    and (booked.appointment_date at time zone 'America/Sao_Paulo')::time<p_end_time
    and (booked.appointment_end at time zone 'America/Sao_Paulo')::time>p_start_time;
  if v_affected_count>0 then
    return jsonb_build_object(
      'success',false,'requires_remanejamento',true,
      'requires_affected_confirmation',false,
      'affected_appointments',v_affected_count,
      'message','Bloqueio não aplicado. Remaneje todas as consultas afetadas na agenda oficial antes de tentar novamente.'
    );
  end if;
  insert into public.agenda_blocks(agenda_config_id,weekday,specific_date,start_time,end_time,block_type,description,is_active,reschedule_instructions,requires_admin_action,admin_action_status,updated_at)
  values(p_agenda_config_id,p_weekday,p_specific_date,p_start_time,p_end_time,p_block_type,nullif(btrim(p_description),''),true,nullif(btrim(p_reschedule_instructions),''),v_affected_count>0,case when v_affected_count>0 then 'aguardando' else 'nao_necessaria' end,clock_timestamp()) returning id into v_id;
  return jsonb_build_object('success',true,'block_id',v_id,'affected_appointments',v_affected_count,'message','Bloqueio registrado com sucesso.');
end;
$function$
;
CREATE OR REPLACE FUNCTION public.create_agenda_period_for_interface(p_professional_id uuid, p_start_date date, p_end_date date, p_start_time time without time zone, p_end_time time without time zone, p_entry_type text, p_description text, p_reschedule_instructions text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
DECLARE
  v_own_professional_id uuid;
  v_is_admin boolean;
  v_plan jsonb := '[]'::jsonb;
  v_row jsonb;
  v_date date;
  v_start time;
  v_end time;
  v_type text;
  v_result jsonb;
  v_count integer := 0;
  v_affected jsonb := '[]'::jsonb;
  v_affected_total integer := 0;
  v_conflicts integer := 0;
  v_config_count integer;
  v_config_id uuid;
  v_replaced_count integer := 0;
  v_replaced_rows integer := 0;
  v_nutrition_temporary boolean := (p_entry_type='horario_provisorio' AND p_professional_id IN ('a15e4860-82be-44cf-965c-2d76fb66c062'::uuid,'e2f9ebf5-8fab-4140-96c7-a5f031efed97'::uuid));
  v_affected_ids jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(), false) THEN
    RAISE EXCEPTION 'Sessão ou termo vigente inválido.' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_accounts WHERE auth_user_id=auth.uid() AND is_active=true) THEN
    RAISE EXCEPTION 'Conta ativa não localizada.' USING ERRCODE='42501';
  END IF;
  SELECT public.capo_effective_professional_id() INTO v_own_professional_id;
  v_is_admin := public.has_app_role('administrador');
  IF NOT (v_is_admin OR (public.has_app_role('profissional') AND v_own_professional_id=p_professional_id)) THEN
    RAISE EXCEPTION 'Sem autorização para alterar esta agenda.' USING ERRCODE='42501';
  END IF;
  IF p_professional_id IS NULL OR p_start_date IS NULL OR p_end_date IS NULL
      OR p_end_date<p_start_date OR p_end_date-p_start_date>366 THEN
    RAISE EXCEPTION 'Informe datas válidas, em um período máximo de 367 dias.' USING ERRCODE='22023';
  END IF;
  IF p_start_time IS NULL OR p_end_time IS NULL OR p_end_time<=p_start_time THEN
    RAISE EXCEPTION 'Período de horário inválido.' USING ERRCODE='22023';
  END IF;
  IF length(btrim(coalesce(p_description,'')))<5 THEN
    RAISE EXCEPTION 'A justificativa operacional deve ter ao menos cinco caracteres.' USING ERRCODE='22023';
  END IF;
  IF p_entry_type NOT IN ('bloqueio','alimentacao','intervalo','reuniao','atividade','relatorio',
                          'excecao','horario_provisorio','urgencia') THEN
    RAISE EXCEPTION 'Tipo de ajuste inválido.' USING ERRCODE='22023';
  END IF;

  if not private.capo_professional_visible_in_current_context(p_professional_id) then
    raise exception 'Profissional fora do ambiente autorizado.' using errcode='42501';
  end if;

  -- Serialização por profissional: planejamento e gravação no mesmo comando.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('agenda-period:' || p_professional_id::text,0));

  -- Seleção automática de configurações efetivas, respeitando dias semanais e vigências.
  FOR v_date IN SELECT gs::date FROM pg_catalog.generate_series(p_start_date::timestamp,p_end_date::timestamp,interval '1 day') AS gs LOOP
    -- Pontual: interseção com as janelas oficiais efetivas, inclusive data extra.
    IF p_entry_type NOT IN ('excecao','horario_provisorio','urgencia') THEN
      FOR v_config_id,v_start,v_end IN
        SELECT w.config_id,greatest(w.window_start,p_start_time),least(w.window_end,p_end_time)
        FROM private.capo_agenda_effective_windows(p_professional_id,v_date) w
        WHERE w.window_start<p_end_time AND w.window_end>p_start_time
        ORDER BY w.window_start,w.config_id
      LOOP
        v_plan:=v_plan||jsonb_build_array(jsonb_build_object('config_id',v_config_id,'date',v_date,'start',v_start,'end',v_end));
      END LOOP;
      CONTINUE;
    END IF;
    SELECT count(*) INTO v_config_count FROM public.agenda_configs ac
      JOIN public.agenda_weekdays aw ON aw.agenda_config_id=ac.id AND aw.is_active
      WHERE ac.professional_id=p_professional_id AND ac.is_active
        AND ac.start_date<=v_date AND (ac.end_date IS NULL OR ac.end_date>=v_date)
        AND aw.weekday=extract(dow from v_date)::integer
        AND (p_entry_type IN ('excecao','horario_provisorio','urgencia')
             OR (ac.start_time<p_end_time AND ac.end_time>p_start_time));
    IF v_config_count>1 AND p_entry_type IN ('excecao','horario_provisorio','urgencia') THEN
      RETURN jsonb_build_object('success',false,'requires_configuration_review',true,
        'message','Há mais de uma grade vigente para '||to_char(v_date,'DD/MM/YYYY')||
        '. Ajustes excepcionais de horário exigem revisão específica para evitar substituir grades simultâneas.');
    END IF;
    FOR v_config_id,v_start,v_end IN
      SELECT ac.id,
          CASE WHEN p_entry_type IN ('excecao','horario_provisorio','urgencia') THEN p_start_time
               ELSE greatest(ac.start_time,p_start_time) END,
          CASE WHEN p_entry_type IN ('excecao','horario_provisorio','urgencia') THEN p_end_time
               ELSE least(ac.end_time,p_end_time) END
      FROM public.agenda_configs ac
      JOIN public.agenda_weekdays aw ON aw.agenda_config_id=ac.id AND aw.is_active
      WHERE ac.professional_id=p_professional_id AND ac.is_active
        AND ac.start_date<=v_date AND (ac.end_date IS NULL OR ac.end_date>=v_date)
        AND aw.weekday=extract(dow from v_date)::integer
        AND (p_entry_type IN ('excecao','horario_provisorio','urgencia')
             OR (ac.start_time<p_end_time AND ac.end_time>p_start_time))
      ORDER BY ac.start_date DESC, ac.created_at DESC, ac.id
    LOOP
      v_plan := v_plan || jsonb_build_array(jsonb_build_object(
        'config_id',v_config_id,'date',v_date,'start',v_start,'end',v_end));
    END LOOP;
  END LOOP;
  IF jsonb_array_length(v_plan)=0 THEN
    RETURN jsonb_build_object('success',false,'message',
      'Nenhum dia e horário de atendimento do profissional corresponde ao período informado.');
  END IF;

  -- Grades simultâneas não podem gerar bloqueios duplicados.
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(v_plan) a
    JOIN jsonb_array_elements(v_plan) b
      ON a.value->>'date'=b.value->>'date'
     AND a.value->>'config_id'<>b.value->>'config_id'
     AND (a.value->>'start')::time<(b.value->>'end')::time
     AND (a.value->>'end')::time>(b.value->>'start')::time
  ) THEN
    RETURN jsonb_build_object('success',false,'requires_configuration_review',true,
      'message','Há grades simultâneas com horários sobrepostos. Revise os padrões; nenhuma data foi gravada.');
  END IF;

  -- Confere TODAS as ocorrências ANTES de gravar qualquer uma.
  FOR v_row IN SELECT value FROM jsonb_array_elements(v_plan) LOOP
    v_date := (v_row->>'date')::date;
    v_config_id := (v_row->>'config_id')::uuid;
    v_start := (v_row->>'start')::time;
    v_end := (v_row->>'end')::time;
    SELECT count(*) INTO v_conflicts
    FROM public.agenda_blocks ab JOIN public.agenda_configs ac ON ac.id=ab.agenda_config_id
    WHERE ac.professional_id=p_professional_id AND ac.is_active=true AND ab.is_active
      AND ac.start_date<=v_date AND (ac.end_date IS NULL OR ac.end_date>=v_date)
      AND (ab.specific_date=v_date OR (ab.specific_date IS NULL AND ab.weekday=extract(dow from v_date)::integer))
      AND NOT (p_entry_type IN ('bloqueio','reuniao','atividade','relatorio') AND ab.block_type IN ('intervalo','alimentacao'))
      AND ab.start_time<v_end AND ab.end_time>v_start
      AND NOT (ab.specific_date IS NULL AND EXISTS(SELECT 1 FROM public.agenda_exceptions ae WHERE ae.agenda_config_id=ab.agenda_config_id AND ae.exception_date=v_date AND ae.is_active AND ((ab.block_type='intervalo' AND ae.replace_coffee) OR (ab.block_type='alimentacao' AND ae.replace_lunch))))
       AND NOT (v_nutrition_temporary AND ab.agenda_config_id=v_config_id AND ab.specific_date IS NULL AND ab.block_type IN ('intervalo','alimentacao','estudo_caso','atendimento_online','rotina_administrativa'))
       AND NOT (p_entry_type='bloqueio' AND (
         ab.block_type IN ('intervalo','alimentacao','estudo_caso','atendimento_online','rotina_administrativa')
         OR (ab.block_type='bloqueio' AND ab.specific_date=v_date)
         OR EXISTS (
           SELECT 1 FROM public.psychology_group_schedule_blocks gr
           WHERE gr.agenda_block_id=ab.id AND gr.is_active=true
         )
       ));
    IF v_conflicts>0 THEN
      RETURN jsonb_build_object('success',false,'requires_overlap_review',true,
       'message','Existe outro bloqueio incompatível com o período em '||
          to_char(v_date,'DD/MM/YYYY')||'. Nenhum dia foi gravado.');
    END IF;
    IF p_entry_type IN ('excecao','horario_provisorio','urgencia') THEN
      SELECT count(*) INTO v_conflicts FROM public.agenda_exceptions ae
      JOIN public.agenda_configs ac ON ac.id=ae.agenda_config_id
      WHERE ac.professional_id=p_professional_id AND ac.is_active=true AND ae.is_active AND ae.exception_date=v_date
       AND ((ae.start_time IS NULL OR ae.end_time IS NULL) OR
            (ae.start_time<v_end AND ae.end_time>v_start) OR
            (p_entry_type='horario_provisorio' AND ae.exception_type='alteracao_horario'));
      IF v_conflicts>0 THEN
        RETURN jsonb_build_object('success',false,'requires_overlap_review',true,
          'message','Existe uma exceção de agenda em '||to_char(v_date,'DD/MM/YYYY')||
          '. Revise o período; nenhum dia foi gravado.');
      END IF;
    END IF;
    IF v_nutrition_temporary THEN
      -- Reproduce the free segments used by the official slot generator, preserving recurring intervals.
      WITH blockers AS (
        SELECT greatest(ab.start_time,v_start) s,least(ab.end_time,v_end) e
        FROM public.agenda_blocks ab WHERE ab.agenda_config_id=v_config_id AND ab.is_active
          AND (ab.specific_date=v_date OR (ab.specific_date IS NULL AND ab.weekday=extract(dow from v_date)::integer))
          AND ab.start_time<v_end AND ab.end_time>v_start
      ), starts AS (SELECT v_start AS s UNION SELECT e FROM blockers WHERE e<v_end),
      segments AS (
        SELECT st.s,least(v_end,coalesce((SELECT min(b.s) FROM blockers b WHERE b.s>=st.s),v_end)) e
        FROM starts st WHERE NOT EXISTS(SELECT 1 FROM blockers b WHERE st.s>=b.s AND st.s<b.e)
      ), appointments AS (
        SELECT id,appointment_date,appointment_end FROM public.patient_appointments
          WHERE professional_id=p_professional_id AND lower(coalesce(attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
        UNION ALL
        SELECT id,appointment_date,appointment_end FROM public.family_psychology_appointments
          WHERE professional_id=p_professional_id AND lower(coalesce(attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
      )
      SELECT count(*),coalesce(jsonb_agg(a.id),'[]'::jsonb) INTO v_count,v_affected_ids
      FROM appointments a WHERE (a.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date=v_date
        AND NOT EXISTS (
          SELECT 1 FROM segments sg JOIN public.agenda_configs cfg ON cfg.id=v_config_id
          WHERE (a.appointment_date AT TIME ZONE 'America/Sao_Paulo')::time>=sg.s
            AND (a.appointment_end AT TIME ZONE 'America/Sao_Paulo')::date=v_date
            AND (a.appointment_end AT TIME ZONE 'America/Sao_Paulo')::time<=sg.e
            AND mod(extract(epoch FROM ((a.appointment_date AT TIME ZONE 'America/Sao_Paulo')::time-sg.s))::bigint,cfg.appointment_duration_minutes*60)=0
        );
      IF v_count>0 THEN
        v_affected_total:=v_affected_total+v_count;
        v_affected:=v_affected || jsonb_build_array(jsonb_build_object('date',v_date,'count',v_count,'config_id',v_config_id,'start_time','00:00','end_time','23:59:59','appointment_ids',v_affected_ids));
      END IF;
    ELSIF p_entry_type <> 'urgencia' THEN
      SELECT count(*) INTO v_count FROM (
        SELECT pa.appointment_date,pa.appointment_end
          FROM public.patient_appointments pa
         WHERE pa.professional_id=p_professional_id
           AND lower(coalesce(pa.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
        UNION ALL
        SELECT fa.appointment_date,fa.appointment_end
          FROM public.family_psychology_appointments fa
         WHERE fa.professional_id=p_professional_id
           AND lower(coalesce(fa.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')
      ) ap
      WHERE (ap.appointment_date AT TIME ZONE 'America/Sao_Paulo')::date=v_date
        AND (
          (ap.appointment_date AT TIME ZONE 'America/Sao_Paulo')::time<v_end
          AND (ap.appointment_end AT TIME ZONE 'America/Sao_Paulo')::time>v_start
          OR (p_entry_type='horario_provisorio')
        );
      IF v_count>0 THEN
        v_affected_total:=v_affected_total+v_count;
        v_affected:=v_affected || jsonb_build_array(jsonb_build_object('date',v_date,'count',v_count,'config_id',v_config_id,'start_time',v_start,'end_time',v_end));
      END IF;
    END IF;
  END LOOP;
  IF v_affected_total>0 THEN
    RETURN jsonb_build_object('success',false,'requires_remanejamento',true,
      'affected_appointments',v_affected_total,'affected_dates',v_affected,
      'message','Nenhum bloqueio foi gravado. Remaneje todas as consultas afetadas antes de aplicar o período.');
  END IF;

  -- Substitui de uma vez os bloqueios gerais pontuais anteriores nas datas
  -- planejadas, antes de criar as novas ocorrências. Preserva histórico inativo.
  -- Uma falha em qualquer gravação faz rollback também destas desativações.
  IF p_entry_type='bloqueio' THEN
    UPDATE public.agenda_blocks ab
       SET is_active=false,updated_at=clock_timestamp()
      FROM public.agenda_configs ac
     WHERE ac.id=ab.agenda_config_id
       AND ac.professional_id=p_professional_id
       AND ab.is_active=true AND ab.block_type='bloqueio'
       AND ab.specific_date IN (
         SELECT DISTINCT (planned.value->>'date')::date
         FROM jsonb_array_elements(v_plan) planned
       );
    GET DIAGNOSTICS v_replaced_rows = ROW_COUNT;
    v_replaced_count:=v_replaced_rows;
  END IF;

  -- Reutiliza as RPCs tradicionais, numa só transação; qualquer falha cancela TODAS.
  v_count:=0;
  FOR v_row IN SELECT value FROM jsonb_array_elements(v_plan) LOOP
    v_config_id := (v_row->>'config_id')::uuid;
    v_date := (v_row->>'date')::date;
    v_start := (v_row->>'start')::time;
    v_end := (v_row->>'end')::time;
    IF p_entry_type IN ('excecao','horario_provisorio','urgencia') THEN
      v_type := CASE p_entry_type WHEN 'horario_provisorio' THEN 'alteracao_horario'
           WHEN 'urgencia' THEN 'atendimento_extra' ELSE 'bloqueio' END;
      v_result := public.create_agenda_exception_for_interface(v_config_id,v_date,v_type,
                v_start,v_end,p_description,false);
    ELSE
      v_result := public.create_agenda_block_for_interface(v_config_id,NULL,v_date,
        v_start,v_end,p_entry_type,p_description,(p_entry_type='bloqueio'),false,p_reschedule_instructions);
    END IF;
    IF coalesce((v_result->>'success')::boolean,false) IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Alteração integral cancelada em %: %',v_date,
        coalesce(v_result->>'message','Conflito de gravação');
    END IF;
    v_count:=v_count+1;
  END LOOP;
  RETURN jsonb_build_object('success',true,'created_count',v_count,
     'replaced_count',v_replaced_count,
     'message','Alterações registradas nas datas válidas da agenda. Dias sem atendimento foram ignorados.');
END;
$function$
;
-- Classificacao canonica do intervalo recorrente de quarta-feira ja identificado na auditoria de 07/12.
DO $capo$ BEGIN
 UPDATE public.agenda_blocks SET block_type='intervalo',updated_at=clock_timestamp() WHERE id='2123789e-c7e8-40d5-bb10-56c53f35ea7a'::uuid AND is_active AND specific_date IS NULL AND weekday=3 AND block_type='outro' AND description='Café / estudo' AND start_time='15:00' AND end_time='15:30' AND NOT EXISTS(SELECT 1 FROM public.psychology_group_schedule_blocks g WHERE g.agenda_block_id=agenda_blocks.id AND g.is_active);
 IF NOT FOUND THEN RAISE EXCEPTION 'Intervalo previamente identificado mudou; revisar'; END IF;
END $capo$;
