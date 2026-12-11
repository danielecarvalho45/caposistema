-- CAPO — alinhamento do contrato JSON de eventos odontológicos entre API e interface.
-- Conserva a visibilidade de solicitações sem PDF e não modifica dados, status ou permissões.
CREATE OR REPLACE FUNCTION public.get_dentistry_referrals_for_interface(p_status text DEFAULT NULL::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(referral_id uuid, patient_id uuid, patient_name text, patient_number text, cms text, requesting_professional_id uuid, requesting_professional_name text, destination text, operational_reason text, response text, status text, created_at timestamp with time zone, completed_at timestamp with time zone, cancelled_at timestamp with time zone, history jsonb, total_count bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_account_id uuid;
  v_professional_id uuid;
  v_is_admin boolean;
  v_is_issuer boolean;
  v_status text;
  v_limit integer;
  v_offset integer;
begin
  if auth.uid() is null then
    raise exception 'Sessão não autenticada.' using errcode='42501';
  end if;

  if not coalesce(public.has_accepted_current_legal_term(),false) then
    raise exception 'Aceite do termo vigente obrigatório.' using errcode='42501';
  end if;

  select ua.id,public.capo_effective_professional_id()
    into v_account_id,v_professional_id
  from public.user_accounts ua
  where ua.auth_user_id=auth.uid()
    and ua.is_active=true
  limit 1;

  if v_account_id is null then
    raise exception 'Conta ativa não encontrada.' using errcode='42501';
  end if;

  v_is_admin :=
    public.has_app_role('administrador')
    or public.has_app_role('administrativo_operacional');

  v_is_issuer :=
    v_professional_id is not null
    and public.is_authorized_external_dentistry_issuer(v_professional_id);

  if not (v_is_admin or v_is_issuer) then
    raise exception 'Perfil sem autorização para consultar encaminhamentos odontológicos.' using errcode='42501';
  end if;

  v_status := nullif(btrim(coalesce(p_status,'')),'');
  if v_status is not null
     and v_status not in ('pending_approval','in_progress','completed','cancelled') then
    raise exception 'Situação odontológica inválida.' using errcode='22023';
  end if;

  v_limit := least(greatest(coalesce(p_limit,50),1),100);
  v_offset := greatest(coalesce(p_offset,0),0);

  return query
  select
    r.id,
    r.patient_id,
    pt.full_name,
    pt.patient_number,
    pt.cms,
    r.requesting_professional_id,
    rp.full_name,
    r.destination,
    r.reason,
    r.response,
    r.status,
    r.created_at,
    r.completed_at,
    r.cancelled_at,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'event_id',e.id::text,
          'event_type',e.event_type,
          'from_status',e.previous_status,
          'to_status',coalesce(e.new_status,'sem_alteracao'),
          'detail',e.detail,
          'created_at',e.created_at,
          'actor_name',coalesce(ep.full_name,eu.username,'Conta CAPO'),
          'actor_role',null
        )
        order by e.created_at
      )
      from public.dentistry_referral_events e
      join public.user_accounts eu on eu.id=e.actor_account_id
      left join public.professionals ep on ep.id=eu.professional_id
      where e.referral_id=r.id
    ),'[]'::jsonb),
    count(*) over()
  from public.referrals r
  join public.patients pt
    on pt.id=r.patient_id
   and public.capo_patient_visible_in_current_context(pt.id)
  join public.professionals rp on rp.id=r.requesting_professional_id
  where lower(r.destination) in (
      'odontologia',
      'odontologia - prefeitura',
      'odontologia - secretaria municipal de saúde',
      'odontologia - secretaria municipal de saude'
    )
    and (v_status is null or r.status=v_status)
    and (
      (
        -- O Administrativo precisa VISUALIZAR o encaminhamento assim que emitido,
        -- mesmo antes do PDF; o processamento continua bloqueado pela RPC manage.
        v_is_admin
      )
      or (
        v_is_issuer
        and r.requesting_professional_id=v_professional_id
      )
    )
  order by
    case r.status
      when 'pending_approval' then 0
      when 'in_progress' then 1
      when 'completed' then 2
      else 3
    end,
    r.created_at desc
  limit v_limit
  offset v_offset;
end;
$function$
;
REVOKE ALL ON FUNCTION public.get_dentistry_referrals_for_interface(text,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_dentistry_referrals_for_interface(text,integer,integer) TO authenticated;
