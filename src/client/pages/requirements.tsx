import { useEffect, useState } from "preact/hooks";
import { Icon } from "../icons";
import { Btn, LinkBtn, PageHead, LoadingCard, ErrorState, Empty, Provenance, Unavailable, ExtLink, Accordion, VerBadge } from "../ui";
import { api, useApi, useRoute, setTitle, toast } from "../lib";
import { RequirementBlock } from "./explore";
import { KeyDateRow } from "./dashboard";

const SUBJECTS = ["English Language", "Mathematics", "Physics", "Chemistry", "Biology", "Agricultural Science", "Further Mathematics", "Economics", "Government", "Geography", "Literature in English", "Christian Religious Studies", "Islamic Studies", "History", "Civic Education", "Commerce", "Financial Accounting", "Technical Drawing", "Fine Art", "Computer Studies", "Data Processing", "Yoruba", "Igbo", "Hausa", "French", "Food and Nutrition", "Home Management", "Marketing", "Visual Art"];
const UTME_SUBJECTS = ["Use of English", "Mathematics", "Physics", "Chemistry", "Biology", "Agricultural Science", "Economics", "Government", "Geography", "Literature in English", "Christian Religious Studies", "Islamic Studies", "History", "Commerce", "Principles of Accounts", "Fine Art", "Music", "French", "Arabic", "Yoruba", "Igbo", "Hausa", "Computer Studies", "Home Economics", "Physical and Health Education"];
const GRADES = ["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"];
const STATUS_UI: Record<string, { cls: string; label: string; icon: any }> = {
  met: { cls: "badge-ok", label: "Satisfied", icon: "check" },
  missing: { cls: "badge-danger", label: "Missing", icon: "x" },
  uncertain: { cls: "badge-warn", label: "Uncertain", icon: "info" },
  confirm: { cls: "badge-info", label: "Needs official confirmation", icon: "flag" },
};

type Input = { route: "utme" | "de"; exam_types: string[]; sittings: number | null; olevel: { subject: string; grade: string }[]; utme: string[] };
const EMPTY: Input = { route: "utme", exam_types: ["WAEC"], sittings: 1, olevel: [{ subject: "English Language", grade: "" }, { subject: "Mathematics", grade: "" }, { subject: "", grade: "" }, { subject: "", grade: "" }, { subject: "", grade: "" }], utme: ["Use of English", "", "", ""] };

export function RequirementsPage() {
  const { query } = useRoute();
  const prof = useApi<any>("/api/me/profile");
  const [progId, setProgId] = useState<string | null>(query.get("programme"));
  const [courseId, setCourseId] = useState<string | null>(query.get("course"));
  const [input, setInput] = useState<Input>(EMPTY);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setTitle("Admission requirements"), []);
  useEffect(() => {
    const p = prof.data?.profile;
    if (!p) return;
    if (!query.get("programme") && !query.get("course")) { setProgId(p.programme_id); setCourseId(p.course_id); }
    if (p.checker_input) setInput({ ...EMPTY, ...p.checker_input });
    else setInput({ ...EMPTY, route: p.admission_route === "de" ? "de" : "utme" });
  }, [prof.data]);
  const programme = useApi<any>(progId ? `/api/programmes/${progId}` : null, [progId]);
  const course = useApi<any>(!progId && courseId ? `/api/courses/${courseId}` : null, [courseId, progId]);
  const shortlist = useApi<any>("/api/me/shortlist");
  const courses = useApi<any>("/api/courses");

  const run = async () => {
    setBusy(true);
    try {
      const clean = { ...input, olevel: input.olevel.filter((r) => r.subject && r.grade), utme: input.utme.filter(Boolean) };
      await api("/api/me/checker-input", { method: "PUT", body: input });
      const r = await api("/api/me/check", { body: { programme_id: progId, course_id: courseId, input: clean }, track: false });
      setResult(r);
      setTimeout(() => document.getElementById("check-result")?.focus(), 50);
    } catch (x) { toast((x as Error).message, "err"); }
    finally { setBusy(false); }
  };
  const setOl = (i: number, k: "subject" | "grade", v: string) => setInput({ ...input, olevel: input.olevel.map((r, j) => (j === i ? { ...r, [k]: v } : r)) });

  if (prof.loading && !prof.data) return <LoadingCard lines={6} />;
  if (prof.error) return <ErrorState message={prof.error} onRetry={prof.reload} />;
  const pd = programme.data;
  const cd = course.data;
  return (
    <div class="grid">
      <PageHead eyebrow="Admission requirements" title="Requirements & compatibility checker" desc="Requirements depend on the institution, programme, admission route and academic session. We separate general JAMB guidance from institution-specific rules." />
      <section class="card">
        <h2>What are you checking?</h2>
        <div class="form-row">
          <div class="field"><label for="rq-prog">Saved programme</label>
            <select id="rq-prog" class="input" value={progId || ""} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; setProgId(v || null); setResult(null); }}>
              <option value="">— General course guidance only —</option>
              {(shortlist.data?.items || []).filter((s: any) => s.programme_id).map((s: any) => <option key={s.id} value={s.programme_id}>{s.programme_name} — {s.institution_acronym || s.institution_name}</option>)}
              {progId && !(shortlist.data?.items || []).some((s: any) => s.programme_id === progId) && <option value={progId}>{pd ? `${pd.programme.name} — ${pd.programme.institution_name}` : "Selected programme"}</option>}
            </select>
          </div>
          {!progId && <div class="field"><label for="rq-course">Course</label>
            <select id="rq-course" class="input" value={courseId || ""} onChange={(e) => { setCourseId((e.target as HTMLSelectElement).value || null); setResult(null); }}>
              <option value="">Choose a course</option>
              {(courses.data?.courses || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>}
        </div>
        <p class="small faint" style={{ margin: 0 }}>Pick a programme from your <a href="/app/shortlist">shortlist</a> to include institution-specific requirements, or browse <a href="/app/explore">Explore</a>.</p>
      </section>

      {pd && <RequirementBlock title={`${pd.programme.institution_acronym || pd.programme.institution_name}: ${pd.programme.name}`} sets={pd.institution_requirements} emptyLink={pd.programme.admission_portal || pd.programme.website} scopeNote="Institution-specific requirements for this programme." />}
      {(pd || cd) && <RequirementBlock title="General JAMB guidance" sets={pd ? pd.general_requirements : cd.general_requirements} emptyLink="https://ibass.jamb.gov.ng" scopeNote="General guidance only — institutions can and do add their own conditions." />}
      {!pd && !cd && <div class="card"><Empty icon="scale" title="Choose a course or programme">We'll show the requirements we hold and let you check your results against them.</Empty></div>}

      {(pd || cd) && (
        <section class="card" aria-labelledby="checker-h">
          <h2 id="checker-h">Compatibility checker</h2>
          <p class="muted">Enter your actual results. We compare them with the requirements on record and tell you what matches, what's missing and what we can't confirm. We never say you're definitely eligible.</p>
          <div class="form-row">
            <div class="field"><label for="ck-route">Admission route</label><select id="ck-route" class="input" value={input.route} onChange={(e) => setInput({ ...input, route: (e.target as HTMLSelectElement).value as any })}><option value="utme">UTME</option><option value="de">Direct Entry</option></select></div>
            <div class="field"><label for="ck-exam">Examination type(s)</label><select id="ck-exam" class="input" value={input.exam_types.join("+")} onChange={(e) => setInput({ ...input, exam_types: (e.target as HTMLSelectElement).value.split("+") })}><option value="WAEC">WAEC (WASSCE)</option><option value="NECO">NECO (SSCE)</option><option value="NABTEB">NABTEB</option><option value="WAEC+NECO">WAEC + NECO</option><option value="GCE">GCE</option></select></div>
            <div class="field"><label for="ck-sit">Number of sittings</label><select id="ck-sit" class="input" value={String(input.sittings || "")} onChange={(e) => setInput({ ...input, sittings: Number((e.target as HTMLSelectElement).value) || null })}><option value="">Not sure</option><option value="1">One sitting</option><option value="2">Two sittings</option></select></div>
          </div>
          {input.route === "utme" ? (<>
            <h3>O'Level subjects and grades</h3>
            <div class="stack">
              {input.olevel.map((r, i) => (
                <div class="row nowrap" key={i}>
                  <label class="sr-only" for={`ol-s-${i}`}>Subject {i + 1}</label>
                  <select id={`ol-s-${i}`} class="input input-sm grow" value={r.subject} onChange={(e) => setOl(i, "subject", (e.target as HTMLSelectElement).value)}><option value="">Subject</option>{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select>
                  <label class="sr-only" for={`ol-g-${i}`}>Grade for subject {i + 1}</label>
                  <select id={`ol-g-${i}`} class="input input-sm" style={{ width: 92 }} value={r.grade} onChange={(e) => setOl(i, "grade", (e.target as HTMLSelectElement).value)}><option value="">Grade</option>{GRADES.map((g) => <option key={g}>{g}</option>)}</select>
                  <Btn size="sm" kind="ghost" icon="trash" aria-label={`Remove subject ${i + 1}`} onClick={() => setInput({ ...input, olevel: input.olevel.filter((_, j) => j !== i) })} />
                </div>
              ))}
              <div><Btn size="sm" icon="plus" onClick={() => setInput({ ...input, olevel: [...input.olevel, { subject: "", grade: "" }].slice(0, 12) })}>Add subject</Btn></div>
            </div>
            <h3 style={{ marginTop: 16 }}>UTME subjects (checked separately)</h3>
            <div class="grid grid-4 keep-2">
              {input.utme.map((s, i) => (
                <div key={i}><label class="sr-only" for={`ut-${i}`}>UTME subject {i + 1}</label>
                  <select id={`ut-${i}`} class="input input-sm" value={s} onChange={(e) => setInput({ ...input, utme: input.utme.map((x, j) => (j === i ? (e.target as HTMLSelectElement).value : x)) })}><option value="">Subject {i + 1}</option>{UTME_SUBJECTS.map((u) => <option key={u}>{u}</option>)}</select></div>
              ))}
            </div>
          </>) : <div class="notice info" style={{ marginTop: 8 }}><Icon name="info" size={18} />Direct Entry uses A-level, IJMB, JUPEB, ND/HND, NCE or degree results. We'll show the published DE guidance; these qualifications can't be assessed automatically.</div>}
          <div class="row" style={{ marginTop: 16 }}><Btn kind="primary" icon="scale" onClick={run} loading={busy}>Check compatibility</Btn><span class="small faint">Your entries are saved to your account. We never ask for exam numbers or ID.</span></div>
          {result && (
            <div id="check-result" tabIndex={-1} style={{ marginTop: 18 }} class="stack enter" aria-live="polite">
              <div class="notice warn"><Icon name="info" size={18} /><div>{result.disclaimer}</div></div>
              {[["Institution-specific", result.institution], ["General JAMB guidance", result.general]].map(([t, r]: any) => (
                <div key={t} class="card flat">
                  <h3>{t}</h3>
                  {!r ? <Unavailable what={t === "Institution-specific" ? (progId ? "No institution-specific requirements on record for this route" : "No programme selected — institution rules not checked") : "No general requirements on record"} link={t === "Institution-specific" ? pd?.programme?.admission_portal || pd?.programme?.website : "https://ibass.jamb.gov.ng"} />
                    : r.unavailable ? <Unavailable what="Requirements recorded without structured rules" /> : (
                      <>
                        <ul style={{ listStyle: "none", padding: 0, margin: 0 }} class="divider-list">
                          {r.findings.map((f: any, i: number) => { const ui = STATUS_UI[f.status]; return (
                            <li key={i} class="list-item" style={{ alignItems: "flex-start" }}>
                              <span class={`badge ${ui.cls}`} style={{ minWidth: 0 }}><Icon name={ui.icon} size={13} />{ui.label}</span>
                              <div class="grow"><strong>{f.label}</strong><div class="small muted">{f.detail}</div></div>
                            </li>); })}
                        </ul>
                        <Provenance r={r} />
                      </>
                    )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function PrepPage() {
  const prof = useApi<any>("/api/me/profile");
  const dates = useApi<any>("/api/key-dates");
  const guides = useApi<any>("/api/guides?section=jamb");
  useEffect(() => setTitle("JAMB & O'Level preparation"), []);
  const p = prof.data?.profile;
  return (
    <div class="grid">
      <PageHead eyebrow="JAMB & O'Level preparation" title="Your preparation centre" desc={p?.course_name ? `Personalised for ${p.course_name}${p.academic_session ? ` · ${p.academic_session}` : ""}.` : "Set your course in onboarding to personalise this page."} actions={<LinkBtn href="/app/requirements" icon="scale">Check requirements</LinkBtn>} />
      <section class="card">
        <div class="card-head"><h2>Official dates & deadlines</h2><span class="badge badge-muted">Tied to a session and source</span></div>
        <p class="small muted">Dates come only from official announcements. If a session's dates haven't been announced, we say so rather than inventing them.</p>
        {dates.loading && !dates.data ? <LoadingCard lines={3} /> : dates.error ? <ErrorState message={dates.error} onRetry={dates.reload} /> : (dates.data.dates.length === 0 ? <Empty icon="calendar" title="No official dates on record" /> : <div class="divider-list">{dates.data.dates.filter((d: any) => !d.institution_id).map((k: any) => <KeyDateRow key={k.id} k={k} />)}</div>)}
      </section>
      <div class="grid grid-2">
        <section class="stack">
          <h2>Guidance</h2>
          {guides.loading && !guides.data ? <LoadingCard /> : (guides.data?.articles || []).map((a: any, i: number) => (
            <Accordion key={a.id} title={a.title} open={i === 0}>
              <div class="row" style={{ marginBottom: 8, gap: 6 }}><span class={`badge ${a.scope === "official" ? "badge-ok" : "badge-info"}`}>{a.scope === "official" ? "Official information" : "General guidance"}</span>{a.scope === "official" && <VerBadge status={a.verification_status} />}</div>
              {a.body.split(/\n\n+/).map((para: string, j: number) => <p key={j} class="muted" style={{ whiteSpace: "pre-line" }}>{para}</p>)}
              {a.source_url && <ExtLink href={a.source_url}>Official source</ExtLink>}
            </Accordion>
          ))}
        </section>
        <section class="stack">
          <h2>Official portals</h2>
          {[
            ["JAMB — registration, e-facility, results & admission status", "https://www.jamb.gov.ng"],
            ["JAMB eBrochure / IBASS — official course requirements", "https://ibass.jamb.gov.ng"],
            ["WAEC result checker", "https://www.waecdirect.org"],
            ["NECO result portal", "https://result.neco.gov.ng"],
            ["NABTEB", "https://www.nabteb.gov.ng"],
          ].map(([t, u]) => <a key={u} class="list-link" href={u} target="_blank" rel="noopener noreferrer"><span class="ic"><Icon name="external" /></span><span class="grow"><span class="t">{t}</span><span class="d" style={{ display: "block" }}>{u.replace("https://", "")}</span></span></a>)}
          <div class="card flat">
            <h3>Related</h3>
            <div class="stack">
              <a class="list-link" href="/app/checklist"><span class="ic"><Icon name="checklist" /></span><span class="t grow">Document checklist</span><Icon name="chevRight" /></a>
              <a class="list-link" href="/app/roadmap"><span class="ic"><Icon name="map" /></span><span class="t grow">Study roadmap & resources</span><Icon name="chevRight" /></a>
              <a class="list-link" href="/app/timeline"><span class="ic"><Icon name="calendar" /></span><span class="t grow">Add reminders</span><Icon name="chevRight" /></a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
