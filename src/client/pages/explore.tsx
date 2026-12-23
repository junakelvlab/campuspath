import { useEffect, useState } from "preact/hooks";
import { Icon, type IconName } from "../icons";
import { Btn, LinkBtn, PageHead, LoadingCard, ErrorState, Empty, VerBadge, Provenance, Unavailable, ExtLink, Field, Modal } from "../ui";
import { api, useApi, useRoute, navigate, useDebounced, setTitle, toast, fmtDate, ApiError, session, useStore } from "../lib";

const OWN: Record<string, string> = { federal: "Federal", state: "State", private: "Private" };
const CAT: Record<string, string> = { university: "University", university_of_technology: "University of technology", university_of_agriculture: "University of agriculture", specialised: "Specialised institution" };

async function saveToShortlist(institution_id: string, programme_id?: string | null) {
  try { await api("/api/me/shortlist", { body: { institution_id, programme_id: programme_id || null } }); toast("Saved to your shortlist"); }
  catch (x) { toast((x as ApiError).status === 409 ? "Already in your shortlist" : (x as Error).message, (x as ApiError).status === 409 ? "info" : "err"); }
}

export function Explore() {
  const { query } = useRoute();
  const [tab, setTab] = useState<"institutions" | "courses">(query.get("tab") === "courses" ? "courses" : "institutions");
  const [q, setQ] = useState(query.get("q") || "");
  const [own, setOwn] = useState("");
  const [state, setState] = useState("");
  const [cat, setCat] = useState("");
  const [field, setField] = useState("");
  const [course, setCourse] = useState(query.get("course") || "");
  const dq = useDebounced(q, 250);
  const meta = useApi<any>("/api/catalogue/meta");
  const allCourses = useApi<any>("/api/courses");
  useEffect(() => setTitle("Courses & institutions"), []);
  useEffect(() => { const nq = query.get("q"); if (nq !== null) setQ(nq); }, [query.get("q")]);
  const params = new URLSearchParams();
  if (dq) params.set("q", dq);
  if (tab === "institutions") { if (own) params.set("ownership", own); if (state) params.set("state", state); if (cat) params.set("category", cat); if (course) params.set("course", course); }
  else if (field) params.set("field", field);
  const res = useApi<any>(`/api/${tab}?${params}`, [tab]);
  const items = tab === "institutions" ? res.data?.institutions : res.data?.courses;
  return (
    <div>
      <PageHead eyebrow="Course & Institution Intelligence" title="Explore courses and institutions" desc="Search NUC-listed Nigerian universities and the programme records we hold. Every record shows its source and verification state." />
      <div class="tabs" role="tablist">
        <button class="tab" role="tab" aria-selected={tab === "institutions"} onClick={() => setTab("institutions")}>Institutions</button>
        <button class="tab" role="tab" aria-selected={tab === "courses"} onClick={() => setTab("courses")}>Courses</button>
      </div>
      <div class="card flat" style={{ marginBottom: 16 }}>
        <div class="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
          <div style={{ gridColumn: "1 / -1" }}>
            <label class="sr-only" for="ex-q">Search</label>
            <div class="input-wrap"><span class="icon-left"><Icon name="search" size={18} /></span><input id="ex-q" class="input has-left" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} placeholder={tab === "institutions" ? "Name, acronym, state or city (e.g. UNILAG, Ibadan, Kano)" : "Course, abbreviation, subject or career (e.g. CS, nursing, lawyer)"} /></div>
          </div>
          {tab === "institutions" ? (<>
            <select class="input input-sm" aria-label="Ownership" value={own} onChange={(e) => setOwn((e.target as HTMLSelectElement).value)}><option value="">All ownership</option><option value="federal">Federal</option><option value="state">State</option><option value="private">Private</option></select>
            <select class="input input-sm" aria-label="Institution type" value={cat} onChange={(e) => setCat((e.target as HTMLSelectElement).value)}><option value="">All types</option>{Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <select class="input input-sm" aria-label="State" value={state} onChange={(e) => setState((e.target as HTMLSelectElement).value)}><option value="">All states</option>{(meta.data?.states || []).map((s: string) => <option key={s} value={s}>{s}</option>)}</select>
            <select class="input input-sm" aria-label="Offers course" value={course} onChange={(e) => setCourse((e.target as HTMLSelectElement).value)}><option value="">Any course</option>{(allCourses.data?.courses || []).map((c: any) => <option key={c.id} value={c.id}>Offers {c.name}</option>)}</select>
          </>) : (
            <select class="input input-sm" aria-label="Field" value={field} onChange={(e) => setField((e.target as HTMLSelectElement).value)}><option value="">All fields</option>{(meta.data?.fields || []).map((s: string) => <option key={s} value={s}>{s}</option>)}</select>
          )}
        </div>
      </div>
      {res.error && <ErrorState message={res.error} onRetry={res.reload} />}
      {res.loading && !items ? <div class="grid grid-auto">{[1, 2, 3, 4, 5, 6].map((i) => <LoadingCard key={i} lines={2} />)}</div> : items && (
        <>
          <p class="small muted" aria-live="polite">{items.length} {tab === "institutions" ? "institution" : "course"}{items.length === 1 ? "" : "s"} found{items.length === 200 ? " (showing first 200 — refine your search)" : ""}</p>
          {items.length === 0 ? <Empty icon="search" title="No matching records">{tab === "institutions" && course ? "No institution has this programme recorded yet. Records are added only after verification." : "Try a different search. We only list records we hold — nothing is invented."}</Empty> : (
            <div class="grid grid-auto enter-stagger">
              {tab === "institutions" ? items.map((i: any) => (
                <article class="card" key={i.id} style={{ display: "grid", gap: 8, alignContent: "start" }}>
                  <div class="row between nowrap" style={{ alignItems: "flex-start" }}>
                    <h3 style={{ margin: 0 }}><a href={`/app/institutions/${i.slug}`} style={{ color: "var(--text)", textDecoration: "none" }}>{i.name}</a></h3>
                    {i.acronym && <span class="badge badge-muted">{i.acronym}</span>}
                  </div>
                  <div class="small muted">{[OWN[i.ownership], CAT[i.category], i.city, i.state].filter(Boolean).join(" · ")}</div>
                  <div class="row" style={{ gap: 6 }}><VerBadge status={i.verification_status} /><span class="badge badge-muted">{i.programme_count ? `${i.programme_count} programme record${i.programme_count > 1 ? "s" : ""}` : "Programmes not yet recorded"}</span></div>
                  <div class="row" style={{ marginTop: 4 }}>
                    <LinkBtn href={`/app/institutions/${i.slug}`} size="sm">View profile</LinkBtn>
                    <Btn size="sm" kind="ghost" icon="bookmark" onClick={() => saveToShortlist(i.id)}>Save</Btn>
                  </div>
                </article>
              )) : items.map((c: any) => (
                <article class="card" key={c.id} style={{ display: "grid", gap: 8, alignContent: "start" }}>
                  <h3 style={{ margin: 0 }}><a href={`/app/courses/${c.slug}`} style={{ color: "var(--text)", textDecoration: "none" }}>{c.name}</a></h3>
                  <div class="small muted">{c.field}{c.aliases ? ` · also: ${c.aliases}` : ""}</div>
                  <p class="small muted" style={{ margin: 0 }}>{(c.overview || "").slice(0, 140)}{(c.overview || "").length > 140 ? "…" : ""}</p>
                  <div class="row"><span class="badge badge-muted">{c.institution_count} institution record{c.institution_count === 1 ? "" : "s"}</span></div>
                  <LinkBtn href={`/app/courses/${c.slug}`} size="sm">Open course profile</LinkBtn>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Missing({ v, label = "Information unavailable" }: { v: any; label?: string }) {
  return v ? <>{String(v).split("\n").map((l, i) => <div key={i}>{l}</div>)}</> : <span class="faint">{label}</span>;
}

export function InstitutionPage({ slug }: { slug: string }) {
  const { data, error, loading, reload } = useApi<any>(`/api/institutions/${encodeURIComponent(slug)}`);
  useEffect(() => { if (data) setTitle(data.institution.name); }, [data]);
  if (loading && !data) return <LoadingCard lines={6} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const i = data.institution;
  return (
    <div class="grid">
      <a href="/app/explore" class="row small" style={{ gap: 4 }}><Icon name="chevLeft" size={16} />All institutions</a>
      <section class="card">
        <div class="row between" style={{ alignItems: "flex-start" }}>
          <div class="grow">
            <div class="eyebrow">{[OWN[i.ownership], CAT[i.category]].filter(Boolean).join(" · ")}</div>
            <h1 style={{ marginBottom: 4 }}>{i.name}</h1>
            <div class="muted">{i.acronym && <strong>{i.acronym} · </strong>}{[i.campus, i.city, i.state].filter(Boolean).join(", ") || "Location not recorded"}</div>
          </div>
          <div class="row">
            <Btn icon="bookmark" kind="primary" onClick={() => saveToShortlist(i.id)}>Save to shortlist</Btn>
            <LinkBtn href={`/app/help?kind=inaccuracy&entity=institutions&id=${i.id}&page=${encodeURIComponent(i.name)}#report`} size="sm" kind="ghost" icon="flag">Report</LinkBtn>
          </div>
        </div>
        <Provenance r={i} label="Source" />
        {i.notes && <p class="small faint" style={{ marginTop: 8 }}>{i.notes}</p>}
      </section>
      <div class="grid grid-2">
        <section class="card">
          <h2>Official links & contact</h2>
          <dl class="kv">
            <dt>Official website</dt><dd>{i.website ? <ExtLink href={i.website}>{i.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}</ExtLink> : <span class="faint">Information unavailable</span>}</dd>
            <dt>Admission portal</dt><dd>{i.admission_portal ? <ExtLink href={i.admission_portal}>Open portal</ExtLink> : <span class="faint">Not recorded — use the official website</span>}</dd>
            <dt>Contact</dt><dd><Missing v={i.contact_info} /></dd>
            <dt>Faculties / colleges</dt><dd><Missing v={i.faculties} /></dd>
          </dl>
        </section>
        <section class="card">
          <h2>Admission</h2>
          <dl class="kv">
            <dt>Pathways</dt><dd><Missing v={i.admission_pathways} label="Awaiting verification" /></dd>
            <dt>Screening</dt><dd><Missing v={i.screening_info} label="Awaiting verification" /></dd>
            <dt>Application process</dt><dd><Missing v={i.application_process} label="Awaiting verification" /></dd>
          </dl>
          <p class="small faint" style={{ marginTop: 10 }}>General JAMB guidance applies to all institutions; anything institution-specific is shown only when sourced.</p>
        </section>
        <section class="card">
          <h2>Fees</h2>
          {i.fees_info ? <Missing v={i.fees_info} /> : <Unavailable what="Published fees are not on record" link={i.website} linkLabel="Check the official website" />}
        </section>
        <section class="card">
          <h2>Accommodation</h2>
          {i.accommodation_info ? <Missing v={i.accommodation_info} /> : <Unavailable what="Accommodation information is not on record" link={i.website} linkLabel="Check the official website" />}
        </section>
      </div>
      <section class="card">
        <div class="card-head"><h2>Programmes on record</h2><span class="small muted">{data.programmes.length} record{data.programmes.length === 1 ? "" : "s"}</span></div>
        {data.programmes.length === 0 ? <Unavailable what="No programmes have been verified for this institution yet" link={i.website} linkLabel="See programmes on the official website" /> : (
          <div class="stack">
            {data.programmes.map((p: any) => (
              <div class="list-link" key={p.id} style={{ flexWrap: "wrap" }}>
                <span class="ic"><Icon name="cap" /></span>
                <a class="grow" href={`/app/programmes/${p.id}`} style={{ color: "var(--text)", textDecoration: "none", minWidth: 180 }}>
                  <span class="t" style={{ display: "block" }}>{p.name}</span>
                  <span class="d">{[p.faculty, p.department, p.duration].filter(Boolean).join(" · ") || "Faculty not recorded"}</span>
                </a>
                <VerBadge status={p.verification_status} />
                <Btn size="sm" kind="ghost" icon="bookmark" onClick={() => saveToShortlist(i.id, p.id)}>Save</Btn>
              </div>
            ))}
          </div>
        )}
      </section>
      {data.dates.length > 0 && <section class="card"><h2>Institution dates</h2>{data.dates.map((d: any) => <div key={d.id} class="list-item"><Icon name="calendar" /><div class="grow"><strong>{d.title}</strong><div class="small muted">{d.date_status === "confirmed" ? fmtDate(d.start_date) : "Not officially announced"}</div></div><VerBadge status={d.verification_status} /></div>)}</section>}
    </div>
  );
}

export function RuleView({ rules }: { rules: any }) {
  if (!rules || (!rules.olevel && !rules.utme && !rules.de)) return <p class="faint">No structured requirements recorded.</p>;
  return (
    <div class="stack">
      {rules.utme && (
        <div><div class="label">UTME subject combination</div>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {(rules.utme.compulsory || []).map((s: string) => <li key={s}>{s} <span class="faint small">(compulsory)</span></li>)}
            {(rules.utme.choose || []).map((g: any, i: number) => <li key={i}>{g.label || `Any ${g.n} of: ${g.from.join(", ")}`}</li>)}
          </ul>
          {rules.utme.notes && <p class="small muted" style={{ marginTop: 4 }}>{rules.utme.notes}</p>}
        </div>
      )}
      {rules.olevel && (
        <div><div class="label">O'Level (SSCE) requirements</div>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
            {rules.olevel.min_credits && <li>At least {rules.olevel.min_credits} credit passes ({rules.olevel.min_grade || "C6"} or better)</li>}
            {(rules.olevel.compulsory || []).map((s: string) => <li key={s}>Credit in {s}</li>)}
            {(rules.olevel.choose || []).map((g: any, i: number) => <li key={i}>{g.label || `Credits in any ${g.n} of: ${g.from.join(", ")}`}</li>)}
            {rules.olevel.max_sittings && <li>Not more than {rules.olevel.max_sittings} sitting{rules.olevel.max_sittings > 1 ? "s" : ""}</li>}
          </ul>
          {rules.olevel.notes && <p class="small muted" style={{ marginTop: 4 }}>{rules.olevel.notes}</p>}
        </div>
      )}
      {rules.de && <div><div class="label">Direct Entry</div><p style={{ margin: "4px 0 0" }}>{rules.de.text}</p></div>}
    </div>
  );
}

export function RequirementBlock({ title, sets, emptyLink, scopeNote }: { title: string; sets: any[]; emptyLink?: string | null; scopeNote: string }) {
  return (
    <section class="card">
      <h2>{title}</h2>
      <p class="small muted">{scopeNote}</p>
      {sets.length === 0 ? <Unavailable what="Information unavailable" link={emptyLink} /> : sets.map((r) => (
        <div key={r.id} class="card flat" style={{ marginTop: 10 }}>
          <div class="row between"><strong>{r.route === "de" ? "Direct Entry" : "UTME"} route{r.academic_session ? ` · ${r.academic_session}` : ""}</strong>{r.verification_status === "historical" && <span class="badge badge-muted">Historical — not current</span>}</div>
          {r.summary && <p class="muted" style={{ marginTop: 6 }}>{r.summary}</p>}
          <RuleView rules={r.rules} />
          <Provenance r={r} />
          {r.notes && <p class="small faint" style={{ marginTop: 6 }}>{r.notes}</p>}
        </div>
      ))}
    </section>
  );
}

export function CoursePage({ slug }: { slug: string }) {
  const s = useStore(session);
  const { data, error, loading, reload } = useApi<any>(`/api/courses/${encodeURIComponent(slug)}`);
  const prof = useApi<any>("/api/me/profile");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setTitle(data.course.name); }, [data]);
  if (loading && !data) return <LoadingCard lines={6} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const c = data.course;
  const selected = prof.data?.profile?.course_id === c.id;
  const select = async () => {
    const p = prof.data.profile;
    setBusy(true);
    try { await api("/api/me/profile", { method: "PUT", body: { ...p, full_name: s.user?.full_name, course_id: c.id, course_text: null, undecided_course: 0, version: p.version } }); toast(`${c.name} set as your course`); prof.reload(); }
    catch (x) { toast((x as Error).message, "err"); prof.reload(); }
    finally { setBusy(false); }
  };
  const sections: { icon: IconName; t: string; d: string; href: string; n?: string }[] = [
    { icon: "bookOpen", t: "Admission requirements", d: "Entry requirements and subject combinations", href: `/app/requirements?course=${c.id}` },
    { icon: "checklist", t: "Preparation checklist", d: "Course-specific materials and documents", href: "/app/checklist", n: data.counts.checklist ? `${data.counts.checklist} course items` : undefined },
    { icon: "laptop", t: "Technology requirements", d: "Hardware, software and tools", href: `/app/tech?course=${c.id}` },
    { icon: "map", t: "Learning roadmap", d: "Foundational topics and practice", href: `/app/roadmap?course=${c.id}`, n: data.counts.roadmap ? `${data.counts.roadmap} topics` : "Not yet available" },
    { icon: "wallet", t: "Financial planning", d: "Budget for admission and first year", href: "/app/budget" },
    { icon: "link", t: "Learning resources", d: "Curated links with cost status", href: `/app/roadmap?course=${c.id}#resources`, n: data.counts.resources ? `${data.counts.resources} resources` : undefined },
    { icon: "school", t: "Institutions offering it", d: "Programme records we hold", href: `/app/explore?course=${c.id}`, n: `${data.programmes.length} on record` },
  ];
  return (
    <div class="grid">
      <a href="/app/explore?tab=courses" class="row small" style={{ gap: 4 }}><Icon name="chevLeft" size={16} />All courses</a>
      <section class="card">
        <div class="eyebrow">Course Intelligence Engine</div>
        <div class="row between nowrap" style={{ alignItems: "flex-start" }}>
          <div class="row nowrap" style={{ alignItems: "flex-start" }}>
            <span style={{ color: "var(--green-hi)" }}><Icon name="cap" size={34} /></span>
            <div><h1 style={{ marginBottom: 2 }}>{c.name}</h1><div class="muted">{selected ? "Your personalised programme profile" : c.field}{data.aliases.length ? ` · also known as ${data.aliases.join(", ")}` : ""}</div></div>
          </div>
          {selected ? <span class="badge badge-ok">Selected</span> : <Btn size="sm" kind="primary" onClick={select} loading={busy} disabled={!prof.data}>Make this my course</Btn>}
        </div>
      </section>
      <div class="grid grid-2">
        <nav class="stack" aria-label="Course sections">
          {sections.map((x) => (
            <a key={x.t} class="list-link" href={x.href}>
              <span class="ic"><Icon name={x.icon} /></span>
              <span class="grow"><span class="t" style={{ display: "block" }}>{x.t}</span><span class="d">{x.d}{x.n ? ` · ${x.n}` : ""}</span></span>
              <Icon name="chevRight" />
            </a>
          ))}
        </nav>
        <div class="stack">
          <section class="card"><h2>Overview</h2><span class="badge badge-info" style={{ marginBottom: 8 }}>General guidance</span><p class="muted">{c.overview || "Overview not yet written."}</p>
            {c.study_areas && <><div class="label">Major study areas</div><p class="muted">{c.study_areas}</p></>}
            {c.careers && <><div class="label">Career pathways</div><p class="muted" style={{ margin: 0 }}>{c.careers}</p></>}
          </section>
        </div>
      </div>
      <RequirementBlock title="General JAMB guidance" sets={data.general_requirements} emptyLink="https://ibass.jamb.gov.ng" scopeNote="General guidance for this course across institutions. Each institution may add its own requirements — always check the programme record and the official JAMB brochure." />
      <section class="card">
        <div class="card-head"><h2>Programme records</h2><span class="small muted">Institution-specific</span></div>
        {data.programmes.length === 0 ? <Unavailable what="No institution programme records yet" /> : (
          <div class="table-wrap"><table class="table stack-mobile"><thead><tr><th>Institution</th><th>Programme</th><th>State</th><th>Status</th></tr></thead><tbody>
            {data.programmes.map((p: any) => <tr key={p.id}><td data-label="Institution"><a href={`/app/institutions/${p.institution_slug}`}>{p.acronym || p.institution_name}</a></td><td data-label="Programme"><a href={`/app/programmes/${p.id}`}>{p.name}</a></td><td data-label="State">{p.state || "—"}</td><td data-label="Status"><VerBadge status={p.verification_status} /></td></tr>)}
          </tbody></table></div>
        )}
      </section>
    </div>
  );
}

export function ProgrammePage({ id }: { id: string }) {
  const { data, error, loading, reload } = useApi<any>(`/api/programmes/${encodeURIComponent(id)}`);
  useEffect(() => { if (data) setTitle(data.programme.name); }, [data]);
  if (loading && !data) return <LoadingCard lines={6} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const p = data.programme;
  return (
    <div class="grid">
      <a href={`/app/institutions/${p.institution_slug}`} class="row small" style={{ gap: 4 }}><Icon name="chevLeft" size={16} />{p.institution_name}</a>
      <section class="card">
        <div class="eyebrow">{p.institution_name}</div>
        <h1>{p.name}</h1>
        <dl class="kv">
          <dt>Faculty / college</dt><dd>{p.faculty || <span class="faint">Not recorded</span>}</dd>
          <dt>Department</dt><dd>{p.department || <span class="faint">Not recorded</span>}</dd>
          <dt>JAMB programme code</dt><dd>{p.jamb_code || <span class="faint">Not recorded</span>}</dd>
          <dt>Duration</dt><dd>{p.duration || <span class="faint">Not recorded</span>}</dd>
          <dt>Qualification</dt><dd>{p.qualification || <span class="faint">Not recorded</span>}</dd>
        </dl>
        <Provenance r={p} />
        {p.notes && <p class="small faint" style={{ marginTop: 8 }}>{p.notes}</p>}
        <div class="row" style={{ marginTop: 14 }}>
          <Btn kind="primary" icon="bookmark" onClick={() => saveToShortlist(p.institution_id, p.id)}>Save programme</Btn>
          <LinkBtn href={`/app/requirements?programme=${p.id}`} icon="scale">Check my compatibility</LinkBtn>
          {p.course_slug && <LinkBtn href={`/app/courses/${p.course_slug}`} kind="ghost">Course profile</LinkBtn>}
          {p.course_slug && <LinkBtn href={`/app/roadmap?course=${p.course_id}`} kind="ghost">Learning roadmap</LinkBtn>}
        </div>
      </section>
      <RequirementBlock title="Institution-specific requirements" sets={data.institution_requirements} emptyLink={p.admission_portal || p.website} scopeNote={`Requirements published by ${p.institution_acronym || p.institution_name} for this programme, by admission route and session.`} />
      <RequirementBlock title="General JAMB guidance for this course" sets={data.general_requirements} emptyLink="https://ibass.jamb.gov.ng" scopeNote="JAMB's general guidance. It does not replace institution-specific requirements." />
      <div class="grid grid-2">
        <section class="card"><h2>Cut-off information</h2>{p.cutoff_info ? <p>{p.cutoff_info}</p> : <Unavailable what="No published cut-off on record" link={p.website} />}</section>
        <section class="card"><h2>Screening</h2>{p.screening_info ? <p>{p.screening_info}</p> : <Unavailable what="Screening details not on record" link={p.admission_portal || p.website} />}</section>
      </div>
    </div>
  );
}

export function ShortlistPage() {
  const { data, error, loading, reload, setData } = useApi<any>("/api/me/shortlist");
  const [details, setDetails] = useState<Record<string, any>>({});
  const [edit, setEdit] = useState<any>(null);
  useEffect(() => setTitle("Saved & compare"), []);
  useEffect(() => {
    if (!data) return;
    data.items.forEach((s: any) => {
      if (!details[s.institution_id]) api(`/api/institutions/${s.institution_id}`, { track: false }).then((r) => setDetails((d) => ({ ...d, [s.institution_id]: r }))).catch(() => {});
    });
  }, [data]);
  const remove = async (id: string) => {
    if (!confirm("Remove from your shortlist?")) return;
    try { await api(`/api/me/shortlist/${id}`, { method: "DELETE" }); setData({ items: data.items.filter((x: any) => x.id !== id) }); }
    catch (x) { toast((x as Error).message, "err"); }
  };
  if (loading && !data) return <LoadingCard lines={4} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const items = data.items;
  return (
    <div>
      <PageHead eyebrow="Saved universities & comparisons" title="Your shortlist" desc="A personal list to compare options. It is separate from your actual JAMB choice order, which you can record yourself." actions={<LinkBtn href="/app/explore" icon="plus" kind="primary">Add institutions</LinkBtn>} />
      {items.length === 0 ? <div class="card"><Empty icon="bookmark" title="Your shortlist is empty">Save institutions or programmes from <a href="/app/explore">Explore</a> to compare them here.</Empty></div> : (
        <div class="compare enter-stagger" role="list" aria-label="Shortlist comparison">
          {items.map((s: any) => {
            const d = details[s.institution_id];
            const inst = d?.institution;
            const prog = d?.programmes?.find((p: any) => p.id === s.programme_id);
            return (
              <article class="card" role={"listitem" as any} key={s.id} style={{ display: "grid", gap: 10, alignContent: "start" }}>
                {!d ? <><div class="skeleton" style={{ height: 22 }} /><div class="skeleton" style={{ height: 80 }} /></> : (<>
                  <div class="row between nowrap" style={{ alignItems: "flex-start" }}>
                    <h3 style={{ margin: 0 }}><a href={`/app/institutions/${inst.slug}`}>{inst.name}</a></h3>
                    <Btn size="sm" kind="ghost" icon="trash" aria-label={`Remove ${inst.name}`} onClick={() => remove(s.id)} />
                  </div>
                  {s.jamb_choice ? <span class="badge badge-ok">JAMB choice {s.jamb_choice} — recorded by you</span> : <span class="badge badge-muted">Personal shortlist only</span>}
                  <dl class="kv" style={{ gridTemplateColumns: "minmax(0,1fr)", gap: 2 }}>
                    <dt>Programme</dt><dd>{prog ? <a href={`/app/programmes/${prog.id}`}>{prog.name}</a> : <span class="faint">None selected</span>}</dd>
                    <dt>Location</dt><dd>{[inst.city, inst.state].filter(Boolean).join(", ") || <span class="faint">Not recorded</span>}</dd>
                    <dt>Ownership</dt><dd>{OWN[inst.ownership] || "—"}</dd>
                    <dt>Programme status</dt><dd>{prog ? <VerBadge status={prog.verification_status} /> : "—"}</dd>
                    <dt>Fees</dt><dd>{inst.fees_info || <span class="faint">Not published on record</span>}</dd>
                    <dt>Accommodation</dt><dd>{inst.accommodation_info || <span class="faint">Not on record</span>}</dd>
                    <dt>Admission pathways</dt><dd>{inst.admission_pathways || <span class="faint">Awaiting verification</span>}</dd>
                    <dt>Your note</dt><dd>{s.note || <span class="faint">—</span>}</dd>
                  </dl>
                  <Btn size="sm" icon="edit" onClick={() => setEdit({ ...s, programmes: d.programmes, inst_name: inst.name })}>Edit</Btn>
                </>)}
              </article>
            );
          })}
        </div>
      )}
      {edit && <ShortlistEdit item={edit} onClose={() => setEdit(null)} onSaved={(it) => { setData({ items: data.items.map((x: any) => (x.id === it.id ? it : x)) }); setEdit(null); }} taken={items.filter((x: any) => x.id !== edit.id && x.jamb_choice).map((x: any) => x.jamb_choice)} />}
    </div>
  );
}

function ShortlistEdit({ item, onClose, onSaved, taken }: { item: any; onClose: () => void; onSaved: (x: any) => void; taken: number[] }) {
  const [prog, setProg] = useState(item.programme_id || "");
  const [note, setNote] = useState(item.note || "");
  const [choice, setChoice] = useState(item.jamb_choice ? String(item.jamb_choice) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const save = async () => {
    setBusy(true); setErr("");
    try { const r = await api(`/api/me/shortlist/${item.id}`, { method: "PATCH", body: { programme_id: prog || null, note, jamb_choice: choice ? Number(choice) : null, version: item.version } }); toast("Saved"); onSaved(r.item); }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={item.inst_name} onClose={onClose}>
      {err && <div class="notice danger" role="alert" style={{ marginBottom: 10 }}><Icon name="alert" size={18} />{err}</div>}
      <Field label="Programme" id="sl-prog">
        <select id="sl-prog" class="input" value={prog} onChange={(e) => setProg((e.target as HTMLSelectElement).value)}>
          <option value="">No programme selected</option>
          {item.programmes.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="My actual JAMB choice (optional)" id="sl-choice" hint="Only set this if you've actually listed this institution on your JAMB registration.">
        <select id="sl-choice" class="input" value={choice} onChange={(e) => setChoice((e.target as HTMLSelectElement).value)}>
          <option value="">Not one of my JAMB choices</option>
          {[1, 2, 3, 4].map((n) => <option key={n} value={n} disabled={taken.includes(n)}>Choice {n}{taken.includes(n) ? " (used)" : ""}</option>)}
        </select>
      </Field>
      <Field label="Note" id="sl-note"><textarea id="sl-note" class="input" value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} /></Field>
      <div class="row" style={{ justifyContent: "flex-end" }}><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" onClick={save} loading={busy}>Save</Btn></div>
    </Modal>
  );
}
