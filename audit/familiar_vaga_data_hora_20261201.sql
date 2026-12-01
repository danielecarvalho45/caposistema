CREATE TABLE IF NOT EXISTS private.capo_family_vacancy_notice (
 notification_id uuid PRIMARY KEY REFERENCES public.notifications(id) ON DELETE CASCADE,
 waiting_list_id uuid NOT NULL REFERENCES public.family_psychology_waiting_list(id) ON DELETE CASCADE,
 professional_id uuid NOT NULL REFERENCES public.professionals(id),
 slot_start timestamptz,
 vacancy_date date NOT NULL,
 window_start time,
 window_end time
);
REVOKE ALL ON private.capo_family_vacancy_notice FROM PUBLIC,anon,authenticated;
ALTER TABLE private.capo_family_vacancy_notice ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION private.capo_emit_family_vacancy(p_queue uuid,p_prof uuid,p_date date,p_slot timestamptz,p_from time,p_to time)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public','private' AS $$
DECLARE v_notice uuid; v_name text; v_test boolean;
BEGIN
 SELECT pr.full_name,coalesce(pr.is_homologation_profile,false) INTO v_name,v_test FROM public.professionals pr WHERE pr.id=p_prof AND pr.status='ativo';
 IF v_name IS NULL OR NOT EXISTS(SELECT 1 FROM public.family_psychology_waiting_list q JOIN public.patients p ON p.id=q.source_patient_id WHERE q.id=p_queue AND q.status='waiting' AND coalesce(p.is_test,false)=v_test AND p.status='ativo' AND NOT coalesce(p.deceased,false)) THEN RETURN; END IF;
 INSERT INTO public.notifications(target_role,notification_type,title,message,entity_type,entity_id,patient_id,priority)
 SELECT 'administrativo_operacional','family_waiting_list_vacancy','Vaga disponível — fila de familiares',
 'Psicologia — '||v_name||' — '||to_char(p_date,'DD/MM/YYYY')||CASE WHEN p_slot IS NOT NULL THEN ' às '||to_char(p_slot AT TIME ZONE 'America/Sao_Paulo','HH24:MI') ELSE ' — período '||to_char(p_from,'HH24:MI')||'–'||to_char(p_to,'HH24:MI') END||'. Confira a disponibilidade na fila.',
 'family_psychology_waiting_list',q.id,q.source_patient_id,'alta' FROM public.family_psychology_waiting_list q WHERE q.id=p_queue RETURNING id INTO v_notice;
 INSERT INTO private.capo_family_vacancy_notice VALUES(v_notice,p_queue,p_prof,p_slot,p_date,p_from,p_to);
END; $$;
REVOKE ALL ON FUNCTION private.capo_emit_family_vacancy(uuid,uuid,date,timestamptz,time,time) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.capo_notify_family_queue_vacancy_from_appointment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_candidate_id uuid;
  v_specialty_name text;
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if new.attendance_status is not distinct from old.attendance_status then
    return new;
  end if;

  if lower(coalesce(old.attendance_status,'')) in ('cancelado','remarcado')
     or lower(coalesce(new.attendance_status,'')) not in ('cancelado','remarcado') then
    return new;
  end if;

  if new.specialty_id is null or new.psychology_group_block_id is not null then
    return new;
  end if;

  if not exists(
    select 1
    from public.specialties s
    where s.id=new.specialty_id
      and s.is_active=true
      and lower(btrim(s.name))=lower('Psicologia')
  ) then
    return new;
  end if;

  select q.id
    into v_candidate_id
  from public.family_psychology_waiting_list q
  where q.specialty_id=new.specialty_id
    and q.status='waiting'
    and exists(select 1 from public.patients pt join public.professionals pr on pr.id=new.professional_id where pt.id=q.source_patient_id and coalesce(pt.is_test,false)=coalesce(pr.is_homologation_profile,false) and pt.status='ativo' and not coalesce(pt.deceased,false))
    and public.capo_family_psychology_ineligible_professional(q.family_link_id)
          is distinct from new.professional_id
  order by q.priority,q.entered_at,q.id
  limit 1;

  if v_candidate_id is null then
    return new;
  end if;

  select s.name into v_specialty_name
  from public.specialties s
  where s.id=new.specialty_id;

  perform private.capo_emit_family_vacancy(v_candidate_id,new.professional_id,(new.appointment_date at time zone 'America/Sao_Paulo')::date,new.appointment_date,null,null);

  return new;
end;
$function$;
CREATE OR REPLACE FUNCTION public.capo_notify_waiting_vacancy_from_agenda_exception()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_professional_id uuid;
  v_specialty_id uuid;
  v_specialty_name text;
  v_waiting_id uuid;
  v_family_waiting_id uuid;
begin
  if tg_op <> 'INSERT'
     or new.is_active is distinct from true
     or lower(coalesce(new.exception_type,'')) <> 'atendimento_extra' then
    return new;
  end if;

  select ac.professional_id
    into v_professional_id
  from public.agenda_configs ac
  where ac.id=new.agenda_config_id
    and ac.is_active=true;

  if v_professional_id is null then
    return new;
  end if;

  begin
    v_specialty_id := public.resolve_single_active_professional_specialty(v_professional_id);
  exception
    when others then
      return new;
  end;

  if v_specialty_id is null then
    return new;
  end if;

  select s.name into v_specialty_name
  from public.specialties s
  where s.id=v_specialty_id
    and s.is_active=true;

  select wl.id
    into v_waiting_id
  from public.waiting_list wl
  join public.patients p on p.id=wl.patient_id
  where wl.specialty_id=v_specialty_id
    and wl.status='waiting'
    and p.status='ativo'
    and coalesce(p.deceased,false)=false
  order by wl.priority asc, wl.entered_at asc, wl.id asc
  limit 1;

  if v_waiting_id is not null then
    perform public.capo_criar_notificacao(
      'administrativo_operacional',
      null,
      'waiting_list_vacancy',
      'Vaga disponível na fila',
      'Uma nova vaga foi aberta na especialidade '||
        coalesce(v_specialty_name,'informada')||
        '. Há paciente aguardando na fila.',
      'waiting_list',
      v_waiting_id,
      'alta'
    );
  end if;

  if lower(btrim(coalesce(v_specialty_name,'')))=lower('Psicologia') then
    select q.id
      into v_family_waiting_id
    from public.family_psychology_waiting_list q
    where q.specialty_id=v_specialty_id
      and q.status='waiting'
      and exists(select 1 from public.patients pt join public.professionals pr on pr.id=v_professional_id where pt.id=q.source_patient_id and coalesce(pt.is_test,false)=coalesce(pr.is_homologation_profile,false) and pt.status='ativo' and not coalesce(pt.deceased,false))
      and public.capo_family_psychology_ineligible_professional(q.family_link_id)
            is distinct from v_professional_id
    order by q.priority,q.entered_at,q.id
    limit 1;

    if v_family_waiting_id is not null then
      perform private.capo_emit_family_vacancy(v_family_waiting_id,v_professional_id,new.exception_date,null,new.start_time,new.end_time);
    end if;
  end if;

  return new;
end;
$function$;
CREATE OR REPLACE FUNCTION public.get_family_vacancy_notice_for_interface(p_waiting_list_id uuid,p_notification_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog','public','private','auth' AS $$
DECLARE v record; v_slots jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.has_accepted_current_legal_term(),false) OR NOT (public.has_app_role('administrador') OR public.has_app_role('administrativo_operacional') OR public.has_app_role('coordenador')) THEN RAISE EXCEPTION 'Perfil sem autorização.' USING ERRCODE='42501'; END IF;
 SELECT f.*,pr.full_name INTO v FROM private.capo_family_vacancy_notice f JOIN public.notifications n ON n.id=f.notification_id JOIN public.family_psychology_waiting_list q ON q.id=f.waiting_list_id JOIN public.professionals pr ON pr.id=f.professional_id WHERE f.waiting_list_id=p_waiting_list_id AND (p_notification_id IS NULL OR f.notification_id=p_notification_id) AND n.resolved_at IS NULL AND q.status='waiting' AND public.capo_patient_visible_in_current_context(q.source_patient_id) AND private.capo_professional_visible_in_current_context(f.professional_id) AND public.capo_family_psychology_ineligible_professional(q.family_link_id) IS DISTINCT FROM f.professional_id ORDER BY n.created_at DESC LIMIT 1;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF v.vacancy_date<(now() at time zone 'America/Sao_Paulo')::date THEN RETURN jsonb_build_object('status','unavailable','professional_name',v.full_name); END IF;
 SELECT coalesce(jsonb_agg(s.slot_start ORDER BY s.slot_start),'[]'::jsonb) INTO v_slots FROM public.get_available_appointment_slots(v.professional_id,v.vacancy_date) s WHERE (v.slot_start IS NOT NULL AND s.slot_start=v.slot_start OR v.slot_start IS NULL AND s.slot_time>=v.window_start AND (s.slot_end AT TIME ZONE 'America/Sao_Paulo')::time<=v.window_end) AND s.slot_start>now();
 RETURN jsonb_build_object('status',CASE WHEN jsonb_array_length(v_slots)>0 THEN 'available' ELSE 'unavailable' END,'professional_name',v.full_name,'vacancy_date',v.vacancy_date,'slots',v_slots);
END; $$;
REVOKE ALL ON FUNCTION public.get_family_vacancy_notice_for_interface(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_family_vacancy_notice_for_interface(uuid,uuid) TO authenticated;
