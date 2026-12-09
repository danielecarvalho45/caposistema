import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.116.0";

// Token de alta entropia no fragmento da página: nunca em query string.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const origins = new Set([
  "https://caposistema.pages.dev",
  "https://rough-credit-fc72.administrativo-capo.workers.dev",
]);
function respond(body: unknown, code: number, origin: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
  };
  if (origins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return new Response(code === 204 ? null : JSON.stringify(body), { status: code, headers });
}
Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin") ?? "";
  if (!origins.has(origin)) return respond({ error: "Origem não autorizada." }, 403, origin);
  if (request.method === "OPTIONS") return respond({}, 204, origin);
  if (request.method !== "POST") return respond({ error: "Método não permitido." }, 405, origin);
  if (Number(request.headers.get("content-length") ?? 0) > 1200) {
    return respond({ error: "Requisição muito grande." }, 413, origin);
  }
  if (!SUPABASE_URL || !SERVICE_KEY) return respond({ error: "Serviço indisponível." }, 503, origin);
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return respond({ error: "Dados inválidos." }, 400, origin); }
  const token = typeof input.token === "string" ? input.token : "";
  const action = input.action;
  if (!/^[a-f0-9]{64}$/.test(token)) return respond({ error: "Link inválido." }, 403, origin);
  const date = typeof input.date === "string" ? input.date : "";
  const start = typeof input.start === "string" ? input.start : "";
  if (action === "slots" && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return respond({ error: "Data inválida." }, 400, origin);
  }
  if (action === "book" && (typeof input.name !== "string" ||
      !/^[0-9]{5,20}$/.test(String(input.cms ?? "")) ||
      input.name.trim().length < 3 || input.name.trim().length > 160 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(start))) {
    return respond({ error: "Preencha nome, CMS e horário válidos." }, 400, origin);
  }
  const actions = ["slots", "book", "book_return", "status", "cancel", "reschedule", "list", "reschedule_by_id", "cancel_by_id", "absences", "absence_contact", "absence_rebook"];
  if (!actions.includes(String(action))) {
    return respond({ error: "Operação não suportada." }, 400, origin);
  }
  const receipt = typeof input.receipt === "string" ? input.receipt : "";
  const cms = typeof input.cms === "string" ? input.cms : "";
  if (["status", "cancel", "reschedule", "book_return"].includes(String(action)) &&
      (!/^[a-f0-9]{48}$/.test(receipt) || !/^[0-9]{5,20}$/.test(cms))) {
    return respond({ error: "Informe o código do comprovante e o CMS." }, 400, origin);
  }
  if (["reschedule", "book_return", "reschedule_by_id", "absence_rebook"].includes(String(action)) &&
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(start)) {
    return respond({ error: "Selecione um horário válido em outra segunda-feira." }, 400, origin);
  }
  const appointmentId = typeof input.appointmentId === "string" ? input.appointmentId : "";
  const startDate = typeof input.startDate === "string" ? input.startDate : "";
  const endDate = typeof input.endDate === "string" ? input.endDate : "";
  if (["reschedule_by_id", "cancel_by_id", "absence_contact", "absence_rebook"].includes(String(action)) && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(appointmentId)) {
    return respond({ error: "Agendamento inválido." }, 400, origin);
  }
  if (action === "list" && (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate))) {
    return respond({ error: "Período inválido." }, 400, origin);
  }
  const db = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const params: Record<string, Record<string, string>> = {
      slots: { p_token: token, p_date: date },
      list: { p_token: token, p_start_date: startDate, p_end_date: endDate },
      reschedule_by_id: { p_token: token, p_appointment_id: appointmentId, p_new_start: start },
      cancel_by_id: { p_token: token, p_appointment_id: appointmentId },
      absences: { p_token: token },
      absence_contact: { p_token: token, p_appointment_id: appointmentId },
      absence_rebook: { p_token: token, p_appointment_id: appointmentId, p_new_start: start },
      book: { p_token: token, p_patient_name: String(input.name ?? "").trim(),
        p_cms: cms, p_start: start },
      book_return: { p_token: token, p_receipt: receipt, p_cms: cms, p_start: start },
      status: { p_token: token, p_receipt: receipt, p_cms: cms },
      cancel: { p_token: token, p_receipt: receipt, p_cms: cms },
      reschedule: { p_token: token, p_receipt: receipt, p_cms: cms,
        p_new_start: start },
    };
    const routes: Record<string, string> = {
      slots: "sad_public_slots_for_edge",
      list: "sad_partner_appointments_for_edge",
      reschedule_by_id: "sad_partner_reschedule_by_id_for_edge",
      cancel_by_id: "sad_partner_cancel_by_id_for_edge",
      absences: "sad_absences_for_edge",
      absence_contact: "sad_absence_contact_for_edge",
      absence_rebook: "sad_absence_rebook_for_edge",
      book: "sad_book_for_edge",
      book_return: "sad_book_return_for_edge",
      status: "sad_appointment_status_for_edge",
      cancel: "sad_cancel_for_edge",
      reschedule: "sad_reschedule_for_edge",
    };
    const { data, error } = await db.rpc(routes[String(action)], params[String(action)]);
    if (error) {
      const invalid = error.code === "42501";
      const conflict = error.code === "23505";
      const generic = action === "status"
        ? "Agendamento não localizado. Confira o comprovante e o CMS."
        : action === "cancel"
          ? "Não foi possível cancelar. Confira se a consulta ainda está agendada."
          : ["reschedule", "reschedule_by_id"].includes(String(action))
            ? "Remarcação não concluída. Escolha outra segunda-feira e atualize os horários."
            : "Não foi possível concluir. Verifique o dia e o horário.";
      return respond({ error: invalid ? "Link SAD não autorizado ou revogado."
        : conflict ? "O horário foi ocupado ou não está mais disponível. Atualize a agenda."
        : generic }, invalid ? 403 : conflict ? 409 : 400, origin);
    }
    return respond(data, 200, origin);
  } catch {
    return respond({ error: "Serviço de agendamento indisponível." }, 503, origin);
  }
});
