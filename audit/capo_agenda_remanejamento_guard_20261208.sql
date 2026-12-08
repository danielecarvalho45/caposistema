CREATE OR REPLACE FUNCTION private.capo_agenda_remanejamento_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private AS $$
BEGIN
 IF NEW.status IN ('completed','refused','cancelled','returned') AND NEW.status IS DISTINCT FROM OLD.status AND EXISTS (SELECT 1 FROM private.capo_agenda_remanejamento_items i WHERE i.request_id=NEW.id AND (EXISTS(SELECT 1 FROM public.patient_appointments a WHERE a.id=i.patient_appointment_id AND lower(coalesce(a.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')) OR EXISTS(SELECT 1 FROM public.family_psychology_appointments a WHERE a.id=i.family_appointment_id AND lower(coalesce(a.attendance_status,'agendado')) NOT IN ('cancelado','cancelada','remarcado','remarcada')))) THEN
 RAISE EXCEPTION 'Resolva todas as consultas afetadas antes de encerrar ou devolver esta solicitação.' USING ERRCODE='22023';
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.capo_agenda_remanejamento_guard() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER trg_capo_agenda_remanejamento_guard BEFORE UPDATE OF status ON public.administrative_requests FOR EACH ROW EXECUTE FUNCTION private.capo_agenda_remanejamento_guard();