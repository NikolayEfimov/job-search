export const roles = [
  [
    "Machine learning",
    /\b(?:machine learning|ml engineer|ai engineer|research scientist|deep learning|applied scientist|mlops|ai research)\b/i,
  ],
  [
    "Data & analytics",
    /\b(?:data (?:analyst|engineer|scientist|science|analytics|platform)|analytics|business intelligence|bi analyst|quantitative)\b/i,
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
    /\b(staff|principal|lead|distinguished|head of|director|vp)\b/i.test(title)
  )
    return "Lead / staff";
  if (/\b(senior|sr|iii)\b/i.test(title)) return "Senior";
  return "";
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
    level: level(clean.slice(0, 230)),
    skills: hits.map((x) => x[0]).slice(0, 35),
  };
}
export function rank(jobs, p) {
  const wanted = new Set(p.skills),
    rows = [];
  const place = p.place.trim().toLowerCase();
  const word = p.word.trim().toLowerCase();
  for (const j of jobs) {
    if (p.remote && !/\bremote\b/i.test(j.location)) continue;
    if (place && !j.location.toLowerCase().includes(place)) continue;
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
    if (p.role && !same && !adjacent && (field || hits.length < 2)) continue;
    if (!same && !hits.length) continue;
    const strong =
      !otherStack &&
      !far &&
      !diff &&
      !j.absent &&
      ((same && hits.length >= 2) ||
        (adjacent && hits.length >= 3 && named.length > 0) ||
        (!p.role && hits.length >= 4 && hits.length >= j.skills.length * 0.5));
    const medium =
      !far &&
      !j.absent &&
      (same || (adjacent && hits.length >= 2) || hits.length >= 3);
    rows.push({
      ...j,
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
