import { useEffect, useState, useCallback, useRef } from "preact/hooks";

// ---------- tiny store ----------
export function store<T>(initial: T) {
  let v = initial;
  const subs = new Set<(v: T) => void>();
  return {
    get: () => v,
    set: (n: T) => { v = n; subs.forEach((s) => s(v)); },
    sub: (fn: (v: T) => void) => { subs.add(fn); return () => subs.delete(fn); },
  };
}
export function useStore<T>(s: ReturnType<typeof store<T>>): T {
  const [v, setV] = useState(s.get());
  useEffect(() => { setV(s.get()); return s.sub(setV) as any; }, [s]);
  return v;
}

// ---------- router ----------
export const route = store<string>(location.pathname + location.search);
export function navigate(to: string, replace = false) {
  if (to === location.pathname + location.search) return;
  if (replace) history.replaceState(null, "", to); else history.pushState(null, "", to);
  route.set(to);
  window.scrollTo({ top: 0 });
}
window.addEventListener("popstate", () => route.set(location.pathname + location.search));
document.addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest?.("a");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = a.getAttribute("href");
  if (!href || !href.startsWith("/") || href.startsWith("//") || a.target === "_blank" || a.hasAttribute("download") || href.startsWith("/api/")) return;
  e.preventDefault();
  navigate(href);
});
export function useRoute() {
  const r = useStore(route);
  const [path, qs] = r.split("?");
  return { path, query: new URLSearchParams(qs || "") };
}

// ---------- sync status ----------
export type SyncState = { state: "idle" | "saving" | "saved" | "offline" | "error"; message?: string; retry?: () => void };
export const sync = store<SyncState>({ state: "idle" });
let pending = 0;
let savedTimer: any;
const offlineQueue: (() => Promise<void>)[] = [];
export const online = store<boolean>(navigator.onLine);
window.addEventListener("online", () => { online.set(true); flushQueue(); });
window.addEventListener("offline", () => { online.set(false); sync.set({ state: "offline" }); });
async function flushQueue() {
  while (offlineQueue.length) {
    const job = offlineQueue.shift()!;
    try { await job(); } catch { break; }
  }
}

import { handle, ApiError, sb } from "./data";
export { ApiError, sb };

type Opts = { method?: string; body?: unknown; track?: boolean; signal?: AbortSignal };
// track = this is a user save: drive the honest sync indicator (Saving → Saved / Could not save / Waiting to sync).
export async function api<T = any>(path: string, opts: Opts = {}): Promise<T> {
  const method = opts.method || (opts.body !== undefined ? "POST" : "GET");
  const track = opts.track ?? method !== "GET";
  const exec = async (): Promise<T> => {
    if (opts.signal?.aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
    try {
      return (await handle(path, method, opts.body)) as T;
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 401 && !path.startsWith("/api/auth/")) session.set({ ...session.get(), user: null, loaded: true });
        throw e;
      }
      throw new ApiError(navigator.onLine ? (e as Error)?.message || "Something went wrong." : "You're offline.", navigator.onLine ? 500 : 0, null);
    }
  };
  if (!track) return exec();
  pending++;
  sync.set({ state: "saving" });
  try {
    const r = await exec();
    pending--;
    if (pending <= 0) {
      pending = 0;
      sync.set({ state: "saved" });
      clearTimeout(savedTimer);
      savedTimer = setTimeout(() => { if (sync.get().state === "saved") sync.set({ state: "idle" }); }, 2500);
    }
    return r;
  } catch (e) {
    pending = Math.max(0, pending - 1);
    if (e instanceof ApiError && e.status === 0) {
      if (!navigator.onLine) {
        // Waiting to sync: retry automatically when the connection returns.
        return new Promise<T>((resolve, reject) => {
          sync.set({ state: "offline" });
          offlineQueue.push(() => api<T>(path, opts).then(resolve, (err) => { reject(err); throw err; }));
        });
      }
      sync.set({ state: "error", message: e.message, retry: () => api(path, opts).catch(() => {}) });
    } else if (e instanceof ApiError && e.status === 409) {
      sync.set({ state: "error", message: e.message });
    } else if (e instanceof ApiError && e.status >= 500) {
      sync.set({ state: "error", message: e.message, retry: () => api(path, opts).catch(() => {}) });
    } else {
      sync.set({ state: "idle" });
    }
    throw e;
  }
}

// ---------- session ----------
export type User = { id: string; email: string; full_name: string; role: "student" | "staff"; email_verified_at: number | null; onboarding_completed: boolean; onboarding_step: number; theme: "dark" | "light"; reduce_motion: boolean };
export const session = store<{ user: User | null; loaded: boolean; email_delivery?: string }>({ user: null, loaded: false });
export async function refreshSession() {
  try {
    const r = await api<{ user: User | null; email_delivery: string }>("/api/auth/session", { track: false });
    session.set({ user: r.user, loaded: true, email_delivery: r.email_delivery });
    if (r.user) applyPrefs(r.user.theme, r.user.reduce_motion);
  } catch {
    session.set({ user: null, loaded: true });
  }
}
export function applyPrefs(theme: string, reduce: boolean) {
  document.documentElement.dataset.theme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.reduceMotion = reduce ? "1" : "0";
  try { localStorage.setItem("cp_ui", JSON.stringify({ theme, reduce })); } catch {}
}
try { const p = JSON.parse(localStorage.getItem("cp_ui") || "null"); if (p) applyPrefs(p.theme, p.reduce); } catch {}

// ---------- toasts ----------
export type Toast = { id: number; kind: "ok" | "err" | "info"; text: string };
export const toasts = store<Toast[]>([]);
let tid = 0;
export function toast(text: string, kind: Toast["kind"] = "ok") {
  const id = ++tid;
  toasts.set([...toasts.get(), { id, kind, text }]);
  setTimeout(() => toasts.set(toasts.get().filter((t) => t.id !== id)), 4200);
}

// ---------- data hook ----------
export function useApi<T = any>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);
  const ctr = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (!path) { setLoading(false); return; }
    ctr.current?.abort();
    const c = new AbortController();
    ctr.current = c;
    setLoading(true); setError(null);
    try { const d = await api<T>(path, { signal: c.signal }); if (!c.signal.aborted) setData(d); }
    catch (e) { if ((e as Error).name !== "AbortError") setError((e as Error).message); }
    finally { if (!c.signal.aborted) setLoading(false); }
  }, [path, ...deps]);
  useEffect(() => { load(); return () => ctr.current?.abort(); }, [load]);
  return { data, error, loading, reload: load, setData };
}

// ---------- formatting ----------
export const naira = (n: number | null | undefined, cur = "NGN") =>
  n === null || n === undefined || Number.isNaN(n) ? "—" : new Intl.NumberFormat("en-NG", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n);
export const fmtDate = (v: number | string | null | undefined) => {
  if (v === null || v === undefined || v === "") return "—";
  const d = typeof v === "number" ? new Date(v) : new Date(String(v).length === 10 ? v + "T00:00:00" : v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
export const daysUntil = (iso: string) => Math.ceil((new Date(iso + "T00:00:00").getTime() - Date.now()) / 86_400_000);
export const VER_LABEL: Record<string, string> = {
  verified: "Officially verified", awaiting: "Awaiting verification", historical: "Historical information", institution_confirmation: "Institution confirmation required",
};
export const STAGES: { id: string; label: string }[] = [
  { id: "exploring", label: "Exploring courses" }, { id: "preparing_jamb", label: "Preparing for JAMB" }, { id: "sat_jamb", label: "Sat JAMB" },
  { id: "awaiting_results", label: "Awaiting results" }, { id: "awaiting_admission", label: "Awaiting admission" }, { id: "admitted", label: "Admitted" },
  { id: "clearance", label: "Clearance" }, { id: "enrolled", label: "Enrolled" },
];
export const GOALS = [
  { id: "admission", label: "Admission guidance" }, { id: "resources", label: "Study resources" }, { id: "laptop", label: "Laptop planning" },
  { id: "budget", label: "Budgeting" }, { id: "accommodation", label: "Accommodation" }, { id: "first_year", label: "First-year preparation" },
];
export function initials(name: string) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("") || "?"; }
export function useDebounced<T>(v: T, ms = 250) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}
export function setTitle(t: string) { document.title = t ? `${t} · CampusPath` : "CampusPath — Your Future. Your Course. Your Path."; }

// Keep the UI session in sync with Supabase Auth (token refresh, sign-out in another tab, email-link sign-in).
sb.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") setTimeout(() => refreshSession(), 0);
});
