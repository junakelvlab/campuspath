import { useEffect, useState } from "preact/hooks";
import { Icon } from "../icons";
import { Btn, PageHead, LoadingCard, ErrorState, Empty, Progress, LinkBtn } from "../ui";
import { api, useApi, useRoute, setTitle, toast, fmtDate } from "../lib";

const COST: Record<string, { cls: string; label: string }> = {
  free_verified: { cls: "badge-ok", label: "Free (verified)" }, paid: { cls: "badge-muted", label: "Paid" }, freemium: { cls: "badge-info", label: "Free with paid extras" }, unverified: { cls: "badge-warn", label: "Cost not verified" },
};

export function RoadmapPage() {
  const { query } = useRoute();
  const prof = useApi<any>("/api/me/profile");
  const courses = useApi<any>("/api/courses");
  const [courseId, setCourseId] = useState<string | null>(query.get("course"));
  useEffect(() => setTitle("Learning roadmap"), []);
  useEffect(() => { if (!query.get("course") && prof.data?.profile?.course_id) setCourseId(prof.data.profile.course_id); }, [prof.data]);
  const rm = useApi<any>(courseId ? `/api/roadmap/${courseId}` : null, [courseId]);
  const lp = useApi<any>("/api/me/learning");
  const [prog, setProg] = useState<Record<string, any>>({});
  useEffect(() => { if (lp.data) setProg(Object.fromEntries(lp.data.items.map((x: any) => [x.step_id, x]))); }, [lp.data]);

  const setState = async (stepId: string, state: string, bookmarked?: boolean) => {
    const prev = prog[stepId];
    const next = { step_id: stepId, state, bookmarked: bookmarked ?? !!prev?.bookmarked };
    setProg({ ...prog, [stepId]: next });
    try { await api(`/api/me/learning/${encodeURIComponent(stepId)}`, { method: "PUT", body: next }); }
    catch (x) { setProg({ ...prog, [stepId]: prev }); toast((x as Error).message, "err"); }
  };
  const course = courses.data?.courses?.find((c: any) => c.id === courseId);
  const steps: any[] = rm.data?.steps || [];
  const resources: any[] = rm.data?.resources || [];
  const resMap = new Map(resources.map((r) => [r.id, r]));
  const phases = [...new Set(steps.map((s) => s.phase))];
  const done = steps.filter((s) => prog[s.id]?.state === "done").length;
  return (
    <div class="grid">
      <PageHead eyebrow="Learning roadmaps & resources" title={course ? `${course.name} roadmap` : "Learning roadmap"} desc="Foundational topics, practice and suggested progression for your course. Links go to the original providers — we don't copy their material."
        actions={<select class="input input-sm" aria-label="Course" value={courseId || ""} onChange={(e) => setCourseId((e.target as HTMLSelectElement).value || null)} style={{ width: "auto" }}>
          <option value="">Choose a course</option>{(courses.data?.courses || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>} />
      {!courseId ? <div class="card"><Empty icon="map" title="Choose a course to see its roadmap"><LinkBtn href="/app/explore?tab=courses">Explore courses</LinkBtn></Empty></div>
        : rm.loading && !rm.data ? <LoadingCard lines={6} /> : rm.error ? <ErrorState message={rm.error} onRetry={rm.reload} /> : steps.length === 0 ? (
          <div class="card"><Empty icon="map" title="No roadmap for this course yet">We only publish course-specific roadmaps — not generic content. Check back later or use the general resources below.</Empty></div>
        ) : (<>
          <section class="card">
            <div class="row between"><h2 style={{ margin: 0 }}>{done} of {steps.length} topics complete</h2><strong>{Math.round((done / steps.length) * 100)}%</strong></div>
            <div style={{ marginTop: 10 }}><Progress value={(done / steps.length) * 100} label="Roadmap progress" /></div>
          </section>
          {phases.map((ph) => (
            <section class="card" key={ph}>
              <h2>{ph.replace(/^\d+\.\s*/, "")}</h2>
              <div class="stack">
                {steps.filter((s) => s.phase === ph).map((s) => {
                  const st = prog[s.id]?.state || "todo";
                  return (
                    <div key={s.id} class="card flat" style={{ padding: 14 }}>
                      <div class="row between nowrap" style={{ alignItems: "flex-start" }}>
                        <div class="row nowrap" style={{ alignItems: "flex-start" }}>
                          <button class="ck-box" role="checkbox" aria-checked={st === "done" ? "true" : "false"} aria-label={`Mark ${s.title} complete`} onClick={() => setState(s.id, st === "done" ? "todo" : "done")}>{st === "done" && <Icon name="check" size={16} />}</button>
                          <div><strong style={st === "done" ? { textDecoration: "line-through", color: "var(--text-3)" } : undefined}>{s.title}</strong>{st === "in_progress" && <span class="badge badge-info" style={{ marginLeft: 8 }}>In progress</span>}<p class="muted small" style={{ margin: "4px 0" }}>{s.description}</p>{s.practice && <p class="small" style={{ margin: 0 }}><strong>Practice:</strong> {s.practice}</p>}</div>
                        </div>
                        <div class="row nowrap" style={{ gap: 2 }}>
                          {st === "todo" && <Btn size="sm" kind="ghost" onClick={() => setState(s.id, "in_progress")}>Start</Btn>}
                          <Btn size="sm" kind="ghost" icon="bookmark" aria-pressed={!!prog[s.id]?.bookmarked} aria-label={prog[s.id]?.bookmarked ? "Remove bookmark" : "Bookmark"} onClick={() => setState(s.id, st, !prog[s.id]?.bookmarked)} class={prog[s.id]?.bookmarked ? "pop" : ""} />
                        </div>
                      </div>
                      {(s.resource_ids || []).length > 0 && (
                        <div class="row" style={{ marginTop: 8, gap: 6 }}>
                          {s.resource_ids.map((rid: string) => { const r = resMap.get(rid); return r ? <a key={rid} class="chip" href={r.url} target="_blank" rel="noopener noreferrer">{r.title} <Icon name="external" size={12} /></a> : null; })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </>)}
      {courseId && resources.length > 0 && (
        <section class="card" id="resources">
          <h2>Resources</h2>
          <p class="small muted">We only mark a resource “Free (verified)” after checking the provider's page. Prices and terms can change — check before you sign up.</p>
          <div class="table-wrap"><table class="table stack-mobile"><thead><tr><th>Resource</th><th>Topic</th><th>Level / format</th><th>Cost</th><th>Checked</th></tr></thead><tbody>
            {resources.map((r) => <tr key={r.id}><td data-label="Resource"><a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a><div class="small faint">{r.provider}</div></td><td data-label="Topic">{r.topic || "—"}</td><td data-label="Level / format">{[r.level, r.format].filter(Boolean).join(" · ") || "—"}</td><td data-label="Cost"><span class={`badge ${COST[r.cost_status]?.cls}`}>{COST[r.cost_status]?.label}</span>{r.notes && <div class="small faint">{r.notes}</div>}</td><td data-label="Checked">{fmtDate(r.checked_at)}</td></tr>)}
          </tbody></table></div>
        </section>
      )}
    </div>
  );
}
