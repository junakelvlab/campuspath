import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import "./styles.css";
import { Icon, type IconName } from "./icons";
import { useRoute, useStore, session, refreshSession, navigate, api, initials, online, applyPrefs } from "./lib";
import { Brand, SyncIndicator, Toasts, Btn } from "./ui";
import { Landing, Privacy, Terms, HelpPage, NotFound } from "./pages/public";
import { Login, Signup, Forgot, Reset, Verify, VerifyPending } from "./pages/auth";
import { Onboarding } from "./pages/onboarding";
import { Dashboard } from "./pages/dashboard";
import { Explore, InstitutionPage, CoursePage, ProgrammePage, ShortlistPage } from "./pages/explore";
import { RequirementsPage, PrepPage } from "./pages/requirements";
import { ChecklistPage } from "./pages/checklist";
import { RoadmapPage } from "./pages/roadmap";
import { TechPage } from "./pages/tech";
import { BudgetPage } from "./pages/budget";
import { LifePage } from "./pages/life";
import { TimelinePage } from "./pages/timeline";
import { SettingsPage } from "./pages/settings";

type NavItem = { href: string; label: string; icon: IconName; match?: string[] };
const NAV: { group?: string; items: NavItem[] }[] = [
  { items: [
    { href: "/app", label: "Overview", icon: "home" },
    { href: "/app/explore", label: "Courses & institutions", icon: "compass", match: ["/app/explore", "/app/institutions", "/app/courses", "/app/programmes"] },
    { href: "/app/requirements", label: "Admission requirements", icon: "scale" },
    { href: "/app/prep", label: "JAMB & O'Level prep", icon: "bookOpen" },
    { href: "/app/checklist", label: "Checklist", icon: "checklist" },
    { href: "/app/roadmap", label: "Learning roadmap", icon: "map" },
    { href: "/app/tech", label: "Laptop & tech", icon: "laptop" },
    { href: "/app/budget", label: "Budget planner", icon: "wallet" },
    { href: "/app/life", label: "University life", icon: "school" },
    { href: "/app/timeline", label: "Timeline & reminders", icon: "calendar" },
    { href: "/app/shortlist", label: "Saved & compare", icon: "bookmark" },
  ] },
  { group: "Account", items: [
    { href: "/app/settings", label: "Profile & settings", icon: "settings" },
    { href: "/app/help", label: "Help centre", icon: "help" },
  ] },
];
const BOTTOM: NavItem[] = [
  { href: "/app", label: "Home", icon: "home" },
  { href: "/app/explore", label: "Explore", icon: "compass", match: ["/app/explore", "/app/institutions", "/app/courses", "/app/programmes"] },
  { href: "/app/checklist", label: "Checklist", icon: "checklist" },
  { href: "/app/timeline", label: "Timeline", icon: "calendar" },
];

function isActive(path: string, it: NavItem) {
  if (it.match) return it.match.some((m) => path.startsWith(m));
  return it.href === "/app" ? path === "/app" : path.startsWith(it.href);
}

function NavLinks({ path, onNavigate, admin }: { path: string; onNavigate?: () => void; admin: boolean }) {
  return (
    <nav aria-label="Main">
      {NAV.map((g, i) => (
        <div key={i}>
          {g.group && <div class="nav-group">{g.group}</div>}
          {g.items.map((it) => (
            <a key={it.href} href={it.href} class="nav-link" aria-current={isActive(path, it) ? "page" : undefined} onClick={onNavigate}><Icon name={it.icon} />{it.label}</a>
          ))}
        </div>
      ))}
      {admin && (<><div class="nav-group">Staff</div><a href="/control" class="nav-link"><Icon name="shield" />CampusPath Control</a></>)}
    </nav>
  );
}

function Shell({ children, path }: { children: any; path: string }) {
  const s = useStore(session);
  const on = useStore(online);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const u = s.user!;
  useEffect(() => setDrawer(false), [path]);
  const logout = async () => {
    try { await api("/api/auth/logout", { method: "POST", track: false }); } catch {}
    session.set({ user: null, loaded: true });
    navigate("/login", true);
  };
  const toggleTheme = async () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyPrefs(next, u.reduce_motion);
    session.set({ ...s, user: { ...u, theme: next as any } });
    try { await api("/api/me/preferences", { method: "PUT", body: { theme: next, reduce_motion: u.reduce_motion } }); } catch {}
  };
  return (
    <div class="shell">
      <a href="#main" class="skip-link">Skip to content</a>
      <aside class="sidebar" aria-label="Sidebar">
        <Brand href="/app" />
        <NavLinks path={path} admin={u.role === "staff"} />
        <div style={{ flex: 1 }} />
        <button class="nav-link" style={{ background: "none", border: 0, cursor: "pointer", font: "inherit", width: "100%" }} onClick={logout}><Icon name="logout" />Log out</button>
      </aside>
      {drawer && (
        <>
          <div class="drawer-backdrop" onClick={() => setDrawer(false)} />
          <div class="drawer" role="dialog" aria-modal="true" aria-label="Menu">
            <div class="row between nowrap" style={{ padding: "0 4px 10px" }}><Brand href="/app" /><Btn kind="ghost" size="sm" icon="x" aria-label="Close menu" onClick={() => setDrawer(false)} /></div>
            <NavLinks path={path} admin={u.role === "staff"} onNavigate={() => setDrawer(false)} />
            <button class="nav-link" style={{ background: "none", border: 0, cursor: "pointer", font: "inherit", width: "100%" }} onClick={logout}><Icon name="logout" />Log out</button>
          </div>
        </>
      )}
      <div class="main">
        <header class="topbar">
          <span class="mobile-brand show-tablet"><Btn kind="ghost" size="sm" icon="menu" aria-label="Open menu" class="hide-mobile" onClick={() => setDrawer(true)} /></span>
          <span class="mobile-brand"><Brand href="/app" /></span>
          <form class="grow hide-mobile" role="search" onSubmit={(e) => { e.preventDefault(); const q = (e.currentTarget.elements.namedItem("q") as HTMLInputElement).value; navigate(`/app/explore?q=${encodeURIComponent(q)}`); }} style={{ maxWidth: 440 }}>
            <div class="input-wrap"><span class="icon-left"><Icon name="search" size={18} /></span><input name="q" class="input has-left input-sm" style={{ minHeight: 40 }} placeholder="Search courses, universities…" aria-label="Search courses and universities" /></div>
          </form>
          <div class="grow show-mobile" />
          <SyncIndicator />
          <Btn kind="ghost" size="sm" icon={u.theme === "light" ? "moon" : "sun"} aria-label={`Switch to ${u.theme === "light" ? "dark" : "light"} theme`} onClick={toggleTheme} />
          <a href="/app/timeline" class="btn btn-ghost btn-sm btn-icon hide-mobile" aria-label="Reminders"><Icon name="bell" size={18} /></a>
          <div style={{ position: "relative" }}>
            <button class="avatar" style={{ border: 0, cursor: "pointer" }} aria-label="Account menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>{initials(u.full_name)}</button>
            {menu && (
              <div class="card enter" style={{ position: "absolute", right: 0, top: 44, width: 240, zIndex: 50, padding: 8 }} onMouseLeave={() => setMenu(false)}>
                <div style={{ padding: "6px 10px" }}><strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>{u.full_name}</strong><small class="muted" style={{ wordBreak: "break-all" }}>{u.email}</small></div>
                <a class="nav-link" href="/app/settings" onClick={() => setMenu(false)}><Icon name="settings" />Settings</a>
                <button class="nav-link" style={{ background: "none", border: 0, cursor: "pointer", font: "inherit", width: "100%" }} onClick={logout}><Icon name="logout" />Log out</button>
              </div>
            )}
          </div>
        </header>
        {!on && <div class="notice warn offline-banner" style={{ borderRadius: 0, borderLeft: 0, borderRight: 0 }} role="status"><Icon name="wifiOff" size={18} />You're offline. Changes you make will wait and sync when you're back online.</div>}
        {!u.email_verified_at && (
          <div class="notice info" style={{ borderRadius: 0, borderLeft: 0, borderRight: 0 }}>
            <Icon name="mail" size={18} />
            <div class="grow">Your email address isn't verified yet. <a href="/verify-pending">Verify or resend the link</a></div>
          </div>
        )}
        <main id="main" class="content page-fade" key={path} tabIndex={-1}>{children}</main>
      </div>
      <nav class="bottomnav" aria-label="Mobile">
        {BOTTOM.map((it) => <a key={it.href} href={it.href} aria-current={isActive(path, it) ? "page" : undefined}><Icon name={it.icon} size={22} />{it.label}</a>)}
        <button onClick={() => setDrawer(true)} aria-label="More sections"><Icon name="more" size={22} />More</button>
      </nav>
    </div>
  );
}

function Splash() {
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }} aria-busy="true" aria-label="Loading CampusPath">
      <div style={{ textAlign: "center" }}>
        <img src="/brand/campuspath-icon-192.webp" alt="" width={84} height={84} style={{ margin: "0 auto 12px" }} />
        <span class="spinner" style={{ color: "var(--green)" }} />
      </div>
    </div>
  );
}

function Redirect({ to }: { to: string }) {
  useEffect(() => { navigate(to, true); }, [to]);
  return <Splash />;
}

function App() {
  const { path, query } = useRoute();
  const s = useStore(session);
  useEffect(() => { refreshSession(); }, []);

  const pub: Record<string, any> = {
    "/": Landing, "/privacy": Privacy, "/terms": Terms, "/help": HelpPage,
  };
  if (pub[path]) { const P = pub[path]; return <P />; }
  if (path === "/verify") return <Verify token={query.get("token") || ""} />;
  if (path === "/reset") return <Reset token={query.get("token") || ""} />;

  if (!s.loaded) return <Splash />;
  if (["/login", "/signup", "/forgot"].includes(path)) {
    if (s.user) return <Redirect to={query.get("next") && query.get("next")!.startsWith("/app") ? query.get("next")! : "/app"} />;
    if (path === "/forgot") return <Forgot />;
    return path === "/login" ? <Login /> : <Signup />;
  }
  if (path === "/verify-pending") return <VerifyPending />;
  if (!path.startsWith("/app")) return <NotFound />;

  // Protected area
  if (!s.user) return <Redirect to={`/login?next=${encodeURIComponent(path)}`} />;
  if (path === "/app/onboarding") return <Onboarding />;
  if (!s.user.onboarding_completed && path === "/app" && query.get("skip") !== "1") return <Redirect to={"/app/onboarding"} />;

  let page: any;
  const seg = path.split("/").filter(Boolean); // ["app", ...]
  switch (seg[1]) {
    case undefined: page = <Dashboard />; break;
    case "explore": page = <Explore />; break;
    case "institutions": page = <InstitutionPage slug={seg[2]} />; break;
    case "courses": page = <CoursePage slug={seg[2]} />; break;
    case "programmes": page = <ProgrammePage id={seg[2]} />; break;
    case "shortlist": page = <ShortlistPage />; break;
    case "requirements": page = <RequirementsPage />; break;
    case "prep": page = <PrepPage />; break;
    case "checklist": page = <ChecklistPage />; break;
    case "roadmap": page = <RoadmapPage />; break;
    case "tech": page = <TechPage />; break;
    case "budget": page = <BudgetPage />; break;
    case "life": page = <LifePage />; break;
    case "timeline": page = <TimelinePage />; break;
    case "settings": page = <SettingsPage />; break;
    case "help": page = <HelpPage embedded />; break;
    default: page = <NotFound embedded />;
  }
  return <Shell path={path}>{page}</Shell>;
}

function Root() {
  return <><App /><Toasts /></>;
}
// /control is a separate, privately maintained bundle loaded by index.html; the student app stays out of its way.
if (!(window as any).__cp_control) render(<Root />, document.getElementById("app")!);
