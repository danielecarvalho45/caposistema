-- Exclusividade SAD: ocultar vagas da segunda-feira na API de novos pacientes CAPO,
-- mas manter a consulta privada de vagas SAD para Juliana/estabelecimento.
DO $patch$
DECLARE v_src text;v_old text;v_new text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO v_src
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='get_available_appointment_slots'
 LIMIT 1;
 IF md5(v_src)<>'9d830955d86b9cee2646699efd43632f' THEN
  RAISE EXCEPTION 'A função de vagas CAPO mudou; a alteração SAD exige revisão.';
 END IF;
 v_old:=E'    return query\n    with config as (';
 v_new:=E'    -- SAD: segundas da Juliana ficam exclusivas enquanto houver link externo ativo.\n'
  ||E'    if p_professional_id=''a15e4860-82be-44cf-965c-2d76fb66c062''::uuid\n'
  ||E'      and extract(dow from p_date)=1\n'
  ||E'      and exists(select 1 from private.sad_partner_links sl\n'
  ||E'        where sl.professional_id=p_professional_id and sl.enabled and sl.revoked_at is null)\n'
  ||E'    then return; end if;\n\n'
  ||v_old;
 IF position(v_old IN v_src)=0 THEN
  RAISE EXCEPTION 'Ponto de inserção da função de vagas não encontrado.';
 END IF;
 EXECUTE replace(v_src,v_old,v_new);
END;$patch$;
