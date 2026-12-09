-- SAD: isolamento estrito entre ambiente de produção e homologação.
CREATE OR REPLACE FUNCTION private.sad_assert_internal_access()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_accepted_current_legal_term()
  OR NOT EXISTS(SELECT 1 FROM public.user_accounts ua
      WHERE ua.auth_user_id=auth.uid() AND ua.is_active)
  OR NOT private.capo_professional_visible_in_current_context(
      'a15e4860-82be-44cf-965c-2d76fb66c062'::uuid)
  OR NOT (
   public.has_app_role('administrador')
   OR public.has_app_role('administrativo_operacional')
   OR public.has_app_role('coordenador')
   OR (public.has_app_role('profissional')
     AND public.capo_effective_professional_id()='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid)
  )
 THEN RAISE EXCEPTION 'Sem permissão neste ambiente para administrar agenda SAD.'
  USING ERRCODE='42501'; END IF;
END;$f$;
REVOKE ALL ON FUNCTION private.sad_assert_internal_access() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.get_sad_juliana_appointments_for_interface(p_start_date date,p_end_date date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
DECLARE v_p uuid:='a15e4860-82be-44cf-965c-2d76fb66c062';
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date<p_start_date
  OR p_end_date-p_start_date>62 THEN
  RAISE EXCEPTION 'Período inválido.' USING ERRCODE='22023';END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'patient_name',p.patient_name,
  'cms',p.cms,'start',a.start_at,'end',a.end_at,'kind',a.kind,'status',a.status,
  'return_from_id',a.return_from_id) ORDER BY a.start_at)
  FROM private.sad_external_appointments a
  JOIN private.sad_external_patients p ON p.id=a.patient_id
  WHERE a.professional_id=v_p AND
   (a.start_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN p_start_date AND p_end_date),
  '[]'::jsonb);
END;$f$;
REVOKE ALL ON FUNCTION public.get_sad_juliana_appointments_for_interface(date,date)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_sad_juliana_appointments_for_interface(date,date) TO authenticated;

-- Somente titular no ambiente correspondente pode criar/revogar/consultar link.
CREATE OR REPLACE FUNCTION public.issue_sad_juliana_link_for_interface()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','extensions','pg_temp'
AS $f$
DECLARE v_token text; v_p uuid:='a15e4860-82be-44cf-965c-2d76fb66c062';
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF NOT public.has_app_role('administrador') THEN
  RAISE EXCEPTION 'Somente Gestor CAPO pode emitir link SAD.' USING ERRCODE='42501';END IF;
 IF EXISTS(SELECT 1 FROM private.sad_partner_links
  WHERE professional_id=v_p AND enabled AND revoked_at IS NULL) THEN
  RAISE EXCEPTION 'Já existe link SAD ativo. Revogue antes de criar outro.' USING ERRCODE='23505';END IF;
 v_token:=encode(extensions.gen_random_bytes(32),'hex');
 INSERT INTO private.sad_partner_links(professional_id,token_hash,created_by)
 VALUES(v_p,encode(extensions.digest(v_token,'sha256'),'hex'),auth.uid());
 RETURN v_token;
END;$f$;
REVOKE ALL ON FUNCTION public.issue_sad_juliana_link_for_interface() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.issue_sad_juliana_link_for_interface() TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_sad_juliana_link_for_interface()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF NOT public.has_app_role('administrador') THEN
  RAISE EXCEPTION 'Somente Gestor CAPO pode revogar link SAD.' USING ERRCODE='42501';END IF;
 UPDATE private.sad_partner_links SET enabled=false,revoked_at=now()
 WHERE professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
  AND enabled AND revoked_at IS NULL;
 RETURN FOUND;
END;$f$;
REVOKE ALL ON FUNCTION public.revoke_sad_juliana_link_for_interface() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.revoke_sad_juliana_link_for_interface() TO authenticated;

CREATE OR REPLACE FUNCTION public.sad_link_status_for_interface()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF NOT public.has_app_role('administrador') THEN
  RAISE EXCEPTION 'Somente Gestor CAPO pode consultar link SAD.' USING ERRCODE='42501';END IF;
 RETURN coalesce((SELECT jsonb_build_object('active',true,'created_at',created_at)
 FROM private.sad_partner_links
 WHERE professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
  AND enabled AND revoked_at IS NULL
 ORDER BY created_at DESC LIMIT 1),'{"active":false}'::jsonb);
END;$f$;
REVOKE ALL ON FUNCTION public.sad_link_status_for_interface() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sad_link_status_for_interface() TO authenticated;
