import { locationFilter } from "./places.mjs";

export const roles = [
  [
    "Machine learning",
    /\b(?:machine learning|ml engineer|ai engineer|research scientist|deep learning|applied scientist|mlops|ai research)\b/i,
  ],
  [
    "Quantitative research & trading",
    /\b(?:quantitative (?:analyst|research|researcher|trader|developer)|quant (?:analyst|research(?:er)?|trader|developer)|algorithmic trading)\b/i,
  ],
  ["Data science", /\bdata (?:scientist|science)\b/i],
  [
    "Data engineering",
    /\b(?:data (?:engineer(?:ing)?|platform)|analytics engineer(?:ing)?|etl developer)\b/i,
  ],
  [
    "Data analysis & BI",
    /\b(?:data (?:analyst|analytics)|(?:product|marketing|growth|revenue|performance|business intelligence|bi) analyst|business intelligence|analytics specialist|analyst,? (?:data|analytics)|analytics)\b/i,
  ],
  [
    "Security",
    /\b(?:security engineer|information security|cybersecurity|application security|security analyst)\b/i,
  ],
  [
    "Mobile",
    /\b(?:android|ios|mobile (?:software |app )?(?:developer|engineer))\b/i,
  ],
  ["Frontend", /\b(?:front[ -]?end|web developer|ui engineer)\b/i],
  ["Full stack", /\bfull[ -]?stack\b/i],
  [
    "Backend",
    /\b(?:back[ -]?end|server[ -]?side|java developer|java engineer|api engineer|distributed systems)\b/i,
  ],
  [
    "Cloud & infrastructure",
    /\b(?:platform engineer|developer platform|infra(?:structure)?|devops|cloud engineer|site reliability|sre|systems engineer)\b/i,
  ],
  [
    "QA & testing",
    /\b(?:sdet|qa|quality assurance|quality engineer|test engineer|test automation)\b/i,
  ],
  [
    "Design & research",
    /\b(?:designer|product design|design lead|ux research(?:er)?|user research|design systems|graphic design|brand design)\b/i,
  ],
  [
    "Marketing",
    /\b(?:marketing|growth lead|growth manager|content strategist|copywriter|demand generation|seo|communications manager|public relations|social media|brand manager)\b/i,
  ],
  [
    "Product management",
    /\b(?:product (?:manager|management|owner|lead)|head of product|director of product|vp product)\b/i,
  ],
  [
    "Project & program",
    /\b(?:project|program|programme) (?:manager|management|lead|director)\b/i,
  ],
  [
    "Engineering leadership",
    /\b(?:engineering manager|(?:director|head|vp) of engineering|cto|engineering director)\b/i,
  ],
  [
    "Customer success & support",
    /\b(?:customer success|customer support|technical support|support engineer|customer service|implementation manager|client success|customer experience)\b/i,
  ],
  [
    "Sales & partnerships",
    /\b(?:account (?:executive|manager|management)|sales|solutions engineer|business development|bdr|sdr|partnerships|go.to.market|gtm)\b/i,
  ],
  [
    "People & recruiting",
    /\b(?:recruiter|recruiting|human resources|people operations|people partner|talent acquisition|hrbp|hr manager|talent partner)\b/i,
  ],
  [
    "Risk & compliance",
    /\b(?:risk|compliance|anti.money laundering|kyc|fraud|underwriting|aml)\b/i,
  ],
  [
    "Finance & accounting",
    /\b(?:accountant|accounting|finance|financial analyst|financial controller|payroll|treasury|tax manager|fp&a)\b/i,
  ],
  ["Legal", /\b(?:legal|counsel|lawyer|attorney|paralegal)\b/i],
  [
    "Operations",
    /\b(?:operations|supply chain|logistics|procurement|business analyst|office manager|executive assistant)\b/i,
  ],
  [
    "Software engineering",
    /\b(?:(?:product|software|systems|application|integration|founding) (?:development )?(?:engineer|developer)|software engineering|programmer|swe|developer)\b/i,
  ],
];
const tech = new Set([
  "Backend",
  "Frontend",
  "Full stack",
  "Software engineering",
  "Cloud & infrastructure",
  "Mobile",
  "Machine learning",
  "Security",
  "QA & testing",
]);
export function family(title) {
  // A department following a leadership title is not the occupation.
  if (
    /\b(?:engineering manager|(?:director|head|vp) of engineering|engineering director)\b/i.test(
      title,
    )
  )
    return "Engineering leadership";
  if (/\bproduct (?:manager|lead)\b/i.test(title)) return "Product management";
  return roles.find(([, regex]) => regex.test(title))?.[0] || "";
}
export function level(title) {
  if (
    /\b(intern(ship)?|junior|jr|new grad(?:uate)?|early career|apprentice|entry.level)\b/i.test(
      title,
    )
  )
    return "Early career";
  if (
    /\b(staff|principal|lead|distinguished|head of|director|vp|manager(?=,))\b/i.test(
      title,
    )
  )
    return "Lead / staff";
  if (/\b(senior|sr|iii)\b/i.test(title)) return "Senior";
  if (
    /\b(mid(?:[ -]?level)?|intermediate|middle|(?:engineer|developer|swe|sde) (?:ii|2))\b/i.test(
      title,
    )
  )
    return "Mid-level";
  return "";
}

function profileLevel(text, candidate) {
  if (!candidate) return "";
  const [role, pos] = candidate;
  const pattern = roles.find(([name]) => name === role)[1];
  const end = pos + text.slice(pos).match(pattern)[0].length;
  // Look for a modifier attached to the title, not a colleague in the summary.
  const before = text.slice(Math.max(0, pos - 65), pos);
  const modifier = before.match(
    /\b(?:senior|sr|junior|jr|mid(?:[ -]?level)?|staff|principal|lead|distinguished|head of|director(?: of)?|vp(?: of)?|entry.level|early career|new grad(?:uate)?|intermediate)(?:[\s.,:/()–—-]+(?:software|product|technical|engineer|engineering|application|full.stack|web|associate|of|java|python|kotlin|go|golang|rust|javascript|typescript|react|ux|ui|digital|visual|brand|platform)){0,3}[\s.,:/()–—-]*$/i,
  );
  if (modifier) return level(modifier[0]);
  const after = text
    .slice(end, end + 42)
    .match(
      /^(?:[ -]+(?:engineer|developer|analyst|manager|designer|researcher|specialist)){0,2}[\s.,:/()–—-]+(senior|sr|junior|jr|mid(?:[ -]?level)?|lead|staff|principal|intern(?:ship)?|iii|ii|2)\b/i,
    );
  return level(text.slice(pos, end) + (after?.[0] || ""));
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function profile(text, vocabulary) {
  const clean = text.replace(/\s+/gu, " ").trim();
  const candidates = roles
    .map(([role, r]) => [role, clean.search(r)])
    .filter((x) => x[1] !== -1)
    .sort((a, b) => a[1] - b[1]);
  // A title such as “Software Engineer, Backend” has a more specific focus.
  if (
    candidates[0]?.[0] === "Software engineering" &&
    candidates[1] &&
    candidates[1][1] - candidates[0][1] < 28 &&
    tech.has(candidates[1][0])
  )
    candidates.shift();
  const hits = [];
  for (const [skill, aliases] of Object.entries(vocabulary)) {
    const rx = new RegExp(
      "(?<![\\w+#])(?:" +
        [skill, ...aliases].map(escape).join("|") +
        ")(?![\\w+#])",
      "gi",
    );
    const matches = Array.from(clean.matchAll(rx)).filter(
      (x) =>
        skill !== "Go" ||
        /^golang$/i.test(x[0]) ||
        (x[0] === "Go" &&
          !/^[ -](?:to|live|beyond|the|for)\b/i.test(clean.slice(x.index + 2))),
    );
    if (matches.length) hits.push([skill, matches.length, matches[0].index]);
  }
  hits.sort((a, b) => b[1] - a[1] || a[2] - b[2]);
  return {
    role: candidates[0]?.[0] || "",
    level: profileLevel(clean, candidates[0]),
    skills: hits.map((x) => x[0]).slice(0, 35),
  };
}
export function rank(jobs, p) {
  const wanted = new Set(p.skills),
    rows = [];
  const place = p.place.trim();
  const matchesPlace = locationFilter(place);
  const word = p.word.trim().toLowerCase();
  for (const j of jobs) {
    if (p.workplace && p.workplace !== j.workplace) continue;
    const matchedPlace = place
      ? [j.location, ...(j.alternatives || [])].find(matchesPlace)
      : j.location;
    if (place && !matchedPlace) continue;
    if (word && !(j.company + " " + j.title).toLowerCase().includes(word))
      continue;
    const field = family(j.title),
      tier = level(j.title);
    const same = !!p.role && p.role === field;
    const adjacent =
      tech.has(p.role) &&
      tech.has(field) &&
      (p.role === "Software engineering" ||
        field === "Software engineering" ||
        ([p.role, field].includes("Full stack") &&
          [p.role, field].some((x) => ["Backend", "Frontend"].includes(x))));
    const hits = j.skills.filter((s) => wanted.has(s));
    const named = hits.filter((s) =>
      new RegExp("(?<![\\w+#])" + escape(s) + "(?![\\w+#])", "i").test(j.title),
    );
    const diff = Boolean(p.level && tier && p.level !== tier);
    const titleLanguages = j.skills.filter(
      (s) =>
        [
          "Java",
          "Kotlin",
          "Python",
          "Go",
          "C++",
          "C#",
          "JavaScript",
          "TypeScript",
          "React",
          "Ruby",
          "Rust",
          "Scala",
          "PHP",
          "Swift",
        ].includes(s) &&
        new RegExp("(?<![\\w+#])" + escape(s) + "(?![\\w+#])", "i").test(
          j.title,
        ),
    );
    const otherStack =
      titleLanguages.length > 0 && !titleLanguages.some((s) => wanted.has(s));
    const far = diff && [tier, p.level].includes("Early career");
    // Shared tools alone (e.g. SQL and Python) do not establish an occupation.
    if (p.role && !same && !adjacent) continue;
    if (!same && !hits.length) continue;
    const meaningful = hits.filter((s) => !["Testing", "Agile"].includes(s));
    const strong =
      !otherStack &&
      !diff &&
      !j.absent &&
      same &&
      !(p.level === "Early career" && !tier) &&
      meaningful.length >= 2 &&
      (meaningful.length >= 3 ||
        named.length > 0 ||
        hits.length * 2 >= j.skills.length);
    const medium =
      !far &&
      !j.absent &&
      ((same && hits.length > 0) ||
        (adjacent && hits.length >= 2) ||
        hits.length >= 3);
    rows.push({
      ...j,
      matchedPlace,
      hits,
      missing: j.skills.filter((s) => !wanted.has(s)),
      field,
      tier,
      diff,
      same,
      otherStack,
      group: strong ? "Strong" : medium ? "Medium" : "Low",
      score:
        (strong ? 300 : medium ? 150 : 0) +
        (same ? 28 : adjacent ? 12 : 0) +
        Math.min(10, hits.length) * 4 +
        Math.round((20 * hits.length) / Math.max(1, j.skills.length)) +
        Math.min(3, named.length) * 6 +
        (p.level && tier === p.level ? 10 : diff ? -12 : 0),
    });
  }
  return rows.sort(
    (a, b) =>
      b.score - a.score ||
      b.date.localeCompare(a.date) ||
      a.company.localeCompare(b.company),
  );
}
