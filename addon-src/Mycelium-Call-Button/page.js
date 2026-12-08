// Runs on websites (WorkIndia, job portals, Google Sheets pages, anything): puts a small call button after each Indian mobile number.
(() => {
  const alive = () => { try { return !!chrome.runtime.id; } catch (e) { return false; } };
  if (window.__mycCallBtn && window.__mycCallBtn()) return; window.__mycCallBtn = alive;
  const RX = /(?<![\d.,/-])(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d|[.,]\d)/g;
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "SELECT", "OPTION", "NOSCRIPT", "CODE", "PRE", "SVG", "CANVAS", "IFRAME"]);
  const norm = (v) => { let d = String(v).replace(/\D/g, ""); if (d.length === 12 && d.startsWith("91")) d = d.slice(2); if (d.length === 11 && d[0] === "0") d = d.slice(1); return /^[6-9]\d{9}$/.test(d) ? d : ""; };
  /* ----- the candidate's card: the block of the page around the clicked number (never the whole page, never another candidate) ----- */
  const PORTALS = [["workindia.in", "WorkIndia"], ["naukri.com", "Naukri"], ["apna.co", "Apna"], ["jobhai.com", "Job Hai"], ["indeed.com", "Indeed"], ["shine.com", "Shine"], ["foundit.in", "Foundit"], ["quikr.com", "QuikrJobs"], ["olx.in", "OLX"], ["linkedin.com", "LinkedIn"], ["facebook.com", "Facebook"]];
  const portal = () => { const h = location.hostname.toLowerCase(); for (const [d, n] of PORTALS) if (h === d || h.endsWith("." + d)) return n; return ""; };
  const linesOf = (t) => String(t || "").split("\n").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  const phonesIn = (t) => [...new Set((String(t || "").match(/(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}/g) || []).map(norm).filter(Boolean))];
  function cardOf(el) {
    let best = null, cur = el;
    for (let i = 0; i < 12 && cur && cur !== document.body && cur !== document.documentElement; i++, cur = cur.parentElement) {
      const t = cur.innerText || ""; if (t.length > 1800 || phonesIn(t).length > 1) break; // stop before the block grows to hold a second person
      if (t.length >= 30 && linesOf(t).length >= 3) { best = cur; if (linesOf(t).length >= 5) break; }
    }
    return best;
  }
  // the whole card of the same person: grows past the small block until the next person's card, a second number, or the page frame
  const OTHER = /(view|show|unlock|get)\s+(phone|mobile|contact|number)|^call( now| hr| candidate)?$|whatsapp/i;
  function wholeCard(el) {
    let best = null, cur = el;
    for (let i = 0; i < 18 && cur && cur !== document.body && cur !== document.documentElement; i++, cur = cur.parentElement) {
      const t = cur.innerText || ""; if (t.length > 6000 || phonesIn(t).length > 1) break;
      if (t.length >= 30 && linesOf(t).length >= 3) best = cur;
      const p = cur.parentElement; if (!p || linesOf(t).length < 4) continue;
      const sig = (x) => x.tagName + "|" + (typeof x.className === "string" ? x.className.trim() : "");
      const mine = sig(cur); let stop = false;
      for (const x of p.children) { if (x === cur || sig(x) !== mine) continue; const xt = x.innerText || ""; if (xt.length >= 30 && (phonesIn(xt).length || linesOf(xt).some((l) => OTHER.test(l)))) { stop = true; break; } }
      if (stop) break; // the parent is the list of candidates
    }
    return best;
  }
  function behind(nm, pop) { // the list card of the person named in a pop-up — one person only
    try {
      const it = document.evaluate('//*[not(self::script) and not(self::style)]/text()[normalize-space(.)="' + nm.replace(/"/g, "") + '"]', document.body, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
      for (let i = 0; i < it.snapshotLength; i++) {
        const nameEl = it.snapshotItem(i).parentElement; if (!nameEl || (pop && pop.contains(nameEl))) continue;
        const sig = nameEl.tagName.toLowerCase() + (typeof nameEl.className === "string" && nameEl.className.trim() ? "." + nameEl.className.trim().split(/\s+/).map((c) => CSS.escape(c)).join(".") : "");
        let best = null, cur = nameEl.parentElement;
        for (let k = 0; k < 10 && cur && cur !== document.body; k++, cur = cur.parentElement) {
          const t = cur.innerText || ""; let same = 1; try { same = cur.querySelectorAll(sig).length; } catch (e) {}
          if (t.length > 1800 || same > 1 || phonesIn(t).length > 1 || (pop && cur.contains(pop))) break; // never grow into a second person's card
          if (linesOf(t).length >= 3) best = cur;
        }
        if (best) return linesOf(best.innerText).filter((l) => l !== nm && !BTN.test(l) && l.length <= 160).slice(0, 40).join("\n");
      }
    } catch (e) {}
    return "";
  }
  const BTN = /^(📞.*|view (phone|mobile|contact)( number)?|show (phone|number|contact)( number)?|call( now| candidate)?|whatsapp|send sms|sms|contact( now| candidate)?|unlock(ed)?( contact| profile)?|add to favou?rites|shortlist(ed)?|reject(ed)?|download( resume| cv)?|share|copy|view profile|is this candidate relevant\??|locked|last active.*|applied to .*similar.*|unlocked .*ago.*)$/i;
  function capture(el, ph) {
    const out = { source: portal(), job: "", text: "", full: "" };
    try {
      const big = el && wholeCard(el); if (big) out.full = linesOf(big.innerText).filter((l) => !BTN.test(l) && l.length <= 400 && !(phonesIn(l).length && l.replace(/\D/g, "").length <= 12)).slice(0, 160).join("\n").slice(0, 6000);
      const card = el && cardOf(el); if (card) out.text = linesOf(card.innerText).filter((l) => !BTN.test(l) && l.length <= 160 && !(phonesIn(l).length && l.replace(/\D/g, "").length <= 12)).slice(0, 40).join("\n");
      // the number is shown in a pop-up over the list (Job Hai: "Call <name> on this number"): add that person's own card from the page behind it
      const nm = (out.text.match(/^call\s+([A-Za-z][A-Za-z .']{1,40}?)\s+on this number$/im) || [])[1];
      if (nm) { const more = behind(nm, card); out.text = "Name: " + nm + (more ? "\n" + more : ""); out.full = out.text; }
      const h = document.querySelector("h1"); const jt = h ? h.innerText.replace(/\s+/g, " ").trim() : ""; if (jt && jt.length <= 60 && !/\d{5}/.test(jt) && !/^(database|candidates?|applicants?|applications?|responses?|dashboard|search( results)?|home|jobs?|my jobs|results?|profiles?|matches|saved|shortlist(ed)?|recent|all)$/i.test(jt) && !/^(showing|search|found|displaying|filter|sort|page)\b/i.test(jt) && !/\bresults?\b/i.test(jt) && /[A-Za-z]{3}/.test(jt)) out.job = jt;
    } catch (e) { /* the number alone is still sent */ }
    return out;
  }
  // a small message on this page saying what Mycelium did with the number, so nobody has to guess
  let noteT = 0, waitT = 0;
  const note = (text, bad) => { let d = document.getElementById("myc-call-note"); if (!d) { d = document.createElement("div"); d.id = "myc-call-note"; (document.body || document.documentElement).appendChild(d); } d.textContent = text; d.style.cssText = "position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:340px;background:" + (bad ? "#a32a2a" : "#16244d") + ";color:#fff;padding:10px 14px;border-radius:10px;font:13px/1.4 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.3)"; clearTimeout(noteT); noteT = setTimeout(() => d.remove(), bad ? 12000 : 5000); };
  try { chrome.runtime.onMessage.addListener((m) => { if (m && m.t === "callNote") { clearTimeout(waitT); note(m.text, m.bad); } }); } catch (e) {}
  let dialMode = "line"; try { chrome.storage.local.get("dialMode", (r) => { void chrome.runtime.lastError; if (r && r.dialMode) dialMode = r.dialMode; }); chrome.storage.onChanged.addListener((c) => { if (c.dialMode) dialMode = c.dialMode.newValue || "line"; }); } catch (e) {}
  const go = (ph, el, from) => {
    let cap = null; try { cap = capture(from || el, ph); } catch (e) {}
    clearTimeout(waitT);
    const pl = dialMode === "phonelink";
    if (pl) { const t = document.createElement("a"); t.href = "tel:+91" + ph; t.style.display = "none"; (document.body || document.documentElement).appendChild(t); t.click(); t.remove(); }
    try { chrome.runtime.sendMessage({ t: "call", ph, cap, pl }, (r) => { if (chrome.runtime.lastError || !r || !r.ok) { clearTimeout(waitT); note("Mycelium did not get the number. Refresh this page once and try again.", true); } else if (r.how === "opened") note("Opening Mycelium… sign in there if it asks, then the call starts."); }); waitT = setTimeout(() => note("Mycelium did not answer. Open the Mycelium tab, check you are signed in and the green Spore line badge shows, then click the number again.", true), pl ? 8000 : 15000); }
    catch (e) { alertOnce(); }
    if (el) { el.textContent = "📞 Calling…"; setTimeout(() => { el.textContent = "📞"; }, 4000); } };
  const add = (ph, el, from) => {
    let cap = null; try { cap = capture(from || el, ph); } catch (e) {}
    try { chrome.runtime.sendMessage({ t: "add", ph, cap }, (r) => { if (chrome.runtime.lastError || !r || !r.ok) note("Mycelium did not get the details. Refresh this page once and try again.", true); else note(r.how === "opened" ? "Opening Mycelium… sign in if it asks — the Spore form then fills in." : "Details sent to the Spore form in Mycelium — check them and press Save."); }); }
    catch (e) { alertOnce(); }
    if (el) { el.textContent = "✓ Sent"; setTimeout(() => { el.textContent = "➕ Form"; }, 3000); } };
  let warned = false; const alertOnce = () => { if (warned) return; warned = true; const d = document.createElement("div"); d.textContent = "Mycelium Call Button was updated — refresh this page once."; d.style.cssText = "position:fixed;z-index:2147483647;right:16px;bottom:16px;background:#16244d;color:#fff;padding:10px 14px;border-radius:10px;font:13px system-ui"; document.body.appendChild(d); setTimeout(() => d.remove(), 6000); };
  function addButton(ph) {
    const b = document.createElement("span"); b.className = "myc-call-btn myc-add-btn"; b.setAttribute("role", "button"); b.title = "Fill the Spore form in Mycelium with this candidate's details (no call)"; b.textContent = "➕ Form";
    b.style.cssText = "display:inline-block;margin:0 0 0 4px;padding:1px 7px;border-radius:10px;background:#1a9c55;color:#fff;font:12px/1.5 system-ui,sans-serif;cursor:pointer;user-select:none;vertical-align:baseline;white-space:nowrap";
    b.addEventListener("click", (e) => { if (!e.isTrusted) return; e.preventDefault(); e.stopPropagation(); add(ph, b, b.parentElement); }, true); return b;
  }
  function button(ph) {
    const b = document.createElement("span"); b.className = "myc-call-btn"; b.setAttribute("role", "button"); b.setAttribute("data-myc", ph); b.title = "Call " + ph + " with Mycelium"; b.textContent = "📞";
    b.style.cssText = "display:inline-block;margin:0 0 0 5px;padding:1px 7px;border-radius:10px;background:#16244d;color:#fff;font:12px/1.5 system-ui,sans-serif;cursor:pointer;user-select:none;vertical-align:baseline;white-space:nowrap";
    b.addEventListener("click", (e) => { if (!e.isTrusted) return; e.preventDefault(); e.stopPropagation(); go(ph, b, b.parentElement); }, true); return b;
  }
  let count = 0;
  function scan(root) {
    if (!root || count > 400) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode(n) { const p = n.parentElement; if (!p || SKIP.has(p.tagName.toUpperCase()) || p.isContentEditable || p.closest(".myc-call-btn,[data-myc-done],a[href^='tel:'],#myc-call-note")) return NodeFilter.FILTER_REJECT; return n.nodeValue && n.nodeValue.length >= 10 && /\d{5}/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; } });
    const nodes = []; let n; while ((n = w.nextNode())) nodes.push(n);
    nodes.forEach((node) => {
      const txt = node.nodeValue; RX.lastIndex = 0; let m, last = null;
      const hits = []; while ((m = RX.exec(txt))) { const ph = norm(m[0]); if (ph) hits.push({ end: m.index + m[0].length, ph }); }
      if (!hits.length) return; const p = node.parentElement; const seen = new Set();
      for (let i = hits.length - 1; i >= 0 && count <= 400; i--) { const h = hits[i]; if (seen.has(h.ph + "@" + h.end)) continue; seen.add(h.ph + "@" + h.end); const tail = node.splitText(h.end); p.insertBefore(button(h.ph), tail); p.insertBefore(addButton(h.ph), tail); count++; }
      p.setAttribute("data-myc-done", "1");
    });
  }
  // links that already say tel: — one click calls through Mycelium instead of opening another app
  // also the site's own call buttons (for example WorkIndia's blue phone number): a clickable item whose whole text is one mobile number
  function ownCallButton(t) {
    for (let el = t, i = 0; el && el !== document.body && i < 5; el = el.parentElement, i++) {
      if (el.classList && el.classList.contains("myc-call-btn")) return "";
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim(); if (txt.length > 26) return "";
      const d = txt.replace(/[^\d+]/g, ""); const ph = /^(\+?91|0)?[6-9]\d{9}$/.test(d) ? norm(d) : ""; if (!ph) continue;
      const tag = el.tagName.toUpperCase(); let ptr = false; try { ptr = getComputedStyle(el).cursor === "pointer"; } catch (e) {}
      if (tag === "A" || tag === "BUTTON" || el.getAttribute("role") === "button" || el.hasAttribute("onclick") || ptr) return ph;
    }
    return "";
  }
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  document.addEventListener("click", (e) => { if (!e.isTrusted || !(e.target instanceof Element)) return; const a = e.target.closest("a[href^='tel:']"); const ph = a ? norm(a.getAttribute("href").slice(4)) : ownCallButton(e.target); if (!ph) return; stop(e); go(ph, null, a || e.target); }, true);
  let timer = 0; const later = () => { clearTimeout(timer); timer = setTimeout(() => { document.querySelectorAll("[data-myc-done]").forEach((el) => { if (!el.querySelector(".myc-call-btn")) el.removeAttribute("data-myc-done"); }); scan(document.body); }, 700); };
  scan(document.body);
  new MutationObserver((ms) => { if (ms.some((m) => !(m.target instanceof Element && m.target.closest(".myc-call-btn")) && [...m.addedNodes].some((x) => !(x instanceof Element && x.classList.contains("myc-call-btn"))) || m.type === "characterData")) later(); }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
})();
