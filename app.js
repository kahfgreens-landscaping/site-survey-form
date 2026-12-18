"use strict";
/* Kahf Greens Site Visit Survey — team version (Vercel static + Supabase free).
   Auto-saves each visit (debounced). Login required; RLS in schema.sql
   means only authenticated team users can read/write anything. */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cfg = window.KAHF_CONFIG || {};
const configured =
  cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY &&
  !cfg.SUPABASE_URL.includes("PASTE_") && !cfg.SUPABASE_ANON_KEY.includes("PASTE_");

const SCOPES = ["Villa garden makeover","Commercial landscaping","Maintenance contract (AMC)","Pergola",
  "Patio / paving / decking","Planter beds","Irrigation — new system","Irrigation — repair / upgrade",
  "Planting / plantation","Lawn — natural grass","Artificial grass","Balcony plant package","Tree / palm planting"];
const BEFORE = ["Location pin + client number saved","Photos/video from client reviewed","Tape / laser measure",
  "Notebook / tablet ready","Plant catalogue / sample photos ready","Visit confirmed on WhatsApp"];
const ONSITE = ["Wide photos of all corners","Video walkthrough","Access & delivery route checked",
  "Measurements complete","Soil & drainage checked","Water source & pressure checked","Existing irrigation tested",
  "Plants to keep / remove listed","Client top priorities noted","Budget & deadline confirmed","Quote date promised"];

let sb = null, user = null, visits = [], current = null, saveTimer = null;
let recorder = null, recChunks = [];

function fmtDateTime(v) {
  if (!v) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", dateStyle: "medium", timeStyle: "short" }).format(new Date(v));
}
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function show(id) { ["setupView","loginView","appView"].forEach(v => $("#"+v).classList.toggle("hidden", v !== id)); }

async function init() {
  if (!configured || !window.supabase) { show("setupView"); return; }
  sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
  const { data } = await sb.auth.getSession();
  user = data.session?.user || null;
  sb.auth.onAuthStateChange((_e, session) => { user = session?.user || null; renderAuth(); });
  renderAuth();
}

async function renderAuth() {
  $("#userBox").classList.toggle("hidden", !user);
  if (!user) { show("loginView"); return; }
  $("#userEmail").textContent = user.email;
  show("appView");
  buildStaticControls();
  await loadVisits();
}

$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("#loginError").textContent = "";
  const { error } = await sb.auth.signInWithPassword({
    email: $("#loginEmail").value.trim(), password: $("#loginPassword").value });
  if (error) $("#loginError").textContent = error.message;
});
$("#logoutBtn").addEventListener("click", async () => { await sb.auth.signOut(); current = null; });

function buildStaticControls() {
  $("#scopeBox").innerHTML = SCOPES.map(s =>
    `<label class="chip"><input type="checkbox" value="${esc(s)}">${esc(s)}</label>`).join("");
  const checkHtml = (list, group) => list.map(item =>
    `<label class="check"><input type="checkbox" data-group="${group}" value="${esc(item)}"><span>${esc(item)}</span></label>`).join("");
  $("#beforeChecklist").innerHTML = checkHtml(BEFORE, "before");
  $("#onsiteChecklist").innerHTML = checkHtml(ONSITE, "onsite");
}

async function loadVisits() {
  const { data, error } = await sb.from("visits").select("*").order("updated_at", { ascending: false });
  if (error) { alert("Could not load visits: " + error.message); return; }
  visits = data || [];
  renderList();
}

function renderList() {
  const q = $("#searchInput").value.toLowerCase(), st = $("#statusFilter").value;
  const rows = visits.filter(v => {
    const hay = [v.client_name, v.community, v.address, fmtDateTime(v.visit_date), fmtDateTime(v.created_at)]
      .join(" ").toLowerCase();
    return (!q || hay.includes(q)) && (!st || v.status === st);
  });
  $("#visitList").innerHTML = rows.length ? rows.map(v => `
    <button type="button" class="visit-item ${current?.id === v.id ? "active" : ""}" data-id="${v.id}">
      <b>${esc(v.client_name || "Unnamed client")}</b>
      <span>${esc(v.community || "")} · ${fmtDateTime(v.visit_date || v.created_at)}</span><br>
      <span class="badge">${esc(v.status.replace("_", " "))}</span>
      <span>Updated ${fmtDateTime(v.updated_at)}</span>
    </button>`).join("")
    : `<p class="muted">No visits yet. Tap + New visit.</p>`;
  $$(".visit-item").forEach(el => el.addEventListener("click", () => openVisit(el.dataset.id)));
}
$("#searchInput").addEventListener("input", renderList);
$("#statusFilter").addEventListener("change", renderList);

$("#newVisitBtn").addEventListener("click", async () => {
  const { data, error } = await sb.from("visits")
    .insert({ client_name: "", status: "scheduled", visit_date: new Date().toISOString(), created_by: user.id })
    .select().single();
  if (error) return alert(error.message);
  visits.unshift(data); renderList(); openVisit(data.id);
});

function openVisit(id) {
  current = visits.find(v => v.id === id);
  if (!current) return;
  $("#emptyEditor").classList.add("hidden");
  $("#editor").classList.remove("hidden");
  $("#appView").classList.add("mobile-editor-open");
  fillEditor(); renderList(); loadNotes(); loadMedia();
}

$("#backToVisitsBtn").addEventListener("click", () => {
  $("#appView").classList.remove("mobile-editor-open");
  window.scrollTo({ top: 0, behavior: "smooth" });
});

function fillEditor() {
  const v = current;
  $("#editorTitle").textContent = v.client_name || "New site visit";
  $("#timestamps").textContent =
    `Created ${fmtDateTime(v.created_at)} · Last updated ${fmtDateTime(v.updated_at)} (Dubai)`;
  $$("[data-col]").forEach(el => {
    let val = v[el.dataset.col] ?? "";
    if (el.type === "datetime-local" && val) {
      const d = new Date(val); val = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    el.value = val;
  });
  $$("[data-survey]").forEach(el => el.value = (v.survey || {})[el.dataset.survey] ?? "");
  $$("#scopeBox input").forEach(cb => {
    cb.checked = (v.scope || []).includes(cb.value);
    cb.closest(".chip").classList.toggle("on", cb.checked);
  });
  $$("[data-group]").forEach(cb => cb.checked = !!((v.checklists || {})[cb.dataset.group] || {})[cb.value]);
  renderDynRows("#measurements", v.measurements || [], "measurement");
  renderDynRows("#boqRows", v.boq || [], "boq");
  updateProgress(); updateSummary();
  setSaveState("Saved");
}

function renderDynRows(sel, rows, kind) {
  const box = $(sel);
  box.innerHTML = "";
  (rows.length ? rows : [{}]).forEach(r => box.appendChild(dynRow(kind, r)));
}
function dynRow(kind, r = {}) {
  const div = document.createElement("div");
  div.className = "dyn-row" + (kind === "boq" ? " boq" : "");
  div.innerHTML = kind === "boq"
    ? `<input placeholder="Item" value="${esc(r.item || "")}"><input placeholder="Qty" value="${esc(r.qty || "")}">
       <input placeholder="Unit" value="${esc(r.unit || "")}"><input placeholder="Spec" value="${esc(r.spec || "")}">
       <button type="button" class="btn danger">✕</button>`
    : `<input placeholder="What (e.g. planter bed)" value="${esc(r.label || "")}">
       <input placeholder="Size" value="${esc(r.value || "")}"><input placeholder="Unit" value="${esc(r.unit || "")}">
       <button type="button" class="btn danger">✕</button>`;
  div.querySelector("button").addEventListener("click", () => { div.remove(); queueSave(); });
  return div;
}
$("#addMeasurementBtn").addEventListener("click", () => $("#measurements").appendChild(dynRow("measurement")));
$("#addBoqBtn").addEventListener("click", () => $("#boqRows").appendChild(dynRow("boq")));

function collect() {
  const v = { ...current };
  $$("[data-col]").forEach(el => {
    v[el.dataset.col] = el.value === "" ? null
      : el.type === "datetime-local" ? new Date(el.value).toISOString() : el.value;
  });
  if (!v.status) v.status = "scheduled";
  v.survey = {};
  $$("[data-survey]").forEach(el => v.survey[el.dataset.survey] = el.value);
  v.scope = $$("#scopeBox input:checked").map(cb => cb.value);
  v.checklists = { before: {}, onsite: {} };
  $$("[data-group]").forEach(cb => v.checklists[cb.dataset.group][cb.value] = cb.checked);
  v.measurements = $$("#measurements .dyn-row").map(row => {
    const [label, value, unit] = $$("input", row).map(i => i.value); return { label, value, unit };
  }).filter(r => r.label || r.value);
  v.boq = $$("#boqRows .dyn-row").map(row => {
    const [item, qty, unit, spec] = $$("input", row).map(i => i.value); return { item, qty, unit, spec };
  }).filter(r => r.item || r.qty);
  return v;
}

function setSaveState(t) { $("#saveState").textContent = t; }
function queueSave() {
  if (!current) return;
  setSaveState("Saving…");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 800);
}
async function saveNow() {
  if (!current) return;
  const v = collect();
  const { id, created_at, ...patch } = v;
  const { data, error } = await sb.from("visits").update(patch).eq("id", id).select().single();
  if (error) { setSaveState("⚠️ Save failed — check connection"); return; }
  current = data;
  const i = visits.findIndex(x => x.id === id); if (i >= 0) visits[i] = data;
  $("#editorTitle").textContent = data.client_name || "New site visit";
  $("#timestamps").textContent =
    `Created ${fmtDateTime(data.created_at)} · Last updated ${fmtDateTime(data.updated_at)} (Dubai)`;
  setSaveState("✓ Saved " + fmtDateTime(data.updated_at));
  renderList(); updateSummary();
}
document.addEventListener("input", e => {
  if (!current || !$("#editor").contains(e.target)) return;
  if (["noteInput","photoCaption","voiceCaption"].includes(e.target.id)) return;
  if (e.target.closest("#scopeBox")) e.target.closest(".chip").classList.toggle("on", e.target.checked);
  updateProgress(); queueSave();
});
document.addEventListener("change", e => {
  if (current && $("#editor").contains(e.target) && e.target.type !== "file") queueSave();
});

function updateProgress() {
  const all = $$("[data-group]"), done = all.filter(cb => cb.checked).length;
  $("#checkProgress").textContent = all.length ? `(${done}/${all.length} done)` : "";
}

$("#deleteVisitBtn").addEventListener("click", async () => {
  if (!current || !confirm("Delete this visit and its notes/media records? This cannot be undone.")) return;
  const { data: media } = await sb.from("visit_media").select("storage_path").eq("visit_id", current.id);
  if (media?.length) await sb.storage.from("visit-media").remove(media.map(m => m.storage_path));
  const { error } = await sb.from("visits").delete().eq("id", current.id);
  if (error) return alert(error.message);
  visits = visits.filter(v => v.id !== current.id); current = null;
  $("#editor").classList.add("hidden"); $("#emptyEditor").classList.remove("hidden"); renderList();
});

/* Notes */
async function loadNotes() {
  const { data } = await sb.from("visit_notes").select("*").eq("visit_id", current.id)
    .order("created_at", { ascending: true });
  $("#notesList").innerHTML = (data || []).map(n => `
    <div class="note"><time>${fmtDateTime(n.created_at)}</time>${esc(n.body)}
    <button type="button" class="btn danger" data-note="${n.id}">✕</button></div>`).join("") ||
    `<p class="muted small">No notes yet.</p>`;
  $$("[data-note]").forEach(b => b.addEventListener("click", async () => {
    await sb.from("visit_notes").delete().eq("id", b.dataset.note); loadNotes();
  }));
}
$("#addNoteBtn").addEventListener("click", addNote);
$("#noteInput").addEventListener("keydown", e => { if (e.key === "Enter") addNote(); });
async function addNote() {
  const body = $("#noteInput").value.trim();
  if (!body || !current) return;
  const { error } = await sb.from("visit_notes")
    .insert({ visit_id: current.id, body, created_by: user.id });
  if (error) return alert(error.message);
  $("#noteInput").value = ""; loadNotes();
}

/* Media: photos + voice notes in private Storage bucket */
async function uploadMedia(file, kind, caption) {
  const safe = (file.name || (kind + ".webm")).replace(/[^\w.\-]+/g, "_");
  const path = `${current.id}/${Date.now()}-${safe}`;
  const up = await sb.storage.from("visit-media").upload(path, file, { contentType: file.type || undefined });
  if (up.error) throw up.error;
  const { error } = await sb.from("visit_media").insert({
    visit_id: current.id, kind, storage_path: path, caption: caption || "",
    mime_type: file.type || "", size_bytes: file.size || null, created_by: user.id });
  if (error) throw error;
}
$("#photoInput").addEventListener("change", async e => {
  if (!current) return;
  setSaveState("Uploading photos…");
  try {
    for (const f of e.target.files) await uploadMedia(f, "photo", $("#photoCaption").value.trim());
    $("#photoCaption").value = ""; await loadMedia(); setSaveState("✓ Photos saved");
  } catch (err) { alert("Photo upload failed: " + err.message); }
  e.target.value = "";
});
$("#audioInput").addEventListener("change", async e => {
  if (!current || !e.target.files[0]) return;
  try {
    await uploadMedia(e.target.files[0], "voice", $("#voiceCaption").value.trim());
    $("#voiceCaption").value = ""; await loadMedia();
  } catch (err) { alert("Audio upload failed: " + err.message); }
  e.target.value = "";
});
$("#recordBtn").addEventListener("click", async () => {
  if (!current) return;
  if (recorder && recorder.state === "recording") { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recChunks = []; recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => recChunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      $("#recordBtn").textContent = "🎙️ Start recording";
      $("#recordBtn").classList.remove("recording");
      $("#recordState").textContent = "Uploading voice note…";
      const blob = new Blob(recChunks, { type: recorder.mimeType || "audio/webm" });
      const ext = (recorder.mimeType || "").includes("mp4") ? "m4a" : "webm";
      try {
        await uploadMedia(new File([blob], `voice-${Date.now()}.${ext}`, { type: blob.type }),
          "voice", $("#voiceCaption").value.trim());
        $("#voiceCaption").value = ""; $("#recordState").textContent = "✓ Voice note saved";
        await loadMedia();
      } catch (err) { $("#recordState").textContent = "Upload failed: " + err.message; }
    };
    recorder.start();
    $("#recordBtn").textContent = "⏹ Stop & save";
    $("#recordBtn").classList.add("recording");
    $("#recordState").textContent = "Recording… tap Stop & save when done.";
  } catch (err) {
    $("#recordState").textContent =
      "Microphone not available (" + err.message + "). Use Upload audio instead.";
  }
});

async function loadMedia() {
  const { data } = await sb.from("visit_media").select("*").eq("visit_id", current.id)
    .order("created_at", { ascending: true });
  const items = [];
  for (const m of data || []) {
    const { data: signed } = await sb.storage.from("visit-media").createSignedUrl(m.storage_path, 3600);
    items.push({ ...m, url: signed?.signedUrl || "" });
  }
  const photos = items.filter(m => m.kind === "photo"), voices = items.filter(m => m.kind === "voice");
  $("#photoGrid").innerHTML = photos.map(m => `
    <figure><a href="${m.url}" target="_blank" rel="noopener"><img src="${m.url}" alt="${esc(m.caption)}"></a>
    <figcaption>${esc(m.caption)}<br>${fmtDateTime(m.created_at)}
    <button type="button" class="btn danger" data-media="${m.id}" data-path="${esc(m.storage_path)}">✕</button></figcaption></figure>`).join("") ||
    `<p class="muted small">No photos yet.</p>`;
  $("#voiceList").innerHTML = voices.map(m => `
    <div class="media-item"><audio controls src="${m.url}"></audio>
    <div class="small muted">${esc(m.caption)} · ${fmtDateTime(m.created_at)}
    <button type="button" class="btn danger" data-media="${m.id}" data-path="${esc(m.storage_path)}">✕</button></div></div>`).join("") ||
    `<p class="muted small">No voice notes yet.</p>`;
  $$("[data-media]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm("Delete this file?")) return;
    await sb.storage.from("visit-media").remove([b.dataset.path]);
    await sb.from("visit_media").delete().eq("id", b.dataset.media);
    loadMedia();
  }));
}

/* Summary */
function updateSummary() {
  if (!current) return;
  const v = collect(), s = v.survey || {};
  const lines = [
    `KAHF GREENS — SITE VISIT SUMMARY`,
    `Client: ${v.client_name || "-"} · ${v.community || "-"} · ${v.address || "-"}`,
    `Phone: ${v.phone || "-"} · Property: ${v.property_type || "-"} · Status: ${v.status}`,
    `Visit: ${fmtDateTime(v.visit_date)} · Created: ${fmtDateTime(v.created_at)} · Updated: ${fmtDateTime(v.updated_at)}`,
    `Scope: ${(v.scope || []).join(", ") || "-"}`,
    `Area: ${s.area_size || "-"} · Sun/shade: ${s.sun_shade || "-"} · Water: ${s.water_point || "-"}`,
    `Existing: ${s.existing_site || "-"} · Irrigation: ${s.existing_irrigation || "-"}`,
    `Budget: ${s.budget || "-"} · Deadline: ${s.deadline || "-"} · NOC: ${s.noc || "-"}`,
    `Priorities: ${s.priorities || "-"}`, `Risks: ${s.risks || "-"}`,
    `Measurements: ${(v.measurements || []).map(m => `${m.label} ${m.value}${m.unit}`).join("; ") || "-"}`,
    `BOQ: ${(v.boq || []).map(b => `${b.item} ${b.qty} ${b.unit} ${b.spec}`).join("; ") || "-"}`,
    `Uplift %: ${s.uplift || "to confirm"} · Quote by: ${s.quote_by || "-"} · Maintenance: ${s.maintenance || "-"}`
  ];
  $("#summaryBox").value = lines.join("\n");
}
$("#copySummaryBtn").addEventListener("click", async () => {
  updateSummary();
  try { await navigator.clipboard.writeText($("#summaryBox").value); setSaveState("✓ Summary copied"); }
  catch { $("#summaryBox").select(); document.execCommand("copy"); }
});

function summarySections(v) {
  const s = v.survey || {};
  return [
    ["Client & property", [
      ["Client", v.client_name || "-"], ["Phone", v.phone || "-"], ["Email", v.email || "-"],
      ["Property", v.property_type || "-"], ["Community", v.community || "-"],
      ["Address", v.address || "-"], ["Visit", fmtDateTime(v.visit_date)],
      ["Status", v.status || "scheduled"]
    ]],
    ["Scope & pre-visit", [
      ["Scope", (v.scope || []).join(", ") || "-"], ["Area size", s.area_size || "-"],
      ["Sun / shade", s.sun_shade || "-"], ["Water point", s.water_point || "-"],
      ["Existing irrigation", s.existing_irrigation || "-"], ["Existing site", s.existing_site || "-"],
      ["Budget", s.budget || "-"], ["Deadline", s.deadline || "-"], ["NOC", s.noc || "-"],
      ["Decision maker", s.decision_maker || "-"], ["Maintenance", s.maintenance || "-"],
      ["Priorities", s.priorities || "-"], ["Risks", s.risks || "-"]
    ]],
    ["Measurements & BOQ", [
      ["Measurements", (v.measurements || []).map(m => `${m.label || "-"} ${m.value || ""}${m.unit ? " " + m.unit : ""}`).join(", ") || "-"],
      ["BOQ", (v.boq || []).map(b => `${b.item || "-"} ${b.qty || ""}${b.unit ? " " + b.unit : ""}${b.spec ? " — " + b.spec : ""}`).join(", ") || "-"],
      ["Uplift", s.uplift ? s.uplift + "%" : "To confirm"], ["Quote by", s.quote_by || "-"]
    ]]
  ];
}

function openSummaryView() {
  if (!current) return;
  updateSummary();
  const v = collect();
  $("#summaryDialogMeta").textContent =
    `Created ${fmtDateTime(v.created_at)} · Updated ${fmtDateTime(v.updated_at)} (Dubai)`;
  $("#summaryDocument").innerHTML =
    `<header class="pdf-brand"><img src="assets/kahf-greens-logo.png" alt="Kahf Greens"><div><h1>KAHF GREENS</h1><p>Site Visit Summary</p></div></header>` +
    summarySections(v).map(([title, rows]) =>
      `<section><h2>${esc(title)}</h2><div class="summary-grid">${rows.map(([label, value]) =>
        `<div><strong>${esc(label)}</strong><p>${esc(value)}</p></div>`).join("")}</div></section>`
    ).join("");
  $("#summaryDialog").showModal();
}

function sendWhatsapp() {
  if (!current) return;
  updateSummary();
  const phone = (current.phone || "").replace(/\D/g, "");
  const normalized = phone.startsWith("971") ? phone : phone ? "971" + phone.replace(/^0/, "") : "";
  const url = normalized
    ? `https://wa.me/${normalized}?text=${encodeURIComponent($("#summaryBox").value)}`
    : `https://wa.me/?text=${encodeURIComponent($("#summaryBox").value)}`;
  window.open(url, "_blank", "noopener");
}

$("#viewSummaryBtn").addEventListener("click", openSummaryView);
$("#sendWhatsappBtn").addEventListener("click", sendWhatsapp);
$("#dialogWhatsappBtn").addEventListener("click", sendWhatsapp);
$("#closeSummaryBtn").addEventListener("click", () => $("#summaryDialog").close());
$("#printSummaryBtn").addEventListener("click", () => window.print());

init();
