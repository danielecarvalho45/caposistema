-- CAPO | SAD — retorno externo de 30 min somente após atendimento SAD confirmado.
-- Preserva primeira consulta de 60 min (dois blocos consecutivos), histórico e RLS.
CREATE FUNCTION public.sad_book_return_for_edge(
  p_token text,p_receipt text,p_cms text,p_start timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','public','private','extensions','pg_temp'
AS $body$
DECLARE
 v_professional uuid;
 v_source_id uuid;
 v_previous private.sad_external_appointments%rowtype;
 v_patient private.sad_external_patients%rowtype;
 v_new jsonb;
 v_receipt text;
 v_date date;
BEGIN
 v_professional:=private.sad_assert_external_service(p_token);
 v_source_id:=private.sad_resolve_receipt(p_receipt,p_cms,v_professional);
 SELECT * INTO v_previous FROM private.sad_external_appointments
  WHERE id=v_source_id FOR UPDATE;
 IF v_previous.status<>'confirmado' OR v_previous.start_at>now() THEN
   RAISE EXCEPTION 'Retorno exige atendimento SAD anterior concluído e confirmado.'
     USING ERRCODE='22023';
 END IF;
 SELECT * INTO v_patient FROM private.sad_external_patients
  WHERE id=v_previous.patient_id AND cms=p_cms;
 IF NOT FOUND THEN
   RAISE EXCEPTION 'Dados SAD não correspondem ao comprovante.' USING ERRCODE='22023';
 END IF;
 IF EXISTS (
  SELECT 1 FROM private.sad_external_appointments a
  WHERE a.return_from_id=v_previous.id
   AND a.status IN ('agendado','confirmado','faltou')
 ) THEN
   RAISE EXCEPTION 'Já existe retorno vinculado a esta consulta.' USING ERRCODE='23505';
 END IF;
 v_date:=(p_start AT TIME ZONE 'America/Sao_Paulo')::date;
 IF v_date>(now() AT TIME ZONE 'America/Sao_Paulo')::date+120 THEN
   RAISE EXCEPTION 'Data além do período autorizado.' USING ERRCODE='22023';
 END IF;
 -- O núcleo consulta a grade oficial de 30 min e impede colisões sob lock de data.
 v_new:=private.sad_book_core(v_professional,v_patient.patient_name,p_cms,
   p_start,'retorno','sad_externo',v_previous.id);
 IF (v_new->>'end')::timestamptz-(v_new->>'start')::timestamptz
    <>interval '30 minutes' THEN
   RAISE EXCEPTION 'Retorno SAD exige exatamente 30 minutos.' USING ERRCODE='22023';
 END IF;
 v_receipt:=encode(extensions.gen_random_bytes(24),'hex');
 INSERT INTO private.sad_booking_receipts(appointment_id,receipt_hash)
 VALUES((v_new->>'appointment_id')::uuid,
   encode(extensions.digest(v_receipt,'sha256'),'hex'));
 RETURN v_new||jsonb_build_object('receipt',v_receipt,'status','agendado');
END;$body$;
REVOKE ALL ON FUNCTION public.sad_book_return_for_edge(text,text,text,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sad_book_return_for_edge(text,text,text,timestamptz) TO service_role;
