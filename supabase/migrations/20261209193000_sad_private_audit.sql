-- CAPO SAD: trilha de auditoria segregada; registra ações e IDs, sem replicar CMS/nome.
CREATE TABLE IF NOT EXISTS private.sad_external_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 appointment_id uuid NOT NULL,
 event_type text NOT NULL,
 previous_status text,
 new_status text,
 origin text,
 actor_id uuid,
 occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sad_external_audit_appointment_idx
 ON private.sad_external_audit(appointment_id,occurred_at DESC);
ALTER TABLE private.sad_external_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.sad_external_audit FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.sad_audit_appointment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path='pg_catalog','private','public','auth','pg_temp'
AS $f$
BEGIN
 INSERT INTO private.sad_external_audit(
 appointment_id,event_type,previous_status,new_status,origin,actor_id)
 VALUES(NEW.id,TG_OP,
  CASE WHEN TG_OP='UPDATE' THEN OLD.status ELSE NULL END,
  NEW.status,NEW.created_via,auth.uid());
 RETURN NEW;
END;$f$;
REVOKE ALL ON FUNCTION private.sad_audit_appointment() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS trg_sad_external_audit ON private.sad_external_appointments;
CREATE TRIGGER trg_sad_external_audit
 AFTER INSERT OR UPDATE ON private.sad_external_appointments
 FOR EACH ROW EXECUTE FUNCTION private.sad_audit_appointment();
