import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/crypto";
import { getKind, type SlotConfig } from "@/lib/providers";

type Llm = { baseUrl: string; model: string; key: string };

function toLlm(c: SlotConfig | null | undefined): Llm | null {
  if (!c) return null;
  const d = getKind(c.kind)?.defaults;
  const baseUrl = c.baseUrl || d?.baseUrl;
  const retired = c.kind === "gemini" && (!c.model || /^gemini-(1|2)\./.test(c.model));
  const model = retired ? d?.model : c.model || d?.model;
  return baseUrl && model && c.key ? { baseUrl, model, key: c.key } : null;
}

// The person's own script writer (and backup), read from their saved keys.
export async function writersFor(userId: string): Promise<Llm[]> {
  const { data } = await createAdminClient().from("api_keys").select("provider,ciphertext").eq("user_id", userId).in("provider", ["script", "openai"]);
  const out: Llm[] = [];
  for (const row of data ?? []) {
    let plain = "";
    try {
      plain = decrypt(row.ciphertext as string);
    } catch {
      continue;
    }
    if ((row.provider as string) === "script") {
      try {
        const c = JSON.parse(plain) as SlotConfig;
        const main = toLlm(c);
        const backup = toLlm(c.backup);
        if (main) out.unshift(main);
        if (backup) out.push(backup);
      } catch {
        /* unreadable: skipped */
      }
    } else if (out.length === 0) {
      out.push({ baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini", key: plain });
    }
  }
  return out;
}

async function once(w: Llm, system: string, user: string, timeoutMs = 12000, maxTokens?: number): Promise<string> {
  // Gemini "thinking" models can spend a minute reasoning before they answer; for drawing we ask them to think as little as possible
  const gemini = !!maxTokens && /generativelanguage|googleapis/.test(w.baseUrl);
  const send = (effort: string | null) =>
    fetch(`${w.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${w.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: w.model,
        temperature: 0.8,
        ...(maxTokens ? { max_tokens: maxTokens } : {}),
        ...(effort ? { reasoning_effort: effort } : {}),
        messages: [
          { role: "system", content: `${system}\nReply with one JSON object and nothing else.` },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  // different Gemini models accept different settings: try the lowest thinking first, then the next, then none
  let res: Response | null = null;
  for (const effort of gemini ? ["minimal", "low", null] : [null]) {
    res = await send(effort);
    if (res.status !== 400) break;
  }
  if (!res || !res.ok) throw new Error(`${res?.status} ${(await res?.text().catch(() => "") ?? "").slice(0, 260)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? "";
}

// Tries the main writer, then the backup. Short timeouts keep this inside a serverless time limit.
export async function askJson<T>(writers: Llm[], system: string, user: string): Promise<T | null> {
  for (const w of writers) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const text = await once(w, system, user);
        const a = text.indexOf("{");
        const b = text.lastIndexOf("}");
        if (a >= 0 && b > a) return JSON.parse(text.slice(a, b + 1)) as T;
      } catch {
        /* try again, then the next writer */
      }
    }
  }
  return null;
}

// Like askJson but with a longer wait and the real reason when every writer fails (used by the Training drawer).
export async function askJsonDetailed<T>(writers: Llm[], system: string, user: string, timeoutMs = 50000): Promise<{ data: T | null; error: string }> {
  const errors: string[] = [];
  // one shared time budget for all writers, so the whole request ends before the server limit (60 s) cuts the connection
  const deadline = Date.now() + timeoutMs;
  for (let i = 0; i < writers.length; i++) {
    // "safeguard" models only check content for safety (and have tiny free limits): use a real writing model from the same account instead
    const w = /safeguard/i.test(writers[i].model) && /groq\.com/.test(writers[i].baseUrl) ? { ...writers[i], model: "openai/gpt-oss-120b" } : writers[i];
    const left = deadline - Date.now();
    if (left < 5000) { errors.push("no time left to try the next AI"); break; }
    // keep ~12 s for the backup writer so a slow main writer cannot use up the whole wait
    const mine = i < writers.length - 1 && left > 30000 ? left - 12000 : left;
    // free Groq accounts reject big requests (token-per-minute limit), so ask them for a shorter answer
    const maxTokens = /groq\.com/.test(w.baseUrl) ? 3200 : 8000;
    try {
      let text: string;
      try {
        text = await once(w, system, user, mine, maxTokens);
      } catch (e1) {
        // "high demand" (503) and "slow down" (429) usually pass in a few seconds: wait and try this writer once more
        if (/^(503|429|500)/.test(e1 instanceof Error ? e1.message : "") && deadline - Date.now() > 18000) {
          await new Promise((r) => setTimeout(r, 3000));
          text = await once(w, system, user, Math.max(8000, mine - 3000), maxTokens);
        } else throw e1;
      }
      const clean = text.replace(/```(?:json)?/gi, "");
      const a = clean.indexOf("{");
      const b = clean.lastIndexOf("}");
      const a2 = clean.indexOf("[");
      const b2 = clean.lastIndexOf("]");
      // some models answer with a bare list of shapes instead of {name, shapes}
      if (a2 >= 0 && b2 > a2 && (a < 0 || a2 < a)) return { data: { shapes: JSON.parse(clean.slice(a2, b2 + 1)) } as T, error: "" };
      if (a >= 0 && b > a) return { data: JSON.parse(clean.slice(a, b + 1)) as T, error: "" };
      errors.push(`${w.model} did not answer with a drawing.`);
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      errors.push(/timeout|abort/i.test(m) ? `${w.model} took too long to answer.` : `${w.model} said: ${m.slice(0, 260)}`);
    }
  }
  return { data: null, error: errors.join(" Then ") };
}
