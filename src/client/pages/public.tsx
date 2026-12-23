import { useEffect, useState } from "preact/hooks";
import { Icon, type IconName } from "../icons";
import { Brand, LinkBtn, Btn, Field, PageHead, Accordion, SuccessCheck } from "../ui";
import { api, session, useStore, setTitle, useRoute, ApiError } from "../lib";

function PublicNav() {
  const s = useStore(session);
  return (
    <header class="landing-nav">
      <Brand />
      <nav class="row" aria-label="Site">
        <a href="/help" class="btn btn-ghost btn-sm hide-mobile">Help</a>
        {s.user ? <LinkBtn href="/app" kind="primary" size="sm">Open dashboard</LinkBtn> : (<>
          <LinkBtn href="/login" size="sm">Log in</LinkBtn>
          <LinkBtn href="/signup" kind="primary" size="sm">Sign up</LinkBtn>
        </>)}
      </nav>
    </header>
  );
}
export function Footer() {
  return (
    <footer class="footer">
      <div class="in">
        <div><strong style={{ color: "var(--text)" }}>CampusPath</strong> — Your Future. Your Course. Your Path.<br />Guidance only. Admission decisions rest with JAMB and each institution.</div>
        <nav class="row" aria-label="Footer"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/help">Help & report an inaccuracy</a></nav>
      </div>
    </footer>
  );
}

const FEATURES: { icon: IconName; t: string; d: string }[] = [
  { icon: "compass", t: "Course & institution intelligence", d: "Search NUC-listed Nigerian universities and the programmes on record, with sources, session and last-checked dates on every fact." },
  { icon: "scale", t: "Compatibility checker", d: "Enter your O'Level grades and UTME subjects. See what matches, what's missing and what still needs official confirmation — never a guarantee." },
  { icon: "checklist", t: "Preparation checklist", d: "An editable starter checklist with categories, priorities, notes, due dates and naira prices. Print it or tick it off on your phone." },
  { icon: "map", t: "Course-specific roadmaps", d: "Foundational topics and practice for your chosen course — not generic Computer Science content for everyone." },
  { icon: "laptop", t: "Laptop & tech planner", d: "Minimum vs recommended specs explained in plain language, a used-device checklist, and your own saved comparisons." },
  { icon: "wallet", t: "Budget planner", d: "Multiple plans, one-time and recurring costs, estimated vs actual, and a printable summary. Estimates are labelled as estimates." },
];

export function Landing() {
  useEffect(() => setTitle(""), []);
  return (
    <div>
      <a href="#main" class="skip-link">Skip to content</a>
      <PublicNav />
      <main id="main">
        <section class="hero">
          <div class="enter">
            <div class="eyebrow">Student guidance · Nigeria first</div>
            <h1>Your Future.<br />Your Course.<br /><span class="g">Your Path.</span></h1>
            <p class="lead">CampusPath helps you discover realistic courses and universities, understand the real requirements, prepare for JAMB and O'Level, plan your money and equipment, and arrive ready for your first year.</p>
            <div class="row" style={{ marginTop: 18 }}>
              <LinkBtn href="/signup" kind="primary" icon="chevRight">Get started — it's free</LinkBtn>
              <LinkBtn href="/login">I have an account</LinkBtn>
            </div>
            <p class="small faint" style={{ marginTop: 14 }}>We show sources and verification dates, and we say “Awaiting verification” instead of guessing.</p>
          </div>
          <div class="hero-visual enter">
            <img src="/brand/campuspath-wordmark-737.webp" srcset="/brand/campuspath-wordmark-737.webp 737w, /brand/campuspath-wordmark.webp 1474w" sizes="(max-width: 860px) 90vw, 480px" alt="CampusPath — Your Future. Your Course. Your Path." width={737} height={211} style={{ width: "100%", maxWidth: 480, height: "auto" }} />
          </div>
        </section>

        <section class="section" aria-labelledby="journey-h">
          <div class="eyebrow">The path</div>
          <h2 id="journey-h">One journey, six stages</h2>
          <p class="muted" style={{ maxWidth: 640 }}>Your dashboard follows the stage you're actually at, from choosing a course to starting university.</p>
          <div class="journey card" style={{ marginTop: 16 }} aria-label="Journey stages">
            <div class="road" style={{ width: "0%" }} />
            {["Discover", "Prepare", "Apply", "Secure admission", "Get ready", "Start university"].map((l, i) => (
              <div class="step" key={l}><div class="dot">{i + 1}</div><div class="txt"><span class="lbl">{l}</span></div></div>
            ))}
          </div>
        </section>

        <section class="section" aria-labelledby="feat-h">
          <div class="eyebrow">What you can do</div>
          <h2 id="feat-h">Everything for the journey, in one place</h2>
          <div class="grid grid-3 enter-stagger" style={{ marginTop: 16 }}>
            {FEATURES.map((f) => (
              <div class="card feature" key={f.t}><div class="ic"><Icon name={f.icon} /></div><h3 style={{ margin: 0 }}>{f.t}</h3><p class="muted" style={{ margin: 0 }}>{f.d}</p></div>
            ))}
          </div>
        </section>

        <section class="section" aria-labelledby="trust-h">
          <div class="card" style={{ display: "grid", gap: 10 }}>
            <div class="eyebrow">Our data promise</div>
            <h2 id="trust-h" style={{ margin: 0 }}>Accuracy before appearance</h2>
            <ul class="muted" style={{ margin: 0, paddingLeft: 18 }}>
              <li>Requirements, fees, cut-offs and dates are only shown with a source, academic session and last-checked date.</li>
              <li>Unverified records are labelled “Awaiting verification” or “Information unavailable”, with a link to the official source.</li>
              <li>We never guarantee admission, scholarships or fees. Final decisions rest with JAMB and the institution.</li>
            </ul>
            <div><a href="/help#report">Report an inaccuracy</a></div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

function StaticPage({ title, children }: { title: string; children: any }) {
  useEffect(() => setTitle(title), [title]);
  return (
    <div>
      <PublicNav />
      <main id="main" class="section prose page-fade">{children}</main>
      <Footer />
    </div>
  );
}

export function Privacy() {
  return (
    <StaticPage title="Privacy Policy">
      <div class="eyebrow">Legal</div>
      <h1>Privacy Policy</h1>
      <p><em>Effective 22 December 2026. This policy describes how this CampusPath deployment handles personal data. The operator should review it with a qualified adviser (for Nigeria, the Nigeria Data Protection Act 2023) before wide launch.</em></p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> full name, email address and a salted, one-way hash of your password (we never store your password itself).</li>
        <li><strong>Your plan:</strong> onboarding answers, chosen course, institutions and session, journey stage, checklist items, budget plans, saved equipment, learning progress, reminders and any notes you type.</li>
        <li><strong>Compatibility checker input:</strong> O'Level subjects and grades and UTME subjects you choose to enter. We do not ask for exam numbers, ID numbers, bank details or passwords for other services.</li>
        <li><strong>Security data:</strong> a session cookie, session timestamps and short-lived rate-limit counters keyed to IP address or email.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to provide the service: personalising content, saving your progress across devices, securing your account and answering reports you send us. We do not sell personal data and we do not use it for advertising.</p>
      <h2>Who can see it</h2>
      <p>Your private records are only returned to your signed-in session. Authorised administrators can see account email/name for support and can read reports you submit. We don't log passwords, session tokens, reset tokens or your personal notes.</p>
      <h2>Retention, export and deletion</h2>
      <p>Your data is kept while your account exists. From <strong>Settings → Your data</strong> you can download everything as JSON or permanently delete your account and all private records. Reports you submitted are kept without your identity.</p>
      <h2>Cookies</h2>
      <p>We use one essential, httpOnly session cookie. A small local preference (theme and reduced motion) is stored in your browser for faster loading. No tracking cookies.</p>
      <h2>Contact</h2>
      <p>Use the <a href="/help#report">Help centre form</a> to make a privacy request.</p>
    </StaticPage>
  );
}

export function Terms() {
  return (
    <StaticPage title="Terms of Service">
      <div class="eyebrow">Legal</div>
      <h1>Terms of Service</h1>
      <p><em>Effective 22 December 2026.</em></p>
      <h2>Guidance, not decisions</h2>
      <p>CampusPath provides educational guidance. Admission decisions, cut-off marks, fees and deadlines are set by JAMB and each institution. Always confirm with official sources before acting. We never guarantee admission, scholarships, fees or outcomes.</p>
      <h2>Information labels</h2>
      <p>We distinguish <strong>official information</strong> (with source and date), <strong>estimates</strong>, <strong>general guidance</strong> and <strong>information you enter</strong>. Records marked “Awaiting verification”, “Historical information” or “Institution confirmation required” must not be relied on as current official information.</p>
      <h2>Your account</h2>
      <p>Keep your password private. You're responsible for the accuracy of what you enter. Don't misuse the service, attempt to access other users' data or interfere with its operation.</p>
      <h2>Health items</h2>
      <p>Health-related checklist items are general packing reminders, not medical advice. Follow a qualified clinician's guidance for medicines and prescriptions.</p>
      <h2>Third-party links</h2>
      <p>We link to official portals and learning resources. We don't control them; their terms apply.</p>
      <h2>Changes</h2>
      <p>We may update these terms and will show the new effective date here.</p>
    </StaticPage>
  );
}

const FAQ = [
  { q: "Is CampusPath official or connected to JAMB?", a: "No. CampusPath is an independent guidance tool. We link to JAMB and institution portals and show where each fact came from." },
  { q: "Why does a page say “Awaiting verification” or “Information unavailable”?", a: "We only show requirements, fees, dates and cut-offs that we can trace to a source. When we can't, we say so and link to the official site instead of guessing." },
  { q: "Does the compatibility checker tell me if I'll be admitted?", a: "No. It compares what you entered with the requirements we hold and lists what matches, what's missing and what needs official confirmation. Final decisions rest with JAMB and the institution." },
  { q: "Is my shortlist the same as my JAMB choices?", a: "No. Your shortlist is personal. You can optionally record your actual JAMB choice order separately." },
  { q: "I didn't receive a verification or reset email.", a: "Email delivery may not be configured on this deployment yet. You can still sign in and use CampusPath. Contact support through the form below and an administrator can help verify your account or reset your password." },
  { q: "How do I delete my data?", a: "Go to Settings → Your data. You can export everything as a file or permanently delete your account." },
];

export function HelpPage({ embedded }: { embedded?: boolean }) {
  const { query } = useRoute();
  const s = useStore(session);
  const [kind, setKind] = useState(query.get("kind") || "inaccuracy");
  const [msg, setMsg] = useState("");
  const [page, setPage] = useState(query.get("page") || "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => setTitle("Help centre"), []);
  const submit = async (e: Event) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      await api("/api/reports", { body: { kind, message: msg, page_url: page, entity_type: query.get("entity") || undefined, entity_id: query.get("id") || undefined } });
      setDone(true); setMsg("");
    } catch (x) { setErr((x as ApiError).data?.fields?.message || (x as Error).message); }
    finally { setBusy(false); }
  };
  const body = (
    <div class="page-fade">
      <PageHead eyebrow="Help centre" title="How can we help?" desc="Answers to common questions, plus a direct route to report inaccurate information." />
      <div class="grid grid-2">
        <div class="stack">
          {FAQ.map((f) => <Accordion key={f.q} title={f.q}><p class="muted" style={{ margin: 0 }}>{f.a}</p></Accordion>)}
          <div class="card flat">
            <h3>Official sources</h3>
            <ul class="muted" style={{ margin: 0, paddingLeft: 18 }}>
              <li><a href="https://www.jamb.gov.ng" target="_blank" rel="noopener noreferrer">JAMB — jamb.gov.ng</a></li>
              <li><a href="https://www.nuc.edu.ng" target="_blank" rel="noopener noreferrer">National Universities Commission — nuc.edu.ng</a></li>
              <li><a href="https://www.waecnigeria.org" target="_blank" rel="noopener noreferrer">WAEC Nigeria — waecnigeria.org</a></li>
              <li><a href="https://www.neco.gov.ng" target="_blank" rel="noopener noreferrer">NECO — neco.gov.ng</a></li>
            </ul>
          </div>
        </div>
        <div class="card" id="report">
          <h2>Report an issue</h2>
          {done ? (
            <div style={{ textAlign: "center" }}><SuccessCheck /><h3>Thanks — report received</h3><p class="muted">An administrator will review it. {s.user && <>You can follow its status in <a href="/app/settings">Settings</a>.</>}</p><Btn onClick={() => setDone(false)}>Send another</Btn></div>
          ) : (
            <form onSubmit={submit} noValidate>
              <Field label="What is this about?" id="kind">
                <select id="kind" class="input" value={kind} onChange={(e) => setKind((e.target as HTMLSelectElement).value)}>
                  <option value="inaccuracy">Inaccurate or outdated information</option>
                  <option value="support">Account or support request</option>
                  <option value="other">Something else</option>
                </select>
              </Field>
              <Field label="Page or record (optional)" id="page"><input id="page" class="input" value={page} onInput={(e) => setPage((e.target as HTMLInputElement).value)} placeholder="e.g. University of Lagos — Computer Science" /></Field>
              <Field label="Details" id="msg" error={err} hint="Include the official source link if you have one. Don't include passwords or ID numbers.">
                <textarea id="msg" class="input" rows={5} value={msg} onInput={(e) => setMsg((e.target as HTMLTextAreaElement).value)} aria-invalid={err ? "true" : undefined} required />
              </Field>
              <Btn kind="primary" type="submit" loading={busy} class="btn-block">Send report</Btn>
            </form>
          )}
        </div>
      </div>
    </div>
  );
  if (embedded) return body;
  return <div><PublicNav /><main id="main" class="section">{body}</main><Footer /></div>;
}

export function NotFound({ embedded }: { embedded?: boolean }) {
  useEffect(() => setTitle("Page not found"), []);
  const b = (
    <div class="empty" style={{ padding: "64px 16px" }}>
      <div class="ic"><Icon name="compass" size={26} /></div>
      <h1>We couldn't find that page</h1>
      <p class="muted">The link may be old or mistyped.</p>
      <LinkBtn href={embedded ? "/app" : "/"} kind="primary">Go home</LinkBtn>
    </div>
  );
  return embedded ? b : <div><PublicNav /><main id="main">{b}</main><Footer /></div>;
}
