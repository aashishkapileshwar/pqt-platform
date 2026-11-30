/* ───────────── Staff: Today ───────────── */
function dayReceipts() { return state.receipts.filter(r => r.site === state.site && r.business_date === state.date && r.status !== "VOID"); }
function dayReport() { return state.reports.filter(r => r.site === state.site && r.business_date === state.date).sort((a,b) => (b.revision||1) - (a.revision||1))[0] || null; }
function rType(r) { return r.document_type || r.doc_type_selected; }
function rPos(r) { return r.pos || r.key_fields_confirmed?.pos_terminal || r.extraction?.result?.key_fields?.pos_terminal || ""; }
function kfOf(r) { return r.key_fields_confirmed || r.extraction?.result?.key_fields || {}; }
function statusPill(st) {
  const m = { UPLOADED:["", "Saved, not read"], READ:["warn","Check figures"], CONFIRMED:["ok","Confirmed"], OCR_FAILED:["bad","Not read"], MANUAL:["warn","Type figures"],
    DRAFT:["", "Draft"], SUBMITTED:["ok","Submitted · no flags"], FLAGGED:["bad","Flagged to owner"], SUBMITTED_WITH_GAPS:["warn","Submitted (v0.1)"] }[st] || ["", st];
  return `<span class="pill ${m[0]}">${esc(m[1])}</span>`;
}
const reviewPill = st => st ? `<span class="pill ${REVIEW[st].tone}">${esc(REVIEW[st].label)}</span>` : "";
function reportPill(r) {
  const rv = reviewStatus(r);
  if (r.status === "FLAGGED") { const n = r.discrepancies?.length || 0; return rv && rv !== "OPEN" ? reviewPill(rv) : `<span class="pill bad">${n} flag${n === 1 ? "" : "s"}</span>`; }
  if (rv === "APPROVED") return reviewPill(rv);
  return statusPill(r.status);
}
function viewToday() {
  const s = site(), rs = dayReceipts(), rep = dayReport();
  const isDemo = state.site === DEMO.site && state.date === DEMO.date;
  const loading = !state.loaded && Store.mode === "shared";
  const docRow = (label, hits, type, pos) => {
    const best = hits.find(h => h.status === "CONFIRMED") || hits[0];
    const st = !best ? "" : best.status === "CONFIRMED" ? "ok" : "warn";
    return `<div class="check"><span class="ico ${st}">${st === "ok" ? ICON.check : st === "warn" ? ICON.warn : TYPE_ICON[type]}</span>
      <div class="grow"><div class="t">${esc(label)}</div><div class="small muted">${best ? `<span class="mono">${esc(best.id)}</span>${hits.length > 1 ? ` + ${hits.length - 1} more` : ""}` : "Not captured yet"}</div></div>
      ${best ? `<button class="btn sm" data-act="openRec" data-id="${esc(best.id)}">View</button>` : `<button class="btn sm primary" data-act="captureFor" data-type="${type}" data-pos="${esc(pos || "")}">Capture</button>`}</div>`;
  };
  const tapes = s.columns.map(c => ({ c, hits: rs.filter(r => rType(r) === "EOS_SHIFT_REPORT" && posNo(rPos(r)) === posNo(c)) }));
  const po = rs.filter(r => rType(r) === "PAID_OUT");
  const poTotal = round2(po.reduce((a, r) => a + (Math.abs(parseNum(kfOf(r).amount)) || 0), 0));
  const subm = rep && rep.status !== "DRAFT";
  const done = tapes.filter(t => t.hits.some(h => h.status === "CONFIRMED")).length + (subm ? 1 : 0);
  const total = s.columns.length + 1;
  return installNudge() + `
    ${state.loadSlow ? `<div class="banner warn">${ICON.warn}<div>Records are taking longer than usual to load.</div></div>` : ""}
    <div class="card">
      <div><div class="eyebrow">Shift close · ${esc(dayName(state.date))}</div><h2>${esc(s.name)} ${esc(s.state)} · ${esc(ddmmyy(state.date))}</h2></div>
      <div class="row between small"><span class="muted">${loading ? "Loading records…" : `${done} of ${total} steps done`}</span><span class="mono small">${Math.round(done / total * 100)}%</span></div>
      <div class="meter" aria-hidden="true"><i style="width:${done / total * 100}%"></i></div>
    </div>
    <div class="card" style="gap:0">
      <h3 style="margin-bottom:6px">1 · Photograph the receipts</h3>
      ${tapes.map(t => docRow(`EFTPOS Receipts · ${t.c}`, t.hits, "EOS_SHIFT_REPORT", t.c)).join("")}
      <div class="check"><span class="ico ${po.length ? "ok" : ""}">${po.length ? ICON.check : TYPE_ICON.PAID_OUT}</span>
        <div class="grow"><div class="t">Paid-out receipts</div><div class="small muted">${po.length ? `${po.length} receipt${po.length > 1 ? "s" : ""} · ${fmtMoney(poTotal)}` : "One for each cash paid out (ice, hot food…)"}</div></div>
        <button class="btn sm ${po.length ? "" : "primary"}" data-act="captureFor" data-type="PAID_OUT" data-pos="">${po.length ? "Add" : "Capture"}</button></div>
      ${po.map(r => { const k = kfOf(r); return `<button class="subrow" data-act="openRec" data-id="${esc(r.id)}"><span>${esc(k.description || "No description")}</span><span class="mono">${esc(fmtMoney(Math.abs(parseNum(k.amount))))}</span></button>`; }).join("")}
    </div>
    <div class="card" style="gap:0">
      <h3 style="margin-bottom:6px">2 · Fill in the EOS report</h3>
      <div class="check"><span class="ico ${subm ? (rep.status === "FLAGGED" ? "warn" : "ok") : ""}">${subm ? (rep.status === "FLAGGED" ? ICON.warn : ICON.check) : ICON.doc}</span>
        <div class="grow"><div class="t">Daily Reconciliation (EOS) report</div><div class="small muted">${rep ? `<span class="mono">${esc(rep.id || "Draft")}</span>` : "Not started"}</div></div>
        ${rep && rep.id ? reportPill(rep) : `<button class="btn sm ${rs.length ? "primary" : ""}" data-tab="eos">Start</button>`}</div>
      ${rep && rep.status === "FLAGGED" ? `<div class="banner warn" style="margin-top:8px">${ICON.warn}<div>Submitted with ${rep.discrepancies?.length || 0} item${rep.discrepancies?.length === 1 ? "" : "s"} flagged to the business owner.</div></div>` : ""}
    </div>
    <p class="small muted" style="margin:0 2px">Capture the receipts first, then type the EOS report. The app compares the two and shows any differences before you submit.</p>`;
}

/* ───────────── Capture ───────────── */
function viewCapture() {
  const c = state.capture, s = site();
  if (c.stage === "reading") return viewReading();
  if (c.stage === "review") { const r = state.receipts.find(x => x.id === c.recordId); return r ? viewReceipt(r, true) : `<div class="empty">Loading…</div>`; }
  if (UC.dayLocked(s.code, state.date)) return `<div class="stack" style="gap:4px"><span class="eyebrow">Step 1 · Receipts</span><h2 style="font-size:24px">Capture a receipt</h2></div>
    <div class="banner info">${ICON.info}<div><b>This day is closed.</b> The EOS report for ${esc(s.name)} on ${esc(ddmmyy(state.date))} has been submitted, so receipts can't be added or changed. Pick another day with the date button above.</div></div>`;
  const dt = DOC_TYPES[c.type] || DOC_TYPES.EOS_SHIFT_REPORT;
  const word = s.columns[0].startsWith("Shift") ? "shift" : "POS";
  const types = Object.entries(DOC_TYPES).map(([k, v]) => `<button class="typeopt wide" data-act="type" data-type="${k}" aria-pressed="${c.type === k}"><span class="ti">${TYPE_ICON[k]}</span><span>${esc(v.label)}<small>${esc(v.sub)}</small></span></button>`).join("");
  return `
    <div class="stack" style="gap:4px"><span class="eyebrow">Step 1 · Receipts</span><h2 style="font-size:24px">Capture a receipt</h2>
      <p class="small muted" style="margin:0">Pick what you are photographing. Lay it flat in good light; take a long printout in parts, top to bottom.</p></div>
    <div class="card"><div class="typelist">${types}</div>
      ${dt.needsPos || dt.posOptional ? `<label class="stack small" style="gap:4px"><span class="muted">Which ${word}?${dt.posOptional ? " (optional)" : ""}</span>
        <select class="field" id="posSel">${[`<option value="">${dt.posOptional ? "Not sure" : "Choose…"}</option>`, ...s.columns.map(p => `<option ${c.pos === p ? "selected" : ""}>${esc(p)}</option>`)].join("")}</select></label>` : ""}
    </div>
    <div class="card">
      <div class="row between"><h3>Photo</h3><span class="small muted">${c.photos.length ? `${c.photos.length} photo${c.photos.length > 1 ? "s" : ""} of one document` : ""}</span></div>
      ${c.photos.length ? `<div class="photos">${c.photos.map((p, i) => `<div class="ph"><img src="${esc(p.url)}" alt="Photo ${i + 1}"><span class="n">${i + 1}</span><button class="x" data-act="rmPhoto" data-i="${i}" aria-label="Remove photo ${i + 1}">${ICON.x}</button></div>`).join("")}
        <label class="ph add" for="fileCam"><span>+ Add part ${c.photos.length + 1}</span><span class="muted" style="font-weight:400">same document</span></label></div>`
      : `<div class="dropzone" id="drop">
          <label class="btn primary block" for="fileCam">${ICON.cam} Take photo</label>
          <label class="btn block" for="fileLib">${ICON.img} Choose from photos</label>
          <button class="btn ghost block" data-act="samples">Use a sample photo</button>
        </div>`}
      ${c.photos.length ? `<div class="btnrow"><button class="btn" data-act="clearPhotos">Start again</button><button class="btn primary" data-act="read" ${Store.mode === "connecting" ? "disabled" : ""}>${ICON.sparkle} Read and save</button></div>
        <p class="small muted" style="margin:0">Saved first with a unique ID and time, then read.</p>` : ""}
    </div>`;
}
function viewReading() {
  const p = state.capture.progress || {};
  const st = k => p.fail === k ? "fail" : p.done?.includes(k) ? "done" : p.now === k ? "now" : "";
  const step = (k, n, title, sub) => `<div class="step ${st(k)}"><span class="b"><span>${p.done?.includes(k) ? ICON.check : n}</span></span><div><div style="font-weight:600">${title}</div><div class="small muted">${sub}</div></div></div>`;
  return `
    <div class="stack" style="gap:4px"><span class="eyebrow">Step 1 · Receipts</span><h2 style="font-size:24px">Reading your receipt</h2></div>
    <div class="card">
      <div class="steps">
        ${step("save", 1, "Save photos as evidence", p.id ? `<span class="mono">${esc(p.id)}</span> · ${esc(p.savedAt || "")}` : "Creating record ID…")}
        ${step("read", 2, svc.aiImages ? "Read every field with AI" : "Load result", p.readNote || (p.now === "read" ? `Working… ${p.secs||0}s${p.chars ? ` · ${p.chars.toLocaleString()} characters read` : ""}` : "Waiting"))}
        ${step("check", 3, "Check the arithmetic", p.checkNote || "Totals are added up again to catch misreads")}
      </div>
      ${p.now === "read" && svc.aiImages ? `<button class="btn" data-act="stopRead">Stop reading</button>` : ""}
      ${p.error ? `<div class="banner warn">${ICON.warn}<div>${esc(p.error)}</div></div>${p.fail === "save" ? `<div class="btnrow"><button class="btn" data-act="backToPick">Back</button><button class="btn primary" data-act="read">Try again</button></div>` : `<div class="btnrow"><button class="btn" data-act="toReview">Enter fields by hand</button><button class="btn primary" data-act="retryRead">Try again</button></div>`}` : ""}
    </div>`;
}

/* Tiling: long thermal tapes are sliced so each piece keeps legible text after downsizing */
async function tilesFor(blob, allowTiles) {
  let bmp;
  try { bmp = await createImageBitmap(blob, { imageOrientation:"from-image" }); } catch { bmp = await createImageBitmap(blob); }
  const w = bmp.width, h = bmp.height, out = [];
  let segs = [[0, h]];
  if (allowTiles && h / w > 1.9) {
    const tileH = Math.round(w * 1.5), ov = Math.round(w * 0.15), step = tileH - ov; segs = [];
    for (let y = 0; y < h; y += step) { const y1 = Math.min(h, y + tileH); segs.push([y, y1]); if (y1 >= h) break; }
  }
  for (const [y0, y1] of segs) {
    const sh = y1 - y0, sc = Math.min(1, Math.sqrt(1150000 / (w * sh)));
    const cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(w * sc)); cv.height = Math.max(1, Math.round(sh * sc));
    cv.getContext("2d").drawImage(bmp, 0, y0, w, sh, 0, 0, cv.width, cv.height);
    out.push(await new Promise(r => cv.toBlob(r, "image/jpeg", 0.9)));
  }
  bmp.close?.();
  return out;
}
async function thumbFor(blob) {
  let bmp; try { bmp = await createImageBitmap(blob, { imageOrientation:"from-image" }); } catch { bmp = await createImageBitmap(blob); }
  const sc = Math.min(1, 220 / bmp.width, 520 / bmp.height);
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  const d = { url: cv.toDataURL("image/jpeg", 0.6), w: bmp.width, h: bmp.height }; bmp.close?.(); return d;
}

function buildPrompt(type, s, date, nPhotos, nImages) {
  const typeLine = type === "AUTO" ? "a piece of end-of-shift paperwork from a fuel service station (work out which type)" : `${DOC_TYPES[type].label} (${DOC_TYPES[type].sub})`;
  const keys = type === "AUTO" ? Object.entries(KEYS).map(([k,v]) => `- if ${k}: ${v}`).join("\n") : KEYS[type];
  return `You are the reading step of a read-only reconciliation tool for fuel service stations in Australia.
The attached ${nImages > 1 ? `${nImages} images show` : "image shows"} ONE document: ${typeLine}. Site: ${s.business}, ${s.state}. Business date chosen by staff: ${ddmmyy(date)}.
${nImages > 1 ? `The images are consecutive slices of the same document in order from top to bottom${nPhotos > 1 ? " (the staff member photographed it in parts)" : ""}. Neighbouring slices overlap slightly: include each printed line once only.` : ""}

Do NOT transcribe sensitive details: ABN or ACN numbers, street addresses, phone numbers, email addresses, card or account numbers, approval or auth codes, or people's names (a shared POS login such as "Clerk 1" is fine). Leave those lines out completely.
Transcribe every other printed, stamped or handwritten field exactly as it appears. Do not calculate, correct, round, reorder or guess. Keep brackets, minus signs, $ signs, commas and decimals as printed. If a value cannot be read, write "?" and give confidence "l".

Reply with only one JSON object:
{
 "document_type": one of ${Object.keys(KEYS).map(k => `"${k}"`).join(", ")},
 "title": the printed title,
 "printed_by": business or site name as printed, or "",
 "header": [[label, value, conf], ...],
 "sections": [{"name": heading as printed, "rows": [[label, count_or_qty, value, conf], ...]}, ...],
 "tables": [{"name": ..., "columns": [...], "rows": [[cell, ...], ...]}, ...],
 "handwriting": [{"text": ..., "location": ...}],
 "key_fields": { ... },
 "legibility": "good" | "fair" | "poor",
 "issues": [short notes about anything unclear, cut off or inconsistent]
}
conf is "h" (clearly legible), "m" (probably right) or "l" (uncertain). Use "" for an empty count.
Use "sections" for label / count / value lines, e.g. ["EFTPOS", "622", "39705.14", "h"]. Use "tables" for grids with column headings (cash declaration, department sales, pump readings, tank dips).
key_fields: ${type === "AUTO" ? "\n" + keys : keys}
Copy key_fields numbers as plain JSON numbers (brackets mean negative; no $ or commas). Leave out any key whose value is not printed. Never write 0 for a value that is not on the document.`;
}

async function startRead() {
  const c = state.capture, s = site();
  if (!c.photos.length) return;
  if (UC.dayLocked(s.code, state.date)) { toast("The EOS report for this day is submitted. Receipts can't be added."); return; }
  // Duplicate photo check (same bytes already saved)
  const firstHash = c.photos[0].sha256;
  if (firstHash && !c.dupOk) {
    const dup = state.receipts.find(r => r.photos?.some(p => p.sha256 === firstHash));
    if (dup) return openSheet(`<h2>Already uploaded</h2><p class="small" style="margin:0">This photo was saved before as <b class="mono">${esc(dup.id)}</b> on ${esc(fmtStamp(dup.captured_at, SITES[dup.site]?.tz))}. Uploading it again creates a second record.</p>
      <div class="btnrow"><button class="btn" data-act="openRec" data-id="${esc(dup.id)}">Open existing</button><button class="btn primary" data-act="dupOk">Upload again</button></div>`);
  }
  c.dupOk = false;
  c.stage = "reading"; c.progress = { now:"save", done:[] }; render();
  const id = newId("RCP", s.code, state.date);
  const now = new Date().toISOString();
  const photos = [];
  for (const p of c.photos) {
    let asset = null, assetNote = null;
    if (assetsApi) { try { const up = await assetsApi.upload(p.blob); asset = { id: up.id, url: up.url, bytes: up.sizeBytes }; } catch (e) { assetNote = e?.code || "upload_failed"; } }
    photos.push({ sha256: p.sha256, bytes: p.blob.size, width: p.w, height: p.h, source: p.source, asset_id: asset?.id || null, thumb: p.thumb, asset_note: assetNote });
    if (asset?.url) p.assetUrl = asset.url;
  }
  const rec = {
    id, site: s.code, business_date: state.date, captured_at: now, captured_tz: s.tz, uploaded_by: svc.uid || null,
    doc_type_selected: c.type, pos: c.pos || "", document_type: c.type === "AUTO" ? null : c.type,
    status: "UPLOADED", photos, source: c.sampleId ? "sample" : "device", sample_id: c.sampleId || null,
    extraction: null, key_fields_confirmed: null, corrections: [], checks: [],
    audit: [auditEvent("captured", `${photos.length} photo${photos.length === 1 ? "" : "s"} (${c.sampleId ? "sample" : "device"})`, { actor:auditActor(), at:now })]
  };
  try { await UC.saveReceipt(rec); }
  catch (e) { c.progress = { fail:"save", done:[], error:`The record could not be saved (${e?.code || "error"}). Check your connection and try again.` }; render(); return; }
  photos.forEach((ph, i) => blobUrls.set(`${id}:${i}`, c.photos[i].url));
  c.recordId = id;
  c.progress = { now:"read", done:["save"], id, savedAt: fmtStamp(now, s.tz), secs:0 }; render();
  await runExtraction(rec);
}

let readCtl = null, readTimer = null;
async function runExtraction(rec) {
  const c = state.capture, s = SITES[rec.site], t0 = Date.now();
  const tick = () => { if (state.capture.progress?.now === "read") { state.capture.progress.secs = Math.round((Date.now()-t0)/1000); if (state.route === "capture") patchReading(); } };
  clearInterval(readTimer); readTimer = setInterval(tick, 1000);
  let result = null, engine = null, err = null, tiles = 0;
  if (svc.aiImages && sampleFn) {
    try {
      let imgs = [];
      for (const p of c.photos) imgs.push(...await tilesFor(p.blob, true));
      if (imgs.length > svc.maxImages) { imgs = []; for (const p of c.photos) imgs.push(...await tilesFor(p.blob, false)); }
      if (imgs.length > svc.maxImages) throw { code:"too_many", message:`At most ${svc.maxImages} photos can be read at once.` };
      tiles = imgs.length;
      readCtl = new AbortController();
      result = await sampleFn.json(buildPrompt(c.type, s, rec.business_date, c.photos.length, imgs.length), {
        images: imgs, modelTier: "default", signal: readCtl.signal,
        onText: ({ text }) => { if (state.capture.progress) { state.capture.progress.chars = text.length; } }
      });
      engine = "Claude vision (artifact sample capability, default tier)";
      if (!result || typeof result !== "object" || !Array.isArray(result.sections)) throw { code:"invalid_json", message:"The reply was not in the expected shape." };
    } catch (e) { err = e; result = null; }
  }
  if (!result && rec.sample_id && err?.code !== "cancelled") {
    try { const all = await (await fetch(ASSET_BASE + "samples/extractions.json")).json(); result = all[rec.sample_id]; engine = "Pre-read sample result (AI reading not available in this view)"; } catch {}
  }
  clearInterval(readTimer); readCtl = null;
  const doneAt = new Date().toISOString();
  if (!result) {
    const why = err?.code === "cancelled" ? "Reading was stopped." : err?.code === "not_granted" ? "AI reading was not allowed for this page." : err?.code === "rate_limited" ? "Too many reads just now. Wait a minute and try again." : err?.code === "image_rejected" ? "The photo could not be used. Try a clearer photo." : !svc.aiImages ? "AI reading is not available in this view." : `The receipt could not be read (${err?.code || "error"}).`;
    rec.status = "OCR_FAILED"; rec.extraction = { engine: engine || "none", extracted_at: doneAt, error: err?.code || "unavailable" };
    await UC.saveReceipt(rec).catch(() => {});
    c.progress = { ...c.progress, now:null, fail:"read", error: why + " The photos are saved; you can enter the key fields by hand." };
    render(); return;
  }
  const type = result.document_type && KEYS[result.document_type] ? result.document_type : (c.type !== "AUTO" ? c.type : "OTHER");
  rec.document_type = type;
  if (!rec.pos && result.key_fields?.pos_terminal) { const n = posNo(result.key_fields.pos_terminal); const col = s.columns.find(x => posNo(x) === n); if (col) rec.pos = col; }
  result = scrubSensitive(result);
  rec.extraction = { engine, extracted_at: doneAt, duration_ms: Date.now() - t0, images_sent: tiles || null, result };
  rec.key_fields_confirmed = JSON.parse(JSON.stringify(result.key_fields || {}));
  rec.checks = checksFor(type, rec.key_fields_confirmed);
  rec.status = "READ";
  rec.audit = [...(rec.audit || []), auditEvent("read", engine, { actor:{ id:null, name:"AI reader" }, at:doneAt })];
  await UC.saveReceipt(rec).catch(() => {});
  const bad = rec.checks.filter(x => !x.ok).length;
  c.progress = { ...c.progress, now:null, done:["save","read","check"], readNote:`${countFields(result)} fields captured`, checkNote: rec.checks.length ? (bad ? `${bad} of ${rec.checks.length} checks need a look` : `All ${rec.checks.length} checks add up`) : "No totals to check on this document" };
  render();
  setTimeout(() => { if (state.capture.recordId === rec.id && state.capture.stage === "reading") { state.capture.stage = "review"; render(); $("#view").scrollTop = 0; } }, 900);
}
function patchReading() { const v = $("#view"); if (v && state.capture.stage === "reading") v.innerHTML = viewReading(); }
function countFields(r) { let n = (r.header||[]).length; (r.sections||[]).forEach(s => n += (s.rows||[]).length); (r.tables||[]).forEach(t => n += (t.rows||[]).length * Math.max(1,(t.columns||[]).length-1)); return n; }

/* Sensitive details are never stored: drop lines that look like an ABN/ACN, address, phone, email or card number */
const SENSITIVE_LABEL = /\b(abn|acn|address|addr|street|phone|tel|mobile|email|e-mail|card ?no|card number|pan|account no|bsb|auth(orisation)? code|approval code|signed|signature|name)\b/i;
const SENSITIVE_VALUE = [/\b\d{2}\s?\d{3}\s?\d{3}\s?\d{3}\b/, /\bA\.?C\.?N\.?\s?\d/i, /\bABN\b/i, /[\w.+-]+@[\w-]+\.[\w.]+/, /\b\d{1,4}\s+[A-Za-z]+\s+(Rd|Road|St|Street|Ave|Avenue|Hwy|Highway|Dr|Drive|Pde|Parade|Ln|Lane|Cres|Ct|Pl)\b/i, /\b(?:\d{4}[ -]?){3}\d{1,7}\b/, /(?:\+61\s?|\b0)[2-478]\d{2}[ -]?\d{3}[ -]?\d{3}\b/];
function isSensitive(...parts) { const t = parts.filter(x => x !== undefined && x !== null).join(" "); return SENSITIVE_LABEL.test(String(parts[0] ?? "")) || SENSITIVE_VALUE.some(re => re.test(t)); }
function scrubSensitive(res) {
  if (!res || typeof res !== "object") return res;
  const r = JSON.parse(JSON.stringify(res)); let n = 0;
  const keep = (row, label, ...vals) => { if (isSensitive(label, ...vals)) { n++; return false; } return true; };
  if (Array.isArray(r.header)) r.header = r.header.filter(h => keep(h, h?.[0], h?.[1]));
  (r.sections || []).forEach(sec => { if (Array.isArray(sec.rows)) sec.rows = sec.rows.filter(x => keep(x, x?.[0], x?.[2])); });
  (r.tables || []).forEach(t => { if (Array.isArray(t.rows)) t.rows = t.rows.filter(x => keep(x, "", ...(x || []))); });
  if (Array.isArray(r.handwriting)) r.handwriting = r.handwriting.filter(hw => keep(hw, "", hw?.text));
  if (r.printed_by && isSensitive("", r.printed_by)) { r.printed_by = ""; n++; }
  if (r.key_fields && typeof r.key_fields === "object") for (const k of ["abn","acn","address","phone","email","terminal_id","card_number","approval_code"]) if (k in r.key_fields) { delete r.key_fields[k]; n++; }
  if (n) r.issues = [...(r.issues || []), `${n} sensitive detail${n === 1 ? " was" : "s were"} left out (ABN, address, phone, email, card number or name).`];
  return r;
}

/* Deterministic checks: the rules decide, AI only reads */
function checksFor(type, k) {
  const out = [], near = (a,b) => Math.abs(a-b) < 0.015, n = v => isNum(v);
  if (type === "EOS_SHIFT_REPORT") {
    if (n(k.gross_sales) && n(k.promotions) && n(k.nett_sales)) { const v = round2(k.gross_sales - Math.abs(k.promotions)); out.push({ name:"Gross sales less promotions equals nett sales", ok: near(v, k.nett_sales), detail:`${fmtMoney(k.gross_sales)} − ${fmtMoney(Math.abs(k.promotions))} = ${fmtMoney(v)}; tape says ${fmtMoney(k.nett_sales)}` }); }
    if (n(k.fuel_sales) && n(k.shop_sales) && n(k.nett_sales)) { const v = round2(k.fuel_sales + k.shop_sales); out.push({ name:"Fuel plus shop equals nett sales", ok: near(v, k.nett_sales), detail:`${fmtMoney(k.fuel_sales)} + ${fmtMoney(k.shop_sales)} = ${fmtMoney(v)}; tape says ${fmtMoney(k.nett_sales)}` }); }
    if (Array.isArray(k.fuel_grades) && k.fuel_grades.length && n(k.fuel_sales)) { const v = round2(k.fuel_grades.reduce((a,g) => a + (parseNum(g.amount) || 0), 0)); out.push({ name:"Fuel grades add up to fuel sales", ok: near(v, k.fuel_sales), detail:`Grades total ${fmtMoney(v)}; tape says ${fmtMoney(k.fuel_sales)}` }); }
    if (Array.isArray(k.fuel_grades) && k.fuel_grades.length && n(k.fuel_litres_total)) { const v = round2(k.fuel_grades.reduce((a,g) => a + (parseNum(g.litres) || 0), 0)); out.push({ name:"Grade litres add up to total litres", ok: Math.abs(v - k.fuel_litres_total) < 0.02, detail:`${fmtNum(v)} L vs ${fmtNum(k.fuel_litres_total)} L` }); }
  }
  if (type === "EFTPOS_SETTLEMENT" && Array.isArray(k.batches)) {
    k.batches.forEach(b => {
      if (Array.isArray(b.cards) && n(parseNum(b.net_amount))) { const v = round2(b.cards.reduce((a,c) => a + (parseNum(c.amount) || 0), 0)); out.push({ name:`Batch ${b.batch_no || "?"}: card subtotals equal net amount`, ok: near(v, parseNum(b.net_amount)), detail:`Cards ${fmtMoney(v)}; net ${fmtMoney(parseNum(b.net_amount))}` }); }
      const sa = parseNum(b.sales_amount), ca = parseNum(b.cash_amount), ra = parseNum(b.refunds_amount), na = parseNum(b.net_amount);
      if ([sa,ca,ra,na].every(n)) { const v = round2(sa + ca - ra); out.push({ name:`Batch ${b.batch_no || "?"}: sales + cash-out − refunds equals net`, ok: near(v, na), detail:`${fmtMoney(sa)} + ${fmtMoney(ca)} − ${fmtMoney(ra)} = ${fmtMoney(v)}` }); }
    });
  }
  if (type === "PAID_OUT") { const a = parseNum(k.amount); out.push({ name:"Paid-out amount found", ok: isNum(a) && a !== 0, detail: isNum(a) ? fmtMoney(Math.abs(a)) : "Not read: type it in from the photo" }); }
  if (type === "FUEL_CONTROL_WORKSHEET" && Array.isArray(k.tanks)) {
    k.tanks.forEach(t => {
      const p = parseNum(t.previous_dip), d = parseNum(t.delivery), c = parseNum(t.current_dip), s = parseNum(t.dip_sales);
      if ([p,d,c,s].every(n)) out.push({ name:`${t.grade}: dips agree with dip sales`, ok: Math.abs(p + d - c - s) < 0.5, detail:`${p} + ${d} − ${c} = ${round2(p+d-c)} L; sheet says ${s} L` });
    });
  }
  return out;
}

/* Receipt review / detail */
function photoSrc(r, i) { return blobUrls.get(`${r.id}:${i}`) || (r.photos[i]?.asset_id ? "/_blob/" + r.photos[i].asset_id : r.photos[i]?.thumb); }
function viewReceipt(r, inCapture) {
  const s = SITES[r.site] || site(), res = r.extraction?.result, kf = r.key_fields_confirmed || {};
  const dayIsLocked = UC.dayLocked(r.site, r.business_date);
  const editable = state.role === "staff" && !dayIsLocked && ["READ","MANUAL","OCR_FAILED","UPLOADED"].includes(r.status);
  const type = rType(r);
  const bad = (r.checks || []).filter(x => !x.ok);
  return `
    ${inCapture ? `<span class="eyebrow">Step 1 · Check and confirm</span>` : `<button class="btn sm ghost" style="align-self:flex-start;padding-left:0" data-act="closeDetail">‹ Back</button>`}
    <h2 style="font-size:22px">${esc(typeLabel(type))}${r.pos ? ` · ${esc(r.pos)}` : ""}</h2>
    <div class="card">
      <div class="row between"><span class="mono" style="font-weight:600">${esc(r.id)}</span>${statusPill(r.status)}</div>
      <div class="small muted">${esc(s.name)} · business date ${esc(ddmmyy(r.business_date))} · saved ${esc(fmtStamp(r.captured_at, s.tz))}${r.source === "sample" ? " · sample photo" : ""}</div>
      <div class="photos">${r.photos.map((p, i) => `<a class="ph" href="${esc(photoSrc(r, i))}" target="_blank" rel="noopener" aria-label="Open photo ${i + 1}"><img src="${esc(photoSrc(r, i))}" alt="Photo ${i + 1}"><span class="n">${i + 1}</span></a>`).join("")}</div>
    </div>
    ${r.checks?.length ? `<div class="card">${bad.length
        ? `<h3>${bad.length} total${bad.length > 1 ? "s don't" : " doesn't"} add up</h3><div class="stack">${r.checks.map(ck => `<div class="ck ${ck.ok ? "ok" : "bad"}"><span class="i">${ck.ok ? ICON.check : ICON.x}</span><div><div>${esc(ck.name)}</div><div class="d">${esc(ck.detail)}</div></div></div>`).join("")}</div><p class="small muted" style="margin:0">Usually a misread figure: compare it with the photo.</p>`
        : `<div class="ck ok"><span class="i">${ICON.check}</span><div><div><b>${r.checks.length === 1 ? esc(r.checks[0].name) : `All ${r.checks.length} totals add up`}</b></div><div class="d">${r.checks.length === 1 ? esc(r.checks[0].detail) : r.checks.map(c => esc(c.name)).join(" · ")}</div></div></div>`}</div>` : ""}
    <div class="card">
      <div class="row between"><h3>Key figures</h3><span class="small muted">${editable ? "Compare with the photo" : r.status === "CONFIRMED" ? "Confirmed" : ""}</span></div>
      ${keyFieldsHtml(kf, type, editable)}
      ${editable ? `<p class="small muted" style="margin:0">Change a figure only if the photo clearly shows something different. The original reading is kept.</p>` : ""}
      ${r.corrections?.length ? `<div class="small"><b>${r.corrections.length} correction${r.corrections.length > 1 ? "s" : ""}:</b> ${r.corrections.map(x => `<span class="mono">${esc(x.field)}</span> ${esc(String(x.from ?? "blank"))} → ${esc(String(x.to ?? "blank"))}`).join("; ")}</div>` : ""}
    </div>
    ${res ? `<div class="card"><details><summary class="row between"><b>Everything captured</b><span class="small muted">${countFields(res)} fields, as printed</span></summary>
        <div class="stack" style="margin-top:10px">${tapeHtml(res)}
        ${res.issues?.length ? `<div class="banner warn">${ICON.warn}<div>${res.issues.map(esc).join("<br>")}</div></div>` : ""}
        <details><summary class="small" style="color:var(--accent);font-weight:600">Show raw JSON</summary><pre class="json">${esc(JSON.stringify(res, null, 2))}</pre></details>
        <div class="small muted">Read by: ${esc(r.extraction?.engine || "—")}${r.extraction?.images_sent ? ` · ${r.extraction.images_sent} image slices` : ""}</div></div></details></div>`
      : r.status === "OCR_FAILED" || r.status === "MANUAL" ? `<div class="banner warn">${ICON.warn}<div>This receipt was not read automatically. Type the key figures above from the photo.</div></div>` : ""}
    <div class="card"><details><summary class="row between"><b>Evidence record</b><span class="small muted">ID, time, fingerprint</span></summary>
      <dl class="meta" style="margin-top:10px">
        <dt>Saved by</dt><dd data-uid="${esc(r.uploaded_by || "")}">${r.uploaded_by && r.uploaded_by === svc.uid ? "You" : "—"}</dd>
        ${r.extraction?.extracted_at ? `<dt>Read</dt><dd>${esc(fmtStamp(r.extraction.extracted_at, s.tz))}${r.extraction.duration_ms ? ` · ${Math.round(r.extraction.duration_ms / 1000)}s` : ""}</dd>` : ""}
        ${r.confirmed_at ? `<dt>Confirmed</dt><dd>${esc(fmtStamp(r.confirmed_at, s.tz))}</dd>` : ""}
        ${r.photos.map((p, i) => `<dt>Photo ${i + 1}</dt><dd>SHA-256 ${esc(p.sha256 ? p.sha256.slice(0, 16) + "…" : "n/a")} · ${esc(p.width || "?")}×${esc(p.height || "?")} · ${Math.round((p.bytes || 0) / 1024)} KB</dd>`).join("")}
      </dl></details></div>
    ${editable ? `<div class="stickybar"><button class="btn" data-act="${inCapture ? "captureNext" : "closeDetail"}">${inCapture ? "Later" : "Back"}</button><button class="btn primary" data-act="confirm" data-id="${esc(r.id)}">${ICON.check} Confirm figures</button></div>`
      : inCapture ? `<div class="stickybar"><button class="btn" data-tab="today">Done</button><button class="btn primary" data-act="captureNext">${ICON.cam} Capture next</button></div>` : ""}`;
}
const KF_LABEL = { pos_terminal:"POS / terminal", audit_no:"Audit #", period_from:"Period from", period_to:"Period to", gross_sales:"Gross sales", promotions:"Promotions", nett_sales:"Nett sales", rounding:"Rounding", paid_out:"Paid out", paid_in:"Paid in", tender_cash:"Cash tendered", tender_eftpos:"EFTPOS", tender_manual_eftpos:"Manual EFTPOS", tender_motor_pass:"Motor Pass", tender_fleet_card:"Fleet Card", tender_amex:"AMEX", tender_mobil_card:"Mobil Card", tender_account:"Account", cash_out:"Cash out", fuel_sales:"Fuel sales", shop_sales:"Shop sales", safe_drop:"Safe drop amount", cash_expected:"Cash expected", cash_actual:"Cash actual", cash_variance:"Cash variance", fuel_litres_total:"Fuel litres total", number_of_sales:"Number of sales", refunds_amount:"Refunds", voids_amount:"Voids", gst:"GST", host:"Host", terminal_id:"Terminal ID", settlement_datetime:"Settled at", amount:"Amount", worksheet_date:"Worksheet date", receipt_no:"Receipt #", receipt_datetime:"Date and time", description:"What it was for", payment_method:"Paid by", clerk:"POS login", supplier:"Supplier" };
const TEXT_KEYS = new Set(["receipt_no","pos_terminal","audit_no","period_from","period_to","host","terminal_id","settlement_datetime","worksheet_date","supplier","invoice_no","invoice_datetime","description","payment_method","merchant","receipt_datetime","card_type","approval_code","clerk","docket_datetime","count_datetime","document_date"]);
function keyFieldsHtml(kf, type, editable) {
  const keys = Object.keys(kf);
  const scal = keys.filter(k => !Array.isArray(kf[k]) && (typeof kf[k] !== "object" || kf[k] === null));
  const arrs = keys.filter(k => Array.isArray(kf[k]));
  if (!keys.length && !editable) return `<p class="small muted" style="margin:0">No key fields.</p>`;
  const base = type === "EOS_SHIFT_REPORT" ? ["pos_terminal","nett_sales","fuel_sales","shop_sales","tender_eftpos","tender_manual_eftpos","tender_motor_pass","tender_fleet_card","tender_amex","tender_account","paid_out","safe_drop","fuel_litres_total"] : type === "PAID_OUT" ? ["amount","description","receipt_datetime","receipt_no"] : [];
  const all = [...new Set([...base.filter(b => editable || b in kf), ...scal])];
  const show = v => isNum(v) && !Number.isInteger(v) ? v.toFixed(Math.max(2, (String(v).split(".")[1] || "").length)) : v;
  const inp = (path, v, isText) => `<input class="field ${isText ? "text" : ""} ${v === null || v === undefined || v === "" ? "blank" : ""}" data-kf="${esc(path)}" value="${esc(show(v) ?? "")}" ${isText ? "" : 'inputmode="decimal"'} ${editable ? "" : "disabled"} placeholder="${editable ? "not printed" : ""}" aria-label="${esc(KF_LABEL[path] || path)}">`;
  let html = `<div class="kf">${all.map(k => `<label>${esc(KF_LABEL[k] || k.replace(/_/g," "))}</label>${inp(k, kf[k], TEXT_KEYS.has(k))}`).join("")}</div>`;
  for (const a of arrs) {
    const rows = kf[a].filter(x => x && typeof x === "object");
    if (!rows.length) continue;
    const cols = [...new Set(rows.flatMap(o => Object.keys(o)))].filter(c => !Array.isArray(rows[0][c]));
    const nested = [...new Set(rows.flatMap(o => Object.keys(o)))].filter(c => rows.some(o => Array.isArray(o[c])));
    html += `<div class="eyebrow" style="margin-top:6px">${esc(a.replace(/_/g," "))}</div><div class="minitable"><table><thead><tr>${cols.map(c => `<th>${esc(c.replace(/_/g," "))}</th>`).join("")}</tr></thead><tbody>
      ${rows.map((o,i) => `<tr>${cols.map((c,j) => j === 0 ? `<td>${esc(o[c])}</td>` : `<td>${inp(`${a}.${i}.${c}`, o[c], typeof o[c] === "string" && parseNum(o[c]) === null)}</td>`).join("")}</tr>
        ${nested.map(nk => Array.isArray(o[nk]) ? `<tr><td colspan="${cols.length}" class="small muted" style="font-weight:400">${esc(nk)}: ${o[nk].map(x => esc(`${x.scheme || x.description || x.denomination || ""} ${x.count ?? x.qty ?? ""} × ${fmtMoney(parseNum(x.amount))}`)).join(" · ")}</td></tr>` : "").join("")}`).join("")}
    </tbody></table></div>`;
  }
  return html;
}
function tapeHtml(res) {
  const confCls = c => c === "l" ? "low" : c === "m" ? "mid" : "";
  const head = (res.header || []).map(h => `<div class="tl ${confCls(h[2])}"><span class="l">${esc(h[0])}</span><span class="c"></span><span class="v">${esc(h[1])}</span></div>`).join("");
  const secs = (res.sections || []).map((s,i) => `<details class="sec" ${i < 3 ? "open" : ""}><summary><div class="sh"><span>${esc(s.name)} · ${(s.rows||[]).length}</span></div></summary>
      ${(s.rows || []).map(r => `<div class="tl ${confCls(r[3])}"><span class="l">${esc(r[0])}</span><span class="c">${esc(r[1])}</span><span class="v">${esc(r[2])}</span></div>`).join("")}</details>`).join("");
  const tabs = (res.tables || []).map(t => `<details class="sec"><summary><div class="sh"><span>${esc(t.name)} · ${(t.rows||[]).length} rows</span></div></summary>
      <div class="tablewrap"><table class="grid"><thead><tr>${(t.columns||[]).map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${(t.rows||[]).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`).join("");
  const hw = (res.handwriting || []).length ? `<div class="sec"><div class="sh"><span>Handwriting</span></div>${res.handwriting.map(h => `<div class="tl"><span class="l">${esc(h.text)}</span><span class="c"></span><span class="v">${esc(h.location||"")}</span></div>`).join("")}</div>` : "";
  return `<div class="tape"><div class="tt">${esc(res.title || "Document")}</div>${res.printed_by ? `<div style="text-align:center" class="muted">${esc(res.printed_by)}</div>` : ""}${head}${secs}${tabs}${hw}</div>
    <div class="row small muted" style="gap:14px;flex-wrap:wrap"><span><span class="mono" style="text-decoration:underline dotted">0.00</span> probably right</span><span><span class="mono" style="background:var(--warn-soft);color:var(--warn);padding:0 3px;border-radius:3px">0.00</span> uncertain, check the photo</span></div>`;
}
function setDeep(obj, path, val) { const ps = path.split("."); let o = obj; for (let i = 0; i < ps.length-1; i++) o = o[ps[i]]; o[ps[ps.length-1]] = val; }
function getDeep(obj, path) { return path.split(".").reduce((o,k) => o == null ? undefined : o[k], obj); }
async function confirmReceipt(id) {
  const found = state.receipts.find(x => x.id === id); if (!found) return;
  const btn = document.querySelector('[data-act="confirm"]'); if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }
  try {
  const r = mutable(found);
  const kf = r.key_fields_confirmed || {}; const orig = r.extraction?.result?.key_fields || {}; const corr = [];
  document.querySelectorAll("[data-kf]").forEach(inp => {
    const path = inp.dataset.kf, isText = inp.classList.contains("text");
    const raw = inp.value.trim(); const val = raw === "" ? null : isText ? raw : parseNum(raw);
    const before = getDeep(orig, path);
    const cur = getDeep(kf, path);
    if (String(val ?? "") !== String(cur ?? "")) { try { setDeep(kf, path, val); } catch {} }
    if (String(val ?? "") !== String(before ?? "")) corr.push({ field: path, from: before ?? null, to: val, at: new Date().toISOString(), by: svc.uid || null });
  });
  const at = new Date().toISOString(), before = found.key_fields_confirmed || orig; // what was on screen before this confirmation
  // The history keeps who changed which figure, from what the AI read to what staff confirmed
  corr.forEach(x => { x.by = state.user?.id || x.by; x.by_name = state.user?.name || ""; x.at = at; });
  r.key_fields_confirmed = kf; r.corrections = corr;
  r.audit = [...(r.audit || []), ...receiptChanges(before, kf, { actor:auditActor(), at, labelOf:f => KF_LABEL[f] || f }), auditEvent("confirmed", `${corr.length} figure${corr.length === 1 ? "" : "s"} differ from the AI reading`, { actor:auditActor(), at })];
  const type = r.document_type || r.doc_type_selected;
  if (type && type !== "AUTO") r.checks = checksFor(type, kf);
  if (!r.pos && kf.pos_terminal) { const col = SITES[r.site].columns.find(x => posNo(x) === posNo(kf.pos_terminal)); if (col) r.pos = col; }
  r.status = "CONFIRMED"; r.confirmed_at = at; r.confirmed_by = state.user?.id || svc.uid || null; r.confirmed_by_name = state.user?.name || "";
  await UC.saveReceipt(r);
  const i = state.receipts.findIndex(x => x.id === r.id); if (i >= 0) state.receipts[i] = r;
  toast(`Confirmed · ${typeLabel(type)}${r.pos ? " " + r.pos : ""}`);
  resetCapture(); state.detailId = null; state.route = "today"; closeSheet();
  render(); $("#view").scrollTop = 0;
  } catch (e) {
    console.error("confirm failed", e);
    toast(e?.code === "locked" ? e.message : `Could not save the figures (${e?.code || e?.message || "error"}). Try again.`);
    if (btn) { btn.disabled = false; btn.innerHTML = `${ICON.check} Confirm figures`; }
  }
}

/* ───────────── EOS report (Step 2): staff type the figures ───────────── */
