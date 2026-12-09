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
  if (action !== "slots" && action !== "book") {
    return respond({ error: "Operação não suportada." }, 400, origin);
  }
  const db = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const rpc = action === "slots" ? "sad_public_slots_for_edge" : "sad_book_for_edge";
    const args = action === "slots"
      ? { p_token: token, p_date: date }
      : { p_token: token, p_patient_name: String(input.name).trim(),
          p_cms: String(input.cms), p_start: start };
    const { data, error } = await db.rpc(rpc, args);
    if (error) {
      const invalid = error.code === "42501";
      const conflict = error.code === "23505";
      return respond({ error: invalid ? "Link SAD não autorizado ou revogado."
        : conflict ? "O horário foi ocupado ou não está mais disponível. Atualize a agenda."
        : "Não foi possível concluir. Verifique o dia e o horário." },
        invalid ? 403 : conflict ? 409 : 400, origin);
    }
    return respond(data, 200, origin);
  } catch {
    return respond({ error: "Serviço de agendamento indisponível." }, 503, origin);
  }
});
