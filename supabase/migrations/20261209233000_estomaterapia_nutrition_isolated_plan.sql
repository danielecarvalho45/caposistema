-- CAPO | Estomaterapia: plano alimentar próprio, sem criar pacientes CAPO.
-- Acesso somente à nutricionista Juliana, no ambiente autorizado.
CREATE TABLE IF NOT EXISTS private.estomaterapia_nutrition_plans (
 patient_id uuid PRIMARY KEY REFERENCES private.sad_external_patients(id),
 plan_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
 updated_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.estomaterapia_nutrition_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.estomaterapia_nutrition_plans FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.estomaterapia_assert_nutrition_author()
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
BEGIN
 PERFORM private.sad_assert_internal_access();
 IF NOT public.has_app_role('profissional')
    OR public.capo_effective_professional_id()
       IS DISTINCT FROM 'a15e4860-82be-44cf-965c-2d76fb66c062'::uuid
 THEN
    RAISE EXCEPTION 'Somente a nutricionista responsável pode gerir o plano Estomaterapia.'
      USING ERRCODE='42501';
 END IF;
END;
$f$;
REVOKE ALL ON FUNCTION private.estomaterapia_assert_nutrition_author()
 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.get_estomaterapia_nutrition_for_interface(p_appointment_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
DECLARE v_result jsonb;
BEGIN
 PERFORM private.estomaterapia_assert_nutrition_author();
 SELECT jsonb_build_object(
  'patient_id',p.id,'patient_name',p.patient_name,'cms',p.cms,
  'appointment_id',a.id,'start_at',a.start_at,
  'professional_id',a.professional_id,'author_name',pr.full_name,
  'author_registration',coalesce(pr.professional_registration,''),
  'plan_snapshot',coalesce(n.plan_snapshot,'{}'::jsonb),
  'plan_updated_at',n.updated_at
 ) INTO v_result
 FROM private.sad_external_appointments a
 JOIN private.sad_external_patients p ON p.id=a.patient_id
 JOIN public.professionals pr ON pr.id=a.professional_id
 LEFT JOIN private.estomaterapia_nutrition_plans n ON n.patient_id=p.id
 WHERE a.id=p_appointment_id
 AND a.professional_id='a15e4860-82be-44cf-965c-2d76fb66c062'::uuid;
 IF v_result IS NULL THEN RAISE EXCEPTION 'Atendimento Estomaterapia não localizado.' USING ERRCODE='22023'; END IF;
 RETURN v_result;
END;$f$;
REVOKE ALL ON FUNCTION public.get_estomaterapia_nutrition_for_interface(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_estomaterapia_nutrition_for_interface(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_estomaterapia_nutrition_for_interface(
 p_appointment_id uuid,p_plan jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','auth','pg_temp'
AS $f$
DECLARE v_patient uuid; v_key text; v_result jsonb;
BEGIN
 PERFORM private.estomaterapia_assert_nutrition_author();
 IF p_plan IS NULL OR jsonb_typeof(p_plan)<>'object'
    OR length(p_plan::text)>60000 THEN
  RAISE EXCEPTION 'Plano alimentar inválido.' USING ERRCODE='22023';
 END IF;
 FOR v_key IN SELECT jsonb_object_keys(p_plan) LOOP
  IF v_key NOT IN ('document_title','breakfast','lunch','dessert_lunch','snack',
   'dinner','dessert_dinner','hydration','nutritional_supplement','other_guidance',
   'oncology_guidance','additional_notes')
     OR jsonb_typeof(p_plan->v_key)<>'string' THEN
   RAISE EXCEPTION 'Campo inválido no plano alimentar.' USING ERRCODE='22023';
  END IF;
 END LOOP;
 SELECT a.patient_id INTO v_patient FROM private.sad_external_appointments a
 WHERE a.id=p_appointment_id AND a.professional_id=
  'a15e4860-82be-44cf-965c-2d76fb66c062'::uuid;
 IF v_patient IS NULL THEN
  RAISE EXCEPTION 'Atendimento Estomaterapia não localizado.' USING ERRCODE='22023';
 END IF;
 INSERT INTO private.estomaterapia_nutrition_plans(patient_id,plan_snapshot,updated_by)
 VALUES(v_patient,p_plan,auth.uid())
 ON CONFLICT(patient_id) DO UPDATE SET
  plan_snapshot=excluded.plan_snapshot,
  updated_by=excluded.updated_by,updated_at=now();
 SELECT public.get_estomaterapia_nutrition_for_interface(p_appointment_id) INTO v_result;
 RETURN v_result;
END;$f$;
REVOKE ALL ON FUNCTION public.save_estomaterapia_nutrition_for_interface(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_estomaterapia_nutrition_for_interface(uuid,jsonb) TO authenticated;
