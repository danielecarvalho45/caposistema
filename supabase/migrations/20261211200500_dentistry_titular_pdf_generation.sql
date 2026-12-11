-- CAPO: geração documental de encaminhamento odontológico médico pelo GESTOR TITULAR.
-- Acesso somente ao papel 'administrador' ou próprio médico emissor.
-- Não permite modificar indicação médica, status, pedido, autoria ou privacidade.
-- Todas as gerações são vinculadas ao usuário real (document_pdf_generated_by)
-- e auditadas em dentistry_referral_events.
CREATE OR REPLACE FUNCTION private.capo_storage_document_access(p_name text, p_action text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'storage'
AS $function$
declare
  v_transport_id uuid;
  v_dentistry_id uuid;
  v_nutrition_id uuid;
  v_professional_id uuid := public.capo_effective_professional_id();
begin
  if auth.uid() is null then
    return false;
  end if;

  v_transport_id := public.capo_storage_path_uuid(p_name,'transport');
  v_dentistry_id := public.capo_storage_path_uuid(p_name,'dentistry');
  v_nutrition_id := public.capo_storage_path_uuid(p_name,'nutrition');

  if p_action='insert' then
    if v_transport_id is not null then
      return (public.has_app_role('administrador') or public.has_app_role('administrativo_operacional'))
        and exists (
          select 1
          from public.transport_requests tr
          where tr.id=v_transport_id
            and public.capo_patient_visible_in_current_context(tr.patient_id)
            and tr.status in ('solicitado','confirmado')
        );
    end if;

    if v_dentistry_id is not null then
      return exists (
        select 1
        from public.referrals r
        where r.id=v_dentistry_id
          and lower(r.destination)=any(array[
            'odontologia',
            'odontologia - prefeitura',
            'odontologia - secretaria municipal de saúde',
            'odontologia - secretaria municipal de saude'
          ])
          and (
            public.has_app_role('administrador')
            or (
              r.requesting_professional_id=v_professional_id
              and public.is_authorized_external_dentistry_issuer(v_professional_id)
            )
          )
          and public.is_authorized_external_dentistry_issuer(r.requesting_professional_id)
          and r.status in ('pending_approval','in_progress')
          and public.capo_patient_visible_in_current_context(r.patient_id)
      );
    end if;

    if v_nutrition_id is not null then
      return exists (
        select 1
        from public.nutrition_plan_documents d
        where d.id=v_nutrition_id
          and d.professional_id=v_professional_id
          and public.nutrition_professional_has_patient_scope(v_professional_id,d.patient_id)
          and public.capo_patient_visible_in_current_context(d.patient_id)
      );
    end if;

    return false;
  end if;

  if p_action='read' then
    if v_transport_id is not null then
      return exists (
        select 1
        from public.transport_requests tr
        where tr.id=v_transport_id
          and public.capo_patient_visible_in_current_context(tr.patient_id)
          and (
            public.has_app_role('administrador')
            or public.has_app_role('administrativo_operacional')
            or public.has_app_role('coordenador')
            or (
              public.has_app_role('profissional')
              and exists (
                select 1
                from public.get_effective_professional_capabilities(v_professional_id) c(capability_code)
                where c.capability_code='preencher_solicitacao_transporte'
              )
              and exists (
                select 1
                from public.social_followup_cycles sfc
                where sfc.patient_id=tr.patient_id
                  and sfc.professional_id=v_professional_id
                  and sfc.status='ativo'
              )
            )
          )
      );
    end if;

    if v_dentistry_id is not null then
      return exists (
        select 1
        from public.referrals r
        where r.id=v_dentistry_id
          and public.capo_patient_visible_in_current_context(r.patient_id)
          and (
            public.has_app_role('administrador')
            or public.has_app_role('administrativo_operacional')
            or public.has_app_role('coordenador')
            or (
              r.requesting_professional_id=v_professional_id
              and public.is_authorized_external_dentistry_issuer(v_professional_id)
            )
          )
      );
    end if;

    if v_nutrition_id is not null then
      return exists (
        select 1
        from public.nutrition_plan_documents d
        where d.id=v_nutrition_id
          and public.capo_patient_visible_in_current_context(d.patient_id)
          and (
            public.has_app_role('administrador')
            or public.has_app_role('coordenador')
            or d.professional_id=v_professional_id
            or (
              public.has_app_role('administrativo_operacional')
              and exists (
                select 1
                from public.nutrition_document_deliveries dl
                where dl.document_id=d.id
                  and dl.mode='administrativo'
              )
            )
          )
      );
    end if;

    return false;
  end if;

  return false;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.get_dentistry_referral_document_for_interface(p_referral_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_account_id uuid;
  v_professional_id uuid;
  v_referral public.referrals%rowtype;
  v_allowed boolean := false;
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

  select * into v_referral
  from public.referrals r
  where r.id=p_referral_id
    and lower(r.destination) in (
      'odontologia',
      'odontologia - prefeitura',
      'odontologia - secretaria municipal de saúde',
      'odontologia - secretaria municipal de saude'
    );

  if v_referral.id is null then
    raise exception 'Encaminhamento odontológico não encontrado.' using errcode='22023';
  end if;

  perform public.capo_assert_patient_read_context(v_referral.patient_id);

  v_allowed :=
    public.has_app_role('administrador')
    or public.has_app_role('administrativo_operacional')
    or public.has_app_role('coordenador')
    or (
      v_professional_id is not null
      and v_referral.requesting_professional_id=v_professional_id
      and public.is_authorized_external_dentistry_issuer(v_professional_id)
    );

  if not v_allowed then
    raise exception 'Perfil sem autorização para acessar o documento odontológico.' using errcode='42501';
  end if;

  return jsonb_build_object(
    'referral_id',v_referral.id,
    'patient_id',v_referral.patient_id,
    'document_pdf_path',v_referral.document_pdf_path,
    'document_pdf_generated_at',v_referral.document_pdf_generated_at,
    'document_pdf_generated_by',v_referral.document_pdf_generated_by,
    'requesting_professional_registration',(
      select p.professional_registration from public.professionals p
      where p.id=v_referral.requesting_professional_id
    ),
    'pdf_available',(
      v_referral.document_pdf_path is not null
      and v_referral.document_pdf_generated_at is not null
    )
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.register_dentistry_pdf_for_interface(p_referral_id uuid, p_storage_path text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_account_id uuid;
  v_professional_id uuid;
  v_is_titular boolean := false;
  v_referral public.referrals%rowtype;
  v_path text := btrim(coalesce(p_storage_path,''));
  v_now timestamptz := clock_timestamp();
begin
  if auth.uid() is null then
    raise exception 'Sessão inválida.' using errcode='42501';
  end if;

  if not coalesce(public.has_accepted_current_legal_term(),false) then
    raise exception 'Aceite do termo vigente obrigatório.' using errcode='42501';
  end if;

  select ua.id,public.capo_effective_professional_id()
    into v_account_id,v_professional_id
  from public.user_accounts ua
  where ua.auth_user_id=auth.uid() and ua.is_active=true
  limit 1;

  if v_account_id is null then
    raise exception 'Conta ativa vinculada obrigatória.' using errcode='42501';
  end if;

  v_is_titular := public.has_app_role('administrador');
  if not v_is_titular and (
    v_professional_id is null
    or not public.is_authorized_external_dentistry_issuer(v_professional_id)
  ) then
    raise exception 'Somente médico emissor ou gestor titular podem gerar este PDF.' using errcode='42501';
  end if;

  select * into v_referral
  from public.referrals r
  where r.id=p_referral_id
    and lower(r.destination) in (
      'odontologia',
      'odontologia - prefeitura',
      'odontologia - secretaria municipal de saúde',
      'odontologia - secretaria municipal de saude'
    )
  for update;

  if v_referral.id is null then
    raise exception 'Encaminhamento odontológico não encontrado.' using errcode='22023';
  end if;

  if not v_is_titular and v_referral.requesting_professional_id<>v_professional_id then
    raise exception 'O profissional só pode registrar o PDF de seu próprio encaminhamento.' using errcode='42501';
  end if;

  if not public.is_authorized_external_dentistry_issuer(v_referral.requesting_professional_id) then
    raise exception 'Emissor médico do encaminhamento não está autorizado.' using errcode='42501';
  end if;

  perform public.capo_assert_patient_write_context(v_referral.patient_id);

  if v_referral.status not in ('pending_approval','in_progress') then
    raise exception 'Encaminhamento encerrado não pode receber novo PDF.' using errcode='22023';
  end if;

  if public.capo_storage_path_uuid(v_path,'dentistry') is distinct from p_referral_id then
    raise exception 'Caminho do PDF odontológico inválido.' using errcode='22023';
  end if;

  if lower(storage.extension(v_path))<>'pdf' then
    raise exception 'Somente arquivo PDF é permitido.' using errcode='22023';
  end if;

  if not exists(
    select 1 from storage.objects o
    where o.bucket_id='capo-documents'
      and o.name=v_path
  ) then
    raise exception 'Arquivo PDF não localizado no armazenamento seguro.' using errcode='22023';
  end if;

  update public.referrals
     set document_pdf_path=v_path,
         document_pdf_generated_at=v_now,
         document_pdf_generated_by=v_account_id,
         updated_at=v_now
   where id=p_referral_id;

  insert into public.dentistry_referral_events(
    referral_id,event_type,previous_status,new_status,actor_account_id,detail
  ) values (
    p_referral_id,
    'pdf_generated',
    v_referral.status,
    v_referral.status,
    v_account_id,
    case when v_is_titular then
      'PDF do encaminhamento médico gerado e vinculado administrativamente pelo gestor titular.'
    else 'PDF oficial do encaminhamento odontológico vinculado pelo médico emissor.' end
  );

  return jsonb_build_object(
    'success',true,
    'referral_id',p_referral_id,
    'document_pdf_path',v_path,
    'document_pdf_generated_at',v_now
  );
end;
$function$
;
REVOKE ALL ON FUNCTION private.capo_storage_document_access(text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.get_dentistry_referral_document_for_interface(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_dentistry_referral_document_for_interface(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.register_dentistry_pdf_for_interface(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.register_dentistry_pdf_for_interface(uuid,text) TO authenticated;
