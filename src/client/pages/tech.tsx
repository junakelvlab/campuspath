import { useEffect, useState } from "preact/hooks";
import { Icon } from "../icons";
import { Btn, PageHead, LoadingCard, ErrorState, Empty, Field, Modal, Accordion } from "../ui";
import { api, useApi, useRoute, setTitle, toast, naira, fmtDate } from "../lib";

const EXPLAIN = [
  ["Processor (CPU)", "The CPU does the thinking. For a Core i3/i5/i7 the generation matters as much as the tier — a newer i3 can beat an old i5. Look for the generation number (e.g. i5-1135G7 is 11th gen). AMD Ryzen 3/5/7 is the equivalent family. Apple M-series chips are fast and efficient but run macOS only."],
  ["Memory (RAM)", "RAM lets you keep many things open at once. 8 GB is a practical minimum for most students today; 16 GB is better for programming, CAD, data work and video. Check whether RAM is soldered (can't upgrade) or has a free slot."],
  ["Storage (SSD vs HDD)", "An SSD makes the whole laptop feel faster than an old hard disk (HDD). Prefer at least 256 GB SSD, or 512 GB if you install large software or keep lots of media."],
  ["Operating system", "Most university software runs on Windows. macOS works for most courses but check engineering/architecture tools. Linux suits programming but some coursework tools may need Windows. ChromeOS is limited for installing software."],
  ["Upgradeability", "A laptop with a free RAM slot and replaceable SSD can grow with you. This often matters more than the brand."],
  ["Battery and power", "Power cuts are common: look for real-world battery life of 5+ hours and use a surge protector or UPS when charging."],
];
const USED_CHECK = [
  "Buy from a seller you can find again (shop address or verified marketplace profile) and get a receipt.",
  "Check the model and specs in the operating system (System Information / About This Mac) — not only the sticker.",
  "Confirm the laptop isn't locked to an account (Windows/Apple ID/BIOS password) and isn't reported stolen.",
  "Test every key, the trackpad, ports, webcam, speakers, Wi-Fi and Bluetooth.",
  "Check battery health (e.g. battery report / cycle count) and that the charger is original or compatible.",
  "Look for screen dead pixels, hinge damage, swelling or overheating.",
  "Ask what warranty or return period is offered and get it in writing.",
  "Never pay in full to an unverified seller before seeing the device in person.",
];

type Item = { id: string; name: string; cpu?: string; ram_gb?: number; storage_gb?: number; storage_type?: string; os?: string; condition?: string; seller?: string; price_ngn?: number; price_date?: string; price_checked_at?: string; source_url?: string; note?: string; _src: "mine" | "catalog"; version?: number };

export function TechPage() {
  const { query } = useRoute();
  const prof = useApi<any>("/api/me/profile");
  const courses = useApi<any>("/api/courses");
  const saved = useApi<any>("/api/me/equipment");
  const catalog = useApi<any>("/api/equipment-catalog");
  const [courseId, setCourseId] = useState<string | null>(query.get("course"));
  const [adding, setAdding] = useState<any>(null);
  const [f, setF] = useState({ maxPrice: "", minRam: "", minStorage: "", cpu: "", condition: "", seller: "" });
  const [checks, setChecks] = useState<boolean[]>(USED_CHECK.map(() => false));
  useEffect(() => setTitle("Laptop & tech planner"), []);
  useEffect(() => { if (!query.get("course") && prof.data?.profile?.course_id) setCourseId(prof.data.profile.course_id); }, [prof.data]);
  const course = useApi<any>(courseId ? `/api/courses/${courseId}` : null, [courseId]);
  const tp = course.data?.course?.tech_profile;

  const items: Item[] = [...(saved.data?.items || []).map((x: any) => ({ ...x, _src: "mine" })), ...(catalog.data?.items || []).map((x: any) => ({ ...x, _src: "catalog" }))];
  const filtered = items.filter((x) => (!f.maxPrice || (x.price_ngn != null && x.price_ngn <= Number(f.maxPrice))) && (!f.minRam || (x.ram_gb ?? 0) >= Number(f.minRam))
    && (!f.minStorage || (x.storage_gb ?? 0) >= Number(f.minStorage)) && (!f.cpu || (x.cpu || "").toLowerCase().includes(f.cpu.toLowerCase()))
    && (!f.condition || x.condition === f.condition) && (!f.seller || (x.seller || "").toLowerCase().includes(f.seller.toLowerCase())));
  const minRam = tp ? parseInt(tp.minimum?.ram) || null : null;
  const recRam = tp ? parseInt(tp.recommended?.ram) || null : null;
  const remove = async (x: Item) => {
    if (!confirm(`Remove ${x.name}?`)) return;
    try { await api(`/api/me/equipment/${x.id}`, { method: "DELETE" }); saved.reload(); } catch (e) { toast((e as Error).message, "err"); }
  };
  const saveFromCatalog = async (x: Item) => {
    try { await api("/api/me/equipment", { body: { catalog_id: x.id, name: x.name, cpu: x.cpu, ram_gb: x.ram_gb, storage_gb: x.storage_gb, storage_type: x.storage_type, os: x.os, condition: x.condition, seller: x.seller, price_ngn: x.price_ngn, price_date: x.price_checked_at?.slice(0, 10), source_url: x.source_url } }); toast("Saved to your list"); saved.reload(); }
    catch (e) { toast((e as Error).message, "err"); }
  };
  return (
    <div class="grid">
      <PageHead eyebrow="Technology & laptop planner" title="Plan the right laptop for your course" desc="Minimum vs recommended specs in plain language, a used-device checklist, and your own saved comparisons."
        actions={<select class="input input-sm" style={{ width: "auto" }} aria-label="Course" value={courseId || ""} onChange={(e) => setCourseId((e.target as HTMLSelectElement).value || null)}><option value="">Choose a course</option>{(courses.data?.courses || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>} />
      {courseId && (course.loading && !course.data ? <LoadingCard /> : tp ? (
        <section class="card">
          <div class="card-head"><h2>{course.data.course.name}: technology requirements</h2><span class="badge badge-info">General guidance</span></div>
          <div class="grid grid-2">
            {(["minimum", "recommended"] as const).map((k) => (
              <div key={k} class="card flat">
                <h3>{k === "minimum" ? "Minimum" : "Recommended"}</h3>
                <dl class="kv"><dt>Processor</dt><dd>{tp[k]?.cpu}</dd><dt>RAM</dt><dd>{tp[k]?.ram}</dd><dt>Storage</dt><dd>{tp[k]?.storage}</dd><dt>OS</dt><dd>{tp[k]?.os}</dd></dl>
              </div>
            ))}
          </div>
          {tp.software?.length > 0 && <><h3 style={{ marginTop: 14 }}>Software</h3><ul class="muted" style={{ margin: 0, paddingLeft: 18 }}>{tp.software.map((s: string) => <li key={s}>{s}</li>)}</ul></>}
          {tp.accessories?.length > 0 && <><h3 style={{ marginTop: 14 }}>Accessories</h3><ul class="muted" style={{ margin: 0, paddingLeft: 18 }}>{tp.accessories.map((s: string) => <li key={s}>{s}</li>)}</ul></>}
          {tp.notes && <p class="small muted" style={{ marginTop: 10 }}>{tp.notes}</p>}
          <p class="small faint" style={{ margin: "8px 0 0" }}>Your department's official list takes priority over this guidance. We don't recommend models by brand alone.</p>
        </section>
      ) : <div class="card"><Empty icon="laptop" title="No technology profile for this course yet" /></div>)}

      <section class="card">
        <div class="card-head"><h2>Compare laptops</h2><Btn kind="primary" icon="plus" onClick={() => setAdding({})}>Add a laptop you're considering</Btn></div>
        <div class="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginBottom: 14 }}>
          <input class="input input-sm" type="number" inputMode="numeric" placeholder="Max budget ₦" aria-label="Maximum budget in naira" value={f.maxPrice} onInput={(e) => setF({ ...f, maxPrice: (e.target as HTMLInputElement).value })} />
          <select class="input input-sm" aria-label="Minimum RAM" value={f.minRam} onChange={(e) => setF({ ...f, minRam: (e.target as HTMLSelectElement).value })}><option value="">Any RAM</option>{[4, 8, 16, 32].map((n) => <option key={n} value={n}>{n} GB+</option>)}</select>
          <select class="input input-sm" aria-label="Minimum storage" value={f.minStorage} onChange={(e) => setF({ ...f, minStorage: (e.target as HTMLSelectElement).value })}><option value="">Any storage</option>{[128, 256, 512, 1000].map((n) => <option key={n} value={n}>{n >= 1000 ? "1 TB" : `${n} GB`}+</option>)}</select>
          <input class="input input-sm" placeholder="Processor (e.g. i5, Ryzen 5)" aria-label="Processor contains" value={f.cpu} onInput={(e) => setF({ ...f, cpu: (e.target as HTMLInputElement).value })} />
          <select class="input input-sm" aria-label="Condition" value={f.condition} onChange={(e) => setF({ ...f, condition: (e.target as HTMLSelectElement).value })}><option value="">Any condition</option><option value="new">New</option><option value="used">Used</option><option value="refurbished">Refurbished</option></select>
          <input class="input input-sm" placeholder="Seller" aria-label="Seller contains" value={f.seller} onInput={(e) => setF({ ...f, seller: (e.target as HTMLInputElement).value })} />
        </div>
        {catalog.data && catalog.data.items.length === 0 && <div class="notice info" style={{ marginBottom: 12 }}><Icon name="info" size={18} /><div>No verified product listings are published yet. CampusPath only lists prices with a seller, source and date — so for now, add laptops you're considering and compare them yourself.</div></div>}
        {saved.loading && !saved.data ? <LoadingCard /> : saved.error ? <ErrorState message={saved.error} onRetry={saved.reload} /> : filtered.length === 0 ? <Empty icon="laptop" title={items.length ? "No laptops match these filters" : "No laptops saved yet"} /> : (
          <div class="table-wrap"><table class="table stack-mobile"><thead><tr><th>Laptop</th><th>Specs</th><th>Price & source</th><th>Fit for course</th><th></th></tr></thead><tbody>
            {filtered.map((x) => {
              const ram = x.ram_gb ?? null;
              const fit = !tp || ram === null ? { cls: "badge-muted", t: "Not enough info" } : recRam && ram >= recRam ? { cls: "badge-ok", t: "Meets recommended RAM" } : minRam && ram >= minRam ? { cls: "badge-info", t: "Meets minimum RAM" } : { cls: "badge-warn", t: "Below minimum RAM" };
              return (
                <tr key={x._src + x.id}>
                  <td data-label="Laptop"><strong>{x.name}</strong><div class="small faint">{x._src === "mine" ? "Entered by you" : "CampusPath listing"}{x.condition ? ` · ${x.condition}` : ""}</div></td>
                  <td data-label="Specs">{[x.cpu, x.ram_gb && `${x.ram_gb} GB RAM`, x.storage_gb && `${x.storage_gb} GB ${x.storage_type || ""}`, x.os].filter(Boolean).join(" · ") || <span class="faint">Specs incomplete</span>}</td>
                  <td data-label="Price & source">{x.price_ngn != null ? naira(x.price_ngn) : <span class="faint">No price</span>}<div class="small faint">{x.seller || "Seller not recorded"}{(x.price_date || x.price_checked_at) ? ` · ${fmtDate(x.price_date || x.price_checked_at)}` : ""}{x.source_url && <> · <a href={x.source_url} target="_blank" rel="noopener noreferrer">source</a></>}</div></td>
                  <td data-label="Fit"><span class={`badge ${fit.cls}`}>{fit.t}</span></td>
                  <td data-label="">{x._src === "mine" ? <div class="row nowrap"><Btn size="sm" kind="ghost" icon="edit" aria-label={`Edit ${x.name}`} onClick={() => setAdding(x)} /><Btn size="sm" kind="ghost" icon="trash" aria-label={`Remove ${x.name}`} onClick={() => remove(x)} /></div> : <Btn size="sm" icon="bookmark" onClick={() => saveFromCatalog(x)}>Save</Btn>}</td>
                </tr>
              );
            })}
          </tbody></table></div>
        )}
      </section>

      <div class="grid grid-2">
        <section class="stack">
          <h2>Specs explained</h2>
          {EXPLAIN.map(([t, d], i) => <Accordion key={t} title={t} open={i === 0}><p class="muted" style={{ margin: 0 }}>{d}</p></Accordion>)}
        </section>
        <section class="card">
          <h2>Buying a used laptop safely</h2>
          <p class="small muted">Tick through this before you pay. (This checklist resets when you leave the page.)</p>
          {USED_CHECK.map((c, i) => (
            <label key={c} class="check" style={{ padding: "8px 0", borderTop: i ? "1px solid var(--border)" : undefined }}>
              <input type="checkbox" checked={checks[i]} onChange={() => setChecks(checks.map((v, j) => (j === i ? !v : v)))} />{c}
            </label>
          ))}
          <p class="small" style={{ marginTop: 10 }}><strong>{checks.filter(Boolean).length} of {USED_CHECK.length}</strong> checks done</p>
        </section>
      </div>
      {adding && <EquipForm item={adding} onClose={() => setAdding(null)} onSaved={() => { setAdding(null); saved.reload(); }} />}
    </div>
  );
}

function EquipForm({ item, onClose, onSaved }: { item: any; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState<any>({ name: item.name || "", cpu: item.cpu || "", ram_gb: item.ram_gb ?? "", storage_gb: item.storage_gb ?? "", storage_type: item.storage_type || "SSD", os: item.os || "", condition: item.condition || "", seller: item.seller || "", price_ngn: item.price_ngn ?? "", price_date: item.price_date || "", source_url: item.source_url || "", note: item.note || "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setV({ ...v, [k]: e.target.value });
  const submit = async (e: Event) => {
    e.preventDefault();
    if (!v.name.trim()) { setErr("Enter a name or model."); return; }
    if (v.price_ngn !== "" && !v.price_date) { setErr("Add the date you saw this price — prices change."); return; }
    setBusy(true); setErr("");
    const body = { ...v, ram_gb: v.ram_gb === "" ? null : Number(v.ram_gb), storage_gb: v.storage_gb === "" ? null : Number(v.storage_gb), price_ngn: v.price_ngn === "" ? null : Number(v.price_ngn) };
    try {
      if (item.id) await api(`/api/me/equipment/${item.id}`, { method: "PATCH", body: { ...body, version: item.version } });
      else await api("/api/me/equipment", { body });
      toast("Saved"); onSaved();
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Modal title={item.id ? "Edit laptop" : "Add a laptop you're considering"} onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        {err && <div class="notice danger" role="alert" style={{ marginBottom: 10 }}><Icon name="alert" size={18} />{err}</div>}
        <Field label="Name / model" id="eq-name"><input id="eq-name" class="input" value={v.name} onInput={set("name")} /></Field>
        <div class="form-row">
          <Field label="Processor" id="eq-cpu"><input id="eq-cpu" class="input" value={v.cpu} onInput={set("cpu")} placeholder="e.g. Core i5-1135G7" /></Field>
          <Field label="RAM (GB)" id="eq-ram"><input id="eq-ram" class="input" type="number" min="0" value={v.ram_gb} onInput={set("ram_gb")} /></Field>
          <Field label="Storage (GB)" id="eq-st"><input id="eq-st" class="input" type="number" min="0" value={v.storage_gb} onInput={set("storage_gb")} /></Field>
          <Field label="Storage type" id="eq-stt"><select id="eq-stt" class="input" value={v.storage_type} onChange={set("storage_type")}><option>SSD</option><option>HDD</option><option>eMMC</option></select></Field>
        </div>
        <div class="form-row">
          <Field label="Operating system" id="eq-os"><input id="eq-os" class="input" value={v.os} onInput={set("os")} /></Field>
          <Field label="Condition" id="eq-cond"><select id="eq-cond" class="input" value={v.condition} onChange={set("condition")}><option value="">Unknown</option><option value="new">New</option><option value="used">Used</option><option value="refurbished">Refurbished</option></select></Field>
          <Field label="Seller" id="eq-seller"><input id="eq-seller" class="input" value={v.seller} onInput={set("seller")} /></Field>
        </div>
        <div class="form-row">
          <Field label="Price seen (₦)" id="eq-price"><input id="eq-price" class="input" type="number" min="0" value={v.price_ngn} onInput={set("price_ngn")} /></Field>
          <Field label="Date of price" id="eq-pd"><input id="eq-pd" class="input" type="date" value={v.price_date} onInput={set("price_date")} /></Field>
          <Field label="Listing link" id="eq-url"><input id="eq-url" class="input" type="url" value={v.source_url} onInput={set("source_url")} placeholder="https://" /></Field>
        </div>
        <Field label="Notes" id="eq-note"><textarea id="eq-note" class="input" value={v.note} onInput={set("note")} /></Field>
        <div class="row" style={{ justifyContent: "flex-end" }}><Btn type="button" onClick={onClose}>Cancel</Btn><Btn kind="primary" type="submit" loading={busy}>Save</Btn></div>
      </form>
    </Modal>
  );
}
