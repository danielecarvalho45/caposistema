create table private.capo_scheilla_family_preferences (
 waiting_list_id uuid not null references public.family_psychology_waiting_list(id),
 professional_id uuid not null references public.professionals(id),
 interval_days integer not null check(interval_days in (7,14)),
 updated_by uuid not null references public.user_accounts(id),
 updated_at timestamptz not null default now(),
 primary key(waiting_list_id,professional_id)
);
alter table private.capo_scheilla_family_preferences enable row level security;
revoke all on private.capo_scheilla_family_preferences from public,anon,authenticated;
create function public.capo_scheilla_family_continuity(p_appointment_id uuid,p_interval_days integer default null,p_specific_start timestamptz default null,p_request_reschedule boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare a public.family_psychology_appointments%rowtype; v_account uuid; v_days integer; v_start timestamptz; v_existing uuid; v_existing_start timestamptz; v_result jsonb;
begin
 if auth.uid() is null or not coalesce(public.has_accepted_current_legal_term(),false) or not public.has_app_role('profissional') then raise exception 'Sessão não autorizada' using errcode='42501'; end if;
 select id into v_account from public.user_accounts where auth_user_id=auth.uid() and is_active;
 select * into a from public.family_psychology_appointments where id=p_appointment_id for update;
 if v_account is null or a.id is null or a.professional_id not in ('32b4efb3-b464-4abc-b810-2c4f2ebb74f4','dc47611e-9612-4240-a6c0-111d22c27ad3') or a.professional_id is distinct from public.capo_effective_professional_id() or not coalesce(private.capo_professional_visible_in_current_context(a.professional_id),false) or a.attendance_status not in ('confirmado','realizado') then raise exception 'Atendimento fora do fluxo autorizado' using errcode='42501'; end if;
 perform private.capo_select_test_patient_for_own_attendance(a.source_patient_id,a.professional_id);
 perform public.capo_assert_patient_write_context(a.source_patient_id);
 if not coalesce(public.capo_family_member_visible_in_current_context(a.family_member_id),false) then raise exception 'Familiar fora do contexto' using errcode='42501'; end if;
 perform 1 from public.family_psychology_waiting_list q join public.patient_family_links l on l.id=q.family_link_id where q.id=a.waiting_list_id and q.family_member_id=a.family_member_id and q.source_patient_id=a.source_patient_id and q.family_link_id=a.family_link_id and q.status='scheduled' and l.unlinked_at is null for update of q;
 if not found then raise exception 'Acompanhamento familiar indisponível' using errcode='22023'; end if;
 if a.professional_id=public.capo_family_psychology_ineligible_professional(a.family_link_id) then raise exception 'Psicólogo incompatível' using errcode='42501'; end if;
 if p_interval_days is not null and p_interval_days not in (7,14) then raise exception 'Periodicidade inválida' using errcode='22023'; end if;
 select interval_days into v_days from private.capo_scheilla_family_preferences where waiting_list_id=a.waiting_list_id and professional_id=a.professional_id;
 v_days:=coalesce(p_interval_days,v_days);
 select id,appointment_date into v_existing,v_existing_start from public.family_psychology_appointments where waiting_list_id=a.waiting_list_id and family_member_id=a.family_member_id and professional_id=a.professional_id and appointment_date>a.appointment_date and attendance_status in ('agendado','confirmado') order by appointment_date limit 1;
 if p_request_reschedule then
 if v_existing is null then raise exception 'Não existe retorno para remarcar' using errcode='22023'; end if;
 if public.capo_is_homologation_account() then raise exception 'Solicitação familiar no ambiente de teste requer validação do roteamento administrativo' using errcode='22023'; end if;
 perform public.capo_criar_notificacao('administrativo_operacional',null,'family_psychology_return_notice','Remarcação de retorno familiar','Solicitação da Psicologia. Remarcar pelo fluxo administrativo a consulta de '||to_char(v_existing_start at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI'),'family_psychology_appointment',v_existing,'normal');
 return jsonb_build_object('status','requested','appointment_id',v_existing,'appointment_date',v_existing_start,'interval_days',v_days);
 end if;
 if p_interval_days is not null then insert into private.capo_scheilla_family_preferences values(a.waiting_list_id,a.professional_id,v_days,v_account,now()) on conflict(waiting_list_id,professional_id) do update set interval_days=excluded.interval_days,updated_by=excluded.updated_by,updated_at=now(); end if;
 if v_existing is not null then return jsonb_build_object('status',case when v_days is null then 'choose_interval' else 'existing' end,'appointment_id',v_existing,'appointment_date',v_existing_start,'interval_days',v_days); end if;
 if v_days is null and p_specific_start is null then return jsonb_build_object('status','choose_interval'); end if;
 v_start:=coalesce(p_specific_start,((a.appointment_date at time zone 'America/Sao_Paulo')+make_interval(days=>v_days)) at time zone 'America/Sao_Paulo');
 if v_start<=a.appointment_date or (v_start<=now() and not private.capo_temporal_homologation_allowed()) or not exists(select 1 from public.get_available_appointment_slots(a.professional_id,(v_start at time zone 'America/Sao_Paulo')::date) s where s.slot_start=v_start) then return jsonb_build_object('status','unavailable','interval_days',v_days,'target',v_start); end if;
 begin
 v_result:=public.create_family_psychology_return_for_interface(a.id,v_start);
 exception when unique_violation or exclusion_violation or check_violation or sqlstate '22023' then return jsonb_build_object('status','unavailable','interval_days',v_days,'target',v_start); end;
 return jsonb_build_object('status','scheduled','interval_days',v_days,'appointment_id',v_result->>'appointment_id','appointment_date',v_start);
end; $$;
revoke all on function public.capo_scheilla_family_continuity(uuid,integer,timestamptz,boolean) from public,anon;
grant execute on function public.capo_scheilla_family_continuity(uuid,integer,timestamptz,boolean) to authenticated;