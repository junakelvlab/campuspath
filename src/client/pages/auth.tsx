import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { Icon } from "../icons";
import { Btn, Field, TextInput, PasswordInput, SuccessCheck, LinkBtn } from "../ui";
import { api, ApiError, navigate, refreshSession, session, useRoute, useStore, setTitle, toast, sb } from "../lib";

// Email is preserved when switching between login and signup; passwords are not.
let sharedEmail = "";
let lastAuthTab: "login" | "signup" | null = null;

function AuthShell({ tab, children }: { tab?: "login" | "signup"; children: ComponentChildren }) {
  const dir = tab && lastAuthTab && lastAuthTab !== tab ? (tab === "signup" ? "slide-in-right" : "slide-in-left") : "page-fade";
  useEffect(() => { if (tab) lastAuthTab = tab; }, [tab]);
  return (
    <div class="auth">
      <a href="#auth-main" class="skip-link">Skip to form</a>
      <section class="auth-brand" aria-label="About CampusPath">
        <img class="wordmark" src="/brand/campuspath-wordmark-737.webp" srcset="/brand/campuspath-wordmark-737.webp 737w, /brand/campuspath-wordmark.webp 1474w" sizes="440px" alt="CampusPath — Your Future. Your Course. Your Path." width={737} height={211} />
        <p class="value">Find the right course and university, understand the real requirements, and plan every step to your first year — with sources you can check.</p>
        <ul>
          <li><Icon name="compass" />Discover NUC-listed universities and programmes</li>
          <li><Icon name="checklist" />Prepare with checklists, budgets and roadmaps</li>
          <li><Icon name="shield" />Verified sources, never guesses</li>
        </ul>
        <svg class="auth-road" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">
          <path d="M-20 200 C 160 170, 260 120, 330 70 S 520 10, 640 0" stroke="#16A765" stroke-width="34" fill="none" opacity=".35" />
          <path d="M-20 200 C 160 170, 260 120, 330 70 S 520 10, 640 0" stroke="#F4F7F5" stroke-width="6" fill="none" opacity=".35" stroke-dasharray="18 14" />
        </svg>
      </section>
      <main class="auth-panel" id="auth-main">
        <div class="auth-card">
          <div class="auth-mobile-brand">
            <img src="/brand/campuspath-icon-192.webp" alt="" width={64} height={64} />
            <div class="brand" style={{ fontSize: 24 }}>Campus<span class="path">Path</span></div>
            <small class="muted">Your Future. Your Course. Your Path.</small>
          </div>
          {tab && (
            <nav class="auth-tabs" aria-label="Account">
              <a href="/login" aria-current={tab === "login" ? "page" : undefined}>Login</a>
              <a href="/signup" aria-current={tab === "signup" ? "page" : undefined}>Sign up</a>
              <span class="ind" style={{ transform: `translateX(${tab === "login" ? 0 : 100}%)` }} />
            </nav>
          )}
          <div class={dir} key={tab}>{children}</div>
        </div>
      </main>
    </div>
  );
}

export function Login() {
  const { query } = useRoute();
  const [email, setEmail] = useState(sharedEmail);
  const [pw, setPw] = useState("");
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState("");
  const [unverified, setUnverified] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setTitle("Log in"), []);
  useEffect(() => { sharedEmail = email; }, [email]);
  const submit = async (e: Event) => {
    e.preventDefault(); setErr("");
    if (!email || !pw) { setErr("Enter your email and password."); return; }
    setBusy(true);
    try {
      await api("/api/auth/login", { body: { email, password: pw, remember }, track: false });
      setPw("");
      await refreshSession();
      toast("Signed in");
      const next = query.get("next");
      navigate(next && next.startsWith("/app") ? next : "/app", true);
    } catch (x) { setErr((x as Error).message); setUnverified(!!(x as ApiError).data?.unverified); setPw(""); }
    finally { setBusy(false); }
  };
  return (
    <AuthShell tab="login">
      <h1 style={{ fontSize: 26 }}>Welcome back</h1>
      <p class="muted">Sign in to continue your journey.</p>
      {query.get("reset") === "1" && <div class="notice ok" style={{ marginBottom: 14 }}><Icon name="check" size={18} />Password updated. Sign in with your new password.</div>}
      {query.get("deleted") === "1" && <div class="notice ok" style={{ marginBottom: 14 }}><Icon name="check" size={18} />Your account and data have been deleted.</div>}
      {err && <div class="notice danger" role="alert" style={{ marginBottom: 14 }}><Icon name="alert" size={18} /><div>{err}{unverified && <> <a href={`/verify-pending?email=${encodeURIComponent(email)}`}>Resend verification link</a></>}</div></div>}
      <form onSubmit={submit} noValidate method="post" action="/login">
        <Field label="Email address" id="email">
          <TextInput id="email" name="email" type="email" icon="mail" autoComplete="username" inputMode="email" value={email} onInput={(e: any) => setEmail((e.target as HTMLInputElement).value)} required />
        </Field>
        <Field label="Password" id="password">
          <PasswordInput id="password" autoComplete="current-password" value={pw} onInput={setPw} />
        </Field>
        <div class="row between" style={{ marginBottom: 16 }}>
          <label class="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember((e.target as HTMLInputElement).checked)} />Keep me signed in</label>
          <a href="/forgot">Forgot password?</a>
        </div>
        <Btn kind="primary" type="submit" class="btn-block" loading={busy}>Sign in <Icon name="chevRight" size={18} /></Btn>
      </form>
      <p class="muted" style={{ textAlign: "center", marginTop: 18 }}>Don't have an account? <a href="/signup">Create one</a></p>
      
    </AuthShell>
  );
}

function pwChecks(pw: string) {
  return [
    { ok: pw.length >= 8, t: "At least 8 characters" },
    { ok: /[A-Za-z]/.test(pw), t: "A letter" },
    { ok: /[0-9]/.test(pw), t: "A number" },
  ];
}

export function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState(sharedEmail);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [terms, setTerms] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setTitle("Create account"), []);
  useEffect(() => { sharedEmail = email; }, [email]);
  const submit = async (e: Event) => {
    e.preventDefault(); setErr("");
    const f: Record<string, string> = {};
    if (!name.trim()) f.full_name = "Enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) f.email = "Enter a valid email address.";
    if (pwChecks(pw).some((c) => !c.ok)) f.password = "Your password doesn't meet the requirements yet.";
    if (pw !== pw2) f.confirm_password = "Passwords do not match.";
    if (!terms) f.accept_terms = "Please accept the Terms and Privacy Policy.";
    setFields(f);
    if (Object.keys(f).length) { setErr("Please fix the highlighted fields."); return; }
    setBusy(true);
    try {
      await api("/api/auth/signup", { body: { full_name: name, email, password: pw, confirm_password: pw2, accept_terms: terms }, track: false });
      setPw(""); setPw2("");
      await refreshSession();
      navigate(`/verify-pending?new=1&email=${encodeURIComponent(email.trim().toLowerCase())}`, true);
    } catch (x) {
      setErr((x as Error).message);
      if (x instanceof ApiError && x.data?.fields) setFields(x.data.fields);
    } finally { setBusy(false); }
  };
  return (
    <AuthShell tab="signup">
      <h1 style={{ fontSize: 26 }}>Create your account</h1>
      <p class="muted">Start your journey with CampusPath.</p>
      {err && <div class="notice danger" role="alert" style={{ marginBottom: 14 }}><Icon name="alert" size={18} />{err}</div>}
      <form onSubmit={submit} noValidate>
        <Field label="Full name" id="full_name" error={fields.full_name}>
          <TextInput id="full_name" name="name" icon="user" autoComplete="name" value={name} onInput={(e: any) => setName((e.target as HTMLInputElement).value)} error={fields.full_name} />
        </Field>
        <Field label="Email address" id="email" error={fields.email}>
          <TextInput id="email" name="email" type="email" icon="mail" autoComplete="email" inputMode="email" value={email} onInput={(e: any) => setEmail((e.target as HTMLInputElement).value)} error={fields.email} />
        </Field>
        <Field label="Password" id="password" error={fields.password}>
          <PasswordInput id="password" autoComplete="new-password" value={pw} onInput={setPw} error={fields.password} />
        </Field>
        <ul class="row" style={{ listStyle: "none", padding: 0, margin: "-6px 0 12px", gap: "4px 12px" }} aria-label="Password requirements">
          {pwChecks(pw).map((c) => <li key={c.t} class="small" style={{ color: c.ok ? "var(--green-hi)" : "var(--text-3)", display: "flex", gap: 4, alignItems: "center" }}><Icon name={c.ok ? "check" : "info"} size={14} />{c.t}<span class="sr-only">{c.ok ? " — met" : " — not met"}</span></li>)}
        </ul>
        <Field label="Confirm password" id="confirm_password" error={fields.confirm_password}>
          <PasswordInput id="confirm_password" autoComplete="new-password" value={pw2} onInput={setPw2} error={fields.confirm_password} />
        </Field>
        <label class="check" style={{ marginBottom: 6 }}>
          <input type="checkbox" checked={terms} onChange={(e) => setTerms((e.target as HTMLInputElement).checked)} aria-invalid={fields.accept_terms ? "true" : undefined} />
          <span>I agree to the <a href="/terms" target="_blank" rel="noopener">Terms of Service</a> and <a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>.</span>
        </label>
        {fields.accept_terms && <div class="field-error" role="alert" style={{ marginBottom: 10 }}><Icon name="alert" size={15} />{fields.accept_terms}</div>}
        <div style={{ height: 10 }} />
        <Btn kind="primary" type="submit" class="btn-block" loading={busy}>Create account <Icon name="chevRight" size={18} /></Btn>
      </form>
      <p class="muted" style={{ textAlign: "center", marginTop: 18 }}>Already have an account? <a href="/login">Sign in</a></p>
    </AuthShell>
  );
}

export function VerifyPending() {
  const s = useStore(session);
  const { query } = useRoute();
  const [email, setEmail] = useState(query.get("email") || s.user?.email || sharedEmail);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => setTitle("Verify your email"), []);
  const resend = async () => {
    setBusy(true); setMsg("");
    try { const r = await api<{ message: string }>("/api/auth/resend-verification", { body: { email }, track: false }); setMsg(r.message); }
    catch (x) { setMsg((x as Error).message); }
    finally { setBusy(false); }
  };
  const verified = !!s.user?.email_verified_at;
  return (
    <AuthShell>
      <div style={{ textAlign: "center" }}>
        {query.get("new") === "1" && <SuccessCheck />}
        <h1 style={{ fontSize: 24 }}>{verified ? "Your email is verified" : "Check your email"}</h1>
        {!verified && <p class="muted">If this email can be registered, we've sent a verification link to <strong style={{ color: "var(--text)", wordBreak: "break-all" }}>{email || "your inbox"}</strong>. Open it on any device to activate your account, then sign in. Check spam if it doesn't arrive within a few minutes.</p>}
      </div>
      {msg && <div class="notice info" role="status" style={{ margin: "10px 0" }}><Icon name="info" size={18} />{msg}</div>}
      <div class="stack" style={{ marginTop: 16 }}>
        {verified ? <LinkBtn href={s.user!.onboarding_completed ? "/app" : "/app/onboarding"} kind="primary" class="btn-block">Continue to CampusPath</LinkBtn> : (<>
          {!s.user && <Field label="Email address" id="rv-email"><TextInput id="rv-email" type="email" icon="mail" autoComplete="email" value={email} onInput={(e: any) => setEmail((e.target as HTMLInputElement).value)} /></Field>}
          <Btn onClick={resend} loading={busy} class="btn-block" icon="refresh" disabled={!email}>Resend verification link</Btn>
          <LinkBtn href="/login" kind="primary" class="btn-block">Go to sign in</LinkBtn>
        </>)}
      </div>
    </AuthShell>
  );
}

// Supabase returns link errors in the URL hash (#error=...&error_code=otp_expired) or query.
function linkError(): "expired" | "invalid" | null {
  const h = new URLSearchParams(location.hash.replace(/^#/, ""));
  const q = new URLSearchParams(location.search);
  const code = h.get("error_code") || q.get("error_code") || "";
  const err = h.get("error") || q.get("error");
  if (!err && !code) return null;
  return /expired/i.test(code + (h.get("error_description") || "")) ? "expired" : "invalid";
}
function hasAuthParams() { return /access_token|type=(signup|recovery|email)/.test(location.hash) || /[?&](code|token_hash)=/.test(location.search); }

export function Verify(_: { token: string }) {
  const [state, setState] = useState<"loading" | "verified" | "expired" | "invalid">("loading");
  useEffect(() => {
    setTitle("Verifying email");
    const le = linkError();
    if (le) { setState(le); history.replaceState(null, "", "/verify"); return; }
    let done = false;
    const finish = async () => {
      const { data } = await sb.auth.getSession();
      if (done) return;
      if (data.session?.user?.email_confirmed_at) { done = true; setState("verified"); history.replaceState(null, "", "/verify"); refreshSession(); }
    };
    const { data: sub } = sb.auth.onAuthStateChange(() => finish());
    finish();
    const t = setTimeout(() => { if (!done) setState(hasAuthParams() ? "invalid" : "invalid"); }, 6000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);
  const s = useStore(session);
  return (
    <AuthShell>
      <div style={{ textAlign: "center" }} aria-live="polite">
        {state === "loading" && <><span class="spinner" style={{ color: "var(--green)" }} /><p class="muted">Checking your link…</p></>}
        {state === "verified" && <><SuccessCheck /><h1 style={{ fontSize: 24 }}>Email verified</h1><p class="muted">Thanks — your account is confirmed.</p><LinkBtn href={s.user ? (s.user.onboarding_completed ? "/app" : "/app/onboarding") : "/login"} kind="primary" class="btn-block">{s.user ? "Continue" : "Sign in"}</LinkBtn></>}
        {(state === "expired" || state === "invalid") && (
          <>
            <div class="success-mark" style={{ background: "var(--warn-bg)", color: "var(--warn)" }}><Icon name="alert" size={30} /></div>
            <h1 style={{ fontSize: 24 }}>{state === "expired" ? "This link has expired" : "This link isn't valid"}</h1>
            <p class="muted">{state === "expired" ? "Verification links are time-limited." : "It may have been used already or copied incorrectly."} Request a new link below.</p>
            <LinkBtn href="/verify-pending" kind="primary" class="btn-block">Request a new link</LinkBtn>
          </>
        )}
      </div>
    </AuthShell>
  );
}

export function Forgot() {
  const [email, setEmail] = useState(sharedEmail);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<null | { delivery: string }>(null);
  useEffect(() => setTitle("Forgot password"), []);
  const submit = async (e: Event) => {
    e.preventDefault(); setErr("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setErr("Enter a valid email address."); return; }
    setBusy(true);
    try { const r = await api<{ email_delivery: string }>("/api/auth/forgot", { body: { email }, track: false }); setDone({ delivery: r.email_delivery }); }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <AuthShell>
      <a href="/login" class="row small" style={{ marginBottom: 14, gap: 4 }}><Icon name="chevLeft" size={16} />Back to sign in</a>
      {done ? (
        <div style={{ textAlign: "center" }}>
          <SuccessCheck />
          <h1 style={{ fontSize: 24 }}>Check your email</h1>
          <p class="muted">If an account exists for that email, a password reset link has been issued. The link is time-limited and works once.</p>
          <p class="small faint">Didn't get it? Check spam, wait a few minutes, then try again.</p>
        </div>
      ) : (
        <>
          <h1 style={{ fontSize: 26 }}>Forgot your password?</h1>
          <p class="muted">Enter your email and we'll issue a reset link.</p>
          <form onSubmit={submit} noValidate>
            <Field label="Email address" id="email" error={err}>
              <TextInput id="email" type="email" icon="mail" autoComplete="email" inputMode="email" value={email} onInput={(e: any) => setEmail((e.target as HTMLInputElement).value)} error={err} />
            </Field>
            <Btn kind="primary" type="submit" class="btn-block" loading={busy}>Send reset link</Btn>
          </form>
        </>
      )}
    </AuthShell>
  );
}

export function Reset(_: { token: string }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [state, setState] = useState<"loading" | "form" | "expired" | "invalid">("loading");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setTitle("Reset password");
    const le = linkError();
    if (le) { setState(le); history.replaceState(null, "", "/reset"); return; }
    let done = false;
    const check = async () => { const { data } = await sb.auth.getSession(); if (!done && data.session) { done = true; setState("form"); history.replaceState(null, "", "/reset"); } };
    const { data: sub } = sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY" || ev === "SIGNED_IN") check(); });
    check();
    const t = setTimeout(() => { if (!done) setState("invalid"); }, 6000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);
  const submit = async (e: Event) => {
    e.preventDefault();
    const f: Record<string, string> = {};
    if (pwChecks(pw).some((c) => !c.ok)) f.password = "Use at least 8 characters with a letter and a number.";
    if (pw !== pw2) f.confirm_password = "Passwords do not match.";
    setFields(f);
    if (Object.keys(f).length) return;
    setBusy(true);
    try {
      await api("/api/auth/reset", { body: { password: pw, confirm_password: pw2 }, track: false });
      session.set({ user: null, loaded: true });
      navigate("/login?reset=1", true);
    } catch (x) {
      const st = (x as ApiError).data?.status;
      if (st === "expired" || st === "invalid") setState(st);
      else setFields({ password: (x as Error).message });
    } finally { setBusy(false); }
  };
  return (
    <AuthShell>
      {state === "loading" ? <div style={{ textAlign: "center" }}><span class="spinner" style={{ color: "var(--green)" }} /><p class="muted">Checking your link…</p></div> : state === "form" ? (
        <>
          <h1 style={{ fontSize: 26 }}>Choose a new password</h1>
          <p class="muted">You'll be signed out everywhere and can sign in with the new password.</p>
          <form onSubmit={submit} noValidate>
            <Field label="New password" id="password" error={fields.password} hint="At least 8 characters with a letter and a number.">
              <PasswordInput id="password" autoComplete="new-password" value={pw} onInput={setPw} error={fields.password} />
            </Field>
            <Field label="Confirm new password" id="confirm_password" error={fields.confirm_password}>
              <PasswordInput id="confirm_password" autoComplete="new-password" value={pw2} onInput={setPw2} error={fields.confirm_password} />
            </Field>
            <Btn kind="primary" type="submit" class="btn-block" loading={busy}>Update password</Btn>
          </form>
        </>
      ) : (
        <div style={{ textAlign: "center" }}>
          <div class="success-mark" style={{ background: "var(--warn-bg)", color: "var(--warn)" }}><Icon name="alert" size={30} /></div>
          <h1 style={{ fontSize: 24 }}>{state === "expired" ? "This reset link has expired" : "This reset link isn't valid"}</h1>
          <p class="muted">Reset links are time-limited and can only be used once.</p>
          <LinkBtn href="/forgot" kind="primary" class="btn-block">Request a new link</LinkBtn>
        </div>
      )}
    </AuthShell>
  );
}
