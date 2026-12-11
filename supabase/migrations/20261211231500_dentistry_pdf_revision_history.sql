-- CAPO: rastreabilidade cirúrgica da reemissão de PDF odontológico em modelo aprovado.
-- A função já admite reemissão em encaminhamentos ativos; esta alteração
-- registra os caminhos da versão anterior e da nova no histórico do evento.
-- Não apaga PDF antigo, não muda médico, encaminhamento, motivo, status nem RLS.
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
    case
      when v_referral.document_pdf_path is not null then
        'PDF atualizado no modelo CAPO aprovado. Versão anterior preservada no armazenamento: '
        || v_referral.document_pdf_path || '. Nova versão: ' || v_path
      when v_is_titular then
        'PDF do encaminhamento médico gerado no modelo CAPO aprovado pelo gestor titular. Documento: ' || v_path
      else
        'PDF do encaminhamento odontológico gerado pelo médico emissor. Documento: ' || v_path
    end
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