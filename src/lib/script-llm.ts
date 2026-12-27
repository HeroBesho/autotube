import { createAdminClient } from "@/lib/supabase/admin";
import { decrypt } from "@/lib/crypto";
import { getKind, type SlotConfig } from "@/lib/providers";
import { pickEffective } from "@/lib/key-scope";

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
export async function writersFor(userId: string, channelId?: string | null): Promise<Llm[]> {
  const { data: all } = await createAdminClient().from("api_keys").select("provider,ciphertext,channel_id").eq("user_id", userId).in("provider", ["script", "openai"]);
  // The channel's own script writer wins over the shared one.
  const data = Array.from(pickEffective(all ?? [], channelId).values()).map((e) => e.row);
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

// Reads a model's answer even when it is slightly broken: trailing commas, one bad element, or an answer cut off in the middle.
export function parseLoose(text: string): Record<string, unknown> | null {
  const clean = text.replace(/```(?:json)?/gi, "");
  const a = clean.indexOf("{");
  const a2 = clean.indexOf("[");
  const start = a >= 0 && (a2 < 0 || a < a2) ? a : a2;
  if (start < 0) return null;
  const body = clean.slice(start);
  const tryParse = (t: string): unknown => { try { return JSON.parse(t.replace(/,\s*([}\]])/g, "$1")); } catch { return undefined; } };
  const whole = tryParse(body.slice(0, body.lastIndexOf(body[0] === "{" ? "}" : "]") + 1));
  if (whole && typeof whole === "object") return Array.isArray(whole) ? { shapes: whole } : (whole as Record<string, unknown>);
  // salvage: pull out every complete {...} object inside the "shapes" list one by one
  const si = body.search(/"shapes"\s*:\s*\[/);
  const from = si >= 0 ? body.indexOf("[", si) + 1 : body[0] === "[" ? 1 : -1;
  if (from < 1) return null;
  const shapes: unknown[] = [];
  let depth = 0, begin = -1, inStr = false, esc = false;
  for (let i = from; i < body.length; i++) {
    const c = body[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") { if (depth++ === 0) begin = i; }
    else if (c === "}" && depth > 0 && --depth === 0 && begin >= 0) {
      const o = tryParse(body.slice(begin, i + 1));
      if (o && typeof o === "object") shapes.push(o);
      begin = -1;
    } else if (c === "]" && depth === 0) break;
  }
  const nm = body.match(/"name"\s*:\s*"([^"]{1,40})"/);
  return shapes.length ? { name: nm?.[1], shapes } : null;
}

// Can this writer look at a picture? (Gemini, OpenAI, OpenRouter and the vision models can; most small Groq models cannot.)
export const canSee = (w: Llm): boolean => /generativelanguage|googleapis|openai\.com|openrouter|anthropic/.test(w.baseUrl) || /vision|llama-4|scout|maverick|gpt-4o|gpt-4\.1|gemini|pixtral|qwen.*vl/i.test(w.model);

async function once(w: Llm, system: string, user: string, timeoutMs = 12000, maxTokens?: number, image?: string): Promise<string> {
  // Gemini "thinking" models can spend a minute reasoning before they answer; for drawing we ask them to think as little as possible
  const gemini = !!maxTokens && /generativelanguage|googleapis/.test(w.baseUrl);
  const stream = !!maxTokens; // drawings are streamed, so an answer that is not finished in time can still be used
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  const send = (effort: string | null) =>
    fetch(`${w.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${w.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: w.model,
        temperature: 0.8,
        ...(maxTokens ? { max_tokens: maxTokens } : {}),
        ...(effort ? { reasoning_effort: effort } : {}),
        ...(stream ? { stream: true } : {}),
        messages: [
          { role: "system", content: `${system}\nReply with one JSON object and nothing else.` },
          { role: "user", content: image ? [{ type: "text", text: user }, { type: "image_url", image_url: { url: image } }] : user },
        ],
      }),
      signal: ctl.signal,
    });
  let acc = "";
  try {
    // different Gemini models accept different settings: try the lowest thinking first, then the next, then none
    let res: Response | null = null;
    for (const effort of gemini ? ["minimal", "low", null] : [null]) {
      res = await send(effort);
      if (res.status !== 400) break;
    }
    if (!res || !res.ok) throw new Error(`${res?.status} ${(await res?.text().catch(() => "") ?? "").slice(0, 260)}`);
    if (!stream || !res.body) {
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      return data.choices?.[0]?.message?.content ?? "";
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") continue;
        try { acc += (JSON.parse(payload) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]?.delta?.content ?? ""; } catch { /* partial line */ }
      }
    }
    return acc;
  } catch (e) {
    // out of time: use what has arrived so far if it holds a few finished shapes
    if (stream && acc.length > 400 && (parseLoose(acc)?.shapes as unknown[] | undefined)?.length) return acc;
    throw e;
  } finally {
    clearTimeout(timer);
  }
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
export async function askJsonDetailed<T>(writers: Llm[], system: string, user: string, timeoutMs = 50000, image?: string): Promise<{ data: T | null; error: string }> {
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
        text = await once(w, system, user, mine, maxTokens, image);
      } catch (e1) {
        // "high demand" (503) and "slow down" (429) usually pass in a few seconds: wait and try this writer once more
        if (/^(503|429|500)/.test(e1 instanceof Error ? e1.message : "") && deadline - Date.now() > 18000) {
          await new Promise((r) => setTimeout(r, 3000));
          text = await once(w, system, user, Math.max(8000, mine - 3000), maxTokens, image);
        } else throw e1;
      }
      const parsed = parseLoose(text);
      if (parsed) return { data: parsed as T, error: "" };
      errors.push(`${w.model} did not answer with a drawing.`);
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      errors.push(/timeout|abort/i.test(m) ? `${w.model} took too long to answer.` : `${w.model} said: ${m.slice(0, 260)}`);
    }
  }
  return { data: null, error: errors.join(" Then ") };
}
