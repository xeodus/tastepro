const el = (id) => document.getElementById(id);
const { demo, key, reviewer, pairs } = JSON.parse(el("payload").textContent);
const example = "__EXAMPLE__";
const dialog = document.querySelector("dialog");
const picks = Array.from(document.querySelectorAll("input[name=pick]"));
const stages = Array.from(document.querySelectorAll(".stage"));
let imagesReady = demo,
  broken = false;
const storageKey = `tastepro.review.${key}`;
let index = 0,
  view = "Desktop",
  saved = true;
let drafts = pairs.map(({ id }) => ({ id, choice: "", reason: "" }));
try {
  const stored = JSON.parse(localStorage.getItem(storageKey));
  if (
    Array.isArray(stored) &&
    stored.length === pairs.length &&
    stored.every(
      (row, i) =>
        row.id === pairs[i].id &&
        ["left", "right", "tie", ""].includes(row.choice) &&
        typeof row.reason === "string",
    )
  )
    drafts = stored;
} catch {
  saved = false;
}
el("mode").textContent = demo ? "Practice" : "Blind review";
el("note").textContent = demo
  ? "Hand-built examples · Practice votes are excluded from results."
  : "Private ballot · Send only the downloaded file to the study organizer.";
el("nav").hidden = pairs.length === 1;

function preview(target, side) {
  target.classList.toggle("mobile", view === "Mobile");
  const label = `Option ${side ? "B" : "A"} · ${view}`;
  if (demo) {
    const frame = document.createElement("iframe");
    frame.title = label;
    frame.setAttribute("sandbox", "allow-scripts");
    frame.srcdoc = example
      .replaceAll("SIDE", side ? "B" : "A")
      .replace("THEME", view === "Dark" ? "dark" : "light");
    target.replaceChildren(frame);
  } else {
    const image = new Image();
    image.alt = label;
    image.onerror = () => {
      broken = true;
      update();
    };
    image.src = pairs[index][side ? "right" : "left"][view];
    target.replaceChildren(image);
  }
  target.scrollTop = 0;
}
function showView(name) {
  view = name;
  for (const btn of el("modes").children)
    btn.setAttribute("aria-pressed", String(btn.textContent === view));
  stages.forEach(preview);
}
function complete(row) {
  return Boolean(row.choice && row.reason.trim());
}
function update() {
  if (broken || !imagesReady) {
    el("status").textContent = broken
      ? "Image could not load. Request a new packet before voting."
      : "Checking captures…";
    el("done").disabled = true;
    return;
  }
  const n = drafts.filter(complete).length;
  el("status").textContent =
    n +
    " of " +
    pairs.length +
    " complete · " +
    (saved
      ? drafts.some((r) => r.reason || r.choice)
        ? "Draft saved on this device"
        : "Select an option and add a reason."
      : "Session only. Keep this page open.");
  el("done").disabled = !complete(drafts[index]);
  el("done").textContent =
    n === pairs.length || pairs.length === 1
      ? demo
        ? "Download practice vote ↓"
        : "Download ballot ↓"
      : "Next comparison →";
}
function show(i) {
  index = i;
  const pair = pairs[i];
  el("index").textContent = `${pair.platform}  /  Comparison ${i + 1} of ${pairs.length}`;
  el("title").textContent = demo ? "Print workshop programme" : "Compare the two designs";
  el("brief").textContent = pair.brief;
  el("tip").textContent = demo
    ? "Try Saturday, then find a step-free session."
    : "Compare the same state on both sides. Expand to inspect details.";
  el("prev").disabled = i === 0;
  el("next").disabled = i === pairs.length - 1;
  el("modes").replaceChildren();
  const views = demo ? ["Desktop", "Mobile", "Dark"] : Object.keys(pair.left);
  for (const name of views) {
    const btn = document.createElement("button");
    btn.textContent = name;
    btn.onclick = () => showView(name);
    el("modes").append(btn);
  }
  showView(views.includes(view) ? view : views[0]);
  for (const input of picks) input.checked = input.value === drafts[i].choice;
  el("reason").value = drafts[i].reason;
  update();
}
function edit() {
  drafts[index] = {
    id: pairs[index].id,
    choice: picks.find((x) => x.checked)?.value || "",
    reason: el("reason").value,
  };
  try {
    localStorage.setItem(storageKey, JSON.stringify(drafts));
    saved = true;
  } catch {
    saved = false;
  }
  update();
}
for (const radio of picks) radio.onchange = edit;
el("reason").oninput = edit;
el("prev").onclick = () => show(index - 1);
el("next").onclick = () => show(index + 1);
el("done").onclick = () => {
  const next = drafts.findIndex((row) => !complete(row));
  if (next !== -1) {
    show(next);
    window.scrollTo(0, 0);
    return;
  }
  const data = { key, reviewer, votes: drafts };
  if (demo) data.practice = true;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  link.download = demo ? "practice-only.json" : `${reviewer}-${key.slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
};
for (const [i, button] of Array.from(document.querySelectorAll(".expand")).entries()) {
  button.onclick = () => {
    dialog.className = "";
    el("dialogTitle").textContent = `Option ${i ? "B" : "A"} · ${view}`;
    preview(el("detail"), i);
    dialog.showModal();
  };
}
el("help").onclick = () => {
  dialog.className = "help";
  el("dialogTitle").textContent = "How to review";
  el("detail").className = "";
  el("detail").textContent =
    (demo
      ? "These two sample designs are interactive. Changing view or expanding starts a fresh preview. No vote here counts toward the study."
      : "These are captured screens. Use the supplied states to compare what you can see. Report any missing or broken capture before voting.") +
    "\n\n1. Read the task and inspect each view. Can you find the next action and recover when it fails?\n\n2. Compare readability, visual hierarchy, platform fit and finish. Choose a tie if neither has an advantage.\n\n3. Select your preference and explain it briefly. Download the completed ballot. No information is uploaded.";
  dialog.showModal();
};
el("close").onclick = () => dialog.close();
dialog.onclose = () => el("detail").replaceChildren();
show(0);

async function checkCaptures() {
  try {
    for (const pair of pairs) {
      for (const src of [...Object.values(pair.left), ...Object.values(pair.right)]) {
        const check = new Image();
        check.src = src;
        await check.decode();
      }
    }
    imagesReady = true;
  } catch {
    broken = true;
  }
  update();
}
if (!demo) checkCaptures();
