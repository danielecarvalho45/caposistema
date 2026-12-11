-- CAPO — reparar incompatibilidade entre RPC de registro de PDF e enumeração de eventos.
-- A RPC register_dentistry_pdf_for_interface grava o evento auditável pdf_generated;
-- a constraint anterior somente permitia issued/admin_started/admin_completed/admin_cancelled.
-- Acrescenta estritamente esse valor, preservando todas as condições existentes.
ALTER TABLE public.dentistry_referral_events
  DROP CONSTRAINT dentistry_referral_events_type_check;
ALTER TABLE public.dentistry_referral_events
  ADD CONSTRAINT dentistry_referral_events_type_check
  CHECK (event_type = ANY (ARRAY[
    'issued'::text,
    'admin_started'::text,
    'admin_completed'::text,
    'admin_cancelled'::text,
    'pdf_generated'::text
  ]));
