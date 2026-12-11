-- CAPO — correção cirúrgica do upload odontológico via RLS.
-- A política storage.objects capo_documents_authenticated_insert invoca
-- private.capo_storage_document_access(name,'insert') como authenticated.
-- O REVOKE anterior retirou EXECUTE e quebrou todos os uploads do bucket que
-- passam por esta política (incluindo o PDF do Gestor Titular).
-- Restaurar somente a execução necessária à avaliação da política; manter
-- a função private, SECURITY DEFINER, verificações internas, RLS e demais grants.
GRANT EXECUTE ON FUNCTION private.capo_storage_document_access(text,text) TO authenticated;
