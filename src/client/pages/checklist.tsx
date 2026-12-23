import { useEffect, useMemo, useState } from "preact/hooks";
import { Icon } from "../icons";
import { Btn, PageHead, LoadingCard, ErrorState, Empty, Progress, Field, Modal } from "../ui";
import { api, useApi, setTitle, toast, naira, fmtDate, ApiError } from "../lib";

export const CATEGORIES = ["Documents and money", "Bathroom and hygiene", "Bedding and room", "Kitchen and food", "Clothes", "Tech for a student", "Stationery", "Health", "Electrical and power", "Personal and daily"];
const PRI: Record<string, { cls: string; label: string }> = { essential: { cls: "badge-ok", label: "Essential" }, recommended: { cls: "badge-info", label: "Recommended" }, optional: { cls: "badge-muted", label: "Optional" } };

export function ChecklistPage() {
  const { data, error, loading, reload, setData } = useApi<any>("/api/me/checklist");
  const prof = useApi<any>("/api/me/profile");
  const [cat, setCat] = useState("All");
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [popId, setPopId] = useState<string | null>(null);
  useEffect(() => setTitle("Preparation checklist"), []);
  const items: any[] = data?.items || [];
  const replace = (it: any) => setData({ items: items.map((x) => (x.id === it.id ? it : x)) });

  const seed = async (scopes?: string[]) => {
    setSeeding(true);
    try { const r = await api("/api/me/checklist/seed", { body: { scopes } }); toast(r.added ? `Added ${r.added} item${r.added === 1 ? "" : "s"}` : "Nothing new to add — you already have these items", r.added ? "ok" : "info"); reload(); }
    catch (x) { toast((x as Error).message, "err"); }
    finally { setSeeding(false); }
  };
  const toggle = async (it: any) => {
    const next = it.done ? 0 : 1;
    replace({ ...it, done: next });
    if (next) { setPopId(it.id); setTimeout(() => setPopId(null), 300); }
    try { const r = await api(`/api/me/checklist/${it.id}`, { method: "PATCH", body: { done: next, version: it.version } }); replace(r.item); }
    catch (x) {
      // Revert: never show success the backend didn't confirm.
      if ((x as ApiError).status === 409 && (x as ApiError).data?.item) replace((x as ApiError).data.item); else replace(it);
      toast((x as Error).message, "err");
    }
  };
  const save = async (it: any, patch: any) => {
    try { const r = await api(`/api/me/checklist/${it.id}`, { method: "PATCH", body: { ...patch, version: it.version } }); replace(r.item); return true; }
    catch (x) { if ((x as ApiError).status === 409 && (x as ApiError).data?.item) replace((x as ApiError).data.item); toast((x as Error).message, "err"); return false; }
  };
  const remove = async (it: any) => {
    if (!confirm(`Remove “${it.title}”?`)) return;
    try { await api(`/api/me/checklist/${it.id}`, { method: "DELETE" }); setData({ items: items.filter((x) => x.id !== it.id) }); }
    catch (x) { toast((x as Error).message, "err"); }
  };

  const counts = useMemo(() => {
    const m: Record<string, { t: number; d: number }> = {};
    for (const it of items) { m[it.category] ??= { t: 0, d: 0 }; m[it.category].t++; if (it.done) m[it.category].d++; }
    return m;
  }, [items]);
  const cats = [...CATEGORIES.filter((c) => counts[c]), ...Object.keys(counts).filter((c) => !CATEGORIES.includes(c))];
  const shown = items.filter((it) => (cat === "All" || it.category === cat)
    && (filter === "all" || (filter === "pending" && !it.done) || (filter === "completed" && it.done) || (filter === it.priority))
    && (!q || `${it.title} ${it.note || ""}`.toLowerCase().includes(q.toLowerCase())));
  const done = items.filter((x) => x.done).length;
  const est = items.reduce((a, x) => a + (x.est_price || 0), 0);
  const act = items.reduce((a, x) => a + (x.actual_price || 0), 0);

  if (loading && !data) return <LoadingCard lines={8} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const p = prof.data?.profile;
  return (
    <div>
      <PageHead eyebrow="Preparation checklist" title="Freshman checklist" desc="Tick items off, add your own, and track estimated vs actual costs in naira. Everything saves to your account."
        actions={<><Btn icon="printer" onClick={() => window.print()} disabled={!items.length}>Print checklist</Btn><Btn kind="primary" icon="plus" onClick={() => setAdding(true)}>Add item</Btn></>} />
      <div class="print-only"><h1>CampusPath checklist</h1><p>Completed {done} of {items.length} · printed {fmtDate(Date.now())}</p></div>
      {items.length === 0 ? (
        <div class="card">
          <Empty icon="checklist" title="Start your checklist">
            <p>Load CampusPath's editable starter checklist (10 categories) plus items for your course{p?.course_name ? ` (${p.course_name})` : ""}. You can edit, remove or add anything.</p>
            <Btn kind="primary" onClick={() => seed()} loading={seeding}>Load starter checklist</Btn>
            <p class="small faint" style={{ marginTop: 12 }}>The starter set is CampusPath's own editable list — not an official school list. Health items are general packing reminders, not medical advice.</p>
          </Empty>
        </div>
      ) : (
        <div class="grid">
          <section class="card">
            <div class="row nowrap" style={{ gap: 16 }}>
              <span class="ic hide-mobile" style={{ color: "var(--green-hi)" }}><Icon name="checklist" size={40} /></span>
              <div class="grow">
                <div class="row between"><h2 style={{ margin: 0 }} aria-live="polite">Completed {done} of {items.length}</h2><strong>{Math.round((done / items.length) * 100)}%</strong></div>
                <div style={{ marginTop: 10 }}><Progress value={(done / items.length) * 100} label="Checklist progress" /></div>
                <div class="row small muted" style={{ marginTop: 8, gap: "4px 16px" }}><span>Estimated: {naira(est)}</span><span>Actual spent: {naira(act)}</span><span class="faint">Your own estimates — not official prices</span></div>
              </div>
            </div>
          </section>
          <div class="chips no-print" role="group" aria-label="Category">
            {["All", ...cats].map((c) => <button key={c} class="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c === "All" ? `All (${items.length})` : `${c.replace(" and ", " & ")} (${counts[c].d}/${counts[c].t})`}</button>)}
          </div>
          <div class="row no-print">
            <div class="input-wrap grow" style={{ minWidth: 200 }}><span class="icon-left"><Icon name="search" size={18} /></span><input class="input has-left input-sm" placeholder="Search items" aria-label="Search checklist" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} /></div>
            <select class="input input-sm" style={{ width: "auto" }} aria-label="Filter" value={filter} onChange={(e) => setFilter((e.target as HTMLSelectElement).value)}>
              <option value="all">All items</option><option value="pending">Pending</option><option value="completed">Completed</option>
              <option value="essential">Essential</option><option value="recommended">Recommended</option><option value="optional">Optional</option>
            </select>
            <Btn size="sm" icon="plus" onClick={() => seed(["course", "institution"])} loading={seeding}>Add course items</Btn>
          </div>
          {shown.length === 0 ? <div class="card"><Empty icon="filter" title="No items match these filters" /></div> : (cat === "All" ? cats : [cat]).map((c) => {
            const list = shown.filter((x) => x.category === c);
            if (!list.length) return null;
            return (
              <section class="card" key={c} aria-labelledby={`cat-${c}`}>
                <div class="card-head"><h2 id={`cat-${c}`} style={{ fontSize: 17 }}>{c}</h2><span class="badge badge-muted">{counts[c].d}/{counts[c].t} done</span></div>
                {c === "Health" && <p class="small faint" style={{ marginTop: -6 }}>General packing reminders, not medical advice. For medicines and prescriptions, follow a qualified clinician's guidance.</p>}
                {list.map((it) => (
                  <div key={it.id} class={`ck-item ${it.done ? "done" : ""}`}>
                    <button class={`ck-box ${popId === it.id ? "pop" : ""}`} role="checkbox" aria-checked={it.done ? "true" : "false"} aria-label={it.title} onClick={() => toggle(it)}>
                      {it.done ? <Icon name="check" size={16} /> : null}
                    </button>
                    <div style={{ minWidth: 0 }}>
                      <div class="ck-title">{it.title}</div>
                      <div class="ck-meta">
                        <span class={`badge ${PRI[it.priority]?.cls || "badge-muted"}`}>{PRI[it.priority]?.label || it.priority}</span>
                        {it.is_custom ? <span class="badge badge-muted">Your item</span> : null}
                        {it.due_date && <span><Icon name="calendar" size={12} /> {fmtDate(it.due_date)}</span>}
                        {it.est_price != null && <span>Est. {naira(it.est_price)}</span>}
                        {it.actual_price != null && <span>Paid {naira(it.actual_price)}</span>}
                        {it.note && <span style={{ wordBreak: "break-word" }}>“{it.note}”</span>}
                      </div>
                    </div>
                    <div class="row nowrap no-print" style={{ gap: 2 }}>
                      <Btn size="sm" kind="ghost" icon="edit" aria-label={`Edit ${it.title}`} aria-expanded={open === it.id} onClick={() => setOpen(open === it.id ? null : it.id)} />
                      <Btn size="sm" kind="ghost" icon="trash" aria-label={`Remove ${it.title}`} onClick={() => remove(it)} />
                    </div>
                    {open === it.id && <ItemEditor it={it} onSave={async (patch) => { if (await save(it, patch)) setOpen(null); }} onCancel={() => setOpen(null)} />}
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      )}
      {adding && <AddItem onClose={() => setAdding(false)} onAdded={(it) => { setData({ items: [...items, it] }); setAdding(false); }} defaultCat={cat !== "All" ? cat : "Personal and daily"} />}
    </div>
  );
}

function ItemEditor({ it, onSave, onCancel }: { it: any; onSave: (p: any) => void; onCancel: () => void }) {
  const [v, setV] = useState({ title: it.title, priority: it.priority, est_price: it.est_price ?? "", actual_price: it.actual_price ?? "", due_date: it.due_date || "", note: it.note || "" });
  const [busy, setBusy] = useState(false);
  const f = (k: string) => (e: any) => setV({ ...v, [k]: e.target.value });
  return (
    <form class="ck-edit enter" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onSave({ ...v, est_price: v.est_price === "" ? null : Number(v.est_price), actual_price: v.actual_price === "" ? null : Number(v.actual_price) }); setBusy(false); }}>
      <div class="field" style={{ gridColumn: "1 / -1", margin: 0 }}><label for={`t-${it.id}`}>Item</label><input id={`t-${it.id}`} class="input input-sm" value={v.title} onInput={f("title")} required /></div>
      <div class="field" style={{ margin: 0 }}><label for={`p-${it.id}`}>Priority</label><select id={`p-${it.id}`} class="input input-sm" value={v.priority} onChange={f("priority")}><option value="essential">Essential</option><option value="recommended">Recommended</option><option value="optional">Optional</option></select></div>
      <div class="field" style={{ margin: 0 }}><label for={`e-${it.id}`}>Estimated (₦)</label><input id={`e-${it.id}`} class="input input-sm" type="number" min="0" inputMode="numeric" value={v.est_price} onInput={f("est_price")} /></div>
      <div class="field" style={{ margin: 0 }}><label for={`a-${it.id}`}>Actual (₦)</label><input id={`a-${it.id}`} class="input input-sm" type="number" min="0" inputMode="numeric" value={v.actual_price} onInput={f("actual_price")} /></div>
      <div class="field" style={{ margin: 0 }}><label for={`d-${it.id}`}>Due date</label><input id={`d-${it.id}`} class="input input-sm" type="date" value={v.due_date} onInput={f("due_date")} /></div>
      <div class="field" style={{ gridColumn: "1 / -1", margin: 0 }}><label for={`n-${it.id}`}>Note</label><textarea id={`n-${it.id}`} class="input" rows={2} value={v.note} onInput={f("note")} /></div>
      <div class="row" style={{ gridColumn: "1 / -1" }}><Btn kind="primary" size="sm" type="submit" loading={busy}>Save</Btn><Btn size="sm" type="button" onClick={onCancel}>Cancel</Btn></div>
    </form>
  );
}

function AddItem({ onClose, onAdded, defaultCat }: { onClose: () => void; onAdded: (it: any) => void; defaultCat: string }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(defaultCat);
  const [priority, setPriority] = useState("recommended");
  const [est, setEst] = useState("");
  const [due, setDue] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: Event) => {
    e.preventDefault();
    if (!title.trim()) { setErr("Enter the item name."); return; }
    setBusy(true);
    try { const r = await api("/api/me/checklist", { body: { title, category, priority, est_price: est ? Number(est) : null, due_date: due || null } }); toast("Item added"); onAdded(r.item); }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal title="Add a checklist item" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Item" id="ai-title" error={err}><input id="ai-title" class="input" value={title} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} /></Field>
        <div class="form-row">
          <Field label="Category" id="ai-cat"><select id="ai-cat" class="input" value={category} onChange={(e) => setCategory((e.target as HTMLSelectElement).value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Priority" id="ai-pri"><select id="ai-pri" class="input" value={priority} onChange={(e) => setPriority((e.target as HTMLSelectElement).value)}><option value="essential">Essential</option><option value="recommended">Recommended</option><option value="optional">Optional</option></select></Field>
        </div>
        <div class="form-row">
          <Field label="Estimated price (₦, optional)" id="ai-est"><input id="ai-est" class="input" type="number" min="0" inputMode="numeric" value={est} onInput={(e) => setEst((e.target as HTMLInputElement).value)} /></Field>
          <Field label="Due date (optional)" id="ai-due"><input id="ai-due" class="input" type="date" value={due} onInput={(e) => setDue((e.target as HTMLInputElement).value)} /></Field>
        </div>
        <div class="row" style={{ justifyContent: "flex-end" }}><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="primary" type="submit" loading={busy}>Add item</Btn></div>
      </form>
    </Modal>
  );
}
