import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { profile, rank } from "./jobshare/static/rank.mjs";
const vocabulary = JSON.parse(
  readFileSync(new URL("./jobshare/skills.json", import.meta.url)),
);
const jobs = [
  [
    "Staff Backend Engineer (Python)",
    ["Python", "Kubernetes", "AWS"],
    "Amsterdam",
  ],
  [
    "Senior Backend Engineer (Java)",
    ["Java", "Spring", "AWS"],
    "Berlin · Remote",
  ],
  ["Product Designer", ["Figma", "UX", "Prototyping"], "Remote · Europe"],
  ["Junior Backend Engineer", ["Java", "AWS"], "London"],
  ["Senior Product Marketing Manager", ["Product marketing", "SEO"], "London"],
].map(([title, skills, location], i) => ({
  title,
  skills,
  location,
  workplace: i === 1 ? "Remote" : "Hybrid",
  date: "",
  url: String(i),
  company: "Example",
}));
function match(cv, extras = {}) {
  return rank(jobs, {
    ...profile(cv, vocabulary),
    word: "",
    place: "",
    ...extras,
  });
}

test("recognizes skill boundaries and aliases", () => {
  const cv = profile(
    "Senior Software Engineer, Backend, JavaScript C++ C# Spring Boot k8s go to market",
    vocabulary,
  );
  assert.equal(cv.role, "Backend");
  assert.equal(cv.level, "Senior");
  assert.deepEqual(cv.skills, [
    "JavaScript",
    "C++",
    "C#",
    "Spring",
    "Kubernetes",
  ]);
});
test("orders by role and skills and distinguishes title requirements", () => {
  const cv = "Senior Backend Engineer, Java Spring Boot AWS Kubernetes";
  const results = match(cv);
  assert.equal(results[0].url, "1");
  assert.equal(results[0].group, "Strong");
  assert.equal(results.find((j) => j.url === "0").group, "Medium");
  assert.equal(results.find((j) => j.url === "3").group, "Low");
  assert.equal(
    match("Backend Engineer, Java Spring Boot AWS Kubernetes").find(
      (x) => x.url === "0",
    ).group,
    "Medium",
  );
  assert.equal(match(cv, { workplace: "Remote" }).length, 1);
  assert.equal(match(cv, { place: "Berlin" }).length, 1);
  assert.equal(match(cv, { word: "design" }).length, 0);
});
test("distinct CVs lead to independent results", () => {
  assert.equal(match("Product designer Figma UX Prototyping")[0].url, "2");
  assert.equal(
    match("Senior Product Marketing Manager, product marketing SEO")[0].url,
    "4",
  );
  assert.equal(match("unrecognized title").length, 0);
});
test("uncertain roles do not become strong", () => {
  const [result] = rank([{ ...jobs[1], absent: 1 }], {
    role: "Backend",
    level: "Senior",
    word: "",
    place: "",
    skills: ["Java", "Spring"],
  });
  assert.equal(result.group, "Low");
});

test("reject unreadable and oversized CVs before matching", async () => {
  const { readCV } = await import("./jobshare/static/files.mjs");
  const file = (name, data) => new File([data], name);
  await assert.rejects(readCV(file("broken.docx", "invalid")));
  await assert.rejects(readCV(file("binary.txt", "text\0data")));
  await assert.rejects(readCV(file("large.txt", new Uint8Array(5_000_001))));
  assert.equal(await readCV(file("fresh.txt", "Sample CV")), "Sample CV");
});

test("job level comes from the title, even when a PDF collapses whitespace", () => {
  for (const [title, expected] of [
    ["Senior Backend Engineer. Mentored junior engineers.", "Senior"],
    ["Senior Java Backend Engineer. Mentored junior staff.", "Senior"],
    ["Senior Software Engineer, Backend. Led a staff of five.", "Senior"],
    ["Backend Engineer. Mentored junior developers and trained staff.", ""],
    ["Senior Product Designer working with interns", "Senior"],
    ["Junior Data Analyst reporting to senior leadership", "Early career"],
    ["Mid Backend Engineer", "Mid-level"],
    ["Staff Software Engineer, Backend", "Lead / staff"],
    ["Data Analyst Intern", "Early career"],
    ["Backend Engineer II", "Mid-level"],
  ])
    assert.equal(profile(title, vocabulary).level, expected, title);
});

test("data analysts are distinct from quants, scientists and data engineers", () => {
  const p = {
    ...profile("Junior Data Analyst SQL Tableau Python", vocabulary),
    word: "",
    place: "",
  };
  const roles = [
    "Junior Data Analyst",
    "Quantitative Analyst Intern",
    "DeFi Quant Research Intern",
    "Forward Deployed Engineer",
    "Data Scientist",
    "Data Engineer",
    "Analytics Engineer",
  ];
  const rows = rank(
    roles.map((title) => ({
      ...jobs[0],
      title,
      skills: ["Python", "Tableau", "SQL"],
    })),
    p,
  );
  assert.deepEqual(
    rows.map((j) => j.title),
    ["Junior Data Analyst"],
  );
  assert.equal(rows[0].group, "Strong");
});

test("strong requires specific role and skill evidence", () => {
  const p = {
    ...profile("Senior Backend Engineer Java AWS Testing Agile", vocabulary),
    word: "",
    place: "",
  };
  for (const [title, skills] of [
    ["Senior Backend Engineer", ["Testing", "Agile"]],
    ["Mid Backend Engineer", ["Java", "AWS"]],
    ["Software Engineer, Java", ["Java", "AWS", "Testing"]],
    [
      "Senior Backend Engineer",
      ["Java", "AWS", "Kotlin", "Kafka", "Redis", "Docker"],
    ],
  ])
    assert.notEqual(
      rank([{ ...jobs[0], title, skills }], p)[0].group,
      "Strong",
    );
});

test("workplace is independent of location and secondary offices are searchable", () => {
  const p = {
    ...profile("Senior Backend Engineer Java Spring", vocabulary),
    word: "",
    place: "UK",
  };
  const row = {
    ...jobs[1],
    location: "Remote US",
    alternatives: ["London"],
    workplace: "Hybrid",
  };
  assert.equal(rank([row], { ...p, workplace: "Remote" }).length, 0);
  assert.equal(
    rank([row], { ...p, workplace: "Hybrid" })[0].matchedPlace,
    "London",
  );
  assert.equal(
    rank([{ ...row, workplace: "Unspecified" }], { ...p, workplace: "Remote" })
      .length,
    0,
  );
});

test("country queries respect word boundaries, aliases and city evidence", async () => {
  const { locationFilter } = await import("./jobshare/static/places.mjs");
  const places = [
    "Australia",
    "Austria",
    "US - San Francisco",
    "London",
    "London, Canada",
    "United States",
    "U.S.A.",
    "München",
    "Amsterdam",
    "New York",
    "Kyiv, Ukraine",
  ];
  assert.deepEqual(places.filter(locationFilter("US")), [
    "US - San Francisco",
    "United States",
    "U.S.A.",
    "New York",
  ]);
  assert.deepEqual(places.filter(locationFilter("UK")), ["London"]);
  assert.deepEqual(places.filter(locationFilter("Germany")), ["München"]);
  assert.deepEqual(places.filter(locationFilter("NL")), ["Amsterdam"]);
});
