CREATE OR REPLACE FUNCTION public.capo_scheilla_individual_continuity(p_appointment_id uuid, p_interval_days integer DEFAULT NULL::integer, p_specific_start timestamptz DEFAULT NULL, p_request_reschedule boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare a public.patient_appointments%rowtype; v_account uuid; v_cycle_specialty uuid; v_days integer; v_start timestamptz; v_result jsonb; v_existing uuid; v_existing_start timestamptz;
begin
 if auth.uid() is null or not coalesce(public.has_accepted_current_legal_term(),false) or not public.has_app_role('profissional') then raise exception 'Sessão não autorizada' using errcode='42501'; end if;
 select id into v_account from public.user_accounts where auth_user_id=auth.uid() and is_active;
 select * into a from public.patient_appointments where id=p_appointment_id for update;
 if v_account is null or a.id is null or a.professional_id not in ('32b4efb3-b464-4abc-b810-2c4f2ebb74f4'::uuid,'dc47611e-9612-4240-a6c0-111d22c27ad3'::uuid) or a.professional_id is distinct from public.capo_effective_professional_id() or not private.capo_professional_visible_in_current_context(a.professional_id) or a.psychology_group_block_id is not null or a.appointment_type not in ('primeiro_capo','primeiro_especialidade','primeira_consulta','retorno') or a.attendance_status not in ('confirmado','realizado') then raise exception 'Atendimento fora do fluxo autorizado' using errcode='42501'; end if;
 perform private.capo_select_test_patient_for_own_attendance(a.patient_id,a.professional_id);
 perform public.capo_assert_patient_write_context(a.patient_id);
 perform 1 from public.patients where id=a.patient_id and status='ativo' and deceased=false for update;
 if not found then raise exception 'Paciente indisponível'; end if;
 select cs.id into v_cycle_specialty from public.patient_care_cycle_specialties cs join public.patient_care_cycles c on c.id=cs.care_cycle_id where cs.care_cycle_id=a.care_cycle_id and c.patient_id=a.patient_id and c.status='ativo' and cs.specialty_id=a.specialty_id and cs.status='ativa' and cs.current_responsible_professional_id=a.professional_id for update of cs,c;
 if v_cycle_specialty is null then raise exception 'Acompanhamento ativo não localizado'; end if;
 if p_interval_days is not null and p_interval_days not in (7,14) then raise exception 'Periodicidade inválida'; end if;
 select interval_days into v_days from private.capo_scheilla_followup_preferences where cycle_specialty_id=v_cycle_specialty and professional_id=a.professional_id;
 v_days:=coalesce(p_interval_days,v_days);
 if v_days is not null and p_interval_days is not null then
 insert into private.capo_scheilla_followup_preferences(cycle_specialty_id,professional_id,interval_days,updated_by) values(v_cycle_specialty,a.professional_id,v_days,v_account) on conflict(cycle_specialty_id,professional_id) do update set interval_days=excluded.interval_days,updated_by=excluded.updated_by,updated_at=now(); end if;
 select id,appointment_date into v_existing,v_existing_start from public.patient_appointments where patient_id=a.patient_id and professional_id=a.professional_id and care_cycle_id=a.care_cycle_id and specialty_id=a.specialty_id and psychology_group_block_id is null and appointment_type in ('primeiro_capo','primeiro_especialidade','primeira_consulta','retorno') and appointment_date>a.appointment_date and attendance_status in ('agendado','confirmado') order by appointment_date limit 1;
 if p_request_reschedule then
 if v_existing is null then raise exception 'Não existe retorno para remarcar.'; end if;
 perform private.capo_scheilla_followup_notice(v_existing,'Remarcação de retorno Psicologia','Solicitação da psicóloga para remarcar a consulta de ' || to_char(v_existing_start at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI') || '. Contatar paciente e realizar remarcação pelo fluxo administrativo.');
 return jsonb_build_object('status','requested','appointment_id',v_existing,'appointment_date',v_existing_start,'interval_days',v_days); end if;
 if v_existing is not null then return jsonb_build_object('status',case when v_days is null then 'choose_interval' else 'existing' end,'appointment_id',v_existing,'appointment_date',v_existing_start,'interval_days',v_days); end if;
 if v_days is null and p_specific_start is null then return jsonb_build_object('status','choose_interval'); end if;
 v_start:=coalesce(p_specific_start,((a.appointment_date at time zone 'America/Sao_Paulo')+make_interval(days=>v_days)) at time zone 'America/Sao_Paulo');
 if v_start<=a.appointment_date then raise exception 'Retorno deve ser posterior ao atendimento.' using errcode='22023'; end if;
 if (v_start<=now() and not private.capo_temporal_homologation_allowed()) or not exists(select 1 from public.get_available_appointment_slots(a.professional_id,(v_start at time zone 'America/Sao_Paulo')::date) s where s.slot_start=v_start) then perform private.capo_scheilla_followup_notice(a.id,'Retorno Psicologia — horário indisponível','Verificar alternativa na agenda oficial para o retorno previsto em ' || to_char(v_start at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI') || '. Presença registrada.'); return jsonb_build_object('status','unavailable','interval_days',v_days,'target',v_start); end if;
 begin
 v_result:=public.create_appointment_for_interface(a.patient_id,a.professional_id,v_start,'retorno',null,'retorno_profissional');
 exception when exclusion_violation or unique_violation or check_violation or sqlstate '22023' then
 perform private.capo_scheilla_followup_notice(a.id,'Retorno Psicologia — horário indisponível','Verificar alternativa na agenda oficial para o retorno previsto em ' || to_char(v_start at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI') || '. Presença registrada.'); return jsonb_build_object('status','unavailable','interval_days',v_days,'target',v_start);
 end;
 perform private.capo_scheilla_followup_notice(a.id,'Retorno Psicologia — aviso pendente','Retorno individual agendado para ' || to_char(v_start at time zone 'America/Sao_Paulo','DD/MM/YYYY HH24:MI') || '. Abrir a agenda oficial, avisar paciente e registrar contato.'); return jsonb_build_object('status','scheduled','interval_days',v_days,'appointment',v_result,'appointment_id',v_result->>'appointment_id','appointment_date',v_start);
end;$function$

REVOKE ALL ON FUNCTION public.capo_scheilla_individual_continuity(uuid,integer,timestamptz,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.capo_scheilla_individual_continuity(uuid,integer,timestamptz,boolean) TO authenticated;
