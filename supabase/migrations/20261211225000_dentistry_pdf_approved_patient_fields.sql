-- CAPO: enriquecer documento com data de nascimento e data original, somente para atores previamente autorizados.
-- Mantidas integralmente autenticação, escopo do paciente e checks atuais; sem novos dados clínicos.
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
    'patient_birth_date',(
      select to_char(p.birth_date,'DD/MM/YYYY')
      from public.patients p where p.id=v_referral.patient_id
    ),
    'original_referral_created_at',v_referral.created_at,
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
