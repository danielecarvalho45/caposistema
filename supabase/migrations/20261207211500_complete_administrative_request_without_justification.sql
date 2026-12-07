-- CAPO: conclusao administrativa sem justificativa adicional obrigatoria.
-- Estados, permissoes, notificacao via trigger e eventos de auditoria preservados.
-- Providencia, devolucao, recusa, cancelamento e reenvio ainda exigem texto.
CREATE OR REPLACE FUNCTION public.update_administrative_request_for_interface(p_request_id uuid, p_action text, p_response text DEFAULT NULL::text, p_counter_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_account_id uuid;
  v_professional_id uuid;
  v_actor_role text;
  v_request record;
  v_new_status text;
  v_event_type text;
  v_is_manager boolean;
  v_is_requester boolean;
  v_now timestamptz := now();
begin
  if auth.uid() is null then
    raise exception 'SessÃ£o invÃ¡lida.' using errcode='42501';
  end if;
  if not coalesce(public.has_accepted_current_legal_term(),false) then
    raise exception 'Aceite do termo vigente obrigatÃ³rio.' using errcode='42501';
  end if;

  select ua.id,public.capo_effective_professional_id()
    into v_account_id,v_professional_id
  from public.user_accounts ua
  where ua.auth_user_id=auth.uid() and ua.is_active=true;
  if v_account_id is null then
    raise exception 'Conta inativa ou nÃ£o vinculada.' using errcode='42501';
  end if;

  if p_action not in ('start','record','return','resubmit','complete','refuse','cancel') then
    raise exception 'AÃ§Ã£o da solicitaÃ§Ã£o invÃ¡lida.' using errcode='22023';
  end if;
  if char_length(coalesce(p_response,'')) > 1000
     or char_length(coalesce(p_counter_reference,'')) > 1000 then
    raise exception 'Resposta e contrarreferÃªncia devem possuir no mÃ¡ximo 1000 caracteres.' using errcode='22023';
  end if;
  if p_action in ('record','return','resubmit','refuse','cancel')
     and char_length(btrim(coalesce(p_response,''))) < 5 then
    raise exception 'Informe uma providÃªncia ou justificativa entre 5 e 1000 caracteres.' using errcode='22023';
  end if;

  select ar.* into v_request
  from public.administrative_requests ar
  where ar.id=p_request_id
    and private.capo_request_visible_in_context(ar.id)
  for update;
  if v_request.id is null then
    raise exception 'SolicitaÃ§Ã£o nÃ£o encontrada ou fora do seu escopo.' using errcode='42501';
  end if;

  v_is_manager := public.has_full_access() or public.has_app_role('administrativo_operacional');
  v_is_requester := v_professional_id is not null
    and v_request.requesting_professional_id=v_professional_id;

  if p_action in ('start','record','return','complete','refuse') and not v_is_manager then
    raise exception 'Somente o Administrativo Operacional ou Administrador pode executar esta aÃ§Ã£o.' using errcode='42501';
  end if;
  if p_action='resubmit' and not v_is_requester then
    raise exception 'Somente o solicitante pode complementar e reenviar a solicitaÃ§Ã£o.' using errcode='42501';
  end if;
  if p_action='cancel' and not (v_is_manager or v_is_requester) then
    raise exception 'Perfil sem autorizaÃ§Ã£o para cancelar esta solicitaÃ§Ã£o.' using errcode='42501';
  end if;

  case p_action
    when 'start' then
      if v_request.status <> 'pending' then raise exception 'Somente solicitaÃ§Ãµes pendentes podem ser iniciadas.' using errcode='22023'; end if;
      v_new_status := 'in_progress'; v_event_type := 'started';
    when 'record' then
      if v_request.status not in ('pending','in_progress') then raise exception 'ProvidÃªncias sÃ³ podem ser registradas em solicitaÃ§Ãµes abertas.' using errcode='22023'; end if;
      v_new_status := 'in_progress'; v_event_type := 'providence_recorded';
    when 'return' then
      if v_request.status not in ('pending','in_progress') then raise exception 'Somente solicitaÃ§Ãµes abertas podem ser devolvidas.' using errcode='22023'; end if;
      v_new_status := 'returned'; v_event_type := 'returned';
    when 'resubmit' then
      if v_request.status <> 'returned' then raise exception 'Somente solicitaÃ§Ãµes devolvidas podem ser reenviadas.' using errcode='22023'; end if;
      v_new_status := 'pending'; v_event_type := 'resubmitted';
    when 'complete' then
      if v_request.status not in ('pending','in_progress') then raise exception 'Somente solicitaÃ§Ãµes abertas podem ser concluÃ­das.' using errcode='22023'; end if;
      v_new_status := 'completed'; v_event_type := 'completed';
    when 'refuse' then
      if v_request.status not in ('pending','in_progress') then raise exception 'Somente solicitaÃ§Ãµes abertas podem ser recusadas.' using errcode='22023'; end if;
      v_new_status := 'refused'; v_event_type := 'refused';
    when 'cancel' then
      if v_request.status in ('completed','refused','cancelled') then raise exception 'Esta solicitaÃ§Ã£o jÃ¡ estÃ¡ encerrada.' using errcode='22023'; end if;
      if not v_is_manager and v_request.status not in ('pending','returned') then raise exception 'O solicitante sÃ³ pode cancelar solicitaÃ§Ãµes pendentes ou devolvidas.' using errcode='22023'; end if;
      v_new_status := 'cancelled'; v_event_type := 'cancelled';
  end case;

  select ar.code into v_actor_role
  from public.user_roles ur join public.app_roles ar on ar.id=ur.role_id
  where ur.user_account_id=v_account_id
  order by ur.is_primary desc,ar.code limit 1;

  update public.administrative_requests
     set status=v_new_status,
         administrative_response=case when p_action='resubmit' then null when p_action='start' then administrative_response else nullif(btrim(coalesce(p_response,'')),'') end,
         counter_reference=case when p_action in ('record','complete') then nullif(btrim(coalesce(p_counter_reference,'')),'') else counter_reference end,
         completed_at=case when p_action='complete' then v_now else completed_at end,
         cancelled_at=case when p_action='cancel' then v_now else cancelled_at end,
         updated_at=v_now
   where id=p_request_id;

  insert into public.administrative_request_events(
    request_id,event_type,from_status,to_status,detail,counter_reference,
    actor_user_account_id,actor_role,created_at
  ) values (
    p_request_id,v_event_type,v_request.status,v_new_status,
    nullif(btrim(coalesce(p_response,'')),''),
    nullif(btrim(coalesce(p_counter_reference,'')),''),
    v_account_id,v_actor_role,v_now
  );

  return jsonb_build_object(
    'success',true,'request_id',p_request_id,'action',p_action,
    'previous_status',v_request.status,'status',v_new_status,'updated_at',v_now
  );
end;
$function$
;
