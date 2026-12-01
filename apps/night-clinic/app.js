// Night Clinic — offline triage queue on the Graveyard Shift Kit skeleton.
// Priority rules are transparent by design: every ticket shows exactly which
// red flags produced its priority, and staff can override with a reason.

import { createStore, escapeHtml, formatAge, formatClock, makeId } from "../../packages/skeleton-core/core.js";
import { bindOfflinePill, mountSyncPanel, offlinePill, statCard, toast } from "../../packages/skeleton-core/ui.js";
import { FLAGS, computePriority } from "./triage.js";

const COMPLAINTS = [
  "Fever", "Breathing difficulty", "Chest pain", "Injury / wound", "Abdominal pain",
  "Vomiting / diarrhea", "Pregnancy concern", "Child unwell", "Allergic reaction", "Other",
];

const actorId = (() => {
  let id = localStorage.getItem("gsk:night-clinic:actor");
  if (!id) {
    id = `device-${makeId().slice(0, 8)}`;
    localStorage.setItem("gsk:night-clinic:actor", id);
  }
  return id;
})();

const store = createStore({
  namespace: "night-clinic",
  app: "night-clinic",
  actorId,
  storage: localStorage,
});

function reduce(state, event) {
  const { type, data } = event;
  if (type === "ticket.created") {
    state.tickets.set(data.id, {
      ...data,
      status: "waiting",
      arrivedAt: event.ts,
      startedAt: null,
      finishedAt: null,
      override: null,
      history: [{ ts: event.ts, text: `Arrived ${formatClock(event.ts)}` }],
    });
  } else if (type === "ticket.started") {
    const ticket = state.tickets.get(data.id);
    if (ticket && ticket.status === "waiting") {
      ticket.status = "in-consult";
      ticket.startedAt = event.ts;
      ticket.history.push({ ts: event.ts, text: `Consultation started ${formatClock(event.ts)}` });
    }
  } else if (type === "ticket.finished") {
    const ticket = state.tickets.get(data.id);
    if (ticket && ticket.status === "in-consult") {
      ticket.status = "done";
      ticket.finishedAt = event.ts;
      ticket.outcome = data.outcome;
      ticket.history.push({ ts: event.ts, text: `Finished: ${data.outcome}` });
    }
  } else if (type === "ticket.override") {
    const ticket = state.tickets.get(data.id);
    if (ticket) {
      ticket.priority = data.priority;
      ticket.override = data.reason;
      ticket.history.push({ ts: event.ts, text: `Priority overridden to ${data.priority}: ${data.reason}` });
    }
  } else if (type === "ticket.left") {
    const ticket = state.tickets.get(data.id);
    if (ticket && ticket.status === "waiting") {
      ticket.status = "left";
      ticket.history.push({ ts: event.ts, text: "Left without being seen" });
    }
  }
  return state;
}

function getState() {
  return store.reduce(reduce, { tickets: new Map() });
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function consultDurations(tickets) {
  return tickets
    .filter((t) => t.startedAt && t.finishedAt)
    .map((t) => (t.finishedAt - t.startedAt) / 60000);
}

function priorityRank(p) {
  return { P1: 0, P2: 1, P3: 2 }[p] ?? 3;
}

function render() {
  const { tickets } = getState();
  const all = [...tickets.values()];
  const waiting = all
    .filter((t) => t.status === "waiting")
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || a.arrivedAt - b.arrivedAt);
  const current = all.find((t) => t.status === "in-consult") ?? null;
  const done = all.filter((t) => t.status === "done").sort((a, b) => b.finishedAt - a.finishedAt);
  const left = all.filter((t) => t.status === "left");
  const durations = consultDurations(all);
  const medianMin = median(durations);
  const p1Waiting = waiting.filter((t) => t.priority === "P1").length;

  document.querySelector("#stats").innerHTML = [
    statCard("Waiting", waiting.length, waiting.length ? "warn" : "good"),
    statCard("P1 waiting", p1Waiting, p1Waiting ? "bad" : "good"),
    statCard("Seen tonight", done.length, "good"),
    statCard(
      "Typical consult",
      medianMin ? `${Math.round(medianMin)} min` : "—",
    ),
  ].join("");

  const nowEl = document.querySelector("#now-seeing");
  if (current) {
    const elapsed = Math.max(0, Math.round((Date.now() - current.startedAt) / 60000));
    nowEl.innerHTML = `
      <div class="item">
        <div class="ticket-head">
          <span class="initials">${escapeHtml(current.initials)}</span>
          <span class="badge ${current.priority.toLowerCase()}">${current.priority}</span>
          <span>${escapeHtml(current.complaint)}</span>
          <span class="meta elapsed" style="margin-left:auto">${elapsed} min in consultation</span>
        </div>
        ${current.note ? `<p style="margin:8px 0 0">${escapeHtml(current.note)}</p>` : ""}
        <p class="why"><b>Why ${current.priority}:</b> ${escapeHtml(current.why)}${current.override ? ` · Override: ${escapeHtml(current.override)}` : ""}</p>
        <div class="actions">
          <button type="button" class="small primary" data-finish="Treated &amp; sent home" data-id="${current.id}">Finish: treated</button>
          <button type="button" class="small" data-finish="Referred to hospital" data-id="${current.id}">Finish: referred</button>
          <button type="button" class="small" data-finish="Admitted for observation" data-id="${current.id}">Finish: observe</button>
        </div>
      </div>`;
  } else {
    nowEl.innerHTML = `<div class="now-empty">${waiting.length ? "Room is free. Call the next patient from the queue." : "Room is free and the queue is empty."}</div>`;
  }

  const queueEl = document.querySelector("#queue");
  if (!waiting.length) {
    queueEl.innerHTML = `<div class="empty">No one is waiting.</div>`;
  } else {
    queueEl.innerHTML = waiting.map((t, index) => {
      const estimate = medianMin
        ? `≈ ${Math.max(1, Math.round(medianMin * (index + (current ? 1 : 0))))} min wait (based on ${durations.length} finished consult${durations.length === 1 ? "" : "s"})`
        : "Wait estimate appears after the first finished consultation";
      return `
      <article class="item">
        <div class="ticket-head">
          <span class="queue-pos">${index + 1}</span>
          <span class="initials">${escapeHtml(t.initials)}</span>
          <span class="badge ${t.priority.toLowerCase()}">${t.priority}</span>
          <span>${escapeHtml(t.complaint)}</span>
          <span class="meta" style="margin-left:auto">waiting ${formatAge(t.arrivedAt).replace(" ago", "")}</span>
        </div>
        ${t.note ? `<p style="margin:8px 0 0">${escapeHtml(t.note)}</p>` : ""}
        <p class="why"><b>Why ${t.priority}:</b> ${escapeHtml(t.why)}${t.override ? ` · Override: ${escapeHtml(t.override)}` : ""}<br>${estimate}</p>
        <div class="actions">
          <button type="button" class="small primary" data-start="${t.id}" ${current ? "disabled title=\"Finish the current consultation first\"" : ""}>Call in</button>
          <button type="button" class="small" data-override="${t.id}">Override priority</button>
          <button type="button" class="small ghost" data-left="${t.id}">Left unseen</button>
        </div>
      </article>`;
    }).join("");
  }

  const doneEl = document.querySelector("#done-list");
  const doneRows = [...done, ...left].sort((a, b) => (b.finishedAt ?? b.arrivedAt) - (a.finishedAt ?? a.arrivedAt));
  doneEl.innerHTML = doneRows.length
    ? doneRows.map((t) => `
      <article class="item">
        <div class="row">
          <span class="initials" style="font-size:17px">${escapeHtml(t.initials)}</span>
          <span class="badge ${t.priority.toLowerCase()}">${t.priority}</span>
          <span>${escapeHtml(t.complaint)}</span>
          <span class="badge ${t.status === "done" ? "done" : ""}">${t.status === "done" ? escapeHtml(t.outcome ?? "Done") : "Left unseen"}</span>
        </div>
        <p class="meta" style="margin:6px 0 0">${t.history.map((h) => escapeHtml(h.text)).join(" · ")}</p>
      </article>`).join("")
    : `<div class="empty">No completed consultations yet tonight.</div>`;
}

function selectedFlags() {
  return [...document.querySelectorAll('#flag-checks input[type="checkbox"]:checked')].map((el) => el.value);
}

function updatePreview() {
  const { priority, why } = computePriority(selectedFlags());
  document.querySelector("#priority-preview").innerHTML =
    `<b>Priority preview: ${priority}</b> — ${escapeHtml(why)}. Staff can override later with a recorded reason.`;
}

function init() {
  document.querySelector("[data-net-slot]").innerHTML = offlinePill();
  bindOfflinePill();

  document.querySelector("#complaint-select").innerHTML =
    COMPLAINTS.map((c) => `<option>${escapeHtml(c)}</option>`).join("");
  document.querySelector("#flag-checks").innerHTML = FLAGS.map((f) => `
    <label><input type="checkbox" value="${f.id}"> <span>${escapeHtml(f.label)}${f.critical ? " <b>(critical)</b>" : ""}</span></label>`).join("");
  document.querySelector("#flag-checks").addEventListener("change", updatePreview);
  updatePreview();

  document.querySelector("#ticket-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const flags = selectedFlags();
    const { priority, why } = computePriority(flags);
    store.append("ticket.created", {
      id: makeId(),
      initials: String(form.get("initials") ?? "").trim().toUpperCase().slice(0, 4),
      complaint: form.get("complaint"),
      flags,
      priority,
      why,
      note: String(form.get("note") ?? "").trim(),
      sample: false,
    });
    event.target.reset();
    updatePreview();
    toast(`Added to queue as ${priority}.`);
    render();
  });

  document.body.addEventListener("click", (event) => {
    const start = event.target.closest("[data-start]");
    if (start) {
      store.append("ticket.started", { id: start.dataset.start });
      render();
      return;
    }
    const finish = event.target.closest("[data-finish]");
    if (finish) {
      store.append("ticket.finished", { id: finish.dataset.id, outcome: finish.dataset.finish });
      toast("Consultation finished. Queue updated.");
      render();
      return;
    }
    const left = event.target.closest("[data-left]");
    if (left) {
      if (window.confirm("Mark this patient as left without being seen?")) {
        store.append("ticket.left", { id: left.dataset.left });
        render();
      }
      return;
    }
    const override = event.target.closest("[data-override]");
    if (override) {
      const next = window.prompt("New priority (P1, P2, or P3):", "P1");
      if (!next) return;
      const priority = next.trim().toUpperCase();
      if (!["P1", "P2", "P3"].includes(priority)) {
        toast("Priority must be P1, P2, or P3.", "error");
        return;
      }
      const reason = window.prompt("Reason for the override (recorded in the ticket history):", "");
      if (!reason?.trim()) {
        toast("An override needs a recorded reason.", "error");
        return;
      }
      store.append("ticket.override", { id: override.dataset.override, priority, reason: reason.trim() });
      render();
    }
  });

  document.querySelector("#seed-btn").addEventListener("click", () => {
    const seed = [
      ["AS", "Breathing difficulty", ["breathing"], "Wheeze audible, inhaler at home empty."],
      ["MR", "Child unwell", ["infant", "fever-high"], "2-month-old, fever since evening, feeding less."],
      ["DP", "Injury / wound", ["wound", "pain"], "Cut on forearm from roofing tin, bleeding controlled."],
      ["SK", "Vomiting / diarrhea", ["vomiting", "dehydration"], "Six episodes since midnight, dizzy standing."],
      ["JT", "Fever", ["fever-high"], "Fever 39.8°C, otherwise alert and drinking."],
      ["LN", "Abdominal pain", [], "Mild cramps after dinner, no red flags."],
    ];
    for (const [initials, complaint, flags, note] of seed) {
      const { priority, why } = computePriority(flags);
      store.append("ticket.created", { id: makeId(), initials, complaint, flags, priority, why, note, sample: true });
    }
    toast("Sample night loaded (labeled as sample data).");
    render();
  });

  document.querySelector("#print-btn").addEventListener("click", () => window.print());
  document.querySelector("#wipe-btn").addEventListener("click", () => {
    if (!window.confirm("Erase every Night Clinic ticket stored on this device? Export a handover packet first if the next shift needs it.")) return;
    store.clear();
    toast("All Night Clinic data on this device erased.");
    render();
  });

  mountSyncPanel(document.querySelector("#sync-panel"), store, render);
  render();
  setInterval(render, 30000);
}

init();
