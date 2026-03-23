import { Router } from "express";
import { requireAuth, type AuthedRequest } from "../middleware/requireAuth.js";

export const quotesRouter = Router();

type Quote = { text: string; author?: string; source?: string };

const FALLBACK: Quote[] = [
  { text: "The best way to get started is to quit talking and begin doing.", author: "Walt Disney", source: "fallback" },
  { text: "It always seems impossible until it’s done.", author: "Nelson Mandela", source: "fallback" },
  { text: "If you’re going through hell, keep going.", author: "Winston Churchill", source: "fallback" },
  { text: "Simplicity is the ultimate sophistication.", author: "Leonardo da Vinci", source: "fallback" },
  { text: "Whether you think you can or you think you can’t, you’re right.", author: "Henry Ford", source: "fallback" },
];

async function fetchWithTimeout(url: string, ms = 3500) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { "user-agent": "Remote-Job-Tracker/1.0" } as any });
    return res;
  } finally {
    clearTimeout(id);
  }
}

async function getQuoteFromPublicApis(): Promise<Quote | null> {
  // Try multiple public endpoints (no key) and normalize.
  // If any of these become unavailable, we fall back.
  try {
    // quotable (community-run; may change)
    const r1 = await fetchWithTimeout("https://api.quotable.io/random?maxLength=160", 3500);
    if (r1.ok) {
      const j = (await r1.json()) as any;
      if (typeof j?.content === "string" && j.content.trim()) {
        return { text: j.content.trim(), author: typeof j.author === "string" ? j.author : undefined, source: "quotable" };
      }
    }
  } catch {
    // ignore
  }

  try {
    // zenquotes
    const r2 = await fetchWithTimeout("https://zenquotes.io/api/random", 3500);
    if (r2.ok) {
      const j = (await r2.json()) as any;
      const item = Array.isArray(j) ? j[0] : null;
      if (item && typeof item.q === "string" && item.q.trim()) {
        return { text: item.q.trim(), author: typeof item.a === "string" ? item.a : undefined, source: "zenquotes" };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

quotesRouter.get("/random", requireAuth, async (_req: AuthedRequest, res) => {
  const q = (await getQuoteFromPublicApis()) ?? FALLBACK[Math.floor(Math.random() * FALLBACK.length)]!;
  res.json(q);
});

