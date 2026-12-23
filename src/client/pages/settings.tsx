import { useEffect, useState } from "preact/hooks";
import { Icon } from "../icons";
import { Btn, PageHead, LoadingCard, ErrorState, Field, PasswordInput, LinkBtn, Modal } from "../ui";
import { api, useApi, setTitle, toast, session, useStore, applyPrefs, refreshSession, navigate, STAGES, fmtDate, ApiError } from "../lib";

export function SettingsPage() {
  const s = useStore(session);
  const prof = useApi<any>("/api/me/profile");
  const courses = useApi<any>("/api/courses");
  const reports = useApi<any>("/api/me/reports");
  const [name, setName] = useState("");
  const [stage, setStage] = useState("");
  const [courseId, setCourseId] = useState("");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState(false);
  useEffect(() => setTitle("Profile & settings"), []);
  useEffect(() => { const p = prof.data?.profile; if (p) { setName(p.full_name || ""); setStage(p.stage || ""); setCourseId(p.course_id || ""); } }, [prof.data]);
  if (prof.loading && !prof.data) return <LoadingCard lines={6} />;
  if (prof.error) return <ErrorState message={prof.error} onRetry={prof.reload} />;
  const p = prof.data.profile;
  const u = s.user!;

  const saveProfile = async (e: Event) => {
    e.preventDefault();
    if (!name.trim()) { toast("Enter your name.", "err"); return; }
    setBusy(true);
    try {
      const r = await api<any>("/api/me/profile", { method: "PUT", body: { ...p, full_name: name, stage: stage || null, course_id: courseId || null, version: p.version } });
      prof.setData({ ...prof.data, profile: { ...p, full_name: name, stage, course_id: courseId || null, version: r.version } });
      toast("Profile saved"); refreshSession();
    } catch (x) { toast((x as Error).message, "err"); if ((x as ApiError).status === 409) prof.reload(); }
    finally { setBusy(false); }
  };
  const setPref = async (theme: string, reduce: boolean) => {
    applyPrefs(theme, reduce);
    try { await api("/api/me/preferences", { method: "PUT", body: { theme, reduce_motion: reduce } }); refreshSession(); }
    catch (x) { toast((x as Error).message, "err"); }
  };
  const exportData = async () => {
    try {
      const d = await api("/api/me/export", { track: false });
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `campuspath-export-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast("Export downloaded");
    } catch (x) { toast((x as Error).message, "err"); }
  };
  return (
    <div class="grid">
      <PageHead eyebrow="Account" title="Profile & settings" desc={<>Signed in as <strong style={{ wordBreak: "break-all" }}>{u.email}</strong>{u.email_verified_at ? <span class="badge badge-ok" style={{ marginLeft: 8 }}>Email verified</span> : <span class="badge badge-warn" style={{ marginLeft: 8 }}>Email not verified</span>}</>} />
      <div class="grid grid-2">
        <section class="card">
          <h2>Profile</h2>
          <form onSubmit={saveProfile} noValidate>
            <Field label="Full name" id="st-name"><input id="st-name" class="input" autoComplete="name" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></Field>
            <Field label="Current stage" id="st-stage"><select id="st-stage" class="input" value={stage} onChange={(e) => setStage((e.target as HTMLSelectElement).value)}><option value="">Not set</option>{STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>
            <Field label="Intended course" id="st-course"><select id="st-course" class="input" value={courseId} onChange={(e) => setCourseId((e.target as HTMLSelectElement).value)}><option value="">Undecided</option>{(courses.data?.courses || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <p class="small muted">Institution and programme choices: <a href="/app/onboarding?edit=1">re-run the setup wizard</a> or manage your <a href="/app/shortlist">shortlist</a>.</p>
            <Btn kind="primary" type="submit" loading={busy}>Save profile</Btn>
          </form>
        </section>
        <section class="card">
          <h2>Appearance</h2>
          <div class="stack">
            <div role="radiogroup" aria-label="Theme" class="chips">
              {[["dark", "Obsidian Green (default)"], ["light", "Light"]].map(([k, l]) => <button key={k} class="chip" role="radio" aria-checked={u.theme === k} aria-pressed={u.theme === k} onClick={() => setPref(k, u.reduce_motion)}>{l}</button>)}
            </div>
            <label class="check"><input type="checkbox" checked={u.reduce_motion} onChange={() => setPref(u.theme, !u.reduce_motion)} />Reduce motion (also follows your device setting)</label>
          </div>
          <h2 style={{ marginTop: 20 }}>Password</h2>
          <ChangePassword />
        </section>
      </div>
      <section class="card">
        <h2>My reports</h2>
        {reports.loading && !reports.data ? <LoadingCard lines={2} /> : !reports.data?.items?.length ? <p class="muted small">You haven't reported anything yet. <a href="/help#report">Report an inaccuracy</a>.</p> : (
          <div class="divider-list">{reports.data.items.map((r: any) => <div class="list-item" key={r.id}><div class="grow"><div class="small" style={{ wordBreak: "break-word" }}>{r.message}</div><div class="small faint">{fmtDate(r.created_at)}{r.admin_note ? ` · Reply: ${r.admin_note}` : ""}</div></div><span class="badge badge-muted">{r.status.replace("_", " ")}</span></div>)}</div>
        )}
      </section>
      <section class="card">
        <h2>Your data</h2>
        <p class="muted small">Download everything CampusPath stores about you as JSON. See the <a href="/privacy">privacy policy</a>.</p>
        <div class="row"><Btn icon="download" onClick={exportData}>Export my data</Btn><LinkBtn href="/help" icon="help">Help centre</LinkBtn></div>
        <hr style={{ border: 0, borderTop: "1px solid var(--border)", margin: "18px 0" }} />
        <h3 style={{ color: "var(--danger)" }}>Delete account</h3>
        <p class="muted small">Permanently deletes your account, profile, checklist, budgets, shortlist, reminders and progress. This can't be undone.</p>
        <Btn kind="danger" icon="trash" onClick={() => setDel(true)}>Delete my account</Btn>
      </section>
      {del && <DeleteAccount onClose={() => setDel(false)} />}
    </div>
  );
}

function ChangePassword() {
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [f, setF] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: Event) => {
    e.preventDefault();
    const x: Record<string, string> = {};
    if (!cur) x.current = "Enter your current password.";
    if (pw.length < 8 || !/[a-z]/i.test(pw) || !/\d/.test(pw)) x.password = "Use at least 8 characters with a letter and a number.";
    if (pw !== pw2) x.confirm = "Passwords do not match.";
    setF(x);
    if (Object.keys(x).length) return;
    setBusy(true);
    try { await api("/api/auth/change-password", { body: { current_password: cur, password: pw, confirm_password: pw2 }, track: false }); toast("Password changed"); setCur(""); setPw(""); setPw2(""); }
    catch (er) { const d = (er as ApiError).data; setF(d?.fields || { password: (er as Error).message }); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} noValidate>
      <Field label="Current password" id="cp-cur" error={f.current || f.current_password}><PasswordInput id="cp-cur" autoComplete="current-password" value={cur} onInput={setCur} error={f.current} /></Field>
      <Field label="New password" id="cp-new" error={f.password}><PasswordInput id="cp-new" autoComplete="new-password" value={pw} onInput={setPw} error={f.password} /></Field>
      <Field label="Confirm new password" id="cp-new2" error={f.confirm || f.confirm_password}><PasswordInput id="cp-new2" autoComplete="new-password" value={pw2} onInput={setPw2} error={f.confirm} /></Field>
      <Btn type="submit" loading={busy}>Change password</Btn>
    </form>
  );
}

function DeleteAccount({ onClose }: { onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [conf, setConf] = useState("");
  const [f, setF] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    try { await api("/api/me/delete-account", { body: { password: pw, confirm: conf }, track: false }); session.set({ user: null, loaded: true }); navigate("/?deleted=1", true); toast("Your account has been deleted"); }
    catch (er) { setF((er as ApiError).data?.fields || { password: (er as Error).message }); }
    finally { setBusy(false); }
  };
  return (
    <Modal title="Delete your account?" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div class="notice danger" style={{ marginBottom: 12 }}><Icon name="alert" size={18} />All your CampusPath data will be permanently erased.</div>
        <Field label="Password" id="da-pw" error={f.password}><PasswordInput id="da-pw" autoComplete="current-password" value={pw} onInput={setPw} error={f.password} /></Field>
        <Field label="Type DELETE to confirm" id="da-c" error={f.confirm}><input id="da-c" class="input" value={conf} onInput={(e) => setConf((e.target as HTMLInputElement).value)} autoComplete="off" /></Field>
        <div class="row" style={{ justifyContent: "flex-end" }}><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="danger" type="submit" loading={busy} disabled={conf !== "DELETE" || !pw}>Delete permanently</Btn></div>
      </form>
    </Modal>
  );
}
