import type { ComponentChildren, JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Icon, type IconName } from "./icons";
import { VER_LABEL, fmtDate, sync, toasts, useStore, online } from "./lib";

export function Btn({ kind = "default", size, icon, loading, children, class: cls = "", ...rest }: { kind?: "default" | "primary" | "ghost" | "danger"; size?: "sm"; icon?: IconName; loading?: boolean; children?: ComponentChildren; class?: string } & Record<string, any>) {
  return (
    <button {...(rest as any)} class={`btn ${kind !== "default" ? "btn-" + kind : ""} ${size ? "btn-" + size : ""} ${!children ? "btn-icon" : ""} ${cls}`} disabled={(rest as any).disabled || loading} aria-busy={loading ? "true" : undefined}>
      {loading ? <span class="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={size === "sm" ? 16 : 18} /> : null}
      {children}
    </button>
  );
}
export function LinkBtn({ href, kind = "default", size, icon, children, class: cls = "", ...rest }: { href: string; kind?: "default" | "primary" | "ghost"; size?: "sm"; icon?: IconName; children?: ComponentChildren; class?: string; target?: string; rel?: string }) {
  return <a href={href} class={`btn ${kind !== "default" ? "btn-" + kind : ""} ${size ? "btn-" + size : ""} ${cls}`} {...rest}>{icon && <Icon name={icon} size={size === "sm" ? 16 : 18} />}{children}</a>;
}

export function Field({ label, id, error, hint, children }: { label: string; id: string; error?: string; hint?: string; children: ComponentChildren }) {
  return (
    <div class="field">
      <label for={id}>{label}</label>
      {children}
      {hint && !error && <div class="field-hint" id={`${id}-hint`}>{hint}</div>}
      {error && <div class="field-error" id={`${id}-err`} role="alert"><Icon name="alert" size={15} />{error}</div>}
    </div>
  );
}

export function TextInput({ id, icon, error, ...rest }: { id: string; icon?: IconName; error?: string } & Record<string, any>) {
  return (
    <div class="input-wrap">
      {icon && <span class="icon-left"><Icon name={icon} size={18} /></span>}
      <input id={id} class={`input ${icon ? "has-left" : ""}`} aria-invalid={error ? "true" : undefined} aria-describedby={error ? `${id}-err` : `${id}-hint`} {...(rest as any)} />
    </div>
  );
}

export function PasswordInput({ id, error, value, onInput, autoComplete, placeholder }: { id: string; error?: string; value: string; onInput: (v: string) => void; autoComplete: string; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div class="input-wrap">
      <span class="icon-left"><Icon name="lock" size={18} /></span>
      <input id={id} name={id} type={(show ? "text" : "password") as any} class="input has-left has-right" value={value} onInput={(e) => onInput((e.target as HTMLInputElement).value)}
        autoComplete={autoComplete} placeholder={placeholder} aria-invalid={error ? "true" : undefined} aria-describedby={error ? `${id}-err` : `${id}-hint`} spellcheck={false} autoCapitalize="off" />
      <button type="button" class="btn btn-ghost btn-sm btn-icon reveal" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
        <Icon name={show ? "eyeOff" : "eye"} size={18} />
      </button>
    </div>
  );
}

export function VerBadge({ status }: { status?: string | null }) {
  const s = status || "awaiting";
  const cls = s === "verified" ? "badge-ok" : s === "historical" ? "badge-muted" : s === "institution_confirmation" ? "badge-info" : "badge-warn";
  const ic: IconName = s === "verified" ? "check" : s === "historical" ? "history" : "info";
  return <span class={`badge ${cls}`}><Icon name={ic} size={13} />{VER_LABEL[s] ?? s}</span>;
}

export function Provenance({ r, label = "Source" }: { r: { source_url?: string | null; academic_session?: string | null; verification_status?: string | null; checked_at?: number | null; review_at?: number | null }; label?: string }) {
  return (
    <div class="provenance">
      <VerBadge status={r.verification_status} />
      {r.academic_session && <span>Session: {r.academic_session}</span>}
      <span>Last checked: {r.checked_at ? fmtDate(r.checked_at) : "Not yet checked"}</span>
      {r.source_url ? <a href={r.source_url} target="_blank" rel="noopener noreferrer">{label} <Icon name="external" size={12} /></a> : <span>No source on record</span>}
    </div>
  );
}

export function Unavailable({ what = "Information unavailable", link, linkLabel = "Check the official source" }: { what?: string; link?: string | null; linkLabel?: string }) {
  return (
    <div class="notice warn">
      <Icon name="info" size={18} />
      <div><strong>{what}.</strong> CampusPath does not fill gaps with guesses.{link && <> <a href={link} target="_blank" rel="noopener noreferrer">{linkLabel} <Icon name="external" size={12} /></a></>}</div>
    </div>
  );
}

export function Progress({ value, label }: { value: number; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label}><span style={{ width: `${v}%` }} /></div>;
}

export function Ring({ value, size = 76, label }: { value: number | null; size?: number; label: string }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const v = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div class="ring" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${value === null ? "no data" : Math.round(v) + "%"}`}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--raised-2)" stroke-width="7" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--green)" stroke-width="7" stroke-linecap="round" stroke-dasharray={c} stroke-dashoffset={c - (c * v) / 100} />
      </svg>
      <span class="ring-label">{value === null ? "—" : `${Math.round(v)}%`}</span>
    </div>
  );
}

export function Skeleton({ h = 18, w = "100%", style }: { h?: number; w?: string | number; style?: any }) {
  return <div class="skeleton" style={{ height: h, width: w, ...style }} aria-hidden="true" />;
}
export function LoadingCard({ lines = 3 }: { lines?: number }) {
  return <div class="card" aria-busy="true" aria-label="Loading"><Skeleton h={20} w="40%" /><div style={{ height: 12 }} />{Array.from({ length: lines }).map((_, i) => <Skeleton key={i} h={14} w={`${90 - i * 12}%`} style={{ marginTop: 8 }} />)}</div>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div class="notice danger" role="alert">
      <Icon name="alert" size={18} />
      <div class="grow"><strong>Couldn't load this.</strong> {message}</div>
      {onRetry && <Btn size="sm" icon="refresh" onClick={onRetry}>Retry</Btn>}
    </div>
  );
}
export function Empty({ icon = "inbox", title, children }: { icon?: IconName; title: string; children?: ComponentChildren }) {
  return <div class="empty"><div class="ic"><Icon name={icon} size={24} /></div><h3>{title}</h3>{children && <div class="muted">{children}</div>}</div>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ComponentChildren; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>("input, select, textarea, button:not([data-close])");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])")];
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; prev?.focus?.(); };
  }, []);
  return (
    <div class="modal-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class={`modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby="modal-title" ref={ref}>
        <div class="row between nowrap" style={{ marginBottom: 12 }}>
          <h2 id="modal-title" style={{ margin: 0 }}>{title}</h2>
          <Btn kind="ghost" size="sm" icon="x" aria-label="Close dialog" data-close onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}

export function SyncIndicator() {
  const s = useStore(sync);
  const on = useStore(online);
  if (!on || s.state === "offline") return <span class="sync off" role="status"><Icon name="wifiOff" size={15} />Offline · waiting to sync</span>;
  if (s.state === "saving") return <span class="sync" role="status"><span class="spinner" style={{ width: 13, height: 13 }} />Saving…</span>;
  if (s.state === "saved") return <span class="sync ok" role="status"><Icon name="cloudCheck" size={15} />Saved</span>;
  if (s.state === "error") return (
    <span class="sync err" role="alert" title={s.message}>
      <Icon name="alert" size={15} />Could not save
      {s.retry && <button class="link-btn" style={{ marginLeft: 4 }} onClick={() => { const r = s.retry!; sync.set({ state: "saving" }); r(); }}>Retry</button>}
    </span>
  );
  return <span class="sync" role="status" aria-label="All changes saved"><Icon name="cloudCheck" size={15} /><span class="hide-mobile">Synced</span></span>;
}

export function Toasts() {
  const t = useStore(toasts);
  return (
    <div class="toasts" aria-live="polite">
      {t.map((x) => (
        <div key={x.id} class={`toast ${x.kind}`} role={x.kind === "err" ? "alert" : "status"}>
          <Icon name={x.kind === "ok" ? "check" : x.kind === "err" ? "alert" : "info"} size={18} />
          <div>{x.text}</div>
        </div>
      ))}
    </div>
  );
}

export function Accordion({ title, children, open, icon }: { title: ComponentChildren; children: ComponentChildren; open?: boolean; icon?: IconName }) {
  return (
    <details class="acc card flat" open={open}>
      <summary class="row nowrap" style={{ justifyContent: "space-between" }}>
        <span class="row nowrap">{icon && <Icon name={icon} />}<strong>{title}</strong></span>
        <Icon name="chevRight" class="chev" />
      </summary>
      <div class="acc-body" style={{ paddingTop: 12 }}>{children}</div>
    </details>
  );
}

export function PageHead({ eyebrow, title, desc, actions }: { eyebrow?: string; title: string; desc?: ComponentChildren; actions?: ComponentChildren }) {
  return (
    <header class="page-head">
      <div class="grow">
        {eyebrow && <div class="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {desc && <p class="muted">{desc}</p>}
      </div>
      {actions && <div class="row">{actions}</div>}
    </header>
  );
}

export function ExtLink({ href, children }: { href: string; children: ComponentChildren }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children} <Icon name="external" size={12} /></a>;
}

export function Brand({ compact, href = "/" }: { compact?: boolean; href?: string }) {
  return (
    <a href={href} class="brand" aria-label="CampusPath home">
      <span class="brand-tile"><img src="/brand/campuspath-icon-96.webp" alt="" width={34} height={34} /></span>
      {!compact && <span>Campus<span class="path">Path</span></span>}
    </a>
  );
}

export function SuccessCheck() {
  return (
    <div class="success-mark pop" aria-hidden="true">
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="check-draw"><path d="M5 12.5 10 17 19 7" /></svg>
    </div>
  );
}
