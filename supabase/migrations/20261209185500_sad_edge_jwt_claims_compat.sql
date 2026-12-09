-- Compatibilidade de autorização de Edge Functions com ambas as formas de
-- armazenamento das claims JWT do PostgREST. Nunca confiar em claims do cliente.
DO $patch$
DECLARE v record;v_src text;v_old text;v_new text;
BEGIN
 v_old:='current_setting(''request.jwt.claim.role'',true) IS DISTINCT FROM ''service_role''';
 v_new:='coalesce(nullif(current_setting(''request.jwt.claim.role'',true),''''),'
  ||'nullif(current_setting(''request.jwt.claims'',true),'''')::jsonb->>''role'','''')<>''service_role''';
 FOR v IN SELECT p.oid,p.proname,md5(pg_get_functiondef(p.oid)) hash
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN ('sad_book_for_edge','sad_public_slots_for_edge')
 LOOP
  IF (v.proname='sad_book_for_edge' AND v.hash<>'1d83da79ce5ccbe2fe2e09433de53af7')
    OR (v.proname='sad_public_slots_for_edge' AND v.hash<>'47404add2182e106bbd5ad1692f0f8b0')
   THEN RAISE EXCEPTION 'Contrato da função SAD % mudou.',v.proname;END IF;
  v_src:=pg_get_functiondef(v.oid);
  IF position(v_old IN v_src)=0 THEN RAISE EXCEPTION 'Verificação de role não encontrada em %.',v.proname;END IF;
  EXECUTE replace(v_src,v_old,v_new);
 END LOOP;
END;$patch$;
