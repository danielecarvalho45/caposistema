CREATE OR REPLACE FUNCTION private.capo_homolog_request_feedback_visible(p_type text,p_entity_type text,p_entity_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog','public','auth' AS $$
 SELECT CASE WHEN p_entity_type IN ('administrative_request','administrative_requests') AND p_type IN ('administrative_request_started','administrative_request_update','administrative_request_returned','administrative_request_completed','administrative_request_refused','administrative_request_cancelled') AND EXISTS(SELECT 1 FROM public.administrative_requests ar JOIN public.professionals pr ON pr.id=ar.requesting_professional_id WHERE ar.id=p_entity_id AND pr.is_homologation_profile)
 THEN EXISTS(SELECT 1 FROM public.administrative_requests ar JOIN public.user_accounts ua ON ua.auth_user_id=auth.uid() AND ua.is_active AND ua.is_homologation_account JOIN public.homologation_contexts hc ON hc.actor_account_id=ua.id AND hc.is_enabled AND hc.simulated_professional_id=ar.requesting_professional_id JOIN public.app_roles rol ON rol.id=hc.simulated_role_id AND rol.is_active AND rol.code='profissional' WHERE ar.id=p_entity_id)
 ELSE true END;
$$;
REVOKE ALL ON FUNCTION private.capo_homolog_request_feedback_visible(text,text,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.get_my_notifications_by_category_for_interface(p_category text DEFAULT 'general'::text, p_state text DEFAULT 'unread'::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS TABLE(notification_id uuid, notification_type text, title text, message text, priority text, status text, patient_id uuid, entity_type text, entity_id uuid, created_at timestamp with time zone, read_at timestamp with time zone, resolved_at timestamp with time zone, total_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'private', 'pg_temp'
AS $function$
declare
  v_account_id uuid;
  v_roles text[];
  v_limit integer;
  v_offset integer;
  v_is_homologation boolean := false;
  v_simulated_role text;
  v_state text := lower(btrim(coalesce(p_state,'unread')));
  v_category text := lower(btrim(coalesce(p_category,'general')));
begin
  if auth.uid() is null then
    raise exception 'Sessão não autenticada.' using errcode='42501';
  end if;
  if not public.has_accepted_current_legal_term() then
    raise exception 'Aceite do termo vigente obrigatório.' using errcode='42501';
  end if;

  select ua.id,coalesce(ua.is_homologation_account,false)
    into v_account_id,v_is_homologation
  from public.user_accounts ua
  where ua.auth_user_id=auth.uid() and ua.is_active=true
  limit 1;

  if v_account_id is null then
    raise exception 'Conta inexistente ou inativa.' using errcode='42501';
  end if;

  select coalesce(array_agg(distinct lower(trim(ar.code))),array[]::text[])
    into v_roles
  from public.user_roles ur
  join public.app_roles ar on ar.id=ur.role_id
  where ur.user_account_id=v_account_id
    and ar.is_active=true;

  if v_is_homologation then
    select lower(trim(ar.code))
      into v_simulated_role
    from public.homologation_contexts hc
    join public.app_roles ar on ar.id=hc.simulated_role_id and ar.is_active=true
    where hc.actor_account_id=v_account_id
      and hc.is_enabled=true
    limit 1;

    if v_simulated_role is not null
       and not (v_simulated_role=any(v_roles)) then
      v_roles:=array_append(v_roles,v_simulated_role);
    end if;
  end if;

  if v_category not in ('general','confirmations') then
    raise exception 'Categoria de notificações inválida.' using errcode='22023';
  end if;
  if v_state not in ('unread','read','resolved','all') then
    raise exception 'Filtro de notificações inválido.' using errcode='22023';
  end if;

  v_limit:=least(greatest(coalesce(p_limit,20),1),100);
  v_offset:=greatest(coalesce(p_offset,0),0);

  return query
  with scoped as (
    select
      n.*,
      private.capo_notification_patient_id(
        n.patient_id,n.entity_type,n.entity_id
      ) as effective_patient_id
    from public.notifications n
  ),
  authorized_notifications as (
    select n.*
    from scoped n
    where (n.entity_type is distinct from 'technical_support_requests' or private.capo_support_ticket_visible_in_context(n.entity_id))
      and (
      (
        n.effective_patient_id is not null
        and public.capo_patient_visible_in_current_context(n.effective_patient_id)
      )
      or (
        n.effective_patient_id is null and (n.entity_type not in ('administrative_request','administrative_requests') or n.entity_type is null or private.capo_request_visible_in_context(n.entity_id))
        and (
          (not v_is_homologation or (n.entity_type in ('administrative_request','administrative_requests') and private.capo_request_visible_in_context(n.entity_id)))
          or n.user_id=auth.uid()
          or (lower(trim(coalesce(n.target_role,'')))='administrador_tecnico'
              and n.entity_type='technical_support_requests'
              and private.capo_support_ticket_visible_in_context(n.entity_id))
        )
      )
    )
      -- Avisos individuais pertencem exclusivamente ao destinatário, mesmo quando o leitor é Gestor/Titular.
      and (n.user_id is null or n.user_id=auth.uid())
      and private.capo_homolog_request_feedback_visible(n.notification_type,n.entity_type,n.entity_id)
      and not (
        n.notification_type = 'patient_death'
        and n.entity_type in ('patients','patient')
        and exists (
          select 1
          from public.patients pd
          join public.user_accounts registrar on registrar.id = pd.death_recorded_by
          where pd.id = n.entity_id
            and registrar.auth_user_id = auth.uid()
        )
      )
      and (
        n.user_id=auth.uid()
        or lower(trim(n.target_role))=any(v_roles)
        or (
          lower(trim(n.target_role))='profissional'
          and exists(
            select 1 from unnest(v_roles) role_code
            where role_code not in (
              'administrador','administrativo_operacional',
              'coordenador','administrador_tecnico'
            )
          )
        )
        or 'administrador'=any(v_roles)
      )
      and (
        (v_category='confirmations' and n.notification_type in
          ('appointment_confirmation_unanswered','appointment_patient_reschedule'))
        or (v_category='general' and n.notification_type not in
          ('appointment_confirmation_unanswered','appointment_patient_reschedule'))
      )
      and (
        (v_state='unread' and n.resolved_at is null and n.read_at is null)
        or (v_state='read' and n.resolved_at is null and n.read_at is not null)
        or (v_state='resolved' and n.resolved_at is not null)
        or v_state='all'
      )
  )
  select
    n.id,n.notification_type,n.title,n.message,n.priority,n.status,
    n.patient_id,n.entity_type,n.entity_id,n.created_at,n.read_at,n.resolved_at,
    count(*) over()::bigint
  from authorized_notifications n
  order by
    case lower(coalesce(n.priority,'normal'))
      when 'urgente' then 1
      when 'alta' then 2
      when 'normal' then 3
      when 'baixa' then 4
      else 5
    end,
    n.created_at desc
  limit v_limit offset v_offset;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_notifications_by_state_for_interface(p_state text DEFAULT 'unread'::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS TABLE(notification_id uuid, notification_type text, title text, message text, priority text, status text, patient_id uuid, entity_type text, entity_id uuid, created_at timestamp with time zone, read_at timestamp with time zone, resolved_at timestamp with time zone, total_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'private', 'pg_temp'
AS $function$
declare
  v_account_id uuid;
  v_roles text[];
  v_limit integer;
  v_offset integer;
  v_is_homologation boolean := false;
  v_simulated_role text;
  v_state text := lower(btrim(coalesce(p_state,'unread')));
begin
  if auth.uid() is null then
    raise exception 'Sessão não autenticada.' using errcode='42501';
  end if;
  if not public.has_accepted_current_legal_term() then
    raise exception 'Aceite do termo vigente obrigatório.' using errcode='42501';
  end if;

  select ua.id,coalesce(ua.is_homologation_account,false)
    into v_account_id,v_is_homologation
  from public.user_accounts ua
  where ua.auth_user_id=auth.uid() and ua.is_active=true
  limit 1;

  if v_account_id is null then
    raise exception 'Conta inexistente ou inativa.' using errcode='42501';
  end if;

  select coalesce(array_agg(distinct lower(trim(ar.code))),array[]::text[])
    into v_roles
  from public.user_roles ur
  join public.app_roles ar on ar.id=ur.role_id
  where ur.user_account_id=v_account_id
    and ar.is_active=true;

  if v_is_homologation then
    select lower(trim(ar.code))
      into v_simulated_role
    from public.homologation_contexts hc
    join public.app_roles ar on ar.id=hc.simulated_role_id and ar.is_active=true
    where hc.actor_account_id=v_account_id
      and hc.is_enabled=true
    limit 1;

    if v_simulated_role is not null
       and not (v_simulated_role=any(v_roles)) then
      v_roles:=array_append(v_roles,v_simulated_role);
    end if;
  end if;

  if v_state not in ('unread','read','resolved','all') then
    raise exception 'Filtro de notificações inválido.' using errcode='22023';
  end if;

  v_limit:=least(greatest(coalesce(p_limit,20),1),100);
  v_offset:=greatest(coalesce(p_offset,0),0);

  return query
  with scoped as (
    select
      n.*,
      private.capo_notification_patient_id(
        n.patient_id,n.entity_type,n.entity_id
      ) as effective_patient_id
    from public.notifications n
  ),
  authorized_notifications as (
    select n.*
    from scoped n
    where (n.entity_type is distinct from 'technical_support_requests' or private.capo_support_ticket_visible_in_context(n.entity_id))
      and (
      (
        n.effective_patient_id is not null
        and public.capo_patient_visible_in_current_context(n.effective_patient_id)
      )
      or (
        n.effective_patient_id is null and (n.entity_type not in ('administrative_request','administrative_requests') or n.entity_type is null or private.capo_request_visible_in_context(n.entity_id))
        and (
          (not v_is_homologation or (n.entity_type in ('administrative_request','administrative_requests') and private.capo_request_visible_in_context(n.entity_id)))
          or n.user_id=auth.uid()
          or (lower(trim(coalesce(n.target_role,'')))='administrador_tecnico'
              and n.entity_type='technical_support_requests'
              and private.capo_support_ticket_visible_in_context(n.entity_id))
        )
      )
    )
      -- Avisos individuais pertencem exclusivamente ao destinatário, mesmo quando o leitor é Gestor/Titular.
      and (n.user_id is null or n.user_id=auth.uid())
      and private.capo_homolog_request_feedback_visible(n.notification_type,n.entity_type,n.entity_id)
      and not (
        n.notification_type = 'patient_death'
        and n.entity_type in ('patients','patient')
        and exists (
          select 1
          from public.patients pd
          join public.user_accounts registrar on registrar.id = pd.death_recorded_by
          where pd.id = n.entity_id
            and registrar.auth_user_id = auth.uid()
        )
      )
      and (
        n.user_id=auth.uid()
        or lower(trim(n.target_role))=any(v_roles)
        or (
          lower(trim(n.target_role))='profissional'
          and exists(
            select 1 from unnest(v_roles) role_code
            where role_code not in (
              'administrador','administrativo_operacional',
              'coordenador','administrador_tecnico'
            )
          )
        )
        or 'administrador'=any(v_roles)
      )
      and (
        (v_state='unread' and n.resolved_at is null and n.read_at is null)
        or (v_state='read' and n.resolved_at is null and n.read_at is not null)
        or (v_state='resolved' and n.resolved_at is not null)
        or v_state='all'
      )
  )
  select
    n.id,n.notification_type,n.title,n.message,n.priority,n.status,
    n.patient_id,n.entity_type,n.entity_id,n.created_at,n.read_at,n.resolved_at,
    count(*) over()::bigint
  from authorized_notifications n
  order by
    case lower(coalesce(n.priority,'normal'))
      when 'urgente' then 1
      when 'alta' then 2
      when 'normal' then 3
      when 'baixa' then 4
      else 5
    end,
    n.created_at desc
  limit v_limit offset v_offset;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_notifications_for_interface(p_only_unread boolean DEFAULT false, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS TABLE(notification_id uuid, notification_type text, title text, message text, priority text, status text, patient_id uuid, entity_type text, entity_id uuid, created_at timestamp with time zone, read_at timestamp with time zone, resolved_at timestamp with time zone, total_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'private', 'pg_temp'
AS $function$
declare
  v_account_id uuid;
  v_roles text[];
  v_limit integer;
  v_offset integer;
  v_is_homologation boolean := false;
  v_simulated_role text;
begin
  if auth.uid() is null then
    raise exception 'Sessão não autenticada.' using errcode='42501';
  end if;
  if not public.has_accepted_current_legal_term() then
    raise exception 'Aceite do termo vigente obrigatório.' using errcode='42501';
  end if;

  select ua.id,coalesce(ua.is_homologation_account,false)
    into v_account_id,v_is_homologation
  from public.user_accounts ua
  where ua.auth_user_id=auth.uid() and ua.is_active=true
  limit 1;

  if v_account_id is null then
    raise exception 'Conta inexistente ou inativa.' using errcode='42501';
  end if;

  select coalesce(array_agg(distinct lower(trim(ar.code))),array[]::text[])
    into v_roles
  from public.user_roles ur
  join public.app_roles ar on ar.id=ur.role_id
  where ur.user_account_id=v_account_id
    and ar.is_active=true;

  if v_is_homologation then
    select lower(trim(ar.code))
      into v_simulated_role
    from public.homologation_contexts hc
    join public.app_roles ar on ar.id=hc.simulated_role_id and ar.is_active=true
    where hc.actor_account_id=v_account_id
      and hc.is_enabled=true
    limit 1;

    if v_simulated_role is not null
       and not (v_simulated_role=any(v_roles)) then
      v_roles:=array_append(v_roles,v_simulated_role);
    end if;
  end if;

  v_limit:=least(greatest(coalesce(p_limit,20),1),100);
  v_offset:=greatest(coalesce(p_offset,0),0);

  return query
  with scoped as (
    select
      n.*,
      private.capo_notification_patient_id(
        n.patient_id,n.entity_type,n.entity_id
      ) as effective_patient_id
    from public.notifications n
  ),
  authorized_notifications as (
    select n.*
    from scoped n
    where (n.entity_type is distinct from 'technical_support_requests' or private.capo_support_ticket_visible_in_context(n.entity_id))
      and (
      (
        n.effective_patient_id is not null
        and public.capo_patient_visible_in_current_context(n.effective_patient_id)
      )
      or (
        n.effective_patient_id is null and (n.entity_type not in ('administrative_request','administrative_requests') or n.entity_type is null or private.capo_request_visible_in_context(n.entity_id))
        and (
          (not v_is_homologation or (n.entity_type in ('administrative_request','administrative_requests') and private.capo_request_visible_in_context(n.entity_id)))
          or n.user_id=auth.uid()
          or (lower(trim(coalesce(n.target_role,'')))='administrador_tecnico'
              and n.entity_type='technical_support_requests'
              and private.capo_support_ticket_visible_in_context(n.entity_id))
        )
      )
    )
      -- Avisos individuais pertencem exclusivamente ao destinatário, mesmo quando o leitor é Gestor/Titular.
      and (n.user_id is null or n.user_id=auth.uid())
      and private.capo_homolog_request_feedback_visible(n.notification_type,n.entity_type,n.entity_id)
      and not (
        n.notification_type = 'patient_death'
        and n.entity_type in ('patients','patient')
        and exists (
          select 1
          from public.patients pd
          join public.user_accounts registrar on registrar.id = pd.death_recorded_by
          where pd.id = n.entity_id
            and registrar.auth_user_id = auth.uid()
        )
      )
      and (
        n.user_id=auth.uid()
        or lower(trim(n.target_role))=any(v_roles)
        or (
          lower(trim(n.target_role))='profissional'
          and exists(
            select 1 from unnest(v_roles) role_code
            where role_code not in (
              'administrador','administrativo_operacional',
              'coordenador','administrador_tecnico'
            )
          )
        )
        or 'administrador'=any(v_roles)
      )
      and n.resolved_at is null
      and (
        not coalesce(p_only_unread,false)
        or n.read_at is null
      )
  )
  select
    n.id,n.notification_type,n.title,n.message,n.priority,n.status,
    n.patient_id,n.entity_type,n.entity_id,n.created_at,n.read_at,n.resolved_at,
    count(*) over()::bigint
  from authorized_notifications n
  order by
    case lower(coalesce(n.priority,'normal'))
      when 'urgente' then 1
      when 'alta' then 2
      when 'normal' then 3
      when 'baixa' then 4
      else 5
    end,
    n.created_at desc
  limit v_limit offset v_offset;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_admin_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_account_id uuid;
  v_actor_role text;
  v_requester_auth_user_id uuid;
  v_notification_type text;
  v_title text;
  v_message text;
begin
  select ua.id
    into v_account_id
  from public.user_accounts ua
  where ua.auth_user_id=auth.uid()
    and ua.is_active=true
  limit 1;

  select ar.code
    into v_actor_role
  from public.user_roles ur
  join public.app_roles ar on ar.id=ur.role_id
  where ur.user_account_id=v_account_id
  order by ur.is_primary desc,ar.code
  limit 1;

  if tg_op='INSERT' then
    insert into public.administrative_request_events(
      request_id,event_type,from_status,to_status,detail,
      counter_reference,actor_user_account_id,actor_role
    ) values (
      new.id,'created',null,new.status,new.description,
      null,v_account_id,v_actor_role
    );

    perform public.capo_criar_notificacao(
      'administrativo_operacional',
      null,
      'administrative_request_new',
      'Nova solicitação administrativa',
      'Há uma nova solicitação aguardando providência.',
      'administrative_requests',
      new.id,
      'alta'
    );
    return new;
  end if;

  if new.status is not distinct from old.status
     and new.administrative_response is distinct from old.administrative_response
     and new.status='in_progress' then
    v_notification_type := 'administrative_request_update';
    v_title := 'Providência registrada';
    v_message := 'Uma nova providência foi registrada em sua solicitação administrativa.';
  elsif new.status is distinct from old.status then
    case new.status
      when 'pending' then
        if old.status='returned' then
          perform public.capo_criar_notificacao(
            'administrativo_operacional',
            null,
            'administrative_request_resubmitted',
            'Solicitação reenviada',
            'Uma solicitação devolvida recebeu complemento e voltou para análise.',
            'administrative_requests',
            new.id,
            'alta'
          );
        end if;
        return new;

      when 'in_progress' then
        v_notification_type := 'administrative_request_started';
        v_title := 'Solicitação em atendimento';
        v_message := 'Sua solicitação administrativa foi aceita e está em atendimento.';

      when 'returned' then
        v_notification_type := 'administrative_request_returned';
        v_title := 'Solicitação devolvida';
        v_message := 'Sua solicitação precisa de informação complementar.';

      when 'completed' then
        v_notification_type := 'administrative_request_completed';
        v_title := 'Solicitação concluída';
        v_message := 'Sua solicitação administrativa foi concluída.';

      when 'refused' then
        v_notification_type := 'administrative_request_refused';
        v_title := 'Solicitação recusada';
        v_message := 'Sua solicitação administrativa foi recusada com justificativa.';

      when 'cancelled' then
        v_notification_type := 'administrative_request_cancelled';
        v_title := 'Solicitação cancelada';
        v_message := 'Sua solicitação administrativa foi cancelada.';

      else
        return new;
    end case;
  else
    return new;
  end if;

  select ua.auth_user_id
    into v_requester_auth_user_id
  from public.user_accounts ua
  where ua.professional_id=new.requesting_professional_id
    and ua.is_active=true
  limit 1;

  IF EXISTS (SELECT 1 FROM public.professionals pr WHERE pr.id=new.requesting_professional_id AND pr.is_homologation_profile) THEN
    SELECT ua.auth_user_id INTO v_requester_auth_user_id
    FROM public.administrative_request_events ev
    JOIN public.user_accounts ua ON ua.id=ev.actor_user_account_id AND ua.is_active AND ua.is_homologation_account
    WHERE ev.request_id=new.id AND ev.event_type='created' AND ua.auth_user_id IS NOT NULL
    ORDER BY ev.created_at LIMIT 1;
  END IF;
  if v_requester_auth_user_id is not null then
    perform public.capo_criar_notificacao(
      null,
      v_requester_auth_user_id,
      v_notification_type,
      v_title,
      v_message,
      'administrative_requests',
      new.id,
      'normal'
    );
  end if;

  if new.status in ('refused','cancelled') then
    update public.patient_no_show_followups
       set rescheduling_requested=false,
           reschedule_request_id=null,
           active_search_status='em_contato',
           updated_at=clock_timestamp()
     where reschedule_request_id=new.id
       and active_search_status='remarcacao_solicitada';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_my_notification_for_interface(p_notification_id uuid, p_action text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
    v_account_id uuid;
    v_roles text[];
    v_action text;
    v_notes text;
    v_notification public.notifications%rowtype;
begin
    if auth.uid() is null then
        raise exception 'Sessão não autenticada.'
            using errcode = '42501';
    end if;



    if not public.has_accepted_current_legal_term() then
        raise exception 'Aceite do termo vigente obrigatório.'
            using errcode = '42501';
    end if;

    select ua.id
      into v_account_id
      from public.user_accounts ua
     where ua.auth_user_id = auth.uid()
       and ua.is_active = true
     limit 1;

    if v_account_id is null then
        raise exception 'Conta inexistente ou inativa.'
            using errcode = '42501';
    end if;

    select coalesce(
        array_agg(distinct lower(trim(ar.code))),
        array[]::text[]
    )
      into v_roles
      from public.user_roles ur
      join public.app_roles ar
        on ar.id = ur.role_id
     where ur.user_account_id = v_account_id;

    
 IF EXISTS (SELECT 1 FROM public.user_accounts ua WHERE ua.id=v_account_id AND ua.is_homologation_account) THEN
 SELECT coalesce(array_agg(DISTINCT ar.code),ARRAY[]::text[]) INTO v_roles FROM public.homologation_contexts hc JOIN public.app_roles ar ON ar.id=hc.simulated_role_id AND ar.is_active WHERE hc.actor_account_id=v_account_id AND hc.is_enabled;
 END IF;
 v_action := lower(trim(coalesce(p_action, '')));
    v_notes := nullif(trim(p_notes), '');

    if v_action not in ('lida', 'resolvida') then
        raise exception 'Ação inválida. Utilize lida ou resolvida.';
    end if;

    if v_notes is not null and length(v_notes) > 500 then
        raise exception 'A observação excede 500 caracteres.';
    end if;

    select n.*
      into v_notification
      from public.notifications n
     where n.id = p_notification_id and (n.entity_type not in ('administrative_request','administrative_requests') or n.entity_type is null or private.capo_request_visible_in_context(n.entity_id)) and public.capo_patient_visible_in_current_context(private.capo_notification_patient_id(n.patient_id,n.entity_type,n.entity_id))
       and (n.entity_type is distinct from 'technical_support_requests'
            or private.capo_support_ticket_visible_in_context(n.entity_id))
       -- Não permitir que o privilégio institucional altere a leitura de aviso individual alheio.
       and (n.user_id is null or n.user_id=auth.uid())
      and private.capo_homolog_request_feedback_visible(n.notification_type,n.entity_type,n.entity_id)
       and (
           n.user_id = auth.uid()

           or lower(trim(n.target_role)) = any(v_roles)

           or (
               lower(trim(n.target_role)) = 'profissional'
               and exists (
                   select 1
                     from unnest(v_roles) as role_code
                    where role_code not in (
                        'administrador',
                        'administrativo_operacional',
                        'coordenador',
                        'administrador_tecnico'
                    )
               )
           )

           or 'administrador' = any(v_roles)
       )
     for update;

    if not found then
        raise exception 'Notificação inexistente ou não autorizada.'
            using errcode = '42501';
    end if;

    update public.notifications n
       set read_at = coalesce(n.read_at, now()),
           resolved_at = case
               when v_action = 'resolvida'
                   then coalesce(n.resolved_at, now())
               else n.resolved_at
           end,
           resolved_by = case
               when v_action = 'resolvida'
                   then coalesce(n.resolved_by, auth.uid())
               else n.resolved_by
           end,
           notes = case
               when v_notes is not null then v_notes
               else n.notes
           end
     where n.id = p_notification_id and (n.entity_type not in ('administrative_request','administrative_requests') or n.entity_type is null or private.capo_request_visible_in_context(n.entity_id)) and public.capo_patient_visible_in_current_context(private.capo_notification_patient_id(n.patient_id,n.entity_type,n.entity_id))
     returning n.*
      into v_notification;

    return jsonb_build_object(
        'notification_id', v_notification.id,
        'action', v_action,
        'read_at', v_notification.read_at,
        'resolved_at', v_notification.resolved_at,
        'resolved_by', v_notification.resolved_by
    );
end;
$function$;

