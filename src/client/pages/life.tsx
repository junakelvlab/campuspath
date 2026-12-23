import { useEffect } from "preact/hooks";
import { Icon } from "../icons";
import { PageHead, LoadingCard, ErrorState, Accordion, LinkBtn, ExtLink, VerBadge } from "../ui";
import { useApi, setTitle } from "../lib";

export function LifePage() {
  const g = useApi<any>("/api/guides?section=life");
  const prof = useApi<any>("/api/me/profile");
  const p = prof.data?.profile;
  const inst = useApi<any>(p?.institution_id ? `/api/institutions/${p.institution_id}` : null, [p?.institution_id]);
  useEffect(() => setTitle("University life"), []);
  return (
    <div class="grid">
      <PageHead eyebrow="University life & first-year transition" title="Get ready for campus" desc="Practical general guidance for clearance, registration, accommodation and your first year. Institution-specific details are shown only when verified." />
      {p?.institution_id && (
        <section class="card">
          <div class="card-head"><h2>{p.institution_name}</h2><LinkBtn href={`/app/institutions/${p.institution_slug}`} size="sm">Institution profile</LinkBtn></div>
          {inst.loading && !inst.data ? <LoadingCard lines={2} /> : inst.data && (
            <>
              {(inst.data.articles || []).length ? inst.data.articles.map((a: any) => (
                <div key={a.id} class="card flat" style={{ marginBottom: 10 }}><strong>{a.title}</strong><p class="muted small">{a.body}</p><div class="row"><VerBadge status={a.verification_status} />{a.source_url && <ExtLink href={a.source_url}>Official source</ExtLink>}</div></div>
              )) : <div class="notice warn"><Icon name="info" size={18} /><div><strong>No verified campus-life information for this institution yet.</strong> We don't invent facilities, policies, contacts or accommodation arrangements. {inst.data.institution.website && <ExtLink href={inst.data.institution.website}>Visit the official website</ExtLink>}</div></div>}
            </>
          )}
        </section>
      )}
      <section class="stack">
        <div class="row between"><h2 style={{ margin: 0 }}>First-year guide</h2><span class="badge badge-info">General guidance</span></div>
        {g.loading && !g.data ? <LoadingCard lines={4} /> : g.error ? <ErrorState message={g.error} onRetry={g.reload} /> : g.data.articles.map((a: any, i: number) => (
          <Accordion key={a.id} title={a.title} open={i === 0}><p class="muted" style={{ margin: 0 }}>{a.body}</p></Accordion>
        ))}
      </section>
      <section class="card">
        <h2>Turn it into action</h2>
        <div class="grid grid-3">
          <a class="list-link" href="/app/checklist"><span class="ic"><Icon name="checklist" /></span><span class="t grow">Packing & documents checklist</span><Icon name="chevRight" /></a>
          <a class="list-link" href="/app/budget"><span class="ic"><Icon name="wallet" /></span><span class="t grow">First-session budget</span><Icon name="chevRight" /></a>
          <a class="list-link" href="/app/timeline"><span class="ic"><Icon name="calendar" /></span><span class="t grow">Clearance & registration reminders</span><Icon name="chevRight" /></a>
        </div>
      </section>
    </div>
  );
}
