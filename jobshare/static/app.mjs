import { roles, profile, rank } from "./rank.mjs";
import { readCV } from "./files.mjs";
const $ = (id) => document.getElementById(id);
const { jobs, vocabulary } = JSON.parse($("data").textContent);
$("data").remove();
const saved = new Set(),
  skills = new Set();
let onlySaved = false,
  group = "All",
  limit = 12,
  reading = false;
const el = (tag, text = "", cls = "") => {
  const x = document.createElement(tag);
  x.textContent = text;
  x.className = cls;
  return x;
};
function button(text, action, cls = "") {
  const b = el("button", text, cls);
  b.type = "button";
  b.onclick = action;
  return b;
}
for (const [role] of roles) $("role").add(new Option(role));
for (const skill of Object.keys(vocabulary).sort())
  $("add").add(new Option(skill));

function plural(count, noun) {
  return count + " " + noun + (count === 1 ? "" : "s");
}
// Shorten repeated office labels for display only. Keep the full employer
// location searchable, including state codes and alternate country names.
function displayPlace(label, workplace) {
  let text = label
    .replace(/^US - (?=.+, United States$)/i, "")
    .replace(/^UK - (?=.+, United Kingdom$)/i, "")
    .replace(/New York, NY \(HQ\), New York City/i, "New York City (HQ)")
    .replace(/, CA, California\b/g, ", California")
    .replace(/, WA, Washington\b/g, ", Washington");
  if (workplace === "Remote")
    text = text
      .replace(/^Remote\b[ ,:–—-]*/i, "")
      .replace(/\s*\(Remote\)$/i, "");
  return text;
}

function card(j) {
  const c = el("article", "", "box job");
  const top = el("div", "", "bar");
  top.append(
    el("span", j.company, "employer"),
    el(
      "span",
      j.outside ? "Outside filters" : j.group + " match",
      "badge " + j.group,
    ),
  );
  const title = el("h2", j.title);
  const meta = el(
    "p",
    [
      displayPlace(j.matchedPlace || j.location, j.workplace),
      j.workplace === "Unspecified" ? "Workplace unspecified" : j.workplace,
      j.date ? "Posted " + j.date : "Posting date unknown",
    ]
      .filter(Boolean)
      .join(" · "),
    "meta",
  );
  c.append(top, title, meta);
  if (j.alternatives.length) {
    const other = [j.location, ...j.alternatives].filter(
      (place) => place !== (j.matchedPlace || j.location),
    );
    const places = el("details");
    places.append(
      el("summary", plural(other.length, "other location")),
      el("p", other.join(" · ")),
    );
    c.append(places);
  }
  const badges = el("div", "", "matches");
  for (const s of j.hits.slice(0, 7)) badges.append(el("span", s));
  if (j.hits.length > 7) badges.append(el("small", "+" + (j.hits.length - 7)));
  if (j.hits.length) c.append(badges);
  const reason = el("details");
  reason.append(el("summary", "Why this match?"));
  const detail = [
    j.same ? "Same role family" : j.field || "Role unclear",
    j.tier || "Level unspecified",
    plural(j.hits.length, "overlapping skill"),
  ];
  reason.append(el("p", detail.join(" · ")));
  if (j.missing.length)
    reason.append(el("p", "Other mentions to check · " + j.missing.join(", ")));
  if (j.hits.length > 7)
    reason.append(el("p", "Also matched · " + j.hits.slice(7).join(", ")));
  if (j.absent)
    c.append(
      el("p", "Missing from the last check. Verify availability.", "warn"),
    );
  if (j.otherStack)
    c.append(
      el(
        "p",
        "The title names a technology outside your selected skills.",
        "warn",
      ),
    );
  if (j.diff) c.append(el("p", "Check seniority · " + j.tier, "warn"));
  if (!j.outside) c.append(reason);
  const actions = el("div", "", "bar");
  const toggle = button(saved.has(j.url) ? "Saved ✓" : "Save", () => {
    if (saved.has(j.url)) saved.delete(j.url);
    else saved.add(j.url);
    if (onlySaved) render();
    else {
      toggle.textContent = saved.has(j.url) ? "Saved ✓" : "Save";
      toggle.setAttribute("aria-pressed", String(saved.has(j.url)));
      setSaved();
    }
  });
  toggle.setAttribute("aria-pressed", String(saved.has(j.url)));
  const url = el("a", "View on Ashby ↗", "primary");
  url.href = j.url;
  url.target = "_blank";
  url.rel = "noopener noreferrer";
  actions.append(toggle, url);
  c.append(actions);
  return c;
}
function setSaved() {
  $("saved").textContent = "Saved · " + saved.size;
  $("saved").setAttribute("aria-pressed", String(onlySaved));
}
function render() {
  const p = {
    role: $("role").value,
    skills: [...skills],
    level: $("level").value,
    place: $("place").value,
    workplace: $("workplace").value,
    word: $("search").value,
  };
  $("summary").textContent = [
    p.role || "All roles",
    p.level,
    p.place,
    p.workplace,
    plural(skills.size, "skill"),
  ]
    .filter(Boolean)
    .join(" · ");
  const results = rank(jobs, p);
  const pool = onlySaved
    ? [...saved]
        .map(
          (url) =>
            results.find((j) => j.url === url) || {
              ...jobs.find((j) => j.url === url),
              group: "Outside filters",
              hits: [],
              missing: [],
              outside: true,
            },
        )
        .reverse()
    : results;
  $("tiers").replaceChildren();
  $("tiers").hidden = onlySaved;
  for (const name of ["All", "Strong", "Medium", "Low"]) {
    const n =
      name === "All"
        ? pool.length
        : pool.filter((j) => j.group === name).length;
    const b = button(name + "\n" + n, () => {
      group = name;
      limit = 12;
      render();
    });
    b.setAttribute("aria-pressed", String(group === name));
    $("tiers").append(b);
  }
  setSaved();
  const shown = pool.filter(
    (j) => onlySaved || group === "All" || group === j.group,
  );
  $("cards").replaceChildren(...shown.slice(0, limit).map(card));
  $("more").hidden = shown.length <= limit;
  $("count").textContent = onlySaved
    ? "Saved in this tab"
    : plural(shown.length, "role") +
      " · " +
      plural(new Set(shown.map((j) => j.company)).size, "employer");
  if (!shown.length) {
    const c = el("div", "", "box");
    c.append(
      el(
        "h2",
        onlySaved
          ? "No saved roles yet"
          : !p.role && !skills.size
            ? "Choose a role or skill to start"
            : "No matches yet",
      ),
      el(
        "p",
        onlySaved
          ? "Use Save on a role to keep it here."
          : !p.role && !skills.size
            ? "Use Your profile to tell us what you’re looking for."
            : "Try another location, reset filters or add a skill.",
      ),
    );
    $("cards").append(c);
  }
}
function refresh() {
  group = "All";
  onlySaved = false;
  limit = 12;
  render();
}
function drawSkills() {
  $("chips").replaceChildren();
  for (const skill of skills) {
    const remove = button(skill + " ×", () => {
      skills.delete(skill);
      drawSkills();
      refresh();
    });
    remove.setAttribute("aria-label", "Remove " + skill);
    $("chips").append(remove);
  }
  for (const opt of $("add").options) opt.disabled = skills.has(opt.value);
  $("add").value = "";
}
function inputMode(paste) {
  $("filetab").setAttribute("aria-pressed", String(!paste));
  $("texttab").setAttribute("aria-pressed", String(paste));
  $("paste").hidden = !paste;
  $("drop").hidden = paste;
  $("status").textContent = "";
  if (paste) $("cv").focus();
}
function generate(text, manual = false) {
  if (!manual && text.trim().length < 15) throw Error();
  const p = profile(text.slice(0, 160000), vocabulary);
  $("role").value = p.role;
  $("level").value = p.level;
  skills.clear();
  p.skills.forEach((s) => skills.add(s));
  $("note").textContent = manual
    ? "Choose a role or add a skill."
    : !p.role && !p.skills.length
      ? "No known skills detected. Choose a role or skills below."
      : "Check your detected role and skills.";
  $("cv").value = "";
  $("file").value = "";
  $("status").textContent = "";
  $("start").hidden = true;
  $("results").hidden = false;
  $("profile").hidden = false;
  $("edit").setAttribute("aria-expanded", "true");
  $("edit").textContent = "Hide";
  $("summary").hidden = true;
  drawSkills();
  refresh();
  if (p.role && skills.size && matchMedia("(max-width:800px)").matches)
    $("edit").click();
  window.scrollTo(0, 0);
}
function reportError() {
  $("status").textContent =
    "Couldn’t read this file. Use a text-based PDF, DOCX or TXT, paste text or choose skills manually.";
}
async function openFile(file) {
  $("file").value = "";
  if (reading || !file) return;
  if (file.size > 5000000) {
    $("status").textContent = "Choose a file under 5 MB.";
    return;
  }
  reading = true;
  $("status").textContent = "Reading on your device…";
  document
    .querySelectorAll("#start button")
    .forEach((b) => (b.disabled = true));
  try {
    generate(await readCV(file));
  } catch {
    reportError();
  } finally {
    reading = false;
    document
      .querySelectorAll("#start button")
      .forEach((b) => (b.disabled = false));
  }
}
$("filetab").onclick = () => inputMode(false);
$("texttab").onclick = () => inputMode(true);
$("choose").onclick = () => $("file").click();
$("file").onchange = (e) => openFile(e.target.files[0]);
$("read").onclick = () => {
  try {
    generate($("cv").value);
  } catch {
    $("status").textContent = "Paste a few lines of your CV first.";
  }
};
$("manual").onclick = () => generate("", true);
$("drop").ondragover = (e) => {
  e.preventDefault();
  $("drop").classList.add("over");
};
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = (e) => {
  e.preventDefault();
  $("drop").classList.remove("over");
  openFile(e.dataTransfer.files[0]);
};
for (const id of ["role", "level", "place", "workplace", "search"])
  $(id).oninput = refresh;
$("add").onchange = () => {
  if ($("add").value) skills.add($("add").value);
  drawSkills();
  refresh();
};
$("clearFilters").onclick = () => {
  $("place").value = "";
  $("search").value = "";
  $("workplace").value = "";
  refresh();
};
$("edit").onclick = () => {
  $("profile").hidden = !$("profile").hidden;
  $("edit").textContent = $("profile").hidden ? "Edit" : "Hide";
  $("edit").setAttribute("aria-expanded", String(!$("profile").hidden));
  $("summary").hidden = !$("profile").hidden;
};
$("more").onclick = () => {
  limit += 12;
  render();
};
$("saved").onclick = () => {
  onlySaved = !onlySaved;
  limit = 12;
  render();
};
$("reset").onclick = () => {
  saved.clear();
  skills.clear();
  for (const id of ["role", "level", "place", "search", "cv", "file", "add"])
    $(id).value = "";
  $("workplace").value = "";
  for (const id of ["chips", "cards", "tiers", "count", "note"])
    $(id).replaceChildren();
  $("results").hidden = true;
  $("start").hidden = false;
  onlySaved = false;
  setSaved();
  inputMode(false);
  $("summary").textContent = "";
  window.scrollTo(0, 0);
};
