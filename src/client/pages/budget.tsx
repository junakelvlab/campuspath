import { useEffect, useState } from "preact/hooks";
import { Icon } from "../icons";
import { Btn, PageHead, LoadingCard, ErrorState, Empty, Progress, Field, Modal } from "../ui";
import { api, useApi, setTitle, toast, naira, fmtDate, ApiError } from "../lib";

export const BUDGET_CATS = ["Admission", "School fees", "Accommodation", "Transport", "Food", "Books", "Technology", "Personal items", "Emergency allowance", "Other"];
const REC: Record<string, string> = { one_time: "One-time", monthly: "Monthly", per_semester: "Per semester", per_session: "Per session" };

export function BudgetPage() {
  const plans = useApi<any>("/api/me/budget");
  const [planId, setPlanId] = useState<string | null>(null);
  const [editPlan, setEditPlan] = useState<any>(null);
  const [entryForm, setEntryForm] = useState<any>(null);
  useEffect(() => setTitle("Budget planner"), []);
  useEffect(() => { if (plans.data && !plans.data.items.find((p: any) => p.id === planId)) setPlanId(plans.data.items[0]?.id ?? null); }, [plans.data]);
  const entries = useApi<any>(planId ? `/api/me/entries?plan_id=${planId}` : null, [planId]);
  const plan = plans.data?.items.find((p: any) => p.id === planId);
  const list: any[] = entries.data?.items || [];
  const est = list.reduce((a, e) => a + (e.estimated || 0), 0);
  const act = list.reduce((a, e) => a + (e.actual || 0), 0);
  const remaining = plan?.total_budget != null ? plan.total_budget - act : null;

  const removePlan = async () => {
    if (!plan || !confirm(`Delete the plan “${plan.name}” and all its entries?`)) return;
    try { await api(`/api/me/budget/${plan.id}`, { method: "DELETE" }); toast("Plan deleted"); plans.reload(); } catch (x) { toast((x as Error).message, "err"); }
  };
  const removeEntry = async (e: any) => {
    if (!confirm(`Remove “${e.label}”?`)) return;
    try { await api(`/api/me/entries/${e.id}`, { method: "DELETE" }); entries.setData({ items: list.filter((x) => x.id !== e.id) }); } catch (x) { toast((x as Error).message, "err"); }
  };
  if (plans.loading && !plans.data) return <LoadingCard lines={6} />;
  if (plans.error) return <ErrorState message={plans.error} onRetry={plans.reload} />;
  return (
    <div class="grid">
      <PageHead eyebrow="Budget & financial planner" title="Plan your money" desc="Estimates you enter are your own — they are not official fees. Add the source and date of any figure you copy from an official notice."
        actions={<><Btn icon="printer" onClick={() => window.print()} disabled={!plan}>Print summary</Btn><Btn kind="primary" icon="plus" onClick={() => setEditPlan({})}>New plan</Btn></>} />
      {plans.data.items.length === 0 ? <div class="card"><Empty icon="wallet" title="No budget plans yet"><p>Create a plan for admission, your first session or anything else. You can keep several plans side by side.</p><Btn kind="primary" onClick={() => setEditPlan({ name: "First session" })}>Create my first plan</Btn></Empty></div> : (<>
        <div class="chips no-print" role="tablist" aria-label="Budget plans">
          {plans.data.items.map((p: any) => <button key={p.id} class="chip" role="tab" aria-selected={p.id === planId} aria-pressed={p.id === planId} onClick={() => setPlanId(p.id)}>{p.name}</button>)}
        </div>
        {plan && (
          <>
            <div class="print-only"><h1>CampusPath budget: {plan.name}</h1><p>Printed {fmtDate(Date.now())}. Figures are the student's own estimates unless a source is noted.</p></div>
            <section class="card">
              <div class="card-head"><h2>{plan.name}</h2><div class="row no-print"><Btn size="sm" icon="edit" onClick={() => setEditPlan(plan)}>Edit plan</Btn><Btn size="sm" kind="danger" icon="trash" onClick={removePlan}>Delete</Btn></div></div>
              <div class="grid grid-4 keep-2">
                <div><div class="small muted">Total budget</div><div style={{ fontSize: 20, fontWeight: 800 }}>{plan.total_budget != null ? naira(plan.total_budget, plan.currency) : "Not set"}</div></div>
                <div><div class="small muted">Estimated costs</div><div style={{ fontSize: 20, fontWeight: 800 }}>{naira(est, plan.currency)}</div></div>
                <div><div class="small muted">Actually spent</div><div style={{ fontSize: 20, fontWeight: 800 }}>{naira(act, plan.currency)}</div></div>
                <div><div class="small muted">Remaining</div><div style={{ fontSize: 20, fontWeight: 800, color: remaining != null && remaining < 0 ? "var(--danger)" : undefined }}>{remaining != null ? naira(remaining, plan.currency) : "—"}</div></div>
              </div>
              {plan.total_budget ? <div style={{ marginTop: 14 }}><div class="row between small"><span>Spent vs total budget</span><span>{Math.round((act / plan.total_budget) * 100)}%</span></div><Progress value={(act / plan.total_budget) * 100} label="Budget used" /></div> : null}
              {est > 0 && <div style={{ marginTop: 10 }}><div class="row between small"><span>Spent vs estimates</span><span>{Math.round((act / est) * 100)}%</span></div><Progress value={(act / est) * 100} label="Spent against estimates" /></div>}
            </section>
            <section class="card">
              <div class="card-head"><h2>Entries</h2><Btn kind="primary" size="sm" icon="plus" class="no-print" onClick={() => setEntryForm({ plan_id: plan.id })}>Add entry</Btn></div>
              {entries.loading && !entries.data ? <LoadingCard /> : entries.error ? <ErrorState message={entries.error} onRetry={entries.reload} /> : list.length === 0 ? <Empty icon="wallet" title="No entries yet">Add costs such as acceptance fee, accommodation, transport and books.</Empty> : (
                BUDGET_CATS.concat([...new Set(list.map((e) => e.category))].filter((c) => !BUDGET_CATS.includes(c))).map((cat) => {
                  const es = list.filter((e) => e.category === cat);
                  if (!es.length) return null;
                  return (
                    <div key={cat} style={{ marginBottom: 14 }}>
                      <div class="row between" style={{ padding: "6px 0" }}><strong>{cat}</strong><span class="small muted">Est. {naira(es.reduce((a, e) => a + (e.estimated || 0), 0))} · Spent {naira(es.reduce((a, e) => a + (e.actual || 0), 0))}</span></div>
                      <div class="table-wrap"><table class="table stack-mobile"><thead><tr><th>Item</th><th>Type</th><th>Estimated</th><th>Actual</th><th>Source / note</th><th class="no-print"></th></tr></thead><tbody>
                        {es.map((e) => (
                          <tr key={e.id}>
                            <td data-label="Item">{e.label}</td><td data-label="Type">{REC[e.recurrence]}</td>
                            <td data-label="Estimated">{naira(e.estimated)}</td><td data-label="Actual">{naira(e.actual)}</td>
                            <td data-label="Source / note"><span class="small">{e.source_note || <span class="faint">Your estimate</span>}</span></td>
                            <td data-label="" class="no-print"><div class="row nowrap"><Btn size="sm" kind="ghost" icon="edit" aria-label={`Edit ${e.label}`} onClick={() => setEntryForm(e)} /><Btn size="sm" kind="ghost" icon="trash" aria-label={`Remove ${e.label}`} onClick={() => removeEntry(e)} /></div></td>
                          </tr>
                        ))}
                      </tbody></table></div>
                    </div>
                  );
                })
              )}
            </section>
          </>
        )}
      </>)}
      {editPlan && <PlanForm plan={editPlan} onClose={() => setEditPlan(null)} onSaved={(id) => { setEditPlan(null); plans.reload(); if (id) setPlanId(id); }} />}
      {entryForm && <EntryForm e={entryForm} onClose={() => setEntryForm(null)} onSaved={() => { setEntryForm(null); entries.reload(); }} />}
    </div>
  );
}

function PlanForm({ plan, onClose, onSaved }: { plan: any; onClose: () => void; onSaved: (id?: string) => void }) {
  const [name, setName] = useState(plan.name || "");
  const [total, setTotal] = useState(plan.total_budget ?? "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) { setErr("Give the plan a name."); return; }
    setBusy(true);
    try {
      const body = { name, total_budget: total === "" ? null : Number(total), currency: "NGN" };
      const r = plan.id ? await api(`/api/me/budget/${plan.id}`, { method: "PATCH", body: { ...body, version: plan.version } }) : await api("/api/me/budget", { body });
      toast("Plan saved"); onSaved(r.item?.id);
    } catch (x) { setErr((x as ApiError).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={plan.id ? "Edit plan" : "New budget plan"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Plan name" id="bp-name" error={err}><input id="bp-name" class="input" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} placeholder="e.g. First session" /></Field>
        <Field label="Total budget available (₦, optional)" id="bp-total" hint="Naira by default. Multi-currency support is planned."><input id="bp-total" class="input" type="number" min="0" inputMode="numeric" value={total} onInput={(e) => setTotal((e.target as HTMLInputElement).value)} /></Field>
        <div class="row" style={{ justifyContent: "flex-end" }}><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="primary" type="submit" loading={busy}>Save plan</Btn></div>
      </form>
    </Modal>
  );
}

function EntryForm({ e, onClose, onSaved }: { e: any; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ category: e.category || "Admission", label: e.label || "", estimated: e.estimated ?? "", actual: e.actual ?? "", recurrence: e.recurrence || "one_time", source_note: e.source_note || "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (ev: any) => setV({ ...v, [k]: ev.target.value });
  const submit = async (ev: Event) => {
    ev.preventDefault();
    if (!v.label.trim()) { setErr("Describe the cost."); return; }
    setBusy(true);
    const body = { ...v, estimated: v.estimated === "" ? null : Number(v.estimated), actual: v.actual === "" ? null : Number(v.actual) };
    try {
      if (e.id) await api(`/api/me/entries/${e.id}`, { method: "PATCH", body: { ...body, version: e.version } });
      else await api("/api/me/entries", { body: { ...body, plan_id: e.plan_id } });
      toast("Saved"); onSaved();
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={e.id ? "Edit entry" : "Add budget entry"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {err && <div class="notice danger" role="alert" style={{ marginBottom: 10 }}><Icon name="alert" size={18} />{err}</div>}
        <div class="form-row">
          <Field label="Category" id="be-cat"><select id="be-cat" class="input" value={v.category} onChange={set("category")}>{BUDGET_CATS.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Type" id="be-rec"><select id="be-rec" class="input" value={v.recurrence} onChange={set("recurrence")}>{Object.entries(REC).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        </div>
        <Field label="Item" id="be-label"><input id="be-label" class="input" value={v.label} onInput={set("label")} placeholder="e.g. Acceptance fee" /></Field>
        <div class="form-row">
          <Field label="Estimated (₦)" id="be-est"><input id="be-est" class="input" type="number" min="0" inputMode="numeric" value={v.estimated} onInput={set("estimated")} /></Field>
          <Field label="Actual (₦)" id="be-act"><input id="be-act" class="input" type="number" min="0" inputMode="numeric" value={v.actual} onInput={set("actual")} /></Field>
        </div>
        <Field label="Source and date (optional)" id="be-src" hint="e.g. “School portal notice, 3 Jan 2027”. Leave blank for your own estimate."><input id="be-src" class="input" value={v.source_note} onInput={set("source_note")} /></Field>
        <div class="row" style={{ justifyContent: "flex-end" }}><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="primary" type="submit" loading={busy}>Save</Btn></div>
      </form>
    </Modal>
  );
}
