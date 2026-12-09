-- Remarcação interna de primeira consulta SAD não é nova primeira consulta via link;
-- ignora somente a proteção contra CMS já agendado, preservando conflitos de horários.
DO $patch$
DECLARE v_src text;v_old text;v_new text;
BEGIN
 SELECT pg_get_functiondef(oid) INTO v_src FROM pg_proc WHERE proname='sad_book_core'
  AND pronamespace='private'::regnamespace;
 IF md5(v_src)<>'f638cf6419e47c2ec8a0d055a84a7d1d' THEN
  RAISE EXCEPTION 'Função SAD alterada, revisão necessária.';END IF;
 v_old:=E'  IF EXISTS(SELECT 1 FROM private.sad_external_appointments a\n'
  ||E'   JOIN private.sad_external_patients p ON p.id=a.patient_id';
 v_new:=E'  IF p_source=''sad_externo'' AND EXISTS(SELECT 1 FROM private.sad_external_appointments a\n'
  ||E'   JOIN private.sad_external_patients p ON p.id=a.patient_id';
 IF position(v_old IN v_src)=0 THEN RAISE EXCEPTION 'Local da deduplicação SAD não encontrado.';END IF;
 EXECUTE replace(v_src,v_old,v_new);
END;$patch$;
