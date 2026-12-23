import { useEffect, useState } from "preact/hooks";
import { Icon } from "../icons";
import { Btn, PageHead, LoadingCard, ErrorState, Empty, Field, Modal } from "../ui";
import { api, useApi, setTitle, toast, fmtDate, daysUntil, ApiError } from "../lib";
import { KeyDateRow } from "./dashboard";

export function TimelinePage() {
  const rem = useApi<any>("/api/me/reminders");
  const dates = useApi<any>("/api/key-dates");
  const [form, setForm] = useState<any>(null);
  const [show, setShow] = useState<"open" | "done" | "all">("open");
  useEffect(() => setTitle("Timeline & reminders"), []);
  const items: any[] = rem.data?.items || [];
  const replace = (it: any) => rem.setData({ items: items.map((x) => (x.id === it.id ? it : x)) });
  const toggle = async (r: any) => {
    replace({ ...r, done: !r.done });
    try { const x = await api(`/api/me/reminders/${r.id}`, { method: "PATCH", body: { done: !r.done, version: r.version } }); replace(x.item); if (!r.done) toast("Marked complete"); }
    catch (x) { const e = x as ApiError; replace(e.status === 409 && e.data?.item ? e.data.item : r); toast(e.message, "err"); }
  };
  const remove = async (r: any) => {
    if (!confirm(`Delete “${r.title}”?`)) return;
    try { await api(`/api/me/reminders/${r.id}`, { method: "DELETE" }); rem.setData({ items: items.filter((x) => x.id !== r.id) }); } catch (x) { toast((x as Error).message, "err"); }
  };
  const fromDate = async (k: any) => {
    try { await api("/api/me/reminders", { body: { title: k.title, due_date: k.start_date, key_date_id: k.id, note: k.source_url ? `Official source: ${k.source_url}` : null } }); toast("Reminder added"); rem.reload(); }
    catch (x) { toast((x as Error).message, "err"); }
  };
  const shown = items.filter((r) => show === "all" || (show === "done" ? r.done : !r.done));
  return (
    <div class="grid">
      <PageHead eyebrow="Timeline, tasks & reminders" title="Your timeline" desc="Official dates are shown with their source and status. Your own reminders sit alongside them." actions={<Btn kind="primary" icon="plus" onClick={() => setForm({})}>New reminder</Btn>} />
      <div class="grid grid-2">
        <section class="card">
          <div class="card-head"><h2>My reminders</h2>
            <div class="chips" role="group" aria-label="Filter reminders">{(["open", "done", "all"] as const).map((k) => <button key={k} class="chip" aria-pressed={show === k} onClick={() => setShow(k)}>{k === "open" ? "Open" : k === "done" ? "Done" : "All"}</button>)}</div>
          </div>
          {rem.loading && !rem.data ? <LoadingCard /> : rem.error ? <ErrorState message={rem.error} onRetry={rem.reload} /> : shown.length === 0 ? <Empty icon="bell" title={show === "done" ? "Nothing completed yet" : "No reminders"}>Add your own or create one from an official date.</Empty> : (
            <div class="divider-list">
              {shown.map((r) => {
                const d = r.due_date ? daysUntil(r.due_date) : null;
                return (
                  <div class="list-item" key={r.id} style={{ alignItems: "flex-start" }}>
                    <button class="ck-box" role="checkbox" aria-checked={r.done ? "true" : "false"} aria-label={`Mark “${r.title}” ${r.done ? "not done" : "done"}`} onClick={() => toggle(r)}>{r.done && <Icon name="check" size={16} />}</button>
                    <div class="grow">
                      <div style={{ fontWeight: 600, textDecoration: r.done ? "line-through" : undefined, color: r.done ? "var(--text-3)" : undefined }}>{r.title}</div>
                      <div class="small muted">{r.due_date ? `${fmtDate(r.due_date)}${!r.done && d !== null ? (d < 0 ? " · overdue" : d === 0 ? " · today" : ` · in ${d} day${d === 1 ? "" : "s"}`) : ""}` : "No due date"}</div>
                      {r.note && <div class="small faint" style={{ wordBreak: "break-word" }}>{r.note}</div>}
                    </div>
                    <div class="row nowrap"><Btn size="sm" kind="ghost" icon="edit" aria-label={`Edit ${r.title}`} onClick={() => setForm(r)} /><Btn size="sm" kind="ghost" icon="trash" aria-label={`Delete ${r.title}`} onClick={() => remove(r)} /></div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
        <section class="card">
          <div class="card-head"><h2>Official dates</h2></div>
          <p class="small muted">Unannounced dates are shown as “not officially announced” — we don't make up countdowns.</p>
          {dates.loading && !dates.data ? <LoadingCard /> : dates.error ? <ErrorState message={dates.error} onRetry={dates.reload} /> : dates.data.dates.length === 0 ? <Empty icon="calendar" title="No official dates on record" /> : (
            <div class="divider-list">
              {dates.data.dates.map((k: any) => (
                <div key={k.id}>
                  <KeyDateRow k={k} />
                  {k.date_status === "confirmed" && daysUntil(k.end_date || k.start_date) >= 0 && !items.some((r) => r.key_date_id === k.id) && <div style={{ margin: "-4px 0 10px 76px" }}><button class="link-btn small" onClick={() => fromDate(k)}>+ Remind me</button></div>}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      {form && <ReminderForm r={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); rem.reload(); }} />}
    </div>
  );
}

function ReminderForm({ r, onClose, onSaved }: { r: any; onClose: () => void; onSaved: () => void }) {
  const [title, setT] = useState(r.title || "");
  const [due, setDue] = useState(r.due_date || "");
  const [note, setNote] = useState(r.note || "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: Event) => {
    e.preventDefault();
    if (!title.trim()) { setErr("Enter a title."); return; }
    setBusy(true);
    try {
      if (r.id) await api(`/api/me/reminders/${r.id}`, { method: "PATCH", body: { title, due_date: due || null, note, version: r.version } });
      else await api("/api/me/reminders", { body: { title, due_date: due || null, note } });
      toast("Reminder saved"); onSaved();
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={r.id ? "Edit reminder" : "New reminder"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Title" id="rm-title" error={err}><input id="rm-title" class="input" value={title} onInput={(e) => setT((e.target as HTMLInputElement).value)} /></Field>
        <Field label="Due date (optional)" id="rm-due"><input id="rm-due" class="input" type="date" value={due} onInput={(e) => setDue((e.target as HTMLInputElement).value)} /></Field>
        <Field label="Note" id="rm-note"><textarea id="rm-note" class="input" value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} /></Field>
        <div class="row" style={{ justifyContent: "flex-end" }}><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="primary" type="submit" loading={busy}>Save</Btn></div>
      </form>
    </Modal>
  );
}
