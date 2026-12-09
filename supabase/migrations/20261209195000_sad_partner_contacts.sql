-- CAPO | SAD Juliana — contatos e responsáveis do estabelecimento externo.
-- Identificação administrativa do parceiro, sem persistir o segredo do link.
CREATE TABLE IF NOT EXISTS private.sad_partner_contacts (
 professional_id uuid PRIMARY KEY REFERENCES public.professionals(id),
 scheduler_name text NOT NULL DEFAULT '',
 coordinator_name text NOT NULL DEFAULT '',
 phone_1 text NOT NULL DEFAULT '',
 phone_2 text NOT NULL DEFAULT '',
 email_1 text NOT NULL DEFAULT '',
 email_2 text NOT NULL DEFAULT '',
 updated_by uuid,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT sad_scheduler_name_check CHECK(length(scheduler_name)<=160),
 CONSTRAINT sad_coordinator_name_check CHECK(length(coordinator_name)<=160),
 CONSTRAINT sad_phone_1_check CHECK(phone_1='' OR phone_1 ~ '^55[1-9][0-9]{9,10}$'),
 CONSTRAINT sad_phone_2_check CHECK(phone_2='' OR phone_2 ~ '^55[1-9][0-9]{9,10}$'),
 CONSTRAINT sad_email_1_check CHECK(email_1='' OR (length(email_1)<=254 AND email_1 ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')),
 CONSTRAINT sad_email_2_check CHECK(email_2='' OR (length(email_2)<=254 AND email_2 ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'))
);
ALTER TABLE private.sad_partner_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.sad_partner_contacts FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.get_sad_partner_contacts_for_interface()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $body$
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF NOT public.has_app_role('administrador') THEN
  RAISE EXCEPTION 'Cadastro de contatos SAD restrito ao Gestor CAPO.' USING ERRCODE='42501';
 END IF;
 RETURN coalesce((SELECT jsonb_build_object(
  'scheduler_name',scheduler_name,'coordinator_name',coordinator_name,
  'phone_1',phone_1,'phone_2',phone_2,'email_1',email_1,'email_2',email_2)
 FROM private.sad_partner_contacts
 WHERE professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid),
 '{"scheduler_name":"","coordinator_name":"","phone_1":"","phone_2":"","email_1":"","email_2":""}'::jsonb);
END;$body$;
REVOKE ALL ON FUNCTION public.get_sad_partner_contacts_for_interface() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_sad_partner_contacts_for_interface() TO authenticated;

CREATE OR REPLACE FUNCTION public.save_sad_partner_contacts_for_interface(
 p_scheduler_name text,p_coordinator_name text,p_phone_1 text DEFAULT '',
 p_phone_2 text DEFAULT '',p_email_1 text DEFAULT '',p_email_2 text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $body$
DECLARE v_scheduler text:=btrim(coalesce(p_scheduler_name,''));
 v_coordinator text:=btrim(coalesce(p_coordinator_name,''));
 v_p1 text:=btrim(coalesce(p_phone_1,''));
 v_p2 text:=btrim(coalesce(p_phone_2,''));
 v_e1 text:=lower(btrim(coalesce(p_email_1,'')));
 v_e2 text:=lower(btrim(coalesce(p_email_2,'')));
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF NOT public.has_app_role('administrador') THEN
  RAISE EXCEPTION 'Cadastro de contatos SAD restrito ao Gestor CAPO.' USING ERRCODE='42501';
 END IF;
 IF length(v_scheduler) NOT BETWEEN 3 AND 160 OR length(v_coordinator) NOT BETWEEN 3 AND 160
 THEN RAISE EXCEPTION 'Informe o responsável pelo agendamento e a coordenadora do SAD.' USING ERRCODE='22023';END IF;
 IF v_p1<>'' AND v_p1!~'^55[1-9][0-9]{9,10}$' OR
    v_p2<>'' AND v_p2!~'^55[1-9][0-9]{9,10}$'
 THEN RAISE EXCEPTION 'Telefones devem conter DDI 55, DDD e número, somente dígitos.' USING ERRCODE='22023';END IF;
 IF v_e1<>'' AND (length(v_e1)>254 OR v_e1!~*'^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
 OR v_e2<>'' AND (length(v_e2)>254 OR v_e2!~*'^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
 THEN RAISE EXCEPTION 'E-mail SAD inválido.' USING ERRCODE='22023';END IF;
 IF v_p1='' AND v_p2='' AND v_e1='' AND v_e2='' THEN
  RAISE EXCEPTION 'Cadastre pelo menos um telefone ou e-mail.' USING ERRCODE='22023';END IF;
 INSERT INTO private.sad_partner_contacts(
  professional_id,scheduler_name,coordinator_name,phone_1,phone_2,email_1,email_2,
  updated_by,updated_at)
 VALUES('a15e4860-82be-44cf-965c-2d76fb66c062'::uuid,
  v_scheduler,v_coordinator,v_p1,v_p2,v_e1,v_e2,auth.uid(),now())
 ON CONFLICT(professional_id) DO UPDATE SET
  scheduler_name=EXCLUDED.scheduler_name,
  coordinator_name=EXCLUDED.coordinator_name,
  phone_1=EXCLUDED.phone_1,
  phone_2=EXCLUDED.phone_2,
  email_1=EXCLUDED.email_1,
  email_2=EXCLUDED.email_2,
  updated_by=EXCLUDED.updated_by,
  updated_at=now();
 RETURN jsonb_build_object('saved',true,'scheduler_name',v_scheduler,
  'coordinator_name',v_coordinator);
END;$body$;
REVOKE ALL ON FUNCTION public.save_sad_partner_contacts_for_interface(text,text,text,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_sad_partner_contacts_for_interface(text,text,text,text,text,text) TO authenticated;

COMMENT ON TABLE private.sad_partner_contacts IS
 'CAPO: responsáveis e canais operacionais SAD; token permanente jamais armazenado nesta tabela.';
