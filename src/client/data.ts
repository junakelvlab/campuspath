// Data layer: the app's single backend interface. Pages call api("/api/..."); this module maps each
// route to Supabase (Auth + PostgREST). Every private query relies on RLS keyed on auth.uid() — the
// client never sends a user_id that the database trusts.
import { createClient, type PostgrestError, type User as SbUser } from "@supabase/supabase-js";
import { runChecker } from "./checker";

export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || "https://pkmtwplyyrlubmdxbydm.supabase.co";
// Publishable (public) key — safe in client code; all access is governed by RLS.
export const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) || "sb_publishable_ZFYBEDWBIQhRIE1GjzfTzA_yMgPspt9";
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit", storageKey: "cp-auth" },
});

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly data: any) { super(message); }
}
function pgErr(e: PostgrestError | null, fallback = "Request failed"): never {
  const code = e?.code || "";
  const status = code === "23505" ? 409 : code === "42501" ? 403 : code === "PGRST116" ? 404 : code.startsWith("23") || code.startsWith("22") ? 400 : !e?.code && /fetch|network/i.test(e?.message || "") ? 0 : 500;
  const msg = status === 403 ? "You don't have permission to do that." : status === 409 ? "That already exists." : status === 400 ? "Some values aren't valid. Check the fields and try again." : status === 0 ? "Network error — check your connection." : status === 500 && /too many reports/i.test(e?.message || "") ? "Too many reports. Please try later." : e?.message || fallback;
  throw new ApiError(msg, status, { code, details: e?.details });
}
async function must<T>(p: PromiseLike<{ data: T; error: PostgrestError | null }>): Promise<T> {
  let r;
  try { r = await p; } catch (e) { throw new ApiError(navigator.onLine ? "Network error — check your connection." : "You're offline.", 0, null); }
  if (r.error) pgErr(r.error);
  return r.data;
}
async function uid(): Promise<string> {
  const { data } = await sb.auth.getSession();
  const id = data.session?.user?.id;
  if (!id) throw new ApiError("Please sign in to continue.", 401, null);
  return id;
}
const origin = () => location.origin;
const str = (v: unknown, max = 500) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const int = (v: unknown) => { if (v === null || v === undefined || v === "") return null; const n = Math.round(Number(v)); return Number.isFinite(n) ? n : null; };
const dateStr = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const bool = (v: unknown) => !!v && v !== "0";
const like = (q: string) => `%${q.replace(/[%_,()*]/g, " ").trim()}%`;

// ---------- auth ----------
const NEUTRAL_LOGIN = "Email or password is incorrect.";
function authMsg(m: string) {
  if (/rate limit|too many/i.test(m)) return "Too many attempts. Please wait a while and try again.";
  if (/not authorized|not allowed/i.test(m)) return "We couldn't send email to that address from this deployment yet. Please contact support.";
  return m;
}
async function sessionUser() {
  const { data } = await sb.auth.getSession();
  const u = data.session?.user;
  if (!u) return { user: null, email_delivery: "supabase" };
  const [p, r] = await Promise.all([
    sb.from("profiles").select("full_name, onboarding_completed_at, onboarding_step, theme, reduce_motion").eq("user_id", u.id).maybeSingle(),
    sb.from("user_roles").select("role").eq("user_id", u.id).maybeSingle(),
  ]);
  const pr: any = p.data || {};
  return {
    user: { id: u.id, email: u.email!, full_name: pr.full_name || (u.user_metadata as any)?.full_name || "", role: r.data?.role ? "staff" : "student",
      email_verified_at: u.email_confirmed_at || null, onboarding_completed: !!pr.onboarding_completed_at, onboarding_step: pr.onboarding_step ?? 0,
      theme: pr.theme || "dark", reduce_motion: !!pr.reduce_motion },
    email_delivery: "supabase",
  };
}

const R: [string, RegExp, (m: RegExpMatchArray, b: any, q: URLSearchParams) => Promise<any>][] = [];
const route = (method: string, re: RegExp, fn: (m: RegExpMatchArray, b: any, q: URLSearchParams) => Promise<any>) => R.push([method, re, fn]);

route("GET", /^\/api\/auth\/session$/, () => sessionUser());
route("POST", /^\/api\/auth\/signup$/, async (_m, b) => {
  const fields: Record<string, string> = {};
  if (!str(b.full_name, 120)) fields.full_name = "Enter your full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(b.email || "").trim())) fields.email = "Enter a valid email address.";
  if (typeof b.password !== "string" || b.password.length < 8 || !/[A-Za-z]/.test(b.password) || !/[0-9]/.test(b.password)) fields.password = "Use at least 8 characters with a letter and a number.";
  if (b.password !== b.confirm_password) fields.confirm_password = "Passwords do not match.";
  if (b.accept_terms !== true) fields.accept_terms = "Please accept the Terms and Privacy Policy.";
  if (Object.keys(fields).length) throw new ApiError("Please fix the highlighted fields.", 400, { fields });
  const { data, error } = await sb.auth.signUp({ email: String(b.email).trim().toLowerCase(), password: b.password, options: { data: { full_name: str(b.full_name, 120) }, emailRedirectTo: `${origin()}/verify` } });
  if (error) {
    if (/already registered|exists/i.test(error.message)) return { ok: true, email_delivery: "sent" }; // neutral
    if (/password/i.test(error.message) && error.status === 422) throw new ApiError(error.message, 400, { fields: { password: error.message } });
    throw new ApiError(authMsg(error.message), error.status || 400, null);
  }
  return { ok: true, email_delivery: "sent", has_session: !!data.session };
});
route("POST", /^\/api\/auth\/login$/, async (_m, b) => {
  const { error } = await sb.auth.signInWithPassword({ email: String(b.email || "").trim().toLowerCase(), password: String(b.password || "") });
  if (error) {
    if (/email not confirmed/i.test(error.message)) throw new ApiError("Please verify your email address first. Check your inbox for the link, or resend it below.", 403, { unverified: true });
    if (/rate limit|too many/i.test(error.message)) throw new ApiError("Too many sign-in attempts. Please wait and try again.", 429, null);
    throw new ApiError(NEUTRAL_LOGIN, 401, null);
  }
  return { ok: true };
});
route("POST", /^\/api\/auth\/logout$/, async () => { await sb.auth.signOut(); return { ok: true }; });
route("POST", /^\/api\/auth\/resend-verification$/, async (_m, b) => {
  const { data } = await sb.auth.getSession();
  const email = data.session?.user?.email || String(b?.email || "").trim().toLowerCase();
  if (!email) throw new ApiError("Enter your email address.", 400, null);
  const { error } = await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${origin()}/verify` } });
  if (error) throw new ApiError(authMsg(error.message), error.status || 400, null);
  return { ok: true, message: "If the account still needs verifying, a new link is on its way. It may take a few minutes." };
});
route("POST", /^\/api\/auth\/forgot$/, async (_m, b) => {
  const email = String(b.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError("Enter a valid email address.", 400, null);
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${origin()}/reset` });
  if (error && /rate limit|too many/i.test(error.message)) throw new ApiError("Too many requests. Please try again later.", 429, null);
  return { ok: true, email_delivery: "configured" }; // neutral regardless of account existence
});
route("POST", /^\/api\/auth\/reset$/, async (_m, b) => {
  if (typeof b.password !== "string" || b.password.length < 8 || !/[A-Za-z]/.test(b.password) || !/[0-9]/.test(b.password)) throw new ApiError("Use at least 8 characters with a letter and a number.", 400, { fields: { password: "Use at least 8 characters with a letter and a number." } });
  if (b.password !== b.confirm_password) throw new ApiError("Passwords do not match.", 400, { fields: { confirm_password: "Passwords do not match." } });
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new ApiError("This reset link is invalid or has expired.", 400, { status: "invalid" });
  const { error } = await sb.auth.updateUser({ password: b.password });
  if (error) throw new ApiError(authMsg(error.message), 400, { fields: { password: error.message } });
  await sb.auth.signOut({ scope: "global" });
  return { ok: true };
});
route("POST", /^\/api\/auth\/change-password$/, async (_m, b) => {
  const { data } = await sb.auth.getSession();
  const email = data.session?.user?.email;
  if (!email) throw new ApiError("Please sign in to continue.", 401, null);
  const chk = await sb.auth.signInWithPassword({ email, password: String(b.current_password || "") });
  if (chk.error) throw new ApiError("Current password is incorrect.", 400, { fields: { current_password: "Current password is incorrect." } });
  if (typeof b.password !== "string" || b.password.length < 8 || !/[A-Za-z]/.test(b.password) || !/[0-9]/.test(b.password)) throw new ApiError("Use at least 8 characters with a letter and a number.", 400, { fields: { password: "Use at least 8 characters with a letter and a number." } });
  const { error } = await sb.auth.updateUser({ password: b.password });
  if (error) throw new ApiError(authMsg(error.message), 400, { fields: { password: error.message } });
  await sb.auth.signOut({ scope: "others" });
  return { ok: true };
});

// ---------- catalogue (public read via RLS) ----------
route("GET", /^\/api\/catalogue\/meta$/, async () => {
  const [st, se, fi] = await Promise.all([
    must(sb.from("institutions").select("state").not("state", "is", null).limit(1000)),
    must(sb.from("academic_sessions").select("label, phase, notes").order("label")),
    must(sb.from("courses").select("field")),
  ]);
  return { states: [...new Set((st as any[]).map((r) => r.state))].sort(), sessions: se, fields: [...new Set((fi as any[]).map((r) => r.field).filter(Boolean))].sort() };
});
route("GET", /^\/api\/institutions$/, async (_m, _b, q) => {
  let qb = sb.from("institutions").select("id, slug, name, acronym, ownership, category, state, city, website, verification_status, checked_at, academic_session, programmes(count)").eq("status", "published");
  const s = (q.get("q") || "").trim().slice(0, 80);
  if (s) { const l = like(s); qb = qb.or(`name.ilike.${l},acronym.ilike.${l},state.ilike.${l},city.ilike.${l}`); }
  const own = q.get("ownership"); if (own) qb = qb.eq("ownership", own);
  const state = q.get("state"); if (state) qb = qb.eq("state", state);
  const cat = q.get("category"); if (cat) qb = qb.eq("category", cat);
  const course = q.get("course");
  if (course) {
    const ids = (await must(sb.from("programmes").select("institution_id").eq("course_id", course).eq("status", "published"))) as any[];
    qb = qb.in("id", ids.length ? [...new Set(ids.map((r) => r.institution_id))] : ["__none__"]);
  }
  const rows = (await must(qb.order("name").limit(200))) as any[];
  return { institutions: rows.map((r) => ({ ...r, programme_count: r.programmes?.[0]?.count ?? 0, programmes: undefined })) };
});
route("GET", /^\/api\/institutions\/([^/]+)$/, async (m) => {
  const key = decodeURIComponent(m[1]);
  const inst = (await must(sb.from("institutions").select("*").or(`slug.eq.${key},id.eq.${key}`).maybeSingle())) as any;
  if (!inst) throw new ApiError("Institution not found.", 404, null);
  const [programmes, dates, articles] = await Promise.all([
    must(sb.from("programmes").select("id, name, faculty, department, jamb_code, duration, qualification, verification_status, academic_session, checked_at, course_id, courses(slug)").eq("institution_id", inst.id).eq("status", "published").order("name")),
    must(sb.from("key_dates").select("*").eq("institution_id", inst.id).eq("status", "published").order("start_date")),
    must(sb.from("guide_articles").select("*").eq("institution_id", inst.id).eq("status", "published").order("sort")),
  ]);
  return { institution: inst, programmes: (programmes as any[]).map((p) => ({ ...p, course_slug: p.courses?.slug })), dates, articles };
});
route("GET", /^\/api\/courses$/, async (_m, _b, q) => {
  let qb = sb.from("courses").select("id, slug, name, field, overview, careers, interests, verification_status, programmes(count), course_aliases(alias)").eq("status", "published");
  const s = (q.get("q") || "").trim().slice(0, 80);
  if (s) {
    const l = like(s);
    const al = (await must(sb.from("course_aliases").select("course_id").ilike("alias", s.length <= 4 ? s.replace(/[%_]/g, "") : l))) as any[];
    const ids = al.map((a) => a.course_id);
    qb = qb.or(`name.ilike.${l},field.ilike.${l},interests.ilike.${l},careers.ilike.${l},study_areas.ilike.${l}${ids.length ? `,id.in.(${ids.join(",")})` : ""}`);
  }
  const f = q.get("field"); if (f) qb = qb.eq("field", f);
  const rows = (await must(qb.order("name"))) as any[];
  return { courses: rows.map((c) => ({ ...c, institution_count: c.programmes?.[0]?.count ?? 0, aliases: (c.course_aliases || []).map((a: any) => a.alias).join(", "), programmes: undefined, course_aliases: undefined })) };
});
route("GET", /^\/api\/courses\/([^/]+)$/, async (m) => {
  const key = decodeURIComponent(m[1]);
  const course = (await must(sb.from("courses").select("*").or(`slug.eq.${key},id.eq.${key}`).maybeSingle())) as any;
  if (!course) throw new ApiError("Course not found.", 404, null);
  const [aliases, programmes, general, steps, res, chk] = await Promise.all([
    must(sb.from("course_aliases").select("alias").eq("course_id", course.id).eq("status", "published")),
    must(sb.from("programmes").select("id, name, verification_status, academic_session, institutions!inner(name, acronym, slug, state, ownership, status)").eq("course_id", course.id).eq("status", "published")),
    must(sb.from("requirement_sets").select("*").eq("scope", "jamb_general").eq("course_id", course.id).eq("status", "published")),
    sb.from("roadmap_steps").select("id", { count: "exact", head: true }).eq("course_id", course.id).eq("status", "published"),
    sb.from("resources").select("id", { count: "exact", head: true }).eq("course_id", course.id).eq("status", "published"),
    sb.from("checklist_templates").select("id", { count: "exact", head: true }).eq("course_id", course.id).eq("scope", "course").eq("status", "published"),
  ]);
  return {
    course, aliases: (aliases as any[]).map((a) => a.alias),
    programmes: (programmes as any[]).map((p) => ({ id: p.id, name: p.name, verification_status: p.verification_status, academic_session: p.academic_session, institution_name: p.institutions.name, acronym: p.institutions.acronym, institution_slug: p.institutions.slug, state: p.institutions.state, ownership: p.institutions.ownership })),
    general_requirements: general, counts: { roadmap: steps.count ?? 0, resources: res.count ?? 0, checklist: chk.count ?? 0 },
  };
});
route("GET", /^\/api\/programmes\/([^/]+)$/, async (m) => {
  const p = (await must(sb.from("programmes").select("*, institutions(name, acronym, slug, website, admission_portal, state, city, ownership), courses(slug, name, overview, careers, study_areas)").eq("id", decodeURIComponent(m[1])).maybeSingle())) as any;
  if (!p) throw new ApiError("Programme not found.", 404, null);
  const [inst, gen] = await Promise.all([
    must(sb.from("requirement_sets").select("*").eq("scope", "institution").eq("programme_id", p.id).eq("status", "published").order("route", { ascending: false })),
    p.course_id ? must(sb.from("requirement_sets").select("*").eq("scope", "jamb_general").eq("course_id", p.course_id).eq("status", "published")) : Promise.resolve([]),
  ]);
  const i = p.institutions || {}, c = p.courses || {};
  return { programme: { ...p, institution_name: i.name, institution_acronym: i.acronym, acronym: i.acronym, institution_slug: i.slug, website: i.website, admission_portal: i.admission_portal, state: i.state, city: i.city, ownership: i.ownership, course_slug: c.slug, course_name: c.name, institutions: undefined, courses: undefined }, institution_requirements: inst, general_requirements: gen };
});
route("GET", /^\/api\/key-dates$/, async () => ({ dates: await must(sb.from("key_dates").select("*").eq("status", "published").order("start_date", { ascending: true, nullsFirst: false })) }));
route("GET", /^\/api\/roadmap\/([^/]+)$/, async (m) => {
  const cid = decodeURIComponent(m[1]);
  const [steps, resources] = await Promise.all([
    must(sb.from("roadmap_steps").select("*").eq("course_id", cid).eq("status", "published").order("phase").order("sort")),
    must(sb.from("resources").select("*").or(`course_id.eq.${cid},course_id.is.null`).eq("status", "published").order("topic")),
  ]);
  return { steps, resources };
});
route("GET", /^\/api\/guides$/, async (_m, _b, q) => {
  let qb = sb.from("guide_articles").select("*").eq("status", "published");
  if (q.get("section")) qb = qb.eq("section", q.get("section")!);
  return { articles: await must(qb.order("sort")) };
});
route("GET", /^\/api\/equipment-catalog$/, async () => ({ items: await must(sb.from("equipment_catalog").select("*").eq("status", "published").order("price_ngn")) }));
route("POST", /^\/api\/reports$/, async (_m, b) => {
  const msg = str(b.message, 2000);
  if (!msg || msg.length < 10) throw new ApiError("Please describe the issue (at least 10 characters).", 400, { fields: { message: "Please describe the issue (at least 10 characters)." } });
  await must(sb.from("reports").insert({ kind: ["inaccuracy", "support", "other"].includes(b.kind) ? b.kind : "inaccuracy", message: msg, page_url: str(b.page_url, 300), entity_type: str(b.entity_type, 40), entity_id: str(b.entity_id, 80) }));
  return { ok: true };
});

// ---------- private student data ----------
type Spec = { table: string; order: [string, boolean][]; fields: Record<string, (v: unknown) => unknown>; required?: string };
const enumOf = (vals: string[], d: string) => (v: unknown) => (vals.includes(v as string) ? v : d);
const OWNED: Record<string, Spec> = {
  checklist: { table: "checklist_items", order: [["category", true], ["sort", true], ["created_at", true]], required: "title", fields: {
    category: (v) => str(v, 60) ?? "Personal and daily", title: (v) => str(v, 200), done: bool, priority: enumOf(["essential", "recommended", "optional"], "recommended"),
    est_price: int, actual_price: int, note: (v) => str(v, 1000), due_date: dateStr, sort: (v) => int(v) ?? 0 } },
  shortlist: { table: "shortlist", order: [["created_at", true]], required: "institution_id", fields: {
    institution_id: (v) => str(v, 80), programme_id: (v) => str(v, 80), note: (v) => str(v, 1000), jamb_choice: (v) => { const n = int(v); return n && n >= 1 && n <= 4 ? n : null; } } },
  budget: { table: "budget_plans", order: [["created_at", true]], fields: { name: (v) => str(v, 80) ?? "My budget", currency: (v) => str(v, 3) ?? "NGN", total_budget: int } },
  entries: { table: "budget_entries", order: [["category", true], ["created_at", true]], required: "label", fields: {
    plan_id: (v) => str(v, 80), category: (v) => str(v, 60) ?? "Other", label: (v) => str(v, 120), estimated: int, actual: int,
    recurrence: enumOf(["one_time", "monthly", "per_semester", "per_session"], "one_time"), source_note: (v) => str(v, 300) } },
  equipment: { table: "saved_equipment", order: [["created_at", true]], required: "name", fields: {
    catalog_id: (v) => str(v, 80), name: (v) => str(v, 120), category: (v) => str(v, 40) ?? "laptop", cpu: (v) => str(v, 120), ram_gb: int, storage_gb: int, storage_type: (v) => str(v, 20),
    os: (v) => str(v, 60), condition: (v) => str(v, 40), seller: (v) => str(v, 120), price_ngn: int, price_date: dateStr,
    source_url: (v) => { const s = str(v, 500); try { return s && /^https?:$/.test(new URL(s).protocol) ? s : null; } catch { return null; } }, note: (v) => str(v, 1000) } },
  reminders: { table: "reminders", order: [["due_date", true], ["created_at", true]], required: "title", fields: {
    title: (v) => str(v, 200), due_date: dateStr, done: bool, note: (v) => str(v, 1000), key_date_id: (v) => str(v, 80) } },
};
for (const [name, spec] of Object.entries(OWNED)) {
  route("GET", new RegExp(`^/api/me/${name}$`), async (_m, _b, q) => {
    await uid();
    let qb: any = sb.from(spec.table).select(name === "shortlist" ? "*, institutions(name, acronym), programmes(name)" : "*");
    if (name === "entries" && q.get("plan_id")) qb = qb.eq("plan_id", q.get("plan_id"));
    for (const [c, asc] of spec.order) qb = qb.order(c, { ascending: asc, nullsFirst: false });
    const rows = (await must(qb)) as any[];
    return { items: name === "shortlist" ? rows.map((r) => ({ ...r, institution_name: r.institutions?.name, institution_acronym: r.institutions?.acronym, programme_name: r.programmes?.name, institutions: undefined, programmes: undefined })) : rows };
  });
  route("POST", new RegExp(`^/api/me/${name}$`), async (_m, b) => {
    const me = await uid();
    const vals: Record<string, unknown> = {};
    for (const [f, fn] of Object.entries(spec.fields)) vals[f] = fn(b[f]);
    if (spec.required && !vals[spec.required]) throw new ApiError("Please fill in the required field.", 400, { fields: { [spec.required]: "Required" } });
    if (name === "checklist") vals.is_custom = true;
    if (name === "shortlist") {
      const dup = (await must(sb.from("shortlist").select("id").eq("institution_id", vals.institution_id as string).filter("programme_id", vals.programme_id ? "eq" : "is", vals.programme_id ?? null))) as any[];
      if (dup.length) throw new ApiError("Already in your shortlist.", 409, null);
    }
    const row = await must(sb.from(spec.table).insert({ ...vals, user_id: me }).select().single());
    return { item: row };
  });
  route("PATCH", new RegExp(`^/api/me/${name}/([^/]+)$`), async (m, b) => {
    await uid();
    const patch: Record<string, unknown> = {};
    for (const [f, fn] of Object.entries(spec.fields)) if (f in b && f !== "plan_id" && f !== "institution_id") patch[f] = fn(b[f]);
    if (!Object.keys(patch).length) throw new ApiError("Nothing to update.", 400, null);
    if (spec.required && spec.required in patch && !patch[spec.required]) throw new ApiError("This field is required.", 400, null);
    let qb: any = sb.from(spec.table).update(patch).eq("id", m[1]);
    const v = int(b.version);
    if (v !== null) qb = qb.eq("version", v);
    const rows = (await must(qb.select())) as any[];
    if (!rows.length) {
      const cur = (await must(sb.from(spec.table).select("*").eq("id", m[1]).maybeSingle())) as any;
      if (!cur) throw new ApiError("Not found.", 404, null);
      throw new ApiError("This item was changed elsewhere. The latest version has been loaded.", 409, { conflict: true, item: cur });
    }
    return { item: rows[0] };
  });
  route("DELETE", new RegExp(`^/api/me/${name}/([^/]+)$`), async (m) => {
    await uid();
    const rows = (await must(sb.from(spec.table).delete().eq("id", m[1]).select("id"))) as any[];
    if (!rows.length) throw new ApiError("Not found.", 404, null);
    return { ok: true };
  });
}

const PROFILE_SELECT = "*, courses(name, slug), institutions(name, acronym, slug), programmes(name)";
function flatProfile(p: any) {
  if (!p) return null;
  return { ...p, course_name: p.courses?.name, course_slug: p.courses?.slug, institution_name: p.institutions?.name, institution_acronym: p.institutions?.acronym, institution_slug: p.institutions?.slug, programme_name: p.programmes?.name, courses: undefined, institutions: undefined, programmes: undefined };
}
route("GET", /^\/api\/me\/profile$/, async () => {
  const me = await uid();
  const s = await sessionUser();
  const p = await must(sb.from("profiles").select(PROFILE_SELECT).eq("user_id", me).maybeSingle());
  return { user: s.user, profile: flatProfile(p) };
});
route("PUT", /^\/api\/me\/onboarding$/, async (_m, b) => {
  const me = await uid();
  await must(sb.from("profiles").update({ onboarding_step: Math.max(0, Math.min(7, int(b.step) ?? 0)), onboarding_draft: b.draft ?? {} }).eq("user_id", me));
  return { ok: true };
});
const STAGES = ["exploring", "preparing_jamb", "sat_jamb", "awaiting_results", "awaiting_admission", "admitted", "clearance", "enrolled"];
const GOALS = ["admission", "resources", "laptop", "budget", "accommodation", "first_year"];
function profileValues(d: any) {
  const inst = str(d.institution_id, 80);
  return {
    country: str(d.country, 60) ?? "Nigeria", course_id: str(d.course_id, 80), course_text: str(d.course_text, 120), undecided_course: bool(d.undecided_course),
    interests: Array.isArray(d.interests) ? d.interests.filter((x: any) => typeof x === "string").slice(0, 12) : [],
    institution_id: inst, alt_institution_ids: Array.isArray(d.alt_institution_ids) ? d.alt_institution_ids.filter((x: any) => typeof x === "string" && x !== inst).slice(0, 6) : [],
    undecided_institution: bool(d.undecided_institution), programme_id: str(d.programme_id, 80), academic_session: str(d.academic_session, 20),
    stage: STAGES.includes(d.stage) ? d.stage : null, goals: Array.isArray(d.goals) ? d.goals.filter((g: string) => GOALS.includes(g)) : [],
    admission_route: d.admission_route === "de" ? "de" : "utme",
  };
}
route("POST", /^\/api\/me\/onboarding\/complete$/, async (_m, b) => {
  const me = await uid();
  const v = profileValues(b.data ?? {});
  const cur = (await must(sb.from("profiles").select("onboarding_completed_at").eq("user_id", me).single())) as any;
  await must(sb.from("profiles").update({ ...v, onboarding_step: 7, onboarding_draft: null, onboarding_completed_at: cur.onboarding_completed_at || new Date().toISOString() }).eq("user_id", me));
  for (const iid of [v.institution_id, ...v.alt_institution_ids].filter(Boolean) as string[]) {
    const ex = (await must(sb.from("shortlist").select("id").eq("institution_id", iid))) as any[];
    if (!ex.length) { const r = await sb.from("shortlist").insert({ user_id: me, institution_id: iid, programme_id: iid === v.institution_id ? v.programme_id : null }); if (r.error && r.error.code !== "23505" && r.error.code !== "23503") pgErr(r.error); }
  }
  return { ok: true };
});
route("PUT", /^\/api\/me\/profile$/, async (_m, b) => {
  const me = await uid();
  const v = profileValues(b);
  const patch: any = { ...v };
  if (str(b.full_name, 120)) patch.full_name = str(b.full_name, 120);
  let qb = sb.from("profiles").update(patch).eq("user_id", me);
  if (b.version !== undefined && b.version !== null) qb = qb.eq("version", int(b.version)!);
  const rows = (await must(qb.select("version"))) as any[];
  if (!rows.length) throw new ApiError("Your profile was changed on another device. We've loaded the latest version.", 409, { conflict: true });
  if (patch.full_name) await sb.auth.updateUser({ data: { full_name: patch.full_name } });
  return { ok: true, version: rows[0].version };
});
route("PUT", /^\/api\/me\/preferences$/, async (_m, b) => {
  const me = await uid();
  await must(sb.from("profiles").update({ theme: b.theme === "light" ? "light" : "dark", reduce_motion: !!b.reduce_motion }).eq("user_id", me));
  return { ok: true };
});
route("PUT", /^\/api\/me\/checker-input$/, async (_m, b) => { const me = await uid(); await must(sb.from("profiles").update({ checker_input: b ?? {} }).eq("user_id", me)); return { ok: true }; });
route("POST", /^\/api\/me\/check$/, async (_m, b) => {
  const route_ = b.input?.route === "de" ? "de" : "utme";
  let inst: any = null, gen: any = null, cid = b.course_id;
  if (b.programme_id) {
    inst = ((await must(sb.from("requirement_sets").select("*").eq("scope", "institution").eq("programme_id", b.programme_id).eq("route", route_).eq("status", "published").limit(1))) as any[])[0] || null;
    if (!cid) cid = ((await must(sb.from("programmes").select("course_id").eq("id", b.programme_id).maybeSingle())) as any)?.course_id;
  }
  if (cid) gen = ((await must(sb.from("requirement_sets").select("*").eq("scope", "jamb_general").eq("course_id", cid).eq("route", route_).eq("status", "published").limit(1))) as any[])[0] || null;
  const pack = (r: any) => r ? { source_url: r.source_url, academic_session: r.academic_session, verification_status: r.verification_status, checked_at: r.checked_at, summary: r.summary, ...runChecker(r.rules, b.input ?? {}, r.verification_status === "verified") } : null;
  return { institution: pack(inst), general: pack(gen), disclaimer: "This check compares what you entered with the requirements CampusPath holds. It is not an admission decision. Final decisions rest with JAMB and the institution." };
});
route("POST", /^\/api\/me\/checklist\/seed$/, async (_m, b) => {
  const me = await uid();
  const p = (await must(sb.from("profiles").select("course_id, institution_id").eq("user_id", me).single())) as any;
  const scopes: string[] = Array.isArray(b?.scopes) ? b.scopes : ["starter", "course", "institution"];
  const ors: string[] = [];
  if (scopes.includes("starter")) ors.push("scope.eq.starter");
  if (scopes.includes("course") && p.course_id) ors.push(`and(scope.eq.course,course_id.eq.${p.course_id})`);
  if (scopes.includes("institution") && p.institution_id) ors.push(`and(scope.eq.institution,institution_id.eq.${p.institution_id})`);
  if (!ors.length) return { ok: true, added: 0 };
  const tpl = (await must(sb.from("checklist_templates").select("*").eq("status", "published").or(ors.join(",")))) as any[];
  const have = new Set(((await must(sb.from("checklist_items").select("template_id").not("template_id", "is", null))) as any[]).map((r) => r.template_id));
  const todo = tpl.filter((t) => !have.has(t.id)).map((t) => ({ user_id: me, template_id: t.id, category: t.category, title: t.title, priority: t.priority, note: t.note, sort: t.sort, is_custom: false }));
  for (let i = 0; i < todo.length; i += 100) await must(sb.from("checklist_items").insert(todo.slice(i, i + 100)));
  return { ok: true, added: todo.length };
});
route("GET", /^\/api\/me\/learning$/, async () => { await uid(); return { items: await must(sb.from("learning_progress").select("step_id, state, bookmarked, updated_at")) }; });
route("PUT", /^\/api\/me\/learning\/([^/]+)$/, async (m, b) => {
  const me = await uid();
  await must(sb.from("learning_progress").upsert({ user_id: me, step_id: decodeURIComponent(m[1]), state: ["todo", "in_progress", "done"].includes(b.state) ? b.state : "todo", bookmarked: !!b.bookmarked, updated_at: new Date().toISOString() }, { onConflict: "user_id,step_id" }));
  return { ok: true };
});
route("GET", /^\/api\/me\/summary$/, async () => {
  const me = await uid();
  const p = flatProfile(await must(sb.from("profiles").select(PROFILE_SELECT).eq("user_id", me).maybeSingle())) as any;
  const [chk, plans, entries, shortlist, equip, rem, steps, learnt, dates] = await Promise.all([
    must(sb.from("checklist_items").select("category, done")),
    must(sb.from("budget_plans").select("id, name, total_budget, currency").order("created_at")),
    must(sb.from("budget_entries").select("plan_id, estimated, actual")),
    must(sb.from("shortlist").select("id, jamb_choice, institutions(name, acronym, slug), programmes(name)").order("created_at").limit(6)),
    must(sb.from("saved_equipment").select("id, name, price_ngn").order("created_at", { ascending: false }).limit(4)),
    must(sb.from("reminders").select("*").eq("done", false).order("due_date", { ascending: true, nullsFirst: false }).limit(5)),
    p?.course_id ? must(sb.from("roadmap_steps").select("id").eq("course_id", p.course_id).eq("status", "published")) : Promise.resolve([]),
    must(sb.from("learning_progress").select("step_id").eq("state", "done")),
    must(sb.from("key_dates").select("*").eq("status", "published").is("institution_id", null).order("start_date", { ascending: true, nullsFirst: false }).limit(6)),
  ]);
  const cats = new Map<string, { category: string; total: number; done: number }>();
  for (const it of chk as any[]) { const c = cats.get(it.category) || { category: it.category, total: 0, done: 0 }; c.total++; if (it.done) c.done++; cats.set(it.category, c); }
  const stepIds = new Set((steps as any[]).map((s) => s.id));
  return {
    profile: p, checklist: { total: (chk as any[]).length, done: (chk as any[]).filter((x) => x.done).length, categories: [...cats.values()].sort((a, b) => a.category.localeCompare(b.category)) },
    budget: (plans as any[]).map((pl) => { const es = (entries as any[]).filter((e) => e.plan_id === pl.id); return { ...pl, estimated: es.reduce((a, e) => a + (e.estimated || 0), 0), actual: es.reduce((a, e) => a + (e.actual || 0), 0) }; }),
    shortlist: (shortlist as any[]).map((s) => ({ id: s.id, jamb_choice: s.jamb_choice, name: s.institutions?.name, acronym: s.institutions?.acronym, slug: s.institutions?.slug, programme_name: s.programmes?.name })),
    equipment: equip, reminders: rem, roadmap: { total: stepIds.size, done: (learnt as any[]).filter((l) => stepIds.has(l.step_id)).length }, key_dates: dates,
  };
});
route("GET", /^\/api\/me\/export$/, async () => {
  const me = await uid();
  const { data: auth } = await sb.auth.getUser();
  const tables = ["profiles", "checklist_items", "shortlist", "budget_plans", "budget_entries", "saved_equipment", "learning_progress", "reminders"];
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), account: { id: me, email: auth.user?.email, created_at: auth.user?.created_at, email_confirmed_at: auth.user?.email_confirmed_at } };
  for (const t of tables) out[t] = await must(sb.from(t).select("*"));
  out.reports = await must(sb.from("reports").select("id, kind, entity_type, entity_id, message, status, created_at").eq("user_id", me));
  return out;
});
route("POST", /^\/api\/me\/delete-account$/, async (_m, b) => {
  const { data } = await sb.auth.getSession();
  const email = data.session?.user?.email;
  if (!email) throw new ApiError("Please sign in to continue.", 401, null);
  if (b.confirm !== "DELETE") throw new ApiError("Type DELETE to confirm.", 400, { fields: { confirm: "Type DELETE to confirm." } });
  const chk = await sb.auth.signInWithPassword({ email, password: String(b.password || "") });
  if (chk.error) throw new ApiError("Password is incorrect.", 400, { fields: { password: "Password is incorrect." } });
  await must(sb.rpc("delete_my_account"));
  await sb.auth.signOut({ scope: "local" });
  return { ok: true };
});
route("GET", /^\/api\/me\/reports$/, async () => { const me = await uid(); return { items: await must(sb.from("reports").select("id, kind, entity_type, message, status, admin_note, created_at").eq("user_id", me).order("created_at", { ascending: false })) }; });

export async function handle(path: string, method: string, body: any): Promise<any> {
  const [p, qs] = path.split("?");
  const q = new URLSearchParams(qs || "");
  for (const [m, re, fn] of R) {
    if (m !== method) continue;
    const mm = p.match(re);
    if (mm) return fn(mm, body ?? {}, q);
  }
  throw new ApiError("Not found.", 404, null);
}
