-- Generalize temporal exception only for own fictitious appointments.
CREATE OR REPLACE FUNCTION public.update_appointment_attendance_for_interface(p_appointment_id uuid, p_action text, p_reason text DEFAULT NULL::text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
    v_account_id uuid;
    v_professional_id uuid;
    v_appointment public.patient_appointments;
    v_action text;
    v_reason text;
    v_notes text;
    v_general_access boolean;
    v_now timestamptz := clock_timestamp();
begin
    if auth.uid() is null then
        raise exception 'Usuário não autenticado.' using errcode='42501';
    end if;

    if not coalesce(public.has_accepted_current_legal_term(),false) then
        raise exception 'É necessário aceitar o termo vigente.' using errcode='42501';
    end if;

    select ua.id,public.capo_effective_professional_id()
      into v_account_id,v_professional_id
    from public.user_accounts ua
    where ua.auth_user_id=auth.uid()
      and ua.is_active=true
    limit 1;

    if v_account_id is null then
        raise exception 'Conta inexistente ou inativa.' using errcode='42501';
    end if;

    select pa.*
      into v_appointment
    from public.patient_appointments pa
    where pa.id=p_appointment_id
    for update;

    if not found then
        raise exception 'Agendamento não encontrado.' using errcode='22023';
    end if;

    perform private.capo_select_test_patient_for_own_attendance(v_appointment.patient_id,v_appointment.professional_id); perform public.capo_assert_patient_write_context(v_appointment.patient_id);

    v_general_access :=
        public.has_app_role('administrador')
        or public.has_app_role('administrativo_operacional')
        or public.has_app_role('coordenador');

    if not (
        v_general_access
        or (
            public.has_app_role('profissional')
            and v_professional_id=v_appointment.professional_id
        )
    ) then
        raise exception 'Perfil sem autorização para alterar este agendamento.' using errcode='42501';
    end if;

    v_action := lower(btrim(coalesce(p_action,'')));
    v_reason := nullif(btrim(coalesce(p_reason,'')),'');
    v_notes := nullif(btrim(coalesce(p_notes,'')),'');

    if v_action not in ('confirmado','realizado','faltou','cancelado') then
        raise exception 'Ação inválida. Use confirmado, realizado, faltou ou cancelado.' using errcode='22023';
    end if;

    if v_action='confirmado' then
        if v_appointment.attendance_status<>'agendado' then
            raise exception 'Somente agendamento em situação agendado pode ser confirmado.' using errcode='22023';
        end if;
    elsif v_appointment.attendance_status not in ('agendado','confirmado') then
        raise exception 'Este agendamento já possui situação definitiva.' using errcode='22023';
    end if;

    if v_action in ('confirmado','realizado','faltou')
       and (v_appointment.appointment_date at time zone 'America/Sao_Paulo')::date >
           (now() at time zone 'America/Sao_Paulo')::date
       and not (
         private.capo_temporal_homologation_allowed()
         and v_professional_id=v_appointment.professional_id
         and public.has_app_role('profissional')
         and exists(select 1 from public.professionals pr where pr.id=v_appointment.professional_id and pr.is_homologation_profile and pr.status='ativo')
         and exists(select 1 from public.patients pt where pt.id=v_appointment.patient_id and pt.is_test=true)
       ) then
        raise exception 'Não é permitido confirmar presença, registrar atendimento ou falta antecipadamente.' using errcode='22023';
    end if;

    if v_action='cancelado'
       and (v_reason is null or char_length(v_reason)<5) then
        raise exception 'O cancelamento exige motivo com pelo menos 5 caracteres.' using errcode='22023';
    end if;

    if char_length(coalesce(v_reason,''))>500 then
        raise exception 'Motivo excede 500 caracteres.' using errcode='22023';
    end if;

    if char_length(coalesce(v_notes,''))>500 then
        raise exception 'Observação excede 500 caracteres.' using errcode='22023';
    end if;

    update public.patient_appointments
       set attendance_status=v_action,
           attendance_reason=case when v_action='confirmado' then null else v_reason end,
           attendance_notes=v_notes,
           attendance_updated_at=v_now,
           attendance_updated_by=v_account_id,
           updated_at=v_now
     where id=v_appointment.id;

    return jsonb_build_object(
        'appointment_id',v_appointment.id,
        'attendance_status',v_action,
        'attendance_reason',case when v_action='confirmado' then null else v_reason end,
        'attendance_notes',v_notes,
        'attendance_updated_at',v_now
    );
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_family_psychology_attendance_for_interface(p_appointment_id uuid, p_action text, p_reason text DEFAULT NULL::text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare
    v_account_id uuid;
    v_professional_id uuid;
    v_appt public.family_psychology_appointments%rowtype;
    v_action text := lower(btrim(coalesce(p_action,'')));
    v_reason text := nullif(btrim(coalesce(p_reason,'')),'');
    v_notes text := nullif(btrim(coalesce(p_notes,'')),'');
    v_general boolean;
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
      raise exception 'Conta ativa não encontrada.' using errcode='42501';
    end if;

    select * into v_appt
    from public.family_psychology_appointments a
    where a.id=p_appointment_id
    for update;

    if v_appt.id is null then
      raise exception 'Agendamento de familiar não encontrado.' using errcode='22023';
    end if;

    perform private.capo_select_test_patient_for_own_attendance(v_appt.source_patient_id,v_appt.professional_id); perform public.capo_assert_patient_write_context(v_appt.source_patient_id);

    v_general :=
      public.has_app_role('administrador')
      or public.has_app_role('administrativo_operacional')
      or public.has_app_role('coordenador');

    if not (
      v_general
      or (
        public.has_app_role('profissional')
        and v_professional_id=v_appt.professional_id
      )
    ) then
      raise exception 'Perfil sem autorização para atualizar este atendimento.' using errcode='42501';
    end if;

    if v_action not in ('confirmado','realizado','faltou','cancelado') then
      raise exception 'Ação inválida. Use confirmado, realizado, faltou ou cancelado.' using errcode='22023';
    end if;

    if v_action='confirmado' then
      if v_appt.attendance_status<>'agendado' then
        raise exception 'Somente agendamento em situação agendado pode ser confirmado.' using errcode='22023';
      end if;
    elsif v_appt.attendance_status not in ('agendado','confirmado') then
      raise exception 'Este atendimento já possui situação definitiva.' using errcode='22023';
    end if;

    if v_action in ('confirmado','realizado','faltou')
       and (v_appt.appointment_date at time zone 'America/Sao_Paulo')::date >
           (now() at time zone 'America/Sao_Paulo')::date
       and not (
         private.capo_temporal_homologation_allowed()
         and v_professional_id=v_appt.professional_id
         and public.has_app_role('profissional')
         and exists(select 1 from public.professionals pr where pr.id=v_appt.professional_id and pr.is_homologation_profile and pr.status='ativo')
         and exists(select 1 from public.patients pt where pt.id=v_appt.source_patient_id and pt.is_test=true)
       ) then
      raise exception 'Não é permitido confirmar presença, registrar atendimento ou falta antecipadamente.' using errcode='22023';
    end if;

    if v_action='cancelado'
       and (v_reason is null or char_length(v_reason)<5) then
      raise exception 'Cancelamento exige motivo com pelo menos 5 caracteres.' using errcode='22023';
    end if;

    if char_length(coalesce(v_reason,''))>500
       or char_length(coalesce(v_notes,''))>500 then
      raise exception 'Motivo ou observação excede 500 caracteres.' using errcode='22023';
    end if;

    update public.family_psychology_appointments
       set attendance_status=v_action,
           attendance_reason=case when v_action='confirmado' then null else v_reason end,
           attendance_notes=v_notes,
           attendance_updated_at=v_now,
           attendance_updated_by=v_account_id,
           updated_at=v_now
     where id=v_appt.id;

    return jsonb_build_object(
      'success',true,
      'appointment_id',v_appt.id,
      'attendance_status',v_action,
      'attendance_reason',case when v_action='confirmado' then null else v_reason end,
      'attendance_notes',v_notes,
      'attendance_updated_at',v_now
    );
end;
$function$;
