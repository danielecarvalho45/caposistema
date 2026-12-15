-- CAPO: primeira mensagem de atendimento do suporte é persistida e encaminhada ao solicitante.
-- Preserva autorização, estados, auditoria, notificações e assinatura RPC.
CREATE OR REPLACE FUNCTION public.process_technical_support_request_for_interface(p_request_id uuid, p_action text, p_response text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
    v_account_id uuid;
    v_requester_auth_id uuid;
    v_roles text[];
    v_action text;
    v_response text;
    v_request public.technical_support_requests%rowtype;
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

    if not (
        'administrador_tecnico' = any(v_roles)
        or 'administrador' = any(v_roles)
    ) then
        raise exception 'Perfil não autorizado a processar suporte.'
            using errcode = '42501';
    end if;

    v_action := lower(trim(coalesce(p_action, '')));
    v_response := nullif(trim(p_response), '');

    if v_action not in (
        'iniciar',
        'solicitar_teste',
        'resolver',
        'cancelar'
    ) then
        raise exception 'Ação de suporte inválida.';
    end if;

    if v_response is not null
       and length(v_response) > 2000 then
        raise exception 'A resposta excede 2000 caracteres.';
    end if;

    if v_action in ('solicitar_teste', 'resolver', 'cancelar')
       and (
           v_response is null
           or length(v_response) < 3
       ) then
        raise exception
            'A resposta ou justificativa deve possuir entre 3 e 2000 caracteres.';
    end if;

    select tsr.*
      into v_request
      from public.technical_support_requests tsr
     where tsr.id = p_request_id
       and private.capo_support_ticket_visible_in_context(tsr.id)
     for update;

    if not found then
        raise exception 'Solicitação de suporte não encontrada.';
    end if;

    select ua.auth_user_id
      into v_requester_auth_id
      from public.user_accounts ua
     where ua.id = v_request.requester_account_id;

    if v_action = 'iniciar' then
        if v_request.status <> 'pendente' then
            raise exception
                'Somente uma solicitação pendente pode ser iniciada.';
        end if;

        update public.technical_support_requests
           set status = 'em_atendimento',
               technical_response = coalesce(v_response, technical_response),
               assigned_account_id = v_account_id,
               started_at = coalesce(started_at, now()),
               updated_at = now()
         where id = p_request_id;

    elsif v_action = 'solicitar_teste' then
        if v_request.status <> 'em_atendimento' then
            raise exception
                'O teste somente pode ser solicitado durante o atendimento.';
        end if;

        update public.technical_support_requests
           set status = 'aguardando_teste',
               assigned_account_id =
                   coalesce(assigned_account_id, v_account_id),
               technical_response = v_response,
               requires_user_test = true,
               updated_at = now()
         where id = p_request_id;

    elsif v_action = 'resolver' then
        if v_request.status not in (
            'em_atendimento',
            'aguardando_teste'
        ) then
            raise exception
                'A solicitação precisa estar em atendimento ou aguardando teste.';
        end if;

        update public.technical_support_requests
           set status = 'resolvida',
               assigned_account_id =
                   coalesce(assigned_account_id, v_account_id),
               technical_response = v_response,
               requires_user_test = false,
               resolved_at = now(),
               resolved_by_account_id = v_account_id,
               updated_at = now()
         where id = p_request_id;

    elsif v_action = 'cancelar' then
        if v_request.status not in (
            'pendente',
            'em_atendimento',
            'aguardando_teste'
        ) then
            raise exception
                'Esta solicitação não pode mais ser cancelada.';
        end if;

        update public.technical_support_requests
           set status = 'cancelada',
               assigned_account_id =
                   coalesce(assigned_account_id, v_account_id),
               technical_response = v_response,
               requires_user_test = false,
               resolved_at = now(),
               resolved_by_account_id = v_account_id,
               updated_at = now()
         where id = p_request_id;
    end if;

    perform public.capo_criar_notificacao(
        'usuario',
        v_requester_auth_id,
        case v_action
            when 'iniciar' then 'technical_support_started'
            when 'solicitar_teste' then 'technical_support_test_requested'
            when 'resolver' then 'technical_support_resolved'
            else 'technical_support_cancelled'
        end,
        case v_action
            when 'iniciar' then 'Suporte técnico iniciado'
            when 'solicitar_teste' then 'Teste solicitado pelo suporte'
            when 'resolver' then 'Solicitação de suporte resolvida'
            else 'Solicitação de suporte cancelada'
        end,
        case v_action
            when 'iniciar'
                then case when v_response is not null
                     then 'Sua solicitação de suporte está em atendimento. Mensagem do suporte: ' || v_response
                     else 'Sua solicitação de suporte está em atendimento.' end
            when 'solicitar_teste'
                then 'O suporte solicitou que você realize um teste operacional.'
            when 'resolver'
                then 'Sua solicitação de suporte foi marcada como resolvida.'
            else
                'Sua solicitação de suporte foi cancelada.'
        end,
        'technical_support_requests',
        p_request_id,
        'normal'
    );

    return jsonb_build_object(
        'request_id', p_request_id,
        'action', v_action,
        'processed', true
    );
end;
$function$
;
