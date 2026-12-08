CREATE TABLE private.capo_agenda_remanejamento_blocks (
 request_id uuid NOT NULL REFERENCES public.administrative_requests(id) ON DELETE RESTRICT,
 block_id uuid NOT NULL REFERENCES public.agenda_blocks(id) ON DELETE RESTRICT,
 PRIMARY KEY(request_id,block_id), UNIQUE(block_id)
);
CREATE TABLE private.capo_agenda_remanejamento_items (
 request_id uuid NOT NULL REFERENCES public.administrative_requests(id) ON DELETE RESTRICT,
 patient_appointment_id uuid REFERENCES public.patient_appointments(id) ON DELETE RESTRICT,
 family_appointment_id uuid REFERENCES public.family_psychology_appointments(id) ON DELETE RESTRICT,
 original_start timestamptz NOT NULL,
 original_end timestamptz NOT NULL,
 CHECK (num_nonnulls(patient_appointment_id,family_appointment_id)=1),
 CHECK (original_end>original_start),
 UNIQUE(request_id,patient_appointment_id),
 UNIQUE(request_id,family_appointment_id)
);
ALTER TABLE private.capo_agenda_remanejamento_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.capo_agenda_remanejamento_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.capo_agenda_remanejamento_blocks,private.capo_agenda_remanejamento_items FROM PUBLIC,anon,authenticated;
CREATE INDEX ON private.capo_agenda_remanejamento_items(patient_appointment_id) WHERE patient_appointment_id IS NOT NULL;
CREATE INDEX ON private.capo_agenda_remanejamento_items(family_appointment_id) WHERE family_appointment_id IS NOT NULL;
COMMENT ON TABLE private.capo_agenda_remanejamento_blocks IS 'CAPO: vínculos privados da solicitação de remanejamento por bloqueio operacional.';
COMMENT ON TABLE private.capo_agenda_remanejamento_items IS 'CAPO: referências originais de consultas atingidas; sem cópia de nomes ou dados clínicos.';