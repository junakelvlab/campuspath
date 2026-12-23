import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../icons";
import { Btn, Brand, Field, SyncIndicator, VerBadge } from "../ui";
import { api, navigate, refreshSession, session, useStore, useDebounced, setTitle, STAGES, GOALS, toast } from "../lib";

type Draft = {
  country: string; course_id: string | null; course_name: string; course_text: string; undecided_course: boolean; interests: string[];
  institution_id: string | null; institution_name: string; alt_institution_ids: string[]; alt_names: Record<string, string>; undecided_institution: boolean;
  academic_session: string; stage: string; goals: string[];
};
const EMPTY: Draft = { country: "Nigeria", course_id: null, course_name: "", course_text: "", undecided_course: false, interests: [], institution_id: null, institution_name: "", alt_institution_ids: [], alt_names: {}, undecided_institution: false, academic_session: "", stage: "", goals: [] };
const STEP_TITLES = ["Welcome", "Country", "Course", "Institution", "Session", "Stage", "Goals", "Review"];
const INTERESTS = ["Technology", "Health & medicine", "Business & money", "Law & justice", "Engineering", "Media & communication", "Science & research", "Arts & design", "Education", "Agriculture", "Environment", "Building & architecture"];

export function Onboarding() {
  const s = useStore(session);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"slide-in-right" | "slide-in-left">("slide-in-right");
  const [d, setD] = useState<Draft>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const firstSave = useRef(true);

  useEffect(() => {
    setTitle("Get started");
    Promise.all([api("/api/me/profile"), api("/api/catalogue/meta")]).then(([p, m]) => {
      setSessions(m.sessions || []);
      const pr = p.profile;
      if (pr?.onboarding_draft) { setD({ ...EMPTY, ...pr.onboarding_draft }); setStep(Math.min(7, pr.onboarding_step || 0)); }
      else if (pr?.onboarding_completed_at) {
        // Editing later: start from saved profile.
        setD({ ...EMPTY, course_id: pr.course_id, course_name: pr.course_name || "", course_text: pr.course_text || "", undecided_course: !!pr.undecided_course, interests: pr.interests || [], institution_id: pr.institution_id, institution_name: pr.institution_name || "", alt_institution_ids: pr.alt_institution_ids || [], academic_session: pr.academic_session || "", stage: pr.stage || "", goals: pr.goals || [] });
      }
      setLoaded(true);
    }).catch(() => setLoaded(true));
  }, []);

  // Persist progress to the backend so it resumes after refresh / on another device.
  const persist = async (nextStep: number, draft: Draft) => {
    try { await api("/api/me/onboarding", { method: "PUT", body: { step: nextStep, draft } }); } catch { /* sync indicator shows the error */ }
  };
  const debounced = useDebounced(d, 700);
  useEffect(() => { if (!loaded) return; if (firstSave.current) { firstSave.current = false; return; } persist(step, debounced); }, [debounced]);

  const go = (n: number) => { setDir(n > step ? "slide-in-right" : "slide-in-left"); setStep(n); persist(n, d); window.scrollTo({ top: 0 }); };
  const finish = async (skip = false) => {
    setBusy(true);
    try {
      await api("/api/me/onboarding/complete", { body: { data: d } });
      await refreshSession();
      toast(skip ? "You can finish setting up any time from Settings." : "Your plan is ready");
      navigate("/app", true);
    } catch (x) { toast((x as Error).message, "err"); }
    finally { setBusy(false); }
  };
  const up = (p: Partial<Draft>) => setD({ ...d, ...p });

  if (!loaded) return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}><span class="spinner" /></div>;
  const canNext = step !== 2 || d.course_id || d.undecided_course || d.course_text.trim();
  return (
    <div class="onb">
      <header class="onb-top">
        <Brand href="/app?skip=1" />
        <div class="row"><SyncIndicator /><Btn kind="ghost" size="sm" onClick={() => finish(true)} disabled={busy}>Skip for now</Btn></div>
      </header>
      <main class="onb-body" id="main">
        <div class="row between"><span class="small muted">Step {step + 1} of 8 · {STEP_TITLES[step]}</span><span class="small faint">Progress saves automatically</span></div>
        <div class="onb-steps" role="progressbar" aria-valuemin={1} aria-valuemax={8} aria-valuenow={step + 1} aria-label="Onboarding progress">
          {STEP_TITLES.map((_, i) => <span key={i} class={i <= step ? "on" : ""} />)}
        </div>
        <div class={dir} key={step}>
          {step === 0 && (
            <section>
              <img src="/brand/campuspath-icon-192.webp" alt="" width={72} height={72} style={{ marginBottom: 12 }} />
              <h1>Welcome{s.user ? `, ${s.user.full_name.split(" ")[0]}` : ""}</h1>
              <p class="muted" style={{ fontSize: 16 }}>A few quick questions help CampusPath show the requirements, checklists, roadmaps and budgets that fit you. Not sure yet? That's fine — you can explore options and change anything later.</p>
              <ul class="stack" style={{ listStyle: "none", padding: 0 }}>
                {["Takes about 2 minutes", "Every answer can be edited later in Settings", "You can skip any step"].map((t) => <li key={t} class="row nowrap"><Icon name="check" class="" />{t}</li>)}
              </ul>
            </section>
          )}
          {step === 1 && (
            <section>
              <h1>Where are you applying?</h1>
              <p class="muted">CampusPath currently covers Nigeria (JAMB UTME / Direct Entry and WAEC/NECO O'Level). More countries are planned.</p>
              <div class="option-grid" role="radiogroup" aria-label="Country">
                <button class="option" role="radio" aria-checked={d.country === "Nigeria"} onClick={() => up({ country: "Nigeria" })}><span class="t">Nigeria</span><span class="d">JAMB + WAEC/NECO/NABTEB</span></button>
                <button class="option" disabled aria-disabled="true" style={{ opacity: .55 }}><span class="t">Other countries</span><span class="d">Coming later</span></button>
              </div>
            </section>
          )}
          {step === 2 && <CourseStep d={d} up={up} />}
          {step === 3 && <InstitutionStep d={d} up={up} />}
          {step === 4 && (
            <section>
              <h1>Which academic session are you aiming for?</h1>
              <p class="muted">This decides which official dates and requirements we show. Sessions without announced dates are marked as such.</p>
              <div class="option-grid" role="radiogroup" aria-label="Academic session">
                {sessions.filter((x) => x.phase !== "historical").map((x) => (
                  <button key={x.label} class="option" role="radio" aria-checked={d.academic_session === x.label} onClick={() => up({ academic_session: x.label })}>
                    <span class="t">{x.label}</span><span class="d">{x.notes || (x.phase === "current" ? "Current" : "Upcoming")}</span>
                  </button>
                ))}
                <button class="option" role="radio" aria-checked={d.academic_session === ""} onClick={() => up({ academic_session: "" })}><span class="t">Not sure yet</span><span class="d">Decide later</span></button>
              </div>
            </section>
          )}
          {step === 5 && (
            <section>
              <h1>Where are you on the journey?</h1>
              <div class="option-grid" role="radiogroup" aria-label="Journey stage">
                {STAGES.map((x) => <button key={x.id} class="option" role="radio" aria-checked={d.stage === x.id} onClick={() => up({ stage: x.id })}><span class="t">{x.label}</span></button>)}
              </div>
            </section>
          )}
          {step === 6 && (
            <section>
              <h1>What would you like help with?</h1>
              <p class="muted">Optional — choose any.</p>
              <div class="option-grid">
                {GOALS.map((g) => { const on = d.goals.includes(g.id); return <button key={g.id} class="option" aria-pressed={on} onClick={() => up({ goals: on ? d.goals.filter((x) => x !== g.id) : [...d.goals, g.id] })}><span class="t">{on ? "✓ " : ""}{g.label}</span></button>; })}
              </div>
            </section>
          )}
          {step === 7 && (
            <section>
              <h1>Review and finish</h1>
              <p class="muted">Check your answers. You can edit any of them later.</p>
              <dl class="kv card">
                <dt>Country</dt><dd>{d.country}</dd>
                <dt>Course</dt><dd>{d.course_name || (d.course_text ? `${d.course_text} (not matched to our catalogue)` : d.undecided_course ? "Undecided — exploring" : "Not set")}{d.interests.length ? <div class="small muted">Interests: {d.interests.join(", ")}</div> : null}</dd>
                <dt>First choice institution</dt><dd>{d.institution_name || (d.undecided_institution ? "Undecided" : "Not set")}</dd>
                <dt>Alternatives</dt><dd>{d.alt_institution_ids.length ? d.alt_institution_ids.map((i) => d.alt_names[i] || i).join(", ") : "None"}</dd>
                <dt>Session</dt><dd>{d.academic_session || "Not sure yet"}</dd>
                <dt>Stage</dt><dd>{STAGES.find((x) => x.id === d.stage)?.label || "Not set"}</dd>
                <dt>Goals</dt><dd>{d.goals.length ? d.goals.map((g) => GOALS.find((x) => x.id === g)?.label).join(", ") : "None selected"}</dd>
              </dl>
              <p class="small faint" style={{ marginTop: 10 }}>Institutions you pick are saved to your personal shortlist. They are not recorded as your JAMB choices unless you set that yourself.</p>
            </section>
          )}
        </div>
      </main>
      <footer class="onb-foot">
        <div class="in">
          <Btn onClick={() => go(step - 1)} disabled={step === 0} icon="chevLeft">Back</Btn>
          {step < 7 ? <Btn kind="primary" onClick={() => go(step + 1)} disabled={!canNext}>{step === 0 ? "Let's start" : "Next"} <Icon name="chevRight" size={18} /></Btn>
            : <Btn kind="primary" onClick={() => finish(false)} loading={busy}>Save and finish <Icon name="check" size={18} /></Btn>}
        </div>
      </footer>
    </div>
  );
}

function CourseStep({ d, up }: { d: Draft; up: (p: Partial<Draft>) => void }) {
  const [q, setQ] = useState(d.course_text || d.course_name);
  const dq = useDebounced(q, 250);
  const [res, setRes] = useState<any[] | null>(null);
  const [interestRes, setInterestRes] = useState<any[] | null>(null);
  useEffect(() => { if (!dq.trim()) { setRes(null); return; } api(`/api/courses?q=${encodeURIComponent(dq)}`, { track: false }).then((r) => setRes(r.courses)).catch(() => setRes([])); }, [dq]);
  useEffect(() => {
    if (!d.undecided_course || !d.interests.length) { setInterestRes(null); return; }
    Promise.all(d.interests.map((i) => api(`/api/courses?q=${encodeURIComponent(i.split(" ")[0])}`, { track: false }))).then((all) => {
      const m = new Map(); all.forEach((r) => r.courses.forEach((c: any) => m.set(c.id, c))); setInterestRes([...m.values()]);
    }).catch(() => setInterestRes([]));
  }, [d.undecided_course, d.interests.join(",")]);
  const pick = (c: any) => up({ course_id: c.id, course_name: c.name, course_text: "", undecided_course: false });
  return (
    <section>
      <h1>What would you like to study?</h1>
      <p class="muted">Search by course, abbreviation (e.g. “CS”), subject or career. Undecided? Explore by interest instead.</p>
      <Field label="Search courses" id="course-q">
        <div class="input-wrap"><span class="icon-left"><Icon name="search" size={18} /></span><input id="course-q" class="input has-left" value={q} placeholder="e.g. Computer Science, CS, nursing, engineering" onInput={(e) => { setQ((e.target as HTMLInputElement).value); }} autoComplete="off" /></div>
      </Field>
      {d.course_id && <div class="notice ok" style={{ marginBottom: 12 }}><Icon name="check" size={18} /><div class="grow">Selected: <strong>{d.course_name}</strong></div><button class="link-btn" onClick={() => up({ course_id: null, course_name: "" })}>Change</button></div>}
      {res && (
        <div class="result-list" aria-live="polite">
          {res.length === 0 && (
            <div class="notice warn"><Icon name="info" size={18} /><div>No course in our catalogue matches “{dq}”. <button class="link-btn" onClick={() => up({ course_text: dq, course_id: null, course_name: "" })}>Save “{dq}” as typed</button> — we'll show general guidance until it's added.</div></div>
          )}
          {res.map((c) => (
            <button key={c.id} class="option" aria-pressed={d.course_id === c.id} onClick={() => pick(c)}>
              <span class="t">{c.name}</span>
              <span class="d">{c.field}{c.aliases ? ` · also: ${c.aliases}` : ""} · {c.institution_count} programme record{c.institution_count === 1 ? "" : "s"}</span>
            </button>
          ))}
        </div>
      )}
      <hr />
      <label class="check"><input type="checkbox" checked={d.undecided_course} onChange={(e) => up({ undecided_course: (e.target as HTMLInputElement).checked, course_id: (e.target as HTMLInputElement).checked ? null : d.course_id, course_name: (e.target as HTMLInputElement).checked ? "" : d.course_name })} />I'm undecided — help me explore</label>
      {d.undecided_course && (
        <div style={{ marginTop: 12 }}>
          <div class="label" style={{ marginBottom: 8 }}>What are you interested in?</div>
          <div class="row">
            {INTERESTS.map((i) => { const on = d.interests.includes(i); return <button key={i} class="chip" aria-pressed={on} onClick={() => up({ interests: on ? d.interests.filter((x) => x !== i) : [...d.interests, i] })}>{i}</button>; })}
          </div>
          {interestRes && interestRes.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div class="label">Courses related to your interests</div>
              <div class="result-list" style={{ marginTop: 8 }}>
                {interestRes.map((c) => <button key={c.id} class="option" onClick={() => pick(c)}><span class="t">{c.name}</span><span class="d">{c.careers?.split("\n")[0] || c.field}</span></button>)}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function InstitutionStep({ d, up }: { d: Draft; up: (p: Partial<Draft>) => void }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 250);
  const [onlyCourse, setOnlyCourse] = useState(!!d.course_id);
  const [res, setRes] = useState<any[] | null>(null);
  useEffect(() => {
    const p = new URLSearchParams();
    if (dq.trim()) p.set("q", dq.trim());
    if (onlyCourse && d.course_id) p.set("course", d.course_id);
    if (!dq.trim() && !(onlyCourse && d.course_id)) { setRes(null); return; }
    api(`/api/institutions?${p}`, { track: false }).then((r) => setRes(r.institutions)).catch(() => setRes([]));
  }, [dq, onlyCourse]);
  const setFirst = (i: any) => up({ institution_id: i.id, institution_name: i.name, undecided_institution: false, alt_institution_ids: d.alt_institution_ids.filter((x) => x !== i.id) });
  const toggleAlt = (i: any) => {
    if (i.id === d.institution_id) return;
    const has = d.alt_institution_ids.includes(i.id);
    up({ alt_institution_ids: has ? d.alt_institution_ids.filter((x) => x !== i.id) : [...d.alt_institution_ids, i.id].slice(0, 6), alt_names: { ...d.alt_names, [i.id]: i.name } });
  };
  return (
    <section>
      <h1>Which institution are you interested in?</h1>
      <p class="muted">Choose a first choice, add alternatives, or stay undecided. Search by name, acronym, state or city.</p>
      <Field label="Search institutions" id="inst-q">
        <div class="input-wrap"><span class="icon-left"><Icon name="search" size={18} /></span><input id="inst-q" class="input has-left" value={q} placeholder="e.g. UNILAG, Ibadan, Lagos, Covenant" onInput={(e) => setQ((e.target as HTMLInputElement).value)} autoComplete="off" /></div>
      </Field>
      {d.course_id && <label class="check" style={{ marginBottom: 12 }}><input type="checkbox" checked={onlyCourse} onChange={(e) => setOnlyCourse((e.target as HTMLInputElement).checked)} />Only show institutions with a {d.course_name} programme on record</label>}
      {d.institution_id && <div class="notice ok" style={{ marginBottom: 10 }}><Icon name="star" size={18} /><div class="grow">First choice: <strong>{d.institution_name}</strong></div><button class="link-btn" onClick={() => up({ institution_id: null, institution_name: "" })}>Remove</button></div>}
      {d.alt_institution_ids.length > 0 && <p class="small muted">Alternatives: {d.alt_institution_ids.map((i) => d.alt_names[i] || "Saved institution").join(", ")}</p>}
      {res && (
        <div class="result-list" aria-live="polite">
          {res.length === 0 && <div class="notice warn"><Icon name="info" size={18} />No matching institution on record{onlyCourse && d.course_id ? " with this programme recorded yet — try turning off the course filter" : ""}.</div>}
          {res.map((i) => (
            <div key={i.id} class="card flat" style={{ padding: 12 }}>
              <div class="row between nowrap" style={{ alignItems: "flex-start" }}>
                <div class="grow"><strong>{i.name}</strong>{i.acronym && <span class="muted"> ({i.acronym})</span>}<div class="small muted">{[i.ownership && `${i.ownership[0].toUpperCase()}${i.ownership.slice(1)}`, i.city, i.state].filter(Boolean).join(" · ")}</div></div>
                <VerBadge status={i.verification_status} />
              </div>
              <div class="row" style={{ marginTop: 8 }}>
                <Btn size="sm" kind={d.institution_id === i.id ? "primary" : "default"} onClick={() => setFirst(i)} icon="star">{d.institution_id === i.id ? "First choice" : "Set as first choice"}</Btn>
                <Btn size="sm" kind={d.alt_institution_ids.includes(i.id) ? "primary" : "default"} onClick={() => toggleAlt(i)} disabled={d.institution_id === i.id} icon={d.alt_institution_ids.includes(i.id) ? "check" : "plus"}>Alternative</Btn>
              </div>
            </div>
          ))}
        </div>
      )}
      <hr />
      <label class="check"><input type="checkbox" checked={d.undecided_institution} onChange={(e) => up({ undecided_institution: (e.target as HTMLInputElement).checked })} />I'm undecided about the institution</label>
    </section>
  );
}
