"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RedeemBox() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) return setMsg({ kind: "error", text: data.error ?? "Could not redeem the code." });

    const parts: string[] = [];
    if (data.credits) parts.push(`${data.credits} credits added`);
    if (data.plan_id) parts.push("plan updated");
    setMsg({ kind: "ok", text: parts.length ? `Done: ${parts.join(" and ")}.` : "Code redeemed." });
    setCode("");
    router.refresh();
  }

  return (
    <form onSubmit={redeem} className="flex flex-wrap gap-3">
      <label htmlFor="code" className="sr-only">
        Code
      </label>
      <input
        id="code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Enter your code"
        autoComplete="off"
        className="field min-w-[12rem] flex-1 uppercase"
      />
      <button type="submit" disabled={busy || code.trim().length < 3} className="btn-tally">
        {busy ? "Checking..." : "Redeem code"}
      </button>
      <p role="status" className={`w-full text-sm ${msg?.kind === "error" ? "text-live" : "text-tally"}`}>
        {msg?.text}
      </p>
    </form>
  );
}
