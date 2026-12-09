-- SAD: deduplicação e limite de emissão via link permanente. Alteração cirúrgica, com hash.
DO $patch$
DECLARE v_src text; v_old text;v_new text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO v_src FROM pg_proc p
 JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='private' AND p.proname='sad_book_core' LIMIT 1;
 IF md5(v_src)<>'e9dc7c82efe98ef54b2c1a738c5b24a2' THEN
  RAISE EXCEPTION 'Contrato SAD mudou; revisão necessária antes de alterar.';END IF;
 v_old:=E' PERFORM pg_advisory_xact_lock(hashtextextended(p_professional::text||'':''||v_date::text,0));';
 v_new:=v_old||E'\n -- Limite antiautomação para o link permanente; o fluxo interno não é afetado.\n'
  ||E' IF p_source=''sad_externo'' AND (SELECT count(*) FROM private.sad_external_appointments\n'
  ||E'  WHERE created_via=''sad_externo'' AND created_at>now()-interval ''1 hour'')>=50\n'
  ||E' THEN RAISE EXCEPTION ''Limite temporário de agendamentos SAD. Contate o CAPO.'' USING ERRCODE=''23505'';END IF;';
 IF position(v_old IN v_src)=0 THEN RAISE EXCEPTION 'Trava por data SAD não encontrada.';END IF;
 v_src:=replace(v_src,v_old,v_new);
 v_old:=E' ELSE\n  INSERT INTO private.sad_external_patients(patient_name,cms)';
 v_new:=E' ELSE\n'
  ||E'  IF EXISTS(SELECT 1 FROM private.sad_external_patients p\n'
  ||E'   WHERE p.cms=p_cms AND lower(btrim(p.patient_name))<>lower(btrim(p_patient_name))) THEN\n'
  ||E'   RAISE EXCEPTION ''CMS já existente com identificação diferente. Contate o CAPO.'' USING ERRCODE=''23505'';END IF;\n'
  ||E'  IF EXISTS(SELECT 1 FROM private.sad_external_appointments a\n'
  ||E'   JOIN private.sad_external_patients p ON p.id=a.patient_id\n'
  ||E'   WHERE p.cms=p_cms AND a.kind=''primeira_consulta''\n'
  ||E'    AND a.status IN (''agendado'',''confirmado'') AND a.start_at>=now()) THEN\n'
  ||E'   RAISE EXCEPTION ''Já existe primeira consulta SAD ativa para este CMS.'' USING ERRCODE=''23505'';END IF;\n'
  ||E'  INSERT INTO private.sad_external_patients(patient_name,cms)';
 IF position(v_old IN v_src)=0 THEN RAISE EXCEPTION 'Inserção do cadastro SAD não encontrada.';END IF;
 EXECUTE replace(v_src,v_old,v_new);
END;$patch$;
