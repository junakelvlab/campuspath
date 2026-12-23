// Admission compatibility checker. Pure function: compares a student's declared results
// with a requirement set. It never declares eligibility, only per-requirement findings.
export const GRADES = ["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9"] as const;
export type Finding = { label: string; status: "met" | "missing" | "uncertain" | "confirm"; detail: string };

export type Rules = {
  olevel?: { min_credits?: number; max_sittings?: number; min_grade?: string; compulsory?: string[]; choose?: { n: number; from: string[]; label?: string }[]; notes?: string };
  utme?: { compulsory?: string[]; choose?: { n: number; from: string[]; label?: string }[]; notes?: string };
  de?: { text?: string };
};
export type CheckerInput = {
  route?: "utme" | "de";
  sittings?: number;
  exam_types?: string[];
  olevel?: { subject: string; grade: string }[];
  utme?: string[];
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const ALIASES: Record<string, string> = {
  english: "englishlanguage", maths: "mathematics", math: "mathematics", generalmathematics: "mathematics",
  useofenglish: "englishlanguage", lit: "literatureinenglish", literature: "literatureinenglish",
  crs: "christianreligiousstudies", crk: "christianreligiousstudies", irs: "islamicstudies", irk: "islamicstudies",
  govt: "government", furthermaths: "furthermathematics", agric: "agriculturalscience", agriculture: "agriculturalscience",
};
const key = (s: string) => { const n = norm(s); return ALIASES[n] ?? n; };
const gradeRank = (g: string) => { const i = GRADES.indexOf(g.toUpperCase() as any); return i < 0 ? 99 : i; };

export function runChecker(rules: Rules | null, input: CheckerInput, verified: boolean): { findings: Finding[]; unavailable: boolean } {
  const findings: Finding[] = [];
  if (!rules || (!rules.olevel && !rules.utme && !rules.de)) return { findings, unavailable: true };
  const route = input.route === "de" ? "de" : "utme";
  const passOk = (f: Finding): Finding => (f.status === "met" && !verified ? { ...f, status: "confirm", detail: f.detail + " (record not yet officially verified — confirm with the institution)" } : f);

  if (route === "de") {
    findings.push({ label: "Direct Entry requirements", status: rules.de?.text ? "confirm" : "uncertain",
      detail: rules.de?.text ? `Published guidance: ${rules.de.text} CampusPath cannot automatically assess A-level/ND/NCE results — confirm with JAMB and the institution.` : "Direct Entry requirements are not recorded for this programme." });
    return { findings, unavailable: false };
  }

  const ol = rules.olevel;
  const minGrade = gradeRank(ol?.min_grade || "C6");
  const results = (input.olevel ?? []).filter((r) => r.subject && r.grade);
  const credits = new Map<string, string>();
  for (const r of results) {
    if (gradeRank(r.grade) <= minGrade) {
      const k = key(r.subject);
      const prev = credits.get(k);
      if (!prev || gradeRank(r.grade) < gradeRank(prev)) credits.set(k, r.grade);
    }
  }
  if (!ol) {
    findings.push({ label: "O'Level requirements", status: "uncertain", detail: "O'Level requirements are not recorded for this programme. Information unavailable — check the official source." });
  } else {
    if (results.length === 0) findings.push({ label: "O'Level results", status: "uncertain", detail: "Enter your O'Level subjects and grades to compare." });
    for (const s of ol.compulsory ?? []) {
      const g = credits.get(key(s));
      findings.push(passOk({ label: `Credit in ${s}`, status: g ? "met" : results.length ? "missing" : "uncertain", detail: g ? `You entered ${g}.` : results.length ? `No credit (${ol.min_grade || "C6"} or better) entered for ${s}.` : "Not yet entered." }));
    }
    const used = new Set((ol.compulsory ?? []).map(key));
    for (const grp of ol.choose ?? []) {
      const have = grp.from.filter((s) => credits.has(key(s)) && !used.has(key(s)));
      have.slice(0, grp.n).forEach((s) => used.add(key(s)));
      const ok = have.length >= grp.n;
      findings.push(passOk({ label: grp.label || `Credits in ${grp.n} of: ${grp.from.join(", ")}`, status: ok ? "met" : results.length ? "missing" : "uncertain",
        detail: ok ? `Matched: ${have.slice(0, grp.n).join(", ")}.` : `Found ${have.length} of ${grp.n} required.` }));
    }
    if (ol.min_credits) {
      const total = credits.size;
      findings.push(passOk({ label: `At least ${ol.min_credits} credits`, status: total >= ol.min_credits ? "met" : results.length ? "missing" : "uncertain", detail: `You entered ${total} credit pass${total === 1 ? "" : "es"}.` }));
    }
    if (ol.max_sittings) {
      const s = input.sittings;
      findings.push(passOk({ label: `Maximum of ${ol.max_sittings} sitting${ol.max_sittings > 1 ? "s" : ""}`, status: !s ? "uncertain" : s <= ol.max_sittings ? "met" : "missing", detail: s ? `You declared ${s} sitting${s > 1 ? "s" : ""}.` : "Number of sittings not entered." }));
    } else {
      findings.push({ label: "Number of sittings", status: "uncertain", detail: "Sitting rules are not recorded — confirm with the institution." });
    }
    if (ol.notes) findings.push({ label: "Additional O'Level notes", status: "confirm", detail: ol.notes });
  }

  // UTME subject combination is checked separately.
  const ut = rules.utme;
  const chosen = (input.utme ?? []).filter(Boolean);
  if (!ut) {
    findings.push({ label: "UTME subject combination", status: "uncertain", detail: "UTME combination is not recorded for this programme. Information unavailable." });
  } else {
    const chosenK = new Set(chosen.map(key));
    for (const s of ut.compulsory ?? []) {
      const ok = chosenK.has(key(s));
      findings.push(passOk({ label: `UTME: ${s}`, status: ok ? "met" : chosen.length ? "missing" : "uncertain", detail: ok ? "Included in your UTME subjects." : chosen.length ? "Not in your UTME subjects." : "Enter your UTME subjects." }));
    }
    const usedU = new Set((ut.compulsory ?? []).map(key));
    for (const grp of ut.choose ?? []) {
      const have = grp.from.filter((s) => chosenK.has(key(s)) && !usedU.has(key(s)));
      const ok = have.length >= grp.n;
      findings.push(passOk({ label: grp.label || `UTME: ${grp.n} of ${grp.from.join(", ")}`, status: ok ? "met" : chosen.length ? "missing" : "uncertain", detail: ok ? `Matched: ${have.slice(0, grp.n).join(", ")}.` : `Found ${have.length} of ${grp.n}.` }));
    }
    if (chosen.length && chosen.length !== 4) findings.push({ label: "UTME subject count", status: "uncertain", detail: `UTME candidates normally sit four subjects including Use of English. You entered ${chosen.length}.` });
    if (ut.notes) findings.push({ label: "UTME notes", status: "confirm", detail: ut.notes });
  }
  findings.push({ label: "Cut-off mark and screening", status: "confirm", detail: "Meeting subject requirements does not guarantee admission. JAMB and the institution set cut-off marks, screening and final decisions." });
  return { findings, unavailable: false };
}
