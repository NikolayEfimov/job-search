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
  assert.equal(match(cv, { remote: true }).length, 1);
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
