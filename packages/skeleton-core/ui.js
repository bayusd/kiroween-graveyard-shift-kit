// Shared UI pieces every Graveyard Shift Kit app gets for free:
// a toast, an online/offline pill, and the sync-packet panel.

import { escapeHtml } from "./core.js";

let toastTimer = null;

export function toast(message, kind = "ok") {
  document.querySelector(".toast")?.remove();
  const el = document.createElement("div");
  el.className = kind === "error" ? "toast error" : "toast";
  el.setAttribute("role", "status");
  el.textContent = message;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 5200);
}

export function offlinePill() {
  const update = () => {
    const el = document.querySelector("[data-net-pill]");
    if (!el) return;
    const online = navigator.onLine;
    el.classList.toggle("offline", !online);
    el.querySelector("[data-net-text]").textContent = online
      ? "Online — works offline too"
      : "Offline — still fully working";
  };
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return `<span class="pill" data-net-pill><span class="dot"></span><span data-net-text>Online — works offline too</span></span>`;
}

export function bindOfflinePill() {
  const el = document.querySelector("[data-net-pill]");
  if (el) el.querySelector("[data-net-text]").textContent = navigator.onLine
    ? "Online — works offline too"
    : "Offline — still fully working";
  if (el) el.classList.toggle("offline", !navigator.onLine);
}

/**
 * Render the sync panel into `mount` and wire it to `store`.
 * `onChange` is called after a successful import so the app can re-render.
 */
export function mountSyncPanel(mount, store, onChange) {
  mount.innerHTML = `
    <h2>Sync without a server</h2>
    <p class="sub">Export a packet, send it by chat, file, or QR, and import it on another device.
    Merging is safe to repeat — duplicates are ignored and tampered packets are rejected.</p>
    <label class="field"><span>Sync packet</span>
      <textarea data-sync-text spellcheck="false" placeholder="Export to fill this box, or paste a packet here to import it."></textarea>
    </label>
    <div class="row">
      <button type="button" class="primary" data-sync-export>Export packet</button>
      <button type="button" data-sync-copy>Copy</button>
      <button type="button" data-sync-download>Download .gsk</button>
      <button type="button" data-sync-import>Import packet</button>
      <label class="btn ghost" style="cursor:pointer">Import file
        <input type="file" accept=".gsk,.txt" data-sync-file class="sr-only">
      </label>
    </div>
    <p class="sub" data-sync-status aria-live="polite"></p>`;

  const text = mount.querySelector("[data-sync-text]");
  const status = mount.querySelector("[data-sync-status]");

  mount.querySelector("[data-sync-export]").addEventListener("click", () => {
    text.value = store.exportPacket();
    status.textContent = `Packet ready: ${store.events().length} events. Copy it or download the file.`;
    text.select();
  });

  mount.querySelector("[data-sync-copy]").addEventListener("click", async () => {
    if (!text.value) text.value = store.exportPacket();
    try {
      await navigator.clipboard.writeText(text.value);
      toast("Sync packet copied.");
    } catch {
      text.select();
      toast("Clipboard blocked — packet selected, copy it manually.", "error");
    }
  });

  mount.querySelector("[data-sync-download]").addEventListener("click", () => {
    const packet = store.exportPacket();
    text.value = packet;
    const blob = new Blob([packet], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${store.app}-sync-${new Date().toISOString().slice(0, 10)}.gsk`;
    a.click();
    URL.revokeObjectURL(url);
    status.textContent = "Packet file downloaded.";
  });

  const doImport = (value) => {
    try {
      const result = store.importPacket(value);
      status.textContent = `Import complete: ${result.added} new events added, ${result.duplicates} duplicates ignored, ${result.rejected} rejected.`;
      toast(`Imported ${result.added} new events.`);
      onChange();
    } catch (error) {
      status.textContent = error.message;
      toast(error.message, "error");
    }
  };

  mount.querySelector("[data-sync-import]").addEventListener("click", () => doImport(text.value));
  mount.querySelector("[data-sync-file]").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    doImport(await file.text());
    event.target.value = "";
  });
}

export function statCard(label, value, tone = "") {
  return `<div class="card stat ${tone}"><div class="num">${escapeHtml(value)}</div><div class="label">${escapeHtml(label)}</div></div>`;
}
