// Runs only on the Mycelium page: starts the call on the Spore line exactly as if the number was typed into Calls.
// Mycelium itself then opens Data entry with the number and asks for the after-call note.
(() => {
  const alive = () => { try { return !!chrome.runtime.id; } catch (e) { return false; } };
  if ((window.__mycCallRx && window.__mycCallRx()) || /register\.html/.test(location.pathname)) return; window.__mycCallRx = alive; // a copy left behind by an older version of the add-on no longer counts
  const $ = (s) => document.querySelector(s), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(250); } return null; };
  const send = (m) => { try { chrome.runtime.sendMessage(m, () => void chrome.runtime.lastError); } catch (e) {} };
  const signedOut = () => { const a = $("#auth"); return !!a && getComputedStyle(a).display !== "none" && !!a.querySelector("form"); };
  let busy = false, lastState = "", typed = false; // typed = the recruiter has changed something in Data entry herself since the last call
  document.addEventListener("input", (e) => { if (e.isTrusted && e.target instanceof Element && e.target.closest("#deskBox, .desk, [data-desk]")) typed = true; }, true);
  document.addEventListener("click", (e) => { if (!e.isTrusted || !(e.target instanceof Element)) return; if (e.target.closest("[data-act=deskSave],[data-act=deskClear]")) typed = false; else if (e.target.closest(".dchip")) typed = true; }, true);
  function warn(text) { let d = $("#mycCallNote"); if (!d) { d = document.createElement("div"); d.id = "mycCallNote"; d.style.cssText = "position:fixed;z-index:99999;left:50%;top:16px;transform:translateX(-50%);background:#a33;color:#fff;padding:10px 16px;border-radius:10px;font:14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.3);max-width:90vw"; document.body.appendChild(d); } d.textContent = text; clearTimeout(warn.t); warn.t = setTimeout(() => d.remove(), 8000); }
  function state(force, text) { const b = $("#lnBar"), dp = $("#lnDispo"); const s = text || (dp ? "dispo|" + (dp.dataset.phone || "") + "|" + [...dp.querySelectorAll("#ldOut .chip")].map((c) => c.dataset.v).join("^") + "||" + encodeURIComponent(dp.dataset.wa || "") : b ? (b.classList.contains("live") ? "live" : b.classList.contains("ring") ? "ring" : b.querySelector(".lnpill.on") ? "idle" : "off") + "|" + b.innerText.replace(/\s*\n+\s*/g, " · ").replace(/(🎙 Mute|🔇 Unmute|⌨|End|📞 Answer|Decline)( · )?/g, "").replace(/ · $/, "") + "|" + (/Unmute/.test(b.innerText) ? "m" : "") : "off||"); if (s !== lastState || force) { lastState = s; send({ t: "state", s }); } }
  const tick = setInterval(() => { if (!alive()) { clearInterval(tick); return; } state(false); }, 700);
  /* ----- reading the card. Rule: a field is filled only when the card states it clearly; anything doubtful is left empty for the recruiter. ----- */
  const NOT_NAME = /(applied|experience|fresher|years?|yrs|months?|\bmale\b|female|salary|education|degree|graduate|diploma|chennai|bengaluru|bangalore|mumbai|hyderabad|coimbatore|madurai|view|call|whatsapp|profile|resume|unlock|active|\bago\b|today|yesterday|\bnew\b|relevant|candidate|\bjob\b|\bcare\b|driver|\bcook\b|helper|staff|executive|assistant|manager|delivery|sales|security|nurse|\bmaid\b|engineer|operator|technician|worker|supervisor|teacher|accountant|receptionist|cashier|housekeeping|office|\bboy\b|\bpass\b|\bkm\b|nagar|road|street|colony|\bindia\b|english|tamil|hindi|telugu|unknown|verified|premium|matched|response)/i;
  const EDU = [[/\b(m\.?b\.?a|m\.?c\.?a|m\.?sc|m\.?com|m\.?a\b|m\.?e\b|m\.?tech|post ?graduat)/i, "Post Graduate"], [/\b(b\.?e\b|b\.?tech|b\.?sc|b\.?com|b\.?a\b|b\.?b\.?a|b\.?c\.?a|graduat|degree)/i, "Graduate"], [/\bdiploma\b/i, "Diploma"], [/\biti\b/i, "ITI"], [/\b(12th|hsc|plus ?two|\+2|higher secondary)\b/i, "12th Pass"], [/\b(10th|sslc|matric)/i, "10th Pass"], [/\b(below 10|8th|9th)\b/i, "Below 10th"]];
  const money = (s) => { const n = Number(String(s).replace(/[^\d.]/g, "")); return n >= 3000 && n <= 500000 ? Math.round(n) : 0; };
  function parseCard(text, phone) {
    const o = {}, L = String(text || "").split("\n").map((x) => x.trim()).filter(Boolean); let m;
    for (const l of L) {
      if ((m = l.match(/^(?:candidate )?name\s*[:\-–]\s*([A-Za-z][A-Za-z .']{1,40})$/i))) { if (!o.name) o.name = m[1].trim(); continue; }
      if ((m = l.match(/^call\s+([A-Za-z][A-Za-z .']{1,40}?)\s+on this number$/i))) { if (!o.name) o.name = m[1].trim(); continue; }
      if ((m = l.match(/^(\d{1,2})\s*(?:years?|yrs?)(?:\s*(?:&|and)\s*(\d{1,2})\s*months?)?\s+(?:of\s+)?experience(?:\s+in\s+([A-Za-z][A-Za-z &/.,()-]{2,50}))?$/i)) || (m = l.match(/^()(\d{1,2})\s*months?\s+(?:of\s+)?experience(?:\s+in\s+([A-Za-z][A-Za-z &/.,()-]{2,50}))?$/i))) { // Job Hai: "3 Years & 5 Months experience in Retail / Counter Sales"
        if (o.expYears == null) { const v = Math.round(((Number(m[1]) || 0) + (Number(m[2]) || 0) / 12) * 10) / 10; if (v <= 45) o.expYears = v; } if (m[3] && !o.role) o.role = m[3].trim(); continue; }
      if ((m = l.match(/^(\d+(?:\.\d+)?)\s*\+?\s*(years?|yrs?|months?)\s+([A-Za-z][A-Za-z .'-]{2,40}?)\s*\(\s*[\d.]+\s*km\s*\)$/i))) { const v = parseFloat(m[1]); if (o.expYears == null) o.expYears = /^m/i.test(m[2]) ? Math.round(v / 12 * 10) / 10 : v; if (!o.location) o.location = m[3].trim(); continue; } // WorkIndia: "3 years Anna Nagar (4.2 km)"
      if ((m = l.match(/^age\s*[:\-–]?\s*(\d{2})\b/i)) || (m = l.match(/^(\d{2})\s*(?:yrs?|years?)(?:\s*old)?\.?$/i)) || (m = l.match(/^(\d{2})\s*(?:yrs?|years?)\.?\s*[,|·•-]\s*(?:male|female)$/i)) || (m = l.match(/^(?:male|female)\s*[,|·•-]\s*(\d{2})\s*(?:yrs?|years?)?\.?$/i))) { const a = Number(m[1]); if (a >= 16 && a <= 70 && !o.age) o.age = a; }
      if (!o.gender && ((m = l.match(/^gender\s*[:\-–]\s*(male|female)$/i)) || (m = l.match(/^(male|female)$/i)) || (m = l.match(/^\d{2}\s*(?:yrs?|years?)?\.?\s*[,|·•-]\s*(male|female)$/i)) || (m = l.match(/^(male|female)\s*[,|·•-]\s*\d{2}/i)))) o.gender = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
      if (o.expYears == null) { if (/^(?:experience\s*[:\-–]\s*)?fresher$/i.test(l)) o.expYears = 0; else if ((m = l.match(/^(?:total )?(?:work )?experience\s*[:\-–]\s*(\d+(?:\.\d+)?)\s*\+?\s*(years?|yrs?|months?)/i)) || (m = l.match(/^(\d+(?:\.\d+)?)\s*\+?\s*(years?|yrs?|months?)(?:\s*(?:of )?(?:exp|experience))?$/i))) { const v = parseFloat(m[1]); o.expYears = /^m/i.test(m[2]) ? Math.round(v / 12 * 10) / 10 : v; if (o.expYears > 45) delete o.expYears; } }
      if (!o.location && ((m = l.match(/^(?:location|area|locality|lives in|residing (?:at|in)|current location|address)\s*[:\-–]\s*([A-Za-z][A-Za-z .,'()-]{2,50})$/i)) || (m = l.match(/^([A-Za-z][A-Za-z .'-]{2,40}?)\s*\(\s*[\d.]+\s*km\s*\)$/i)) || (m = l.match(/^([A-Za-z][A-Za-z .'-]{2,30}),\s*Chennai\.?$/i)))) o.location = m[1].replace(/,\s*Chennai\.?$/i, "").trim();
      if (!o.qualification && ((m = l.match(/^(?:education|qualification|highest (?:education|qualification))\s*[:\-–]\s*(.{2,50})$/i)) || (l.length <= 40 && EDU.some(([rx]) => rx.test(l)) && (m = [l, l])))) { const hit = EDU.find(([rx]) => rx.test(m[1])); if (hit) o.qualification = hit[1]; }
      if (!o.expectedSalary && (m = l.match(/^(?:expected|expecting)\s*(?:salary|ctc)?\s*[:\-–]?\s*(?:₹|rs\.?|inr)?\s*([\d,]{4,9})/i))) { const v = money(m[1]); if (v) o.expectedSalary = v; }
      if (!o.currentSalary && (m = l.match(/^(?:current|present|last)\s*(?:salary|ctc)\s*[:\-–]?\s*(?:₹|rs\.?|inr)?\s*([\d,]{4,9})/i))) { const v = money(m[1]); if (v) o.currentSalary = v; }
      if (!o.role && (m = l.match(/^(?:role|designation|job title|applied for|profile|current role|works as)\s*[:\-–]\s*([A-Za-z][A-Za-z &/.,()-]{2,50})$/i))) o.role = m[1].trim();
      if (!o.currentEmployer && (m = l.match(/^(?:current company|company|employer|working at|works at)\s*[:\-–]\s*(.{2,50})$/i))) o.currentEmployer = m[1].trim();
    }
    if (!o.name) { // an unlabelled name: only a short line of plain words near the top of the card, with nothing in it that looks like a job, place or status
      for (const l of L.slice(0, 4)) { const c = l.replace(/\s*[,|·•(].*$/, "").trim(); if (/^[A-Za-z][A-Za-z .']{1,34}$/.test(c) && c.split(/\s+/).length <= 4 && c.replace(/[^A-Za-z]/g, "").length >= 3 && !NOT_NAME.test(c)) { o.name = c.replace(/\b([a-z])/g, (x) => x.toUpperCase()); break; } }
    }
    if (o.name && o.name === o.name.toUpperCase()) o.name = o.name.toLowerCase().replace(/\b([a-z])/g, (x) => x.toUpperCase());
    return o;
  }
  const HEADS = /^(skills?|key skills?|languages?( known)?|education|qualification|experience|total experience|current salary|expected salary|salary|location|current location|preferred locations?|job role|role|designation|category|department|current company|company|gender|age)$/i;
  const LANGS = ["Tamil", "English", "Hindi", "Telugu", "Kannada", "Malayalam", "Marathi", "Bengali", "Urdu", "Gujarati", "Punjabi", "Odia"];
  function parseFull(full, core) {
    const raw = String(full || "").split("\n").map((x) => x.trim()).filter(Boolean), J = [];
    for (let i = 0; i < raw.length; i++) { if (HEADS.test(raw[i]) && raw[i + 1] && !HEADS.test(raw[i + 1]) && !/[:\-–]\s*\S/.test(raw[i])) { J.push(raw[i] + ": " + raw[i + 1]); i++; } else J.push(raw[i]); }
    const o = parseCard(J.join("\n")); delete o.name; let m;
    for (const l of J) {
      if (!o.skills && (m = l.match(/^(?:key )?skills?\s*[:\-–]\s*(.{2,400})$/i))) o.skills = m[1].trim();
      if (!o.languages && (m = l.match(/^languages?(?: known)?\s*[:\-–]\s*(.{2,120})$/i))) { const got = LANGS.filter((x) => new RegExp("\\b" + x + "\\b", "i").test(m[1])); if (got.length) o.languages = got; }
      if (!o.role && (m = l.match(/^(?:job role|category|department|looking for|preferred (?:role|job))\s*[:\-–]\s*([A-Za-z][A-Za-z &/.,()-]{2,60})$/i))) o.role = m[1].trim();
      if (!o.expectedSalary && (m = l.match(/^salary\s*[:\-–]\s*(?:₹|rs\.?|inr)?\s*([\d,]{4,9})/i))) { const v = money(m[1]); if (v) o.expectedSalary = v; }
    }
    return Object.assign(o, core); // what was read from the person's own small block wins
  }
  async function fillEntry(ph, cap) {
    if (!cap) return;
    const o0 = parseFull(cap.full || cap.text, parseCard(cap.text, ph)); if (cap.job && !o0.role) o0.role = cap.job;
    // Mycelium puts these into the form it opens on a call (the Spore form). An older Mycelium ignores this message.
    window.postMessage({ type: "myc-call-capture", phone: ph, fields: o0, source: cap.source || "", text: String(cap.full || cap.text || "").slice(0, 6000) }, location.origin);
    await sleep(1800); if (location.hash !== "#entry") return; // only the quick Data entry page is filled from here
    const p = await until(() => { const i = $('[data-desk="phone"]'); return i && i.value.replace(/\D/g, "").slice(-10) === ph ? i : null; }, 8000); if (!p) return; // Data entry is not showing this number: leave it alone
    await sleep(900); // Mycelium first looks the number up; a person already on file keeps their saved details
    const o = o0;
    const done = [];
    const put = (k, v) => { if (v == null || v === "") return; const el = $('[data-desk="' + k + '"]'); if (!el || String(el.value || "").trim()) return; el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); done.push(k); };
    ["name", "age", "expYears", "location", "qualification", "expectedSalary", "currentSalary", "role", "currentEmployer"].forEach((k) => put(k, o[k]));
    if (cap.source) { const chip = [...document.querySelectorAll("#deskBox .dchip, .dchip")].find((c) => c.textContent.trim() === cap.source); if (chip && !chip.classList.contains("on")) chip.click(); else if (!chip) { const s = $('[data-desk="source"]'); if (s) { s.value = cap.source; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); } } }
    if (o.gender) { const g = [...document.querySelectorAll("#deskBox .dchip, .dchip")].find((c) => c.textContent.trim() === o.gender); if (g && !g.classList.contains("on") && ![...document.querySelectorAll(".dchip.on")].some((c) => /^(Male|Female)$/.test(c.textContent.trim()))) { g.click(); done.push("gender"); } }
  }
  async function dial(ph, cap, from, pl) {
    const res = (ok, text) => send({ t: "dialResult", from, ok, text }); // tells the job-portal page what happened
    const warn2 = (text) => { warn(text); res(false, text); };
    if (busy) { res(false, "Mycelium is still starting the last call. Wait a few seconds and click again."); return; } busy = true;
    try {
      const ready = await until(() => $("#lnBar") || signedOut(), 25000);
      if (signedOut()) { warn2("Sign in to Mycelium first, then click the number again."); send({ t: "needMic" }); return; }
      if (!ready) { // signed in, but this tab is showing an old copy of Mycelium without the dialer: refresh it once
        let tried = ""; try { tried = sessionStorage.getItem("mycCallReload") || ""; } catch (e) {}
        if (!tried) { try { sessionStorage.setItem("mycCallReload", "1"); } catch (e) {} warn2("Updating Mycelium on this tab… click the number again in a few seconds."); try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } catch (e) {} setTimeout(() => location.reload(), 1500); }
        else warn2("The dialer is not showing in Mycelium. Press Ctrl+Shift+R on the Mycelium tab, then click the number again.");
        return; }
      const bar = () => $("#lnBar");
      if (pl) { // Phone Link: the portal tab already opened the call on the mobile; Mycelium shows it and asks for the note afterwards
        if ($("#modal .box") && /How did the call go/.test(($("#modal .box") || {}).textContent || "")) { warn2("Save the after-call note in Mycelium for the last call — the new call is still going on Phone Link."); }
        window.postMessage({ type: "myc-pl-start", phone: ph }, location.origin);
        await until(() => bar() && bar().classList.contains("live"), 3000);
        res(true, "Calling " + ph + " through Phone Link on your mobile…"); state(true); fillEntry(ph, cap); return; }
      if ($("#lnDispo")) { warn2("Save the after-call note for the last call in Mycelium first, then click the number again."); return; }
      if (bar().classList.contains("live") || bar().classList.contains("ring")) { warn2("Finish the current call in Mycelium first."); return; }
      if (!bar().querySelector(".lnpill.on")) { const on = bar().querySelector("[data-act=lnOn]"); if (on) on.click(); if (!(await until(() => bar() && bar().querySelector(".lnpill.on"), 25000))) { warn2("The Spore line is not connected. Open Mycelium > Calls and press Go online."); return; } }
      try { const p = await navigator.permissions.query({ name: "microphone" }); if (p.state !== "granted") send({ t: "needMic" }); } catch (e) {}
      // Details the add-on filled in by itself make way for the next person. Anything the recruiter typed herself is never touched.
      if (!typed) { const pi = $('[data-desk="phone"]'), cur = pi ? pi.value.replace(/\D/g, "").slice(-10) : ""; if (pi) { if (cur && cur !== ph) { const c = $("[data-act=deskClear]"); if (c) { c.click(); await sleep(200); } } } else { try { localStorage.removeItem("myc_desk_draft"); } catch (e) {} } }
      // Dial from the small dialer at the bottom right, so the page the recruiter is on (and her unsaved entry) stays as it is.
      if (!$("#lnQ")) { const pill = bar().querySelector(".lnpill.on"); if (pill) pill.click(); }
      const q = await until(() => $("#lnQ"), 3000);
      if (q) { q.value = ph; const go = $("[data-act=lnQCall]"); if (go) go.click();
        const started = await until(() => bar() && bar().classList.contains("live"), 3000);
        if (!started) { const t = [...document.querySelectorAll("#toasts .toast")].pop(); warn2(t && t.textContent ? "Mycelium: " + t.textContent : "Mycelium could not start the call. Press F5 on the Mycelium tab and try again."); return; }
        res(true, "Calling " + ph + " on the Spore line…"); state(true); try { sessionStorage.removeItem("mycCallReload"); } catch (e) {} fillEntry(ph, cap); return; }
      location.hash = "#calls"; // older Mycelium without the small dialer
      const box = await until(() => { const i = $("#lnNum"); return i && !i.disabled ? i : null; }, 10000);
      if (!box) { warn2("Could not start the call. Open Mycelium > Calls and try again."); return; }
      box.value = ph; const btn = $("[data-act=lnCallNum]"); if (btn) btn.click(); await sleep(300); state(true); res(true, "Calling " + ph + " on the Spore line…");
      try { sessionStorage.removeItem("mycCallReload"); } catch (e) {}
      fillEntry(ph, cap); // the call is already going; details from the portal card are added to Data entry
    } finally { busy = false; }
  }
  async function addOnly(ph, cap, from) { // fill the Spore form with the candidate's card — no call
    const res = (ok, text) => send({ t: "dialResult", from, ok, text });
    const ready = await until(() => $("#lnBar") || $("#vbody") || signedOut(), 25000);
    if (signedOut() || !ready) { warn("Sign in to Mycelium first, then press ➕ Form again."); res(false, "Sign in to Mycelium first, then press ➕ Form again."); return; }
    const o = parseFull(cap && (cap.full || cap.text), parseCard(cap && cap.text, ph)); if (cap && cap.job && !o.role) o.role = cap.job;
    if (!ph && !o.name) { res(false, "Couldn't read a name or number here. Select the candidate's details on the page, right-click → ➕ Fill the Spore form."); return; }
    window.postMessage({ type: "myc-capture-add", phone: ph || "", fields: o, source: (cap && cap.source) || "", text: String((cap && (cap.full || cap.text)) || "").slice(0, 6000) }, location.origin);
    const n = ["name", "age", "gender", "expYears", "location", "qualification", "expectedSalary", "currentSalary", "role", "currentEmployer"].filter((k) => o[k] != null && o[k] !== "").length;
    res(true, "Spore form opened in Mycelium" + (n ? " with " + n + " detail" + (n > 1 ? "s" : "") + " filled in" : "") + " — check and press Save.");
  }
  // saving from the pop-up form: hand it to Mycelium's own save, and pass the answer back
  window.addEventListener("message", (e) => { if (e.source === window && e.origin === location.origin && e.data && e.data.type === "spore-form-result" && e.data.__pop) return; if (e.source === window && e.origin === location.origin && e.data && e.data.type === "spore-form-result") send({ t: "saved", r: e.data }); });
  chrome.runtime.onMessage.addListener((m) => {
    if (!m) return;
    if (m.t === "dial" && /^[6-9]\d{9}$/.test(m.ph)) dial(m.ph, m.cap, m.from, m.pl);
    else if (m.t === "add") addOnly(m.ph || "", m.cap, m.from);
    else if (m.t === "hang") { const b = $("#lnBar [data-act=lnHang]") || $("#lnBar [data-act=lnDecline]"); if (b) b.click(); setTimeout(() => state(true), 400); }
    else if (m.t === "dispo") { const dp = $("#lnDispo"); if (!dp) return; const chip = [...dp.querySelectorAll("#ldOut .chip")].find((c) => c.dataset.v === m.o); if (chip) chip.click(); const f = $("#ldFollow"); if (f) f.value = m.f || ""; const n = $("#ldNote"); if (n) { n.value = m.n || ""; n.dispatchEvent(new Event("input", { bubbles: true })); } const sv = dp.querySelector("[data-act=lnDispoSave]"); if (sv) sv.click(); setTimeout(() => { const e = $("#ldErr"); send({ t: "state", s: $("#lnDispo") ? "dispo|" + (dp.dataset.phone || "") + "|" + [...dp.querySelectorAll("#ldOut .chip")].map((c) => c.dataset.v).join("^") + "|" + (e ? e.textContent : "") + "|" + encodeURIComponent(dp.dataset.wa || "") : "idle||" }); }, 300); }
    else if (m.t === "mute") { const b = $("#lnBar [data-act=lnMute]"); if (b) b.click(); setTimeout(() => state(true), 200); }
    else if (m.t === "save") { if (signedOut() || !$("#lnBar") && !$("#vbody")) send({ t: "saved", r: { ok: false, msg: "Sign in to Mycelium first, then press Save again." } }); else window.postMessage({ type: "spore-form-save", payload: m.payload, name: m.name }, location.origin); }
    else if (m.t === "open" && m.id) window.postMessage({ type: "spore-form-open", id: m.id }, location.origin);
  });
  try { chrome.runtime.sendMessage({ t: "ready", who: "myc" }, (r) => { void chrome.runtime.lastError; if (r && r.t === "dial") dial(r.ph, r.cap, r.from, r.pl); else if (r && r.t === "add") addOnly(r.ph || "", r.cap, r.from); }); } catch (e) {}
  try { document.documentElement.dataset.mycAddon = chrome.runtime.getManifest().version; } catch (e) {}
  // tell the job-portal pages how this computer makes calls (Spore line or Phone Link)
  const syncMode = () => { try { const v = localStorage.getItem("myc_dial") || "line"; chrome.storage.local.set({ dialMode: v === "phonelink" ? "phonelink" : "line" }); } catch (e) {} };
  syncMode(); setInterval(syncMode, 4000); window.addEventListener("storage", syncMode);
})();
