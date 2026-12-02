-- Escopo autorizado: acrescentar apenas especialidade e autoria comprovada; manter as guardas e colunas legadas.
BEGIN;
DROP FUNCTION public.get_no_show_followups_for_interface(text,integer,integer) RESTRICT;
CREATE OR REPLACE FUNCTION public.get_no_show_followups_for_interface(p_status text DEFAULT NULL::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(followup_id uuid, appointment_id uuid, patient_id uuid, patient_name text, patient_number text, cms text, professional_id uuid, professional_name text, no_show_date timestamp with time zone, active_search_status text, contact_attempts integer, first_contact_at timestamp with time zone, last_contact_at timestamp with time zone, contact_result text, next_contact_date date, rescheduling_requested boolean, reschedule_request_id uuid, rescheduled_appointment_id uuid, specialty_name text, no_show_registered_by_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
begin
  if auth.uid() is null then
    raise exception 'Sessão inválida.';
  end if;

  if not coalesce(public.has_accepted_current_legal_term(), false) then
    raise exception 'Aceite do termo vigente obrigatório.';
  end if;

  if not exists (
    select 1 from public.user_accounts ua
    where ua.auth_user_id = auth.uid() and ua.is_active = true
  ) then
    raise exception 'Conta inativa ou não vinculada.';
  end if;

  if not (
    public.has_full_access()
    or public.has_app_role('administrativo_operacional')
  ) then
    raise exception 'Usuário sem permissão para acompanhar faltosos.';
  end if;

  if p_status is not null
     and p_status not in (
       'pendente','em_contato','contatado','nao_localizado',
       'recusou','remarcacao_solicitada','encerrado'
     ) then
    raise exception 'Situação de faltoso inválida.';
  end if;

  return query
  select
    ns.id,
    ns.appointment_id,
    ns.patient_id,
    pt.full_name,
    pt.patient_number,
    pt.cms,
    pa.professional_id,
    pr.full_name,
    ns.no_show_date,
    ns.active_search_status,
    ns.contact_attempts,
    ns.first_contact_at,
    ns.last_contact_at,
    ns.contact_result,
    ns.next_contact_date,
    ns.rescheduling_requested,
    ns.reschedule_request_id,
    ns.rescheduled_appointment_id,
    sp.name,
    coalesce(nullif(btrim(author_pr.full_name), ''), nullif(btrim(author_ua.username), ''))
  from public.patient_no_show_followups ns
  join public.patients pt
    on pt.id = ns.patient_id
   and public.capo_patient_visible_in_current_context(pt.id)
  join public.patient_appointments pa on pa.id = ns.appointment_id
  left join public.professionals pr on pr.id = pa.professional_id
  left join public.specialties sp on sp.id = pa.specialty_id
  left join lateral (
    select case when count(*) = 1 then max(al.user_id::text)::uuid else null end as auth_user_id
    from public.audit_logs al
    where al.entity_name = 'patient_appointments'
      and al.record_id = pa.id::text
      and al.new_data->>'attendance_status' = 'faltou'
      and al.old_data->>'attendance_status' is distinct from 'faltou'
  ) author_event on true
  left join public.user_accounts author_ua on author_ua.auth_user_id = author_event.auth_user_id
  left join public.professionals author_pr on author_pr.id = author_ua.professional_id
  where p_status is null or ns.active_search_status = p_status
  order by
    case when ns.active_search_status = 'pendente' then 0 else 1 end,
    ns.no_show_date desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;
REVOKE ALL ON FUNCTION public.get_no_show_followups_for_interface(text,integer,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_no_show_followups_for_interface(text,integer,integer) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;

/* Reversão (somente se autorizada):
BEGIN;
DROP FUNCTION public.get_no_show_followups_for_interface(text,integer,integer) RESTRICT;
CREATE OR REPLACE FUNCTION public.get_no_show_followups_for_interface(p_status text DEFAULT NULL::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS TABLE(followup_id uuid, appointment_id uuid, patient_id uuid, patient_name text, patient_number text, cms text, professional_id uuid, professional_name text, no_show_date timestamp with time zone, active_search_status text, contact_attempts integer, first_contact_at timestamp with time zone, last_contact_at timestamp with time zone, contact_result text, next_contact_date date, rescheduling_requested boolean, reschedule_request_id uuid, rescheduled_appointment_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
begin
  if auth.uid() is null then
    raise exception 'Sessão inválida.';
  end if;

  if not coalesce(public.has_accepted_current_legal_term(), false) then
    raise exception 'Aceite do termo vigente obrigatório.';
  end if;

  if not exists (
    select 1 from public.user_accounts ua
    where ua.auth_user_id = auth.uid() and ua.is_active = true
  ) then
    raise exception 'Conta inativa ou não vinculada.';
  end if;

  if not (
    public.has_full_access()
    or public.has_app_role('administrativo_operacional')
  ) then
    raise exception 'Usuário sem permissão para acompanhar faltosos.';
  end if;

  if p_status is not null
     and p_status not in (
       'pendente','em_contato','contatado','nao_localizado',
       'recusou','remarcacao_solicitada','encerrado'
     ) then
    raise exception 'Situação de faltoso inválida.';
  end if;

  return query
  select
    ns.id,
    ns.appointment_id,
    ns.patient_id,
    pt.full_name,
    pt.patient_number,
    pt.cms,
    pa.professional_id,
    pr.full_name,
    ns.no_show_date,
    ns.active_search_status,
    ns.contact_attempts,
    ns.first_contact_at,
    ns.last_contact_at,
    ns.contact_result,
    ns.next_contact_date,
    ns.rescheduling_requested,
    ns.reschedule_request_id,
    ns.rescheduled_appointment_id
  from public.patient_no_show_followups ns
  join public.patients pt
    on pt.id = ns.patient_id
   and public.capo_patient_visible_in_current_context(pt.id)
  join public.patient_appointments pa on pa.id = ns.appointment_id
  left join public.professionals pr on pr.id = pa.professional_id
  where p_status is null or ns.active_search_status = p_status
  order by
    case when ns.active_search_status = 'pendente' then 0 else 1 end,
    ns.no_show_date desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;
REVOKE ALL ON FUNCTION public.get_no_show_followups_for_interface(text,integer,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_no_show_followups_for_interface(text,integer,integer) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
*/
