// Floodline — neighborhood flood board on the Graveyard Shift Kit skeleton.

import { createStore, escapeHtml, formatAge, formatClock, makeId } from "../../packages/skeleton-core/core.js";
import { bindOfflinePill, mountSyncPanel, offlinePill, statCard, toast } from "../../packages/skeleton-core/ui.js";

const ZONES = [
  ["A1", "Riverside North"], ["A2", "Old Market"], ["A3", "Bridge Foot"], ["A4", "School Lane"], ["A5", "Depot Yard"], ["A6", "Hill Steps"],
  ["B1", "Canal West"], ["B2", "Canal East"], ["B3", "Station Road"], ["B4", "Clinic Block"], ["B5", "Warehouse Row"], ["B6", "Temple Gate"],
  ["C1", "Low Fields"], ["C2", "Pump House"], ["C3", "Ferry Point"], ["C4", "New Housing"], ["C5", "Bus Terminal"], ["C6", "Night Market"],
  ["D1", "South Bend"], ["D2", "Mangrove Edge"], ["D3", "Fish Landing"], ["D4", "Power Substation"], ["D5", "Community Hall"], ["D6", "High Ground"],
];

const KINDS = {
  water: "Water level",
  "blocked-road": "Road blocked",
  "need-boat": "Need: boat / evacuation",
  "need-medicine": "Need: medicine",
  "need-food": "Need: food & water",
  "power-out": "Power out",
  "shelter-open": "Shelter open",
  other: "Other",
};

const NEED_KINDS = new Set(["need-boat", "need-medicine", "need-food"]);
const SEVERITY_RANK = { watch: 1, high: 2, critical: 3 };

const actorId = (() => {
  let id = localStorage.getItem("gsk:floodline:actor");
  if (!id) {
    id = `device-${makeId().slice(0, 8)}`;
    localStorage.setItem("gsk:floodline:actor", id);
  }
  return id;
})();

const store = createStore({
  namespace: "floodline",
  app: "floodline",
  actorId,
  storage: localStorage,
});

let filter = "open";
let selectedZone = null;

function reduce(state, event) {
  const { type, data } = event;
  if (type === "report.created") {
    state.reports.set(data.id, {
      ...data,
      status: "open",
      createdAt: event.ts,
      acknowledgedBy: null,
      resolvedBy: null,
      history: [{ ts: event.ts, text: `Reported by ${data.reporter}` }],
    });
  } else if (type === "report.acknowledged") {
    const report = state.reports.get(data.id);
    if (report && report.status === "open") {
      report.status = "acknowledged";
      report.acknowledgedBy = data.by;
      report.history.push({ ts: event.ts, text: `Acknowledged by ${data.by}` });
    }
  } else if (type === "report.resolved") {
    const report = state.reports.get(data.id);
    if (report && report.status !== "resolved") {
      report.status = "resolved";
      report.resolvedBy = data.by;
      report.history.push({ ts: event.ts, text: `Resolved by ${data.by}${data.note ? ` — ${data.note}` : ""}` });
    }
  } else if (type === "report.reopened") {
    const report = state.reports.get(data.id);
    if (report && report.status === "resolved") {
      report.status = "open";
      report.resolvedBy = null;
      report.history.push({ ts: event.ts, text: `Reopened by ${data.by}` });
    }
  }
  return state;
}

function getState() {
  return store.reduce(reduce, { reports: new Map() });
}

function zoneSummary(reports) {
  const summary = new Map(ZONES.map(([id]) => [id, { severity: null, waterCm: null, open: 0 }]));
  for (const report of reports) {
    const entry = summary.get(report.zone);
    if (!entry) continue;
    if (report.status !== "resolved") {
      entry.open += 1;
      if (!entry.severity || SEVERITY_RANK[report.severity] > SEVERITY_RANK[entry.severity]) {
        entry.severity = report.severity;
      }
    }
    if (report.kind === "water" && Number.isFinite(report.waterCm)) {
      entry.waterCm = report.waterCm;
    }
  }
  return summary;
}

function render() {
  const { reports } = getState();
  const all = [...reports.values()].sort((a, b) => b.createdAt - a.createdAt);
  const open = all.filter((r) => r.status !== "resolved");
  const critical = open.filter((r) => r.severity === "critical");
  const needs = open.filter((r) => NEED_KINDS.has(r.kind));
  const zones = zoneSummary(all);
  const affected = [...zones.values()].filter((z) => z.open > 0).length;

  document.querySelector("#stats").innerHTML = [
    statCard("Open reports", open.length, open.length ? "warn" : "good"),
    statCard("Critical now", critical.length, critical.length ? "bad" : "good"),
    statCard("Unmet needs", needs.length, needs.length ? "warn" : "good"),
    statCard("Zones affected", `${affected} / ${ZONES.length}`),
  ].join("");

  document.querySelector("#zone-grid").innerHTML = ZONES.map(([id, name]) => {
    const z = zones.get(id);
    const cls = ["zone", z.severity ?? "", selectedZone === id ? "selected" : ""].join(" ");
    return `<button type="button" class="${cls}" data-zone="${id}" aria-pressed="${selectedZone === id}">
      <span class="zid">${id}</span>
      <span class="zname">${escapeHtml(name)}</span>
      <span class="zwater">${z.waterCm !== null ? `${z.waterCm} cm` : z.open ? `${z.open} open` : "—"}</span>
    </button>`;
  }).join("");

  let visible = all;
  if (filter === "open") visible = open;
  if (filter === "needs") visible = needs;
  if (filter === "critical") visible = critical;
  if (filter === "resolved") visible = all.filter((r) => r.status === "resolved");
  if (selectedZone) visible = visible.filter((r) => r.zone === selectedZone);

  document.querySelector("#board-context").textContent =
    `${visible.length} report${visible.length === 1 ? "" : "s"} shown` +
    (selectedZone ? ` in zone ${selectedZone} (tap the zone again to clear)` : "") +
    ` · ${store.events().length} events on this device`;

  const board = document.querySelector("#board");
  if (!visible.length) {
    board.innerHTML = `<div class="empty">Nothing here yet. Add the first field report, or load the sample flood to see how the board behaves.</div>`;
    return;
  }

  board.innerHTML = visible.map((r) => `
    <article class="item">
      <div class="row">
        <span class="badge ${r.severity}">${r.severity}</span>
        <span class="badge">${r.zone}</span>
        <span class="title">${escapeHtml(KINDS[r.kind] ?? r.kind)}${r.kind === "water" && Number.isFinite(r.waterCm) ? ` — ${r.waterCm} cm` : ""}</span>
        ${r.status === "resolved" ? `<span class="badge done">Resolved</span>` : r.status === "acknowledged" ? `<span class="badge watch">Acknowledged</span>` : ""}
      </div>
      ${r.note ? `<p style="margin:8px 0 0">${escapeHtml(r.note)}</p>` : ""}
      <p class="meta" style="margin:8px 0 0">${escapeHtml(r.reporter)} · ${formatClock(r.createdAt)} (${formatAge(r.createdAt)})${r.sample ? " · sample data" : ""}</p>
      <p class="meta" style="margin:4px 0 0">${r.history.map((h) => escapeHtml(h.text)).join(" · ")}</p>
      <div class="actions no-print">
        ${r.status === "open" ? `<button type="button" class="small" data-act="ack" data-id="${r.id}">Acknowledge</button>` : ""}
        ${r.status !== "resolved" ? `<button type="button" class="small primary" data-act="resolve" data-id="${r.id}">Mark resolved</button>` : `<button type="button" class="small" data-act="reopen" data-id="${r.id}">Reopen</button>`}
      </div>
    </article>`).join("");
}

function actorName() {
  const input = document.querySelector('input[name="reporter"]');
  return input.value.trim() || actorId;
}

function init() {
  document.querySelector("[data-net-slot]").innerHTML = offlinePill();
  bindOfflinePill();

  const zoneSelect = document.querySelector("#zone-select");
  zoneSelect.innerHTML = ZONES.map(([id, name]) => `<option value="${id}">${id} — ${escapeHtml(name)}</option>`).join("");
  const kindSelect = document.querySelector("#kind-select");
  kindSelect.innerHTML = Object.entries(KINDS).map(([value, label]) => `<option value="${value}">${label}</option>`).join("");

  const waterField = document.querySelector("#water-field");
  const syncWaterVisibility = () => {
    waterField.style.display = kindSelect.value === "water" ? "" : "none";
  };
  kindSelect.addEventListener("change", syncWaterVisibility);
  syncWaterVisibility();

  document.querySelector("#report-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const kind = form.get("kind");
    const waterCm = kind === "water" && form.get("waterCm") !== "" ? Number(form.get("waterCm")) : null;
    if (kind === "water" && (waterCm === null || Number.isNaN(waterCm))) {
      toast("Enter the water depth in cm for a water-level report.", "error");
      return;
    }
    store.append("report.created", {
      id: makeId(),
      zone: form.get("zone"),
      kind,
      severity: form.get("severity"),
      waterCm,
      note: String(form.get("note") ?? "").trim(),
      reporter: String(form.get("reporter") ?? "").trim(),
      sample: false,
    });
    event.target.querySelector('textarea[name="note"]').value = "";
    toast("Report added to this device.");
    render();
  });

  document.querySelector("#zone-grid").addEventListener("click", (event) => {
    const button = event.target.closest("[data-zone]");
    if (!button) return;
    selectedZone = selectedZone === button.dataset.zone ? null : button.dataset.zone;
    render();
  });

  document.querySelector("#filters").addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter]");
    if (!button) return;
    filter = button.dataset.filter;
    document.querySelectorAll("#filters button").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
    render();
  });

  document.querySelector("#board").addEventListener("click", (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const id = button.dataset.id;
    if (button.dataset.act === "ack") store.append("report.acknowledged", { id, by: actorName() });
    if (button.dataset.act === "resolve") store.append("report.resolved", { id, by: actorName(), note: "" });
    if (button.dataset.act === "reopen") store.append("report.reopened", { id, by: actorName() });
    render();
  });

  document.querySelector("#seed-btn").addEventListener("click", () => {
    const seed = [
      ["B2", "water", "high", 45, "Canal water over the footpath near the footbridge.", "RT 02 — Sari"],
      ["B2", "need-boat", "critical", null, "Elderly couple on the second floor, water rising. Boat needed before dark.", "RT 02 — Sari"],
      ["C3", "blocked-road", "high", null, "Ferry Point road blocked by a fallen tree at the bend.", "Patrol — Dedi"],
      ["A3", "water", "watch", 18, "Bridge Foot gauge rising slowly, about 5 cm per hour.", "Gauge team"],
      ["C1", "need-food", "high", null, "Low Fields: 12 households cut off, drinking water running low.", "RT 07 — Maya"],
      ["D5", "shelter-open", "watch", null, "Community Hall open as shelter, capacity about 80, blankets available.", "Hall keeper"],
      ["B4", "need-medicine", "critical", null, "Clinic Block: insulin needed for one resident, fridge power is out.", "Clinic — Rina"],
      ["D4", "power-out", "high", null, "Substation flooded; whole D row without power since 21:40.", "Patrol — Dedi"],
    ];
    for (const [zone, kind, severity, waterCm, note, reporter] of seed) {
      store.append("report.created", { id: makeId(), zone, kind, severity, waterCm, note, reporter, sample: true });
    }
    toast("Sample flood loaded (labeled as sample data).");
    render();
  });

  document.querySelector("#print-btn").addEventListener("click", () => window.print());

  document.querySelector("#wipe-btn").addEventListener("click", () => {
    if (!window.confirm("Erase every Floodline event stored on this device? Export a sync packet first if you need the data.")) return;
    store.clear();
    selectedZone = null;
    toast("All Floodline data on this device erased.");
    render();
  });

  mountSyncPanel(document.querySelector("#sync-panel"), store, render);
  render();
  setInterval(render, 60000);
}

init();
