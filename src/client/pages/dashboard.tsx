import { useEffect } from "preact/hooks";
import { Icon, type IconName } from "../icons";
import { LinkBtn, Ring, Progress, LoadingCard, ErrorState, Empty, VerBadge } from "../ui";
import { useApi, session, useStore, setTitle, naira, fmtDate, daysUntil, STAGES, api, toast } from "../lib";

const JOURNEY = ["Discover", "Prepare", "Apply", "Secure admission", "Get ready", "Start university"];
export const stageIndex = (s?: string | null) => ({ exploring: 0, preparing_jamb: 1, sat_jamb: 2, awaiting_results: 2, awaiting_admission: 3, admitted: 4, clearance: 4, enrolled: 5 } as Record<string, number>)[s || ""] ?? 0;

export function Journey({ stage }: { stage?: string | null }) {
  const cur = stageIndex(stage);
  return (
    <div class="journey" aria-label={`Admission journey: currently ${JOURNEY[cur]}`}>
      <div class="road" style={{ width: `${(cur / 5) * 84}%` }} />
      {JOURNEY.map((l, i) => (
        <div key={l} class={`step ${i < cur ? "done" : i === cur ? "current" : ""}`} aria-current={i === cur ? "step" : undefined}>
          <div class="dot">{i < cur ? <Icon name="check" size={18} /> : i + 1}</div>
          <div class="txt"><span class="lbl">{l}</span><span class="st">{i < cur ? "Done" : i === cur ? "In progress" : "Pending"}</span></div>
        </div>
      ))}
    </div>
  );
}

export function DateTile({ iso }: { iso?: string | null }) {
  if (!iso) return <div class="date-tile" aria-hidden="true"><div class="d">?</div><div class="m">TBA</div></div>;
  const d = new Date(iso + "T00:00:00");
  return <div class="date-tile" aria-hidden="true"><div class="d">{d.getDate()}</div><div class="m">{d.toLocaleString("en-GB", { month: "short" })} {String(d.getFullYear()).slice(2)}</div></div>;
}

export function KeyDateRow({ k }: { k: any }) {
  const days = k.start_date && k.date_status === "confirmed" ? daysUntil(k.start_date) : null;
  const endDays = k.end_date && k.date_status === "confirmed" ? daysUntil(k.end_date) : null;
  return (
    <div class="list-item">
      <DateTile iso={k.date_status === "confirmed" ? k.start_date : null} />
      <div class="grow">
        <div style={{ fontWeight: 700 }}>{k.title}</div>
        <div class="small muted">
          {k.date_status === "confirmed" ? (<>{fmtDate(k.start_date)}{k.end_date && k.end_date !== k.start_date ? ` – ${fmtDate(k.end_date)}` : ""}
            {days !== null && (days > 0 ? ` · in ${days} day${days === 1 ? "" : "s"}` : endDays !== null && endDays >= 0 ? " · happening now" : " · passed")}</>)
            : k.date_status === "historical" ? "Historical — not current" : "Date not officially announced"}
          {k.academic_session && ` · ${k.academic_session}`}
        </div>
        <div class="row" style={{ gap: 8, marginTop: 4 }}><VerBadge status={k.verification_status} />{k.source_url && <a class="small" href={k.source_url} target="_blank" rel="noopener noreferrer">Source <Icon name="external" size={11} /></a>}</div>
      </div>
    </div>
  );
}

export function Dashboard() {
  const s = useStore(session);
  const { data, error, loading, reload } = useApi<any>("/api/me/summary");
  useEffect(() => setTitle("Overview"), []);
  if (loading && !data) return <div class="grid"><LoadingCard /><div class="grid grid-4">{[1, 2, 3, 4].map((i) => <LoadingCard key={i} lines={1} />)}</div><LoadingCard lines={4} /></div>;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  const p = data.profile || {};
  const chk = data.checklist;
  const chkPct = chk.total ? (chk.done / chk.total) * 100 : null;
  const plan = data.budget[0];
  const budgetPct = plan && plan.total_budget ? (plan.actual / plan.total_budget) * 100 : null;
  const roadPct = data.roadmap.total ? (data.roadmap.done / data.roadmap.total) * 100 : null;
  const first = s.user!.full_name.split(" ")[0];

  const actions: { icon: IconName; t: string; d: string; href: string }[] = [];
  if (!p.course_id) actions.push({ icon: "compass", t: p.course_text ? "Match your course to our catalogue" : "Choose a course", d: "Explore courses by interest, subject or career.", href: "/app/explore?tab=courses" });
  if (!p.institution_id) actions.push({ icon: "school", t: "Shortlist institutions", d: "Compare programmes, requirements and locations.", href: "/app/explore" });
  if (p.course_id || p.programme_id) actions.push({ icon: "scale", t: "Run the compatibility checker", d: "Compare your O'Level and UTME subjects with requirements on record.", href: "/app/requirements" });
  if (!chk.total) actions.push({ icon: "checklist", t: "Start your preparation checklist", d: "Load the starter list and course-specific items.", href: "/app/checklist" });
  if (!data.budget.length) actions.push({ icon: "wallet", t: "Create a budget plan", d: "Estimate admission, fees, accommodation and more.", href: "/app/budget" });
  if (!data.reminders.length) actions.push({ icon: "bell", t: "Add a reminder", d: "Track deadlines you've confirmed from official sources.", href: "/app/timeline" });
  if (p.course_id && data.roadmap.total && !data.roadmap.done) actions.push({ icon: "map", t: "Begin your learning roadmap", d: "Start the first foundational topic for your course.", href: "/app/roadmap" });

  const toggleReminder = async (r: any) => {
    try { await api(`/api/me/reminders/${r.id}`, { method: "PATCH", body: { done: 1, version: r.version } }); toast("Task completed"); reload(); }
    catch (x) { toast((x as Error).message, "err"); }
  };

  return (
    <div class="grid enter-stagger">
      <section class="card" style={{ background: "linear-gradient(120deg, rgba(17,94,58,.45), var(--surface) 60%)" }} aria-labelledby="welcome-h">
        <div class="row between" style={{ alignItems: "flex-start" }}>
          <div class="grow">
            <h1 id="welcome-h" style={{ marginBottom: 6 }}>Welcome back, {first}</h1>
            <p class="muted" style={{ marginBottom: 10 }}>Stage: <strong style={{ color: "var(--text)" }}>{STAGES.find((x) => x.id === p.stage)?.label || "Not set"}</strong></p>
            <div class="row small" style={{ gap: "6px 16px" }}>
              <span>Course: <strong>{p.course_name ? <a href={`/app/courses/${p.course_slug}`}>{p.course_name}</a> : p.course_text || "Undecided"}</strong></span>
              <span>Institution: <strong>{p.institution_name ? <a href={`/app/institutions/${p.institution_slug}`}>{p.institution_acronym || p.institution_name}</a> : "Undecided"}</strong></span>
              <span>Session: <strong>{p.academic_session || "Not set"}</strong></span>
            </div>
          </div>
          <LinkBtn href="/app/onboarding" size="sm" icon="edit">Edit preferences</LinkBtn>
        </div>
      </section>

      <div class="grid grid-4 keep-2">
        <a class="card list-link" href="/app/checklist" style={{ display: "grid", justifyItems: "center", textAlign: "center", gap: 6 }}>
          <Ring value={chkPct} label="Checklist completion" /><span class="small muted">Checklist</span>
          <strong class="small">{chk.total ? `${chk.done} of ${chk.total} done` : "Not started"}</strong>
        </a>
        <a class="card list-link" href="/app/budget" style={{ display: "grid", justifyItems: "center", textAlign: "center", gap: 6 }}>
          <Ring value={budgetPct} label="Budget spent against plan" /><span class="small muted">Budget used</span>
          <strong class="small">{plan ? (plan.total_budget ? `${naira(plan.actual)} of ${naira(plan.total_budget)}` : "Set a total budget") : "No plan yet"}</strong>
        </a>
        <a class="card list-link" href="/app/roadmap" style={{ display: "grid", justifyItems: "center", textAlign: "center", gap: 6 }}>
          <Ring value={roadPct} label="Learning roadmap progress" /><span class="small muted">Roadmap</span>
          <strong class="small">{data.roadmap.total ? `${data.roadmap.done} of ${data.roadmap.total} topics` : p.course_id ? "No roadmap yet" : "Choose a course"}</strong>
        </a>
        <a class="card list-link" href="/app/tech" style={{ display: "grid", justifyItems: "center", textAlign: "center", gap: 6 }}>
          <div class="ring" style={{ width: 76, height: 76 }}><Icon name="laptop" size={34} /></div><span class="small muted">Saved equipment</span>
          <strong class="small">{data.equipment.length ? `${data.equipment.length} saved` : "None saved"}</strong>
        </a>
      </div>

      <section class="card" aria-labelledby="journey-h">
        <div class="card-head"><h2 id="journey-h">Your admission journey</h2><a href="/app/settings#profile" class="small">Update stage <Icon name="chevRight" size={14} /></a></div>
        <Journey stage={p.stage} />
      </section>

      <div class="grid grid-3">
        <section class="card" aria-labelledby="tasks-h">
          <div class="card-head"><h2 id="tasks-h">Next tasks</h2><a href="/app/timeline" class="small">See all</a></div>
          {data.reminders.length === 0 ? <Empty icon="bell" title="No open reminders"><a href="/app/timeline">Add a reminder</a></Empty> : (
            <div class="divider-list">
              {data.reminders.map((r: any) => (
                <div class="list-item" key={r.id}>
                  <button class="ck-box" role="checkbox" aria-checked="false" aria-label={`Mark "${r.title}" complete`} onClick={() => toggleReminder(r)} />
                  <div class="grow"><div style={{ fontWeight: 600 }}>{r.title}</div><div class="small muted">{r.due_date ? `Due ${fmtDate(r.due_date)}` : "No due date"}</div></div>
                </div>
              ))}
            </div>
          )}
        </section>
        <section class="card" aria-labelledby="dl-h">
          <div class="card-head"><h2 id="dl-h">Upcoming official dates</h2><a href="/app/timeline" class="small">Timeline</a></div>
          {data.key_dates.length === 0 ? <Empty icon="calendar" title="No official dates on record" /> : <div class="divider-list">{data.key_dates.slice(0, 4).map((k: any) => <KeyDateRow key={k.id} k={k} />)}</div>}
        </section>
        <section class="card" aria-labelledby="rec-h">
          <div class="card-head"><h2 id="rec-h">Recommended next</h2></div>
          {actions.length === 0 ? <Empty icon="sparkle" title="You're on track">Keep ticking off your checklist and roadmap.</Empty> : (
            <div class="stack">{actions.slice(0, 4).map((a) => <a key={a.t} class="list-link" href={a.href}><span class="ic"><Icon name={a.icon} /></span><span class="grow"><span class="t" style={{ display: "block" }}>{a.t}</span><span class="d">{a.d}</span></span><Icon name="chevRight" /></a>)}</div>
          )}
        </section>
      </div>

      <div class="grid grid-2">
        <section class="card" aria-labelledby="sl-h">
          <div class="card-head"><h2 id="sl-h">Saved universities</h2><a href="/app/shortlist" class="small">Compare</a></div>
          {data.shortlist.length === 0 ? <Empty icon="bookmark" title="Nothing saved yet"><a href="/app/explore">Find institutions</a></Empty> : (
            <div class="divider-list">{data.shortlist.map((x: any) => (
              <div class="list-item" key={x.id}><Icon name="school" /><div class="grow"><a href={`/app/institutions/${x.slug}`} style={{ fontWeight: 700 }}>{x.name}</a><div class="small muted">{x.programme_name || "No programme selected"}{x.jamb_choice ? ` · JAMB choice ${x.jamb_choice} (recorded by you)` : ""}</div></div></div>
            ))}</div>
          )}
        </section>
        <section class="card" aria-labelledby="cat-h">
          <div class="card-head"><h2 id="cat-h">Checklist by category</h2><a href="/app/checklist" class="small">Open checklist</a></div>
          {chk.categories.length === 0 ? <Empty icon="checklist" title="Checklist not started"><a href="/app/checklist">Load the starter checklist</a></Empty> : (
            <div class="stack">{chk.categories.map((c: any) => (
              <div key={c.category}><div class="row between small"><span>{c.category}</span><span class="muted">{c.done}/{c.total}</span></div><Progress value={(c.done / c.total) * 100} label={`${c.category} progress`} /></div>
            ))}</div>
          )}
        </section>
      </div>

      <section class="card" aria-labelledby="qa-h">
        <h2 id="qa-h">Quick actions</h2>
        <div class="grid grid-4 keep-2">
          {([["checklist", "Open checklist", "/app/checklist"], ["laptop", "Compare laptops", "/app/tech"], ["wallet", "Plan budget", "/app/budget"], ["bookOpen", "Find resources", "/app/roadmap"]] as [IconName, string, string][]).map(([i, t, h]) => (
            <a key={t} class="list-link" href={h}><span class="ic"><Icon name={i} /></span><span class="t">{t}</span></a>
          ))}
        </div>
      </section>
    </div>
  );
}
