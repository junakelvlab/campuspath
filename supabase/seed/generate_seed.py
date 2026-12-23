#!/usr/bin/env python3
"""Generates supabase/migrations/20261222000004_seed.sql from sourced research inputs.

Inputs (in supabase/seed/data/):
  nuc.json      – rows scraped from the NUC federal/state/private university list pages
  locmap.json   – state/city derived from each NUC-listed name (labelled as derived in notes)
Everything else below is either sourced (URL + checked date) or explicitly labelled general guidance.
"""
import json, re, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "migrations", "20261222000004_seed.sql")
CHECKED = "2026-12-22"

def q(v):
    if v is None: return "null"
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return str(v)
    if isinstance(v, (dict, list)): return "'" + json.dumps(v, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    return "'" + str(v).replace("'", "''") + "'"

def ins(table, rows, conflict="id"):
    if not rows: return ""
    cols = list(rows[0].keys())
    vals = ",\n".join("(" + ", ".join(q(r.get(c)) for c in cols) + ")" for r in rows)
    upd = ", ".join(f"{c} = excluded.{c}" for c in cols if c != conflict)
    return f"insert into public.{table} ({', '.join(cols)}) values\n{vals}\non conflict ({conflict}) do update set {upd};\n\n"

def slugify(s):
    s = s.lower().replace("&", "and")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:80]

NUC_SRC = {
    "federal": "https://www.nuc.edu.ng/nigerian-univerisities/federal-univeristies/",
    "state": "https://www.nuc.edu.ng/nigerian-univerisities/state-univerisity/",
    "private": "https://www.nuc.edu.ng/nigerian-univerisities/private-univeristies/",
}
ACRONYMS = {
    "University of Lagos": "UNILAG", "University of Ibadan": "UI", "Obafemi Awolowo University,Ile-Ife": "OAU", "University of Nigeria, Nsukka": "UNN",
    "Ahmadu Bello University, Zaria": "ABU", "University of Benin": "UNIBEN", "University of Ilorin": "UNILORIN", "Federal University of Technology, Akure": "FUTA",
    "Federal University of Technology, Minna": "FUTMINNA", "Federal University of Technology, Owerri": "FUTO", "Lagos State University, Ojo": "LASU",
    "Bayero University, Kano": "BUK", "University of Port-Harcourt": "UNIPORT", "University of Abuja, Gwagwalada": "UNIABUJA", "Nnamdi Azikiwe University, Awka": "UNIZIK",
    "Rivers State University": "RSU", "Ladoke Akintola University of Technology, Ogbomoso": "LAUTECH", "University of Calabar": "UNICAL", "University of Jos": "UNIJOS",
    "Federal University of Agriculture, Abeokuta": "FUNAAB", "University of Uyo": "UNIUYO", "Kaduna State University, Kaduna": "KASU", "Delta State University Abraka": "DELSU",
    "Admiralty University Ibusa, Delta State": "ADUN", "Ekiti State University": "EKSU", "Olabisi Onabanjo University, Ago Iwoye": "OOU", "University of Maiduguri": "UNIMAID",
    "Usumanu Danfodiyo University": "UDUS", "Abubakar Tafawa Balewa University, Bauchi": "ATBU", "Federal University of Petroleum Resources, Effurun": "FUPRE",
    "Michael Okpara University of Agricultural Umudike": "MOUAU", "Modibbo Adama University of Technology, Yola": "MAUTECH", "National Open University of Nigeria, Abuja": "NOUN",
    "Nigerian Defence Academy Kaduna": "NDA", "Air Force Institute of Technology, Kaduna": "AFIT", "Federal University, Oye-Ekiti, Ekiti State": "FUOYE",
    "Covenant University Ota": "CU", "Babcock University,Ilishan-Remo": "BU", "Ambrose Alli University, Ekpoma": "AAU", "Imo State University, Owerri": "IMSU",
    "Nasarawa State University Keffi": "NSUK", "Osun State University Osogbo": "UNIOSUN", "Kwara State University, Ilorin": "KWASU", "Adekunle Ajasin University, Akungba": "AAUA",
    "Enugu State University of Science and Technology, Enugu": "ESUT", "Abia State University, Uturu": "ABSU", "Niger Delta University Yenagoa": "NDU",
    "Afe Babalola University, Ado-Ekiti - Ekiti State": "ABUAD", "American University of Nigeria, Yola": "AUN", "Pan-Atlantic University, Lagos": "PAU",
    "Joseph Sarwuan Tarka University, Makurdi": "JOSTUM", "Alex Ekwueme University, Ndufu-Alike, Ebonyi State": "AE-FUNAI",
}

def category(name):
    n = name.lower()
    if re.search(r"education|medical|medicine|health|police|defence|maritime|aviation|aerospace|army|air force|petroleum|transportation|open university|aeronautics", n): return "specialised"
    if "technology" in n or "tech" in n.split(): return "university_of_technology"
    if "agricultur" in n: return "university_of_agriculture"
    return "university"

def institutions():
    nuc = json.load(open(os.path.join(HERE, "data", "nuc.json")))
    loc = json.load(open(os.path.join(HERE, "data", "locmap.json")))
    rows, seen = [], set()
    for own, items in nuc.items():
        for r in items:
            name = re.sub(r"\s+", " ", r["name"]).strip()
            slug = slugify(name)
            if slug in seen: slug = slugify(name + "-" + own)
            seen.add(slug)
            web = (r.get("web") or "").strip()
            if web and not web.startswith("http"): web = ""
            l = loc.get(r["name"]) or {}
            rows.append({
                "id": slug, "slug": slug, "name": name, "acronym": ACRONYMS.get(r["name"]) or ACRONYMS.get(name),
                "ownership": own, "category": category(name), "state": l.get("state"), "city": l.get("city"),
                "website": web or None, "status": "published", "source_url": NUC_SRC[own], "academic_session": None,
                "verification_status": "verified", "checked_at": CHECKED,
                "notes": ("Official name, ownership and website as listed by the National Universities Commission (NUC)"
                          + (f", established {r['year']}" if re.fullmatch(r"\d{4}", r.get('year') or '') else "")
                          + ". State/city derived from the NUC-listed name and general geography, not from an official record — confirm on the official website. "
                          + ("No website is listed by NUC. " if not web else "")
                          + "Programmes, fees, accommodation and admission details are only shown where separately sourced."),
            })
    return rows

UI = "university-of-ibadan"
UI_SRC = "https://ui.edu.ng/content/advertisement-course-requirements"
UI_NOTE = ("From the University of Ibadan's official course requirements page. The page does not state an academic session, "
           "so the record is marked 'Institution confirmation required' — confirm against the current JAMB brochure and UI admissions before relying on it.")
CU = "covenant-university-ota"
CU_SRC = "https://storage.covenantuniversity.edu.ng/wp-content/uploads/2026/04/2026-Undergraduate-Prospectus.pdf"
CU_NOTE = ("From Covenant University's 2026 Undergraduate Prospectus (official PDF). Session inferred from the prospectus title — confirm with the university.")

COURSES = [
    dict(id="computer-science", name="Computer Science", field="Science & technology",
         overview="Computer Science studies how computation works and how to design software and systems. Expect mathematics, programming, algorithms and theory, with growing practical work in later years.",
         study_areas="Programming, data structures and algorithms, discrete mathematics, computer architecture, operating systems, databases, networks, software engineering, artificial intelligence.",
         careers="Software developer, data analyst, systems analyst, network engineer, cybersecurity analyst, researcher, IT consultant.",
         interests="Technology, coding, problem solving, mathematics, games, computers",
         aliases=["CS", "CSC", "Comp Sci", "Computing"],
         tech=dict(minimum=dict(cpu="Intel Core i3 (8th gen or newer) / AMD Ryzen 3 or equivalent", ram="8 GB", storage="256 GB SSD", os="Windows 10/11, macOS or a mainstream Linux"),
                   recommended=dict(cpu="Intel Core i5 (10th gen or newer) / AMD Ryzen 5 or Apple M-series", ram="16 GB", storage="512 GB SSD", os="Any current 64-bit OS you can install development tools on"),
                   software=["A code editor (e.g. Visual Studio Code)", "Python and a C/C++ or Java toolchain as your department specifies", "Git", "A modern web browser", "Office/document software"],
                   accessories=["Surge protector or UPS", "External drive or cloud backup", "Mouse", "Laptop bag"],
                   notes="RAM and an SSD matter more than brand. Prefer machines where RAM/storage can be upgraded. Departments may specify tools — follow their list.")),
    dict(id="medicine-and-surgery", name="Medicine and Surgery", field="Health sciences",
         overview="Medicine and Surgery (MBBS) trains doctors through pre-clinical sciences followed by clinical rotations in teaching hospitals. It is long and demanding, with strict entry and progression standards.",
         study_areas="Anatomy, physiology, biochemistry, pharmacology, pathology, microbiology, community medicine, surgery, paediatrics, obstetrics and gynaecology, internal medicine.",
         careers="Medical doctor (after housemanship and registration), specialist physician or surgeon, public health, medical research.",
         interests="Health, biology, helping people, science", aliases=["MBBS", "Medicine", "MBChB"],
         tech=dict(minimum=dict(cpu="Any recent dual-core", ram="4 GB", storage="128 GB SSD", os="Windows, macOS or ChromeOS"), recommended=dict(cpu="Core i5 / Ryzen 5 class", ram="8 GB", storage="256 GB SSD", os="Any current OS"),
                   software=["PDF reader with annotation", "Office/document software", "Reference manager (optional)"], accessories=["Power bank", "Earphones for lectures"], notes="Heavy computing is rarely needed; battery life and a reliable device matter most.")),
    dict(id="nursing-science", name="Nursing Science", field="Health sciences",
         overview="Nursing Science prepares professional nurses through biological sciences, nursing theory and supervised clinical practice.",
         study_areas="Anatomy, physiology, medical-surgical nursing, community health nursing, maternal and child health, mental health nursing, pharmacology.",
         careers="Registered nurse (after professional registration), midwife, public health nurse, nurse educator, health administrator.",
         interests="Health, caring, biology, community", aliases=["Nursing", "BNSc"],
         tech=dict(minimum=dict(cpu="Any recent dual-core", ram="4 GB", storage="128 GB SSD", os="Any"), recommended=dict(cpu="Core i3/Ryzen 3 or better", ram="8 GB", storage="256 GB SSD", os="Any"),
                   software=["Office/document software", "PDF reader"], accessories=["Power bank"], notes="A dependable, light device for notes and assignments is enough.")),
    dict(id="pharmacy", name="Pharmacy", field="Health sciences",
         overview="Pharmacy covers the science of medicines — how they are made, how they work and how they are used safely.",
         study_areas="Pharmaceutical chemistry, pharmacology, pharmaceutics, pharmacognosy, clinical pharmacy, microbiology.",
         careers="Pharmacist (after internship and registration), industrial pharmacist, regulatory affairs, clinical research.",
         interests="Health, chemistry, biology", aliases=["B.Pharm", "PharmD", "Pharm"],
         tech=dict(minimum=dict(cpu="Any recent dual-core", ram="4 GB", storage="128 GB SSD", os="Any"), recommended=dict(cpu="Core i3/Ryzen 3 or better", ram="8 GB", storage="256 GB SSD", os="Any"),
                   software=["Office/document software", "PDF reader"], accessories=["Scientific calculator"], notes="")),
    dict(id="law", name="Law", field="Law",
         overview="Law (LL.B) studies legal systems, rules and reasoning. In Nigeria, practising as a lawyer also requires Law School and call to the Bar after the degree.",
         study_areas="Legal methods, constitutional law, contract, torts, criminal law, land law, equity and trusts, commercial law, jurisprudence.",
         careers="Lawyer (after Law School and call to the Bar), legal adviser, judiciary, policy, compliance, academia.",
         interests="Justice, debate, reading, writing, politics", aliases=["LLB", "LL.B"],
         tech=dict(minimum=dict(cpu="Any recent dual-core", ram="4 GB", storage="128 GB SSD", os="Any"), recommended=dict(cpu="Core i3/Ryzen 3 or better", ram="8 GB", storage="256 GB SSD", os="Any"),
                   software=["Word processor", "PDF reader"], accessories=["Comfortable keyboard"], notes="Writing-heavy course: prioritise a good keyboard and battery.")),
    dict(id="economics", name="Economics", field="Social sciences",
         overview="Economics studies how people, firms and governments make choices about scarce resources, using theory and data.",
         study_areas="Microeconomics, macroeconomics, mathematics for economists, statistics and econometrics, development economics, public finance.",
         careers="Economist, analyst, banking and finance, policy, research, consulting.",
         interests="Business & money, mathematics, policy", aliases=["Econs", "ECO"],
         tech=dict(minimum=dict(cpu="Core i3/Ryzen 3 class", ram="8 GB", storage="256 GB SSD", os="Any"), recommended=dict(cpu="Core i5/Ryzen 5 class", ram="8–16 GB", storage="256–512 GB SSD", os="Any"),
                   software=["Spreadsheet software", "A statistics package your department uses (e.g. R, Stata, SPSS, EViews)"], accessories=["Scientific calculator"], notes="")),
    dict(id="accounting", name="Accounting", field="Management sciences",
         overview="Accounting covers recording, reporting and analysing financial information, auditing and taxation.",
         study_areas="Financial accounting, cost and management accounting, auditing, taxation, business law, finance.",
         careers="Accountant (professional bodies such as ICAN/ACCA), auditor, tax consultant, financial analyst.",
         interests="Business & money, numbers, organisation", aliases=["ACC", "Accountancy"],
         tech=dict(minimum=dict(cpu="Core i3/Ryzen 3 class", ram="8 GB", storage="256 GB SSD", os="Any"), recommended=dict(cpu="Core i5/Ryzen 5 class", ram="8–16 GB", storage="256 GB SSD", os="Any"),
                   software=["Spreadsheet software"], accessories=["Calculator"], notes="")),
    dict(id="mechanical-engineering", name="Mechanical Engineering", field="Engineering",
         overview="Mechanical Engineering applies physics and mathematics to design, analyse and make machines, energy systems and manufacturing processes.",
         study_areas="Engineering mathematics, mechanics, thermodynamics, fluid mechanics, materials, machine design, manufacturing, control systems, CAD.",
         careers="Mechanical engineer (COREN registration), energy, manufacturing, automotive, oil and gas, maintenance.",
         interests="Engineering, machines, physics, building things", aliases=["Mech Eng", "MEE", "Mechanical"],
         tech=dict(minimum=dict(cpu="Core i5 / Ryzen 5 (recent generation)", ram="8 GB", storage="256 GB SSD", os="Windows 10/11 (most CAD tools are Windows-first)"),
                   recommended=dict(cpu="Core i5/i7 or Ryzen 5/7 (recent generation)", ram="16 GB", storage="512 GB SSD", os="Windows 10/11"),
                   software=["CAD software your department uses", "MATLAB/Octave or Python", "Spreadsheet"], accessories=["Scientific calculator", "Drawing set", "Mouse"],
                   notes="CAD benefits from more RAM and a dedicated or strong integrated GPU. Check your department's software list before buying.")),
    dict(id="mass-communication", name="Mass Communication", field="Arts & media",
         overview="Mass Communication studies journalism, broadcasting, public relations, advertising and digital media.",
         study_areas="News writing and reporting, broadcasting, public relations, advertising, media law and ethics, photojournalism, digital media.",
         careers="Journalist, broadcaster, PR and communications officer, content creator, media researcher.",
         interests="Media & communication, writing, storytelling", aliases=["Mass Comm", "Journalism", "Media Studies"],
         tech=dict(minimum=dict(cpu="Core i3/Ryzen 3 class", ram="8 GB", storage="256 GB SSD", os="Any"), recommended=dict(cpu="Core i5/Ryzen 5 class", ram="16 GB", storage="512 GB SSD", os="Any (for video editing)"),
                   software=["Word processor", "Audio/video editing software"], accessories=["Earphones/headphones", "Smartphone with a good camera"], notes="Video editing needs more RAM and storage.")),
    dict(id="psychology", name="Psychology", field="Social sciences",
         overview="Psychology is the scientific study of behaviour and mental processes, using experiments and statistics.",
         study_areas="Developmental, social, cognitive and biological psychology, research methods, statistics, clinical and industrial psychology.",
         careers="Psychologist (further training/registration), HR, counselling support, research, social work.",
         interests="People, behaviour, health, science", aliases=["Psych"],
         tech=dict(minimum=dict(cpu="Any recent dual-core", ram="4–8 GB", storage="128 GB SSD", os="Any"), recommended=dict(cpu="Core i3/Ryzen 3 or better", ram="8 GB", storage="256 GB SSD", os="Any"),
                   software=["Statistics package used by your department (e.g. SPSS, JASP, R)"], accessories=[], notes="")),
    dict(id="architecture", name="Architecture", field="Environmental sciences",
         overview="Architecture combines design, technology and history to plan buildings and spaces. Studio work and drawing are central.",
         study_areas="Architectural design studio, building technology, structures, history of architecture, environmental design, CAD and visualisation.",
         careers="Architect (professional registration), urban designer, project manager, visualisation artist.",
         interests="Building & architecture, art & design, drawing", aliases=["Arch"],
         tech=dict(minimum=dict(cpu="Core i5 / Ryzen 5 (recent generation)", ram="8 GB", storage="512 GB SSD", os="Windows 10/11 or macOS"),
                   recommended=dict(cpu="Core i7 / Ryzen 7 class", ram="16 GB or more", storage="512 GB – 1 TB SSD", os="Windows 10/11 or macOS"),
                   software=["CAD/BIM and 3D modelling tools your department specifies"], accessories=["Drawing board and drafting tools", "Mouse", "External storage"],
                   notes="3D rendering is demanding: RAM and graphics matter. Confirm the department's software before buying.")),
    dict(id="statistics", name="Statistics", field="Science & technology",
         overview="Statistics is the science of collecting, analysing and interpreting data to make decisions under uncertainty.",
         study_areas="Probability, mathematical statistics, regression, sampling, experimental design, statistical computing.",
         careers="Statistician, data analyst, actuarial work, research, public sector statistics.",
         interests="Mathematics, data, technology", aliases=["STA", "Stats"],
         tech=dict(minimum=dict(cpu="Core i3/Ryzen 3 class", ram="8 GB", storage="256 GB SSD", os="Any"), recommended=dict(cpu="Core i5/Ryzen 5 class", ram="16 GB", storage="512 GB SSD", os="Any"),
                   software=["R or Python", "Spreadsheet"], accessories=["Scientific calculator"], notes="")),
]

def courses():
    rows, aliases = [], []
    for c in COURSES:
        rows.append({"id": c["id"], "slug": c["id"], "name": c["name"], "field": c["field"], "overview": c["overview"], "study_areas": c["study_areas"],
                     "careers": c["careers"], "interests": c["interests"], "tech_profile": c["tech"], "status": "published", "source_url": None,
                     "academic_session": None, "verification_status": "awaiting", "checked_at": CHECKED,
                     "notes": "Course overview, study areas, careers and technology profile are CampusPath general guidance, not official institutional information."})
        for a in c["aliases"]:
            aliases.append({"id": slugify(f"{c['id']}-{a}"), "alias": a, "course_id": c["id"], "status": "published"})
    return rows, aliases

def ui_prog(pid, name, course, faculty, code, utme, olevel, de, note, rules, extra_notes=""):
    return ({"id": pid, "institution_id": UI, "course_id": course, "name": name, "faculty": faculty, "department": None, "jamb_code": code,
             "duration": None, "qualification": None, "status": "published", "source_url": UI_SRC, "academic_session": None,
             "verification_status": "institution_confirmation", "checked_at": CHECKED, "notes": UI_NOTE + (" " + extra_notes if extra_notes else "")},
            [{"id": pid + "-utme", "scope": "institution", "programme_id": pid, "course_id": None, "route": "utme", "rules": rules,
              "summary": f"UTME subjects: {utme}. O'Level: {olevel}." + (f" Special consideration: {note}" if note else ""),
              "status": "published", "source_url": UI_SRC, "academic_session": None, "verification_status": "institution_confirmation", "checked_at": CHECKED, "notes": UI_NOTE},
             {"id": pid + "-de", "scope": "institution", "programme_id": pid, "course_id": None, "route": "de", "rules": {"de": {"text": de}},
              "summary": f"Direct Entry: {de}", "status": "published", "source_url": UI_SRC, "academic_session": None, "verification_status": "institution_confirmation", "checked_at": CHECKED, "notes": UI_NOTE}])

SCI5 = ["English Language", "Mathematics", "Physics", "Chemistry", "Biology"]
def programmes():
    P, R = [], []
    def add(t): P.append(t[0]); R.extend(t[1])
    add(ui_prog("ui-computer-science", "Computer Science", "computer-science", "Science", "10488K",
        "English Language, Mathematics, Chemistry and Physics",
        "5 O'Level subjects at one sitting or 6 at two sittings to include English Language, Mathematics, Chemistry, Physics and any other Science subject",
        "(i) Two 'A' level passes in Mathematics (pure or applied) and Physics. (ii) OND/HND Computer Science or any other Mathematics-based course with Upper Credit.",
        "UI Professional Diploma in Statistics with 5/6 O'Level credits including English, Mathematics, Physics, Chemistry and any other Science subject, or OND/HND Computer Science with Upper Credit.",
        {"utme": {"compulsory": ["Use of English", "Mathematics", "Chemistry", "Physics"]},
         "olevel": {"min_credits": 5, "max_sittings": 2, "min_grade": "C6", "compulsory": ["English Language", "Mathematics", "Chemistry", "Physics"],
                    "choose": [{"n": 1, "from": ["Biology", "Agricultural Science", "Further Mathematics", "Geography", "Computer Studies", "Technical Drawing"], "label": "Credit in one other Science subject"}],
                    "notes": "UI: 5 subjects at one sitting or 6 subjects at two sittings — two sittings require a sixth credit."}}))
    for pid, name, course, code, ol, de, note, one in [
        ("ui-medicine-and-surgery", "Medicine & Surgery", "medicine-and-surgery", "10495F", "5 O'Level credit passes in English Language, Mathematics, Physics, Chemistry and Biology",
         "(i) 3 'A' level passes in Physics, Chemistry, Biology or Zoology plus UTME requirements. (ii) B.Sc in relevant fields.",
         "UI accepts 5 credit passes at one sitting in English Language, Mathematics, Chemistry, Physics and Biology for all courses in the College of Medicine.", True),
        ("ui-nursing", "Nursing", "nursing-science", "10468A", "5 O'Level credit passes in English Language, Biology, Physics, Chemistry and Mathematics",
         "Two 'A' level passes from Biology, Chemistry, Physics plus UTME requirements.",
         "Direct Entry candidates must in addition hold a professional nursing/midwifery qualification and be registered with the Nursing and Midwifery Council of Nigeria.", True),
        ("ui-pharmacy", "Pharmacy", "pharmacy", "10406A", "5 O'Level credit passes in English Language, Mathematics, Physics, Chemistry and Biology at a single sitting",
         "(i) 'A' level passes in Chemistry, Biology, Physics or Mathematics plus UTME requirements. (ii) B.Sc degree in relevant fields.",
         "UI accepts 5 credit passes at one sitting in English Language, Mathematics, Chemistry, Physics and Biology.", True)]:
        add(ui_prog(pid, name, course, "Medicine" if pid != "ui-pharmacy" else "Pharmacy", code, "English Language, Physics, Chemistry and Biology", ol, de, note,
            {"utme": {"compulsory": ["Use of English", "Physics", "Chemistry", "Biology"]},
             "olevel": {"min_credits": 5, "max_sittings": 1, "min_grade": "C6", "compulsory": SCI5}}))
    add(ui_prog("ui-law", "Law", "law", "Law", "10415J", "English Language and any three subjects from Arts, Social Science and/or Science",
        "5 O'Level subjects at one sitting or 6 at two sittings to include English Language, Literature in English and any other subjects from Arts, Social Sciences or Science",
        "(i) Two papers at Advanced Level plus credit in 5/6 other O'Level subjects including English Language and Literature in English. (ii) A good first degree with credit in English Language at O'Level.",
        "For UTME entry, UI requires a credit pass in Literature in English.",
        {"utme": {"compulsory": ["Use of English"], "notes": "Any three other UTME subjects from Arts, Social Science and/or Science (UI)."},
         "olevel": {"min_credits": 5, "max_sittings": 2, "min_grade": "C6", "compulsory": ["English Language", "Literature in English"],
                    "notes": "UI: 5 subjects at one sitting or 6 at two sittings."}}))
    add(ui_prog("ui-economics", "Economics", "economics", "Social Science", "103967J",
        "English Language, Economics, Mathematics and any of Government, History, Geography, Literature in English, CRK/IRK",
        "5 O'Level subjects at one sitting or 6 at two sittings to include English Language, Mathematics, Economics and any two/three of Arts, Social Sciences or Science",
        "Two 'A' level passes in Economics and any one of Mathematics, Statistics, Geography, Physics, Government, History, Chemistry and Agricultural Science.",
        "UI accepts 2 'A' level passes but O'Level credits should include Mathematics and Economics.",
        {"utme": {"compulsory": ["Use of English", "Economics", "Mathematics"], "choose": [{"n": 1, "from": ["Government", "History", "Geography", "Literature in English", "Christian Religious Studies", "Islamic Studies"]}]},
         "olevel": {"min_credits": 5, "max_sittings": 2, "min_grade": "C6", "compulsory": ["English Language", "Mathematics", "Economics"], "notes": "UI: 5 subjects at one sitting or 6 at two sittings."}}))
    add(ui_prog("ui-mechanical-engineering", "Mechanical Engineering", "mechanical-engineering", "Technology", "10461G",
        "English Language, Physics, Chemistry and Mathematics (as for Agricultural & Environmental Engineering)",
        "5 O'Level subjects at one sitting or 6 at two sittings to include English Language, Physics, Chemistry and Mathematics with one or two of Biology, Agricultural Science, Further Mathematics, Technical Drawing, Economics, Geography, Metal Work and Wood Work",
        "2 'A' level passes in Physics and Mathematics plus UTME requirements. OND/HND at upper credit (65%) accepted to 200/300 level.",
        "Knowledge of Further Mathematics is an advantage for all Engineering courses.",
        {"utme": {"compulsory": ["Use of English", "Physics", "Chemistry", "Mathematics"]},
         "olevel": {"min_credits": 5, "max_sittings": 2, "min_grade": "C6", "compulsory": ["English Language", "Physics", "Chemistry", "Mathematics"],
                    "choose": [{"n": 1, "from": ["Biology", "Agricultural Science", "Further Mathematics", "Technical Drawing", "Economics", "Geography", "Metal Work", "Wood Work"]}],
                    "notes": "UI lists Mechanical Engineering requirements 'as in Agricultural & Environmental Engineering'."}},
        "UI's page states Mechanical Engineering requirements are 'as in Agric & Env. Engineering'; that row is used here."))
    add(ui_prog("ui-psychology", "Psychology", "psychology", "Social Science", "10479B",
        "English Language, Biology, Economics or Government and any other Social Sciences subject or Science",
        "5 O'Level subjects at one sitting or 6 at two sittings to include English Language, Mathematics, Biology and two other Social Sciences or Science subjects",
        "Two 'A' level passes including either Biology, Chemistry, Statistics, Government, Geography, Economics or Mathematics, or UTME requirements plus a Psychology diploma (Ibadan or Jos) or NRN certificate.",
        "",
        {"utme": {"compulsory": ["Use of English", "Biology"], "choose": [{"n": 1, "from": ["Economics", "Government"]}], "notes": "Fourth subject: any other Social Science or Science subject (UI)."},
         "olevel": {"min_credits": 5, "max_sittings": 2, "min_grade": "C6", "compulsory": ["English Language", "Mathematics", "Biology"], "notes": "UI: 5 subjects at one sitting or 6 at two sittings."}}))
    add(ui_prog("ui-statistics", "Statistics", "statistics", "Science", "10439D",
        "English Language, Mathematics and any of Biology, Chemistry, Physics, Further Mathematics or Geography",
        "5 O'Level subjects at one sitting or 6 at two sittings to include English Language, Mathematics and any three of Biology, Chemistry, Physics, Further Mathematics or Geography (Economics counts only as a 6th subject)",
        "Two 'A' level subjects to include Mathematics, or UI Professional Diploma in Statistics (plus five O'Level credits including English Language and Mathematics).",
        "Economics is not accepted as a Science subject.",
        {"utme": {"compulsory": ["Use of English", "Mathematics"], "choose": [{"n": 2, "from": ["Biology", "Chemistry", "Physics", "Further Mathematics", "Geography"]}],
                  "notes": "UI lists 'any of' these subjects; UTME candidates sit four subjects in total."},
         "olevel": {"min_credits": 5, "max_sittings": 2, "min_grade": "C6", "compulsory": ["English Language", "Mathematics"], "choose": [{"n": 3, "from": ["Biology", "Chemistry", "Physics", "Further Mathematics", "Geography"]}]}}))
    # Covenant University (2026 prospectus)
    for pid, name, course, utme_rules, ol_rules, summary in [
        ("cu-accounting", "Accounting", "accounting",
         {"compulsory": ["Use of English", "Mathematics", "Economics"], "choose": [{"n": 1, "from": ["Geography", "Government", "Principles of Accounts", "Commerce"], "label": "One of Geography, Government or a commercial subject (e.g. Accounts, Commerce)"}]},
         {"compulsory": ["English Language", "Mathematics", "Economics"], "choose": [{"n": 2, "from": ["Geography", "Government", "Financial Accounting", "Book Keeping", "Business Management", "Business Studies", "Commerce", "Insurance", "Marketing", "Office Practice", "Store Management", "Typewriting"]}], "min_grade": "C6",
          "notes": "Sitting rules are not stated in the extract used — confirm with Covenant University."},
         "UTME: English, Mathematics, Economics and one of Geography/Government or a commercial subject. O'Level: English, Mathematics, Economics and two others from Social Science or Commercial subjects. B.Sc. Accounting, four years (eight semesters)."),
        ("cu-mass-communication", "Mass Communication", "mass-communication",
         {"compulsory": ["Use of English", "Literature in English"], "choose": [{"n": 2, "from": ["Christian Religious Studies", "Fine Art", "History", "Igbo", "Islamic Studies", "Yoruba", "Geography", "Government", "Commerce"], "label": "Two of: CRS, Civic Education, Fine Art, History, Igbo, Islamic Studies, Yoruba, Geography, Government, Commerce"}]},
         {"compulsory": ["English Language", "Mathematics", "Literature in English"], "choose": [{"n": 2, "from": ["Christian Religious Studies", "Civic Education", "Fine Art", "History", "Igbo", "Islamic Studies", "Music", "Yoruba", "Geography", "Government", "Commerce"]}], "min_grade": "C6",
          "notes": "Sitting rules are not stated in the extract used — confirm with Covenant University."},
         "UTME: English, Literature in English and two from Arts/Social Science/Commerce. O'Level: English, Mathematics, Literature in English and two others. B.Sc. Mass Communication, four years (eight semesters)."),
    ]:
        P.append({"id": pid, "institution_id": CU, "course_id": course, "name": name, "faculty": None, "department": None, "jamb_code": None, "duration": "Four years (eight semesters)",
                  "qualification": f"B.Sc. {name}", "status": "published", "source_url": CU_SRC, "academic_session": "2026/2027", "verification_status": "institution_confirmation", "checked_at": CHECKED, "notes": CU_NOTE})
        R.append({"id": pid + "-utme", "scope": "institution", "programme_id": pid, "course_id": None, "route": "utme", "rules": {"utme": utme_rules, "olevel": ol_rules}, "summary": summary,
                  "status": "published", "source_url": CU_SRC, "academic_session": "2026/2027", "verification_status": "institution_confirmation", "checked_at": CHECKED, "notes": CU_NOTE})
    return P, R

JAMB_NEWS = "https://www.jamb.gov.ng/NewsDetail?id=12"
def key_dates():
    base = {"category": "JAMB", "status": "published", "institution_id": None, "checked_at": CHECKED}
    v = dict(base, academic_session="2027/2028", source_url=JAMB_NEWS, verification_status="verified", date_status="confirmed",
             notes="From JAMB's 'Important Dates to Note: 2027 UTME & DE Activity Schedule' (published 30 November 2026). Dates can change — recheck jamb.gov.ng.")
    rows = [
        dict(v, id="2027-utme-epin-sales", title="2027 UTME application document (ePIN) sales", start_date="2026-12-03", end_date="2027-01-15", details=None),
        dict(v, id="2027-utme-registration", title="2027 UTME registration", start_date="2026-12-07", end_date="2027-01-17", details="Close of registration: 17 January 2027."),
        dict(v, id="2027-mock-selection-close", title="Close of 2027 mock exam selection", start_date="2026-12-20", end_date="2026-12-20", details=None),
        dict(v, id="2027-mock-exam", title="2027 mock UTME (optional)", start_date="2027-02-20", end_date="2027-02-20", details=None),
        dict(v, id="2027-utme-exam", title="2027 UTME examination", start_date="2027-03-15", end_date="2027-03-25", details=None),
        dict(v, id="2027-de-sales", title="2027 Direct Entry application document sales", start_date="2027-01-18", end_date="2027-03-10", details=None),
        dict(v, id="2027-policy-meeting", title="2027 admissions policy meeting", start_date=None, end_date=None, date_status="not_announced",
             details="JAMB's schedule indicates June/July 2027; no exact date has been announced."),
        dict(base, id="2026-utme-exam", title="2026 UTME examination", academic_session="2026/2027", start_date="2026-04-16", end_date="2026-04-25", date_status="historical",
             source_url="https://devreporting.com/headlines/11451/2026-utme-jamb-commences-registration-announces-examination-dates/", verification_status="historical",
             details="Historical: past examination window as reported from JAMB's announcement.",
             notes="Historical information from a news report quoting JAMB's Registrar. Not current."),
    ]
    return rows

def sessions():
    return [
        {"id": "2025-2026", "label": "2025/2026", "phase": "historical", "notes": "Past admission cycle (2025 UTME).", "status": "published"},
        {"id": "2026-2027", "label": "2026/2027", "phase": "current", "notes": "Current admission cycle (2026 UTME, held April 2026).", "status": "published"},
        {"id": "2027-2028", "label": "2027/2028", "phase": "upcoming", "notes": "2027 UTME: 15–25 March 2027 (JAMB schedule).", "status": "published"},
    ]

def guides():
    G = []
    def g(section, id, title, body, scope="general", src=None, ver="awaiting", inst=None, sort=0):
        G.append({"id": id, "section": section, "title": title, "body": body, "scope": scope, "institution_id": inst, "sort": sort, "source_url": src,
                  "verification_status": ver, "checked_at": CHECKED, "status": "published"})
    g("jamb", "jamb-2027-schedule", "2027 UTME & Direct Entry schedule (official)",
      "JAMB has published the 2027 UTME and DE activity schedule:\n• ePIN sales: 3 December 2026 – 15 January 2027\n• UTME registration: 7 December 2026 – 17 January 2027\n• Close of mock exam selection: 20 December 2026\n• Mock exam: 20 February 2027\n• UTME: 15–25 March 2027\n• DE application document sales: 18 January – 10 March 2027\n• Policy meeting: June/July 2027 (exact date not announced)\n\nAlways confirm on jamb.gov.ng before acting — official schedules can change.",
      scope="official", src=JAMB_NEWS, ver="verified", sort=0)
    g("jamb", "jamb-registration-general", "How UTME registration works (general guidance)",
      "Registration is done through JAMB's official channels and accredited CBT centres. Before you go: decide your course and institution choices, check the UTME subject combination for your programme in JAMB's official brochure, and have your O'Level details ready if you already have results.\n\nFollow the step-by-step instructions JAMB publishes on jamb.gov.ng for the current year — requirements such as NIN or profile codes are set by JAMB and may change. Use only official channels and keep every receipt and registration slip.", sort=1)
    g("jamb", "jamb-subject-combination", "Choosing UTME subjects (general guidance)",
      "Every candidate takes Use of English plus three other subjects. The three must match what your programme requires — and institutions can add their own conditions on top of JAMB's general list.\n\nCheck both: (1) JAMB's official brochure (IBASS) for the programme, and (2) the institution's own requirement page. CampusPath shows institution records with their source and labels anything it hasn't verified.", sort=2)
    g("jamb", "olevel-general", "O'Level (WAEC/NECO/NABTEB) requirements (general guidance)",
      "Most degree programmes ask for credit passes (C6 or better) in five relevant subjects, including English Language and usually Mathematics. Many institutions allow two sittings; some programmes (often medicine-related) require one sitting.\n\nThe exact subjects, number of sittings and accepted examinations differ by institution and programme. Use the Requirements page to see what's on record, and confirm with the institution.", sort=3)
    g("jamb", "study-plan-general", "Building a study plan (general guidance)",
      "Work backwards from your exam date. Split your four subjects across the week, use the official syllabus as your checklist, and practise under timed conditions. Review mistakes weekly and keep at least one rest day.\n\nUse lawful practice resources and past questions from reputable sources. Avoid anyone offering 'expo', guaranteed scores or upgrades — these are scams and can lead to cancellation.", sort=4)
    g("jamb", "post-utme-general", "Post-UTME and screening (general guidance)",
      "After the UTME, many institutions run screening (a test, an O'Level screening or both). Dates, fees and formats are set by each institution and announced on its official portal. CampusPath only shows screening details when they're sourced — otherwise check the institution's portal directly.", sort=5)
    g("jamb", "results-admission-general", "Checking results and admission status (general guidance)",
      "Check UTME results and admission status only through JAMB's official portal and the institution's portal. If you are offered admission on JAMB CAPS, you will normally need to accept or reject it there before the institution's own processes continue. Don't pay anyone who promises to 'process' your admission.", sort=6)
    g("jamb", "de-general", "Direct Entry (general guidance)",
      "Direct Entry admits candidates with qualifications such as A-levels, IJMB, JUPEB, ND/HND or NCE, usually into 200 level. Accepted qualifications and grades vary by institution and programme — check the programme record and the institution's official requirements.", sort=7)
    g("jamb", "cutoff-2026", "2026 minimum admissible scores",
      "At the 2026 policy meeting (11 May 2026), JAMB announced minimum admissible scores of 150 for universities, 150 for colleges of nursing and 100 for polytechnics, for the 2026/2027 admission cycle. Institutions may set higher cut-offs for their programmes.\n\nThis applies to the 2026/2027 cycle only and is not a 2027 figure.",
      scope="official", src="https://twitter.com/JAMBHQ/status/2053818992930824688", ver="awaiting", sort=8)
    LIFE = [
        ("clearance", "Clearance", "After accepting admission, institutions run clearance to confirm your documents. Typical items include your admission letter, JAMB result and admission slips, O'Level result(s), birth certificate or age declaration, passport photographs and a local government identification letter — but every institution publishes its own list and timeline. Follow your institution's official instructions exactly and keep copies of everything."),
        ("registration", "Registration and fees", "Pay fees only through the official channels your institution announces on its portal. Keep receipts, screenshots and payment references. Beware of unofficial accounts and 'agents'."),
        ("accommodation", "Accommodation", "Hostel allocation, private accommodation rules and costs differ by institution and are not something CampusPath guesses. Check the official portal and student affairs for on-campus allocation, inspect off-campus housing in person, and never pay a stranger before seeing a property and a valid agreement."),
        ("orientation", "Orientation", "Attend orientation — it's where you learn campus rules, key offices and support services. Note down the contacts for your faculty officer, level adviser and student affairs."),
        ("course-registration", "Course registration", "Register your courses within the official window using your department's approved course list. Confirm compulsory and elective courses with your level adviser and print or save your course form."),
        ("navigation", "Finding your way around campus", "Learn the routes to your faculty, library, health centre and hostel in your first week. Walk them in daylight first and save important locations on your phone."),
        ("support", "Student support services", "Most institutions have a health centre, counselling unit, student affairs and a library. Find out where they are and how to reach them early — before you need them."),
        ("study-habits", "Study habits", "Attend classes, take your own notes and review them the same week. Form or join a study group, and start assignments early. Ask lecturers and seniors for course outlines and recommended texts."),
        ("time-management", "Time management", "Use a weekly timetable that includes lectures, study blocks, rest, faith or community activities and errands. Put deadlines into CampusPath reminders as soon as you get them."),
        ("safety", "Safety awareness", "Keep emergency contacts on your phone, move in groups at night, secure your valuables and be cautious with new contacts online and offline. Learn your institution's security office contact."),
        ("communities", "Joining academic communities", "Departmental associations, faculty clubs, tech or debate societies and volunteering groups help you learn and build friendships. Join officially recognised groups and avoid anything secretive or coercive."),
    ]
    for i, (id, title, body) in enumerate(LIFE):
        g("life", "life-" + id, title, body, sort=i)
    g("institution", "unilorin-general-requirements", "University of Ilorin — general admission requirements",
      "University of Ilorin publishes these general requirements: candidates must sit the current UTME and choose Unilorin as first choice, and must have credits at SSCE, GCE, NECO, NABTEB or an approved equivalent in at least five subjects including English Language and four other subjects specified by each faculty, obtained in not more than two sittings. For Medicine and Surgery (MBBS), Nursing Science and Physiotherapy, the five credits (including Mathematics and English) must be obtained at one sitting.",
      scope="institution", src="https://www.unilorin.edu.ng/admissions_/undergraduate/general-requirements/", ver="institution_confirmation", inst="university-of-ilorin", sort=0)
    return G

def resources():
    R = []
    def r(id, course, topic, title, provider, url, level, fmt, cost, notes=None):
        R.append({"id": id, "course_id": course, "topic": topic, "title": title, "provider": provider, "url": url, "level": level, "format": fmt, "language": "English",
                  "cost_status": cost, "status": "published", "checked_at": CHECKED, "notes": notes})
    r("cs50x", "computer-science", "Programming foundations", "CS50x: Introduction to Computer Science", "Harvard University", "https://cs50.harvard.edu/x/", "beginner", "Video course", "free_verified", "Course page states it is free via OpenCourseWare (checked 22 Dec 2026). Certificates may cost extra.")
    r("freecodecamp", "computer-science", "Web development", "freeCodeCamp curriculum", "freeCodeCamp", "https://www.freecodecamp.org/", "beginner", "Interactive course", "free_verified", "Site describes itself as free (checked 22 Dec 2026).")
    r("w3schools", "computer-science", "Web development", "W3Schools tutorials", "W3Schools", "https://www.w3schools.com/", "beginner", "Tutorials", "free_verified", "Site states free online tutorials (checked 22 Dec 2026). Some paid extras exist.")
    r("mit-ocw", None, "General", "MIT OpenCourseWare", "MIT", "https://ocw.mit.edu/", "intermediate", "Course materials", "free_verified", "Site states free online course materials (checked 22 Dec 2026).")
    r("mdn-learn", "computer-science", "Web development", "MDN Learn web development", "Mozilla", "https://developer.mozilla.org/en-US/docs/Learn", "beginner", "Guides", "unverified")
    r("khan-math", None, "Mathematics", "Khan Academy — Math", "Khan Academy", "https://www.khanacademy.org/math", "beginner", "Video + practice", "unverified")
    for id, course, topic, title, slug in [
        ("openstax-biology", "medicine-and-surgery", "Biology", "Biology 2e", "biology-2e"),
        ("openstax-chemistry", "pharmacy", "Chemistry", "Chemistry 2e", "chemistry-2e"),
        ("openstax-physics", "mechanical-engineering", "Physics", "College Physics 2e", "college-physics-2e"),
        ("openstax-calculus", "computer-science", "Mathematics", "Calculus Volume 1", "calculus-volume-1"),
        ("openstax-economics", "economics", "Economics", "Principles of Economics 3e", "principles-economics-3e"),
        ("openstax-accounting", "accounting", "Accounting", "Principles of Accounting, Volume 1: Financial Accounting", "principles-financial-accounting"),
        ("openstax-psychology", "psychology", "Psychology", "Psychology 2e", "psychology-2e"),
    ]:
        r(id, course, topic, title, "OpenStax", f"https://openstax.org/details/books/{slug}", "beginner", "Textbook", "free_verified", "OpenStax states its textbooks are free (checked 22 Dec 2026).")
    # Same OpenStax books reused for related courses
    r("openstax-biology-nursing", "nursing-science", "Biology", "Biology 2e", "OpenStax", "https://openstax.org/details/books/biology-2e", "beginner", "Textbook", "free_verified", "OpenStax states its textbooks are free (checked 22 Dec 2026).")
    r("openstax-chemistry-med", "medicine-and-surgery", "Chemistry", "Chemistry 2e", "OpenStax", "https://openstax.org/details/books/chemistry-2e", "beginner", "Textbook", "free_verified", "OpenStax states its textbooks are free (checked 22 Dec 2026).")
    r("openstax-calculus-stat", "statistics", "Mathematics", "Calculus Volume 1", "OpenStax", "https://openstax.org/details/books/calculus-volume-1", "beginner", "Textbook", "free_verified", "OpenStax states its textbooks are free (checked 22 Dec 2026).")
    return R

ROADMAPS = {
    "computer-science": [
        ("1. Before university", "Computer fundamentals", "How computers store data, files and folders, operating systems, typing speed.", "Organise your files, learn keyboard shortcuts, practise touch typing 15 minutes a day.", []),
        ("1. Before university", "Problem solving", "Break problems into steps, write simple algorithms in plain English or flowcharts.", "Solve one logic puzzle a day and write the steps down.", []),
        ("1. Before university", "Mathematics refresh", "Algebra, functions, basic statistics and an introduction to logic and sets.", "Work through weekly practice sets.", ["khan-math", "openstax-calculus"]),
        ("1. Before university", "Programming foundations", "Variables, conditions, loops, functions using Python or C.", "Build a tiny calculator and a quiz game.", ["cs50x"]),
        ("2. First year", "Algorithms and data structures", "Arrays, lists, searching and sorting, complexity basics.", "Implement linear and binary search and two sorting algorithms.", ["cs50x"]),
        ("2. First year", "Web development basics", "HTML, CSS and a little JavaScript.", "Build and publish a one-page personal site.", ["freecodecamp", "mdn-learn", "w3schools"]),
        ("2. First year", "Databases", "Tables, keys and basic SQL queries.", "Design a small database for a class timetable.", ["cs50x", "w3schools"]),
        ("3. Beyond", "Version control and projects", "Git basics, reading documentation, collaborating.", "Put a project on a public repository and write a README.", ["mit-ocw"]),
    ],
    "medicine-and-surgery": [
        ("1. Before university", "Biology foundations", "Cells, tissues, human body systems.", "Draw and label body systems from memory.", ["openstax-biology"]),
        ("1. Before university", "Chemistry foundations", "Atoms, bonding, reactions, organic basics.", "Practise balancing equations weekly.", ["openstax-chemistry-med"]),
        ("1. Before university", "Study discipline", "Spaced repetition, active recall, long reading sessions.", "Build a daily 2-hour study routine.", []),
        ("2. First year", "Physics and maths for life sciences", "Units, measurement, basic statistics.", "Review O'Level physics topics.", ["khan-math"]),
        ("2. First year", "Communication and ethics", "Respectful communication and basic professional ethics.", "Volunteer or shadow in a community health setting where allowed.", []),
    ],
    "nursing-science": [
        ("1. Before university", "Human biology", "Body systems and how they work together.", "Make one-page summaries per system.", ["openstax-biology-nursing"]),
        ("1. Before university", "Basic chemistry and maths", "Units, conversions and simple calculations.", "Practise unit conversions daily.", ["khan-math"]),
        ("2. First year", "Caring and communication", "Empathy, listening, professional conduct.", "Volunteer in community or faith-based care activities.", []),
        ("2. First year", "Study habits", "Spaced repetition and active recall.", "Keep a weekly review schedule.", []),
    ],
    "pharmacy": [
        ("1. Before university", "Chemistry foundations", "Bonding, reactions, organic chemistry basics.", "Practise naming organic compounds.", ["openstax-chemistry"]),
        ("1. Before university", "Biology foundations", "Cells and body systems.", "Summarise each topic in your own words.", ["openstax-biology"]),
        ("2. First year", "Mathematics and calculations", "Ratios, concentrations and dosing-style calculations.", "Do weekly calculation drills.", ["khan-math"]),
        ("2. First year", "Laboratory safety", "Basic lab rules and safe handling.", "Read your department's lab safety guide when issued.", []),
    ],
    "law": [
        ("1. Before university", "Reading and writing", "Read long texts closely and write clear arguments.", "Write a 300-word argument weekly on a current issue.", []),
        ("1. Before university", "Civics and government", "How the constitution and arms of government work.", "Read and summarise a section of the constitution.", []),
        ("2. First year", "Legal methods", "Sources of law, case reading, citations.", "Brief one case per week.", []),
        ("2. First year", "Debate and public speaking", "Structuring arguments and speaking clearly.", "Join a moot or debate society.", []),
        ("3. Beyond", "Research skills", "Using a law library and databases.", "Learn your faculty library's resources.", []),
    ],
    "economics": [
        ("1. Before university", "Mathematics refresh", "Algebra, graphs and functions.", "Plot simple supply and demand curves.", ["khan-math"]),
        ("1. Before university", "Economic principles", "Scarcity, markets, supply and demand.", "Explain a recent price change using supply and demand.", ["openstax-economics"]),
        ("2. First year", "Statistics and data", "Averages, spread, charts.", "Analyse a small dataset in a spreadsheet.", []),
        ("2. First year", "Current affairs", "Inflation, exchange rates, government budgets.", "Follow economic news weekly and summarise.", []),
    ],
    "accounting": [
        ("1. Before university", "Bookkeeping basics", "Double entry, ledgers, trial balance.", "Record a month of personal spending as double entry.", ["openstax-accounting"]),
        ("1. Before university", "Spreadsheet skills", "Formulas, tables and charts.", "Build a simple budget sheet.", []),
        ("2. First year", "Financial statements", "Income statement and balance sheet.", "Read a published annual report.", ["openstax-accounting"]),
        ("2. First year", "Business mathematics", "Percentages, interest, depreciation.", "Weekly calculation practice.", ["khan-math"]),
    ],
    "mechanical-engineering": [
        ("1. Before university", "Mathematics", "Algebra, trigonometry, intro calculus.", "Daily problem sets.", ["khan-math", "openstax-calculus"]),
        ("1. Before university", "Physics", "Mechanics, energy, heat.", "Solve past O'Level physics questions by topic.", ["openstax-physics"]),
        ("2. First year", "Technical drawing", "Projections, dimensions, sketching.", "Sketch everyday objects in orthographic views.", []),
        ("2. First year", "Workshop safety and tools", "Safe use of basic tools.", "Read your workshop safety rules when issued.", []),
        ("3. Beyond", "CAD and programming", "Intro CAD and simple scripting for calculations.", "Model a simple part in CAD.", ["mit-ocw"]),
    ],
    "mass-communication": [
        ("1. Before university", "Writing", "News writing, clarity and grammar.", "Write a short news story weekly.", []),
        ("1. Before university", "Media literacy", "Fact-checking and sources.", "Verify one viral claim weekly using reliable sources.", []),
        ("2. First year", "Audio and video basics", "Recording and simple editing.", "Produce a 1-minute phone video story.", []),
        ("2. First year", "Media law and ethics", "Accuracy, fairness and privacy.", "Study your department's ethics guidance.", []),
    ],
    "psychology": [
        ("1. Before university", "Intro to psychology", "Key areas and research methods.", "Read one chapter a week.", ["openstax-psychology"]),
        ("1. Before university", "Biology for psychology", "Nervous system basics.", "Summarise brain structures.", ["openstax-biology"]),
        ("2. First year", "Statistics", "Descriptive stats and simple tests.", "Analyse a small survey dataset.", ["khan-math"]),
        ("2. First year", "Ethics in research", "Consent and confidentiality.", "Read an ethics code summary.", []),
    ],
    "architecture": [
        ("1. Before university", "Freehand drawing", "Perspective, proportion and shading.", "Sketch a building every day.", []),
        ("1. Before university", "Mathematics and physics", "Geometry, trigonometry, forces.", "Weekly practice.", ["khan-math"]),
        ("2. First year", "Design studio habits", "Iteration, critique, model making.", "Build a simple card model of a room.", []),
        ("3. Beyond", "CAD and visualisation", "2D drafting then 3D modelling.", "Draft your bedroom plan to scale.", []),
    ],
    "statistics": [
        ("1. Before university", "Algebra and functions", "Core algebra and graphs.", "Daily practice.", ["khan-math", "openstax-calculus-stat"]),
        ("1. Before university", "Probability basics", "Counting, events, probability rules.", "Simulate coin and dice experiments.", ["khan-math"]),
        ("2. First year", "Data handling", "Spreadsheets, then R or Python.", "Clean and summarise a public dataset.", []),
    ],
}
def roadmap():
    rows = []
    for cid, steps in ROADMAPS.items():
        for i, (phase, title, desc, practice, res) in enumerate(steps):
            rows.append({"id": f"{cid}-step-{i+1}", "course_id": cid, "phase": phase, "sort": i, "title": title, "description": desc, "practice": practice, "resource_ids": res, "status": "published"})
    return rows

STARTER = {
    "Documents and money": [("JAMB result slip and registration slip", "essential"), ("O'Level result(s) and scratch cards/verification details as required", "essential"), ("Admission letter (when issued)", "essential"), ("Birth certificate or age declaration", "essential"), ("Local government identification letter (if your institution asks)", "recommended"), ("Passport photographs", "essential"), ("Copies of all documents in a waterproof folder", "recommended"), ("Bank account / debit card for school payments", "recommended"), ("Emergency cash kept safely", "recommended")],
    "Bathroom and hygiene": [("Bucket and bowl", "essential"), ("Towels", "essential"), ("Toothbrush and toothpaste", "essential"), ("Soap, sponge and body wash", "essential"), ("Slippers for bathroom use", "essential"), ("Toilet roll", "essential"), ("Laundry detergent", "recommended"), ("Deodorant and personal care items", "recommended")],
    "Bedding and room": [("Mattress (check hostel rules first)", "recommended"), ("Bedsheets and pillowcases", "essential"), ("Pillow", "essential"), ("Mosquito net", "essential"), ("Padlock(s) for locker and door", "essential"), ("Hangers", "recommended"), ("Small storage box", "optional"), ("Doormat", "optional")],
    "Kitchen and food": [("Plates, cup and cutlery", "essential"), ("Flask or water bottle", "recommended"), ("Food flask", "optional"), ("Small cooking pot (only where cooking is allowed)", "optional"), ("Foodstuff for the first weeks", "recommended"), ("Food storage containers", "recommended")],
    "Clothes": [("Everyday clothes for lectures", "essential"), ("Formal outfit for matriculation/events", "recommended"), ("Comfortable shoes", "essential"), ("Sleepwear", "recommended"), ("Sweater or jacket", "optional"), ("Clothes for sports/exercise", "optional")],
    "Tech for a student": [("Phone and charger", "essential"), ("Power bank", "recommended"), ("Earphones", "recommended"), ("USB flash drive", "recommended"), ("Laptop (see the Tech planner for your course)", "recommended")],
    "Stationery": [("Notebooks", "essential"), ("Pens and pencils", "essential"), ("Ruler, eraser and sharpener", "recommended"), ("Scientific calculator", "recommended"), ("File folders", "recommended"), ("Highlighters", "optional")],
    "Health": [("Small first-aid kit (plasters, bandage, antiseptic)", "recommended"), ("Copies of medical records or allergy information you already have", "recommended"), ("Health insurance or clinic registration details, if your institution provides them", "recommended"), ("Any medicines a qualified clinician has prescribed for you", "recommended"), ("Hand sanitiser", "optional")],
    "Electrical and power": [("Extension box with surge protection", "essential"), ("Rechargeable lamp or torch", "recommended"), ("Rechargeable fan (where allowed)", "optional"), ("Spare charging cables", "optional")],
    "Personal and daily": [("Backpack for lectures", "essential"), ("Umbrella", "recommended"), ("Wristwatch or reliable phone alarm", "recommended"), ("Small mirror and grooming kit", "optional"), ("Religious or personal items you use", "optional"), ("Emergency contact list", "essential")],
}
COURSE_CL = {
    "computer-science": [("Tech for a student", "Laptop that meets the CS minimum specification", "essential"), ("Tech for a student", "External drive or cloud backup", "recommended"), ("Tech for a student", "Mouse", "optional"), ("Electrical and power", "UPS or surge protector for your laptop", "recommended")],
    "mechanical-engineering": [("Stationery", "Engineering drawing set", "essential"), ("Stationery", "Scientific calculator (check exam-approved models)", "essential"), ("Clothes", "Workshop overall and safety boots (confirm department requirements)", "recommended")],
    "architecture": [("Stationery", "Drawing board and T-square", "essential"), ("Stationery", "Technical pens, scale rule and set squares", "essential"), ("Stationery", "Model-making materials (card, cutter, glue)", "recommended")],
    "medicine-and-surgery": [("Clothes", "Laboratory coat (confirm department specification)", "recommended"), ("Stationery", "Anatomy atlas or recommended text (ask your department first)", "optional")],
    "nursing-science": [("Clothes", "Laboratory coat or uniform (confirm department specification)", "recommended"), ("Personal and daily", "Wristwatch with a second hand", "recommended")],
    "pharmacy": [("Clothes", "Laboratory coat (confirm department specification)", "recommended"), ("Stationery", "Scientific calculator", "essential")],
    "law": [("Stationery", "Large notebooks for case notes", "recommended"), ("Clothes", "Formal outfit for moots and events", "recommended")],
    "accounting": [("Stationery", "Calculator", "essential")],
    "economics": [("Stationery", "Scientific calculator", "recommended")],
    "statistics": [("Stationery", "Scientific calculator", "essential")],
    "mass-communication": [("Tech for a student", "Headphones for audio editing", "recommended")],
    "psychology": [],
}
def checklist():
    rows = []
    for cat, items in STARTER.items():
        for i, (t, p) in enumerate(items):
            rows.append({"id": "starter-" + slugify(cat) + "-" + str(i + 1), "scope": "starter", "course_id": None, "institution_id": None, "category": cat, "title": t, "priority": p,
                         "note": "CampusPath starter set (editable). Health items are general packing reminders, not medical advice." if cat == "Health" else None,
                         "sort": i, "source_url": None, "status": "published"})
    for cid, items in COURSE_CL.items():
        for i, (cat, t, p) in enumerate(items):
            rows.append({"id": f"course-{cid}-{i+1}", "scope": "course", "course_id": cid, "institution_id": None, "category": cat, "title": t, "priority": p, "note": "Course-specific addition (general guidance).", "sort": 100 + i, "source_url": None, "status": "published"})
    return rows

def main():
    inst = institutions()
    cs, al = courses()
    P, R = programmes()
    out = ["-- CampusPath seed (generated by supabase/seed/generate_seed.py). Idempotent upserts.\n"
           "-- Every record carries source_url / academic_session / verification_status / checked_at where applicable.\n\n"]
    for i in range(0, len(inst), 60):
        out.append(ins("institutions", inst[i:i + 60]))
    out.append("update public.institutions set admission_pathways = 'UTME and Direct Entry (see programme records). General requirements published by the university are listed under Guidance on this page.' where id = 'university-of-ilorin';\n\n")
    out.append(ins("courses", cs)); out.append(ins("course_aliases", al)); out.append(ins("academic_sessions", sessions()))
    out.append(ins("programmes", P)); out.append(ins("requirement_sets", R)); out.append(ins("key_dates", key_dates()))
    out.append(ins("resources", resources())); out.append(ins("roadmap_steps", roadmap())); out.append(ins("checklist_templates", checklist()))
    out.append(ins("guide_articles", guides()))
    open(OUT, "w").write("".join(out))
    print("wrote", OUT, "institutions", len(inst), "programmes", len(P), "requirement_sets", len(R))

if __name__ == "__main__":
    main()
