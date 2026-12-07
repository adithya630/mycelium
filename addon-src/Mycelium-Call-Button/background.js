// Mycelium Call Button — one click on a phone number: Mycelium comes to the front, the call starts on the Spore line
// and Data entry opens with the number. Everything is saved in Mycelium. Nothing is stored or sent anywhere else.
const MYC = "https://fancy-wood-0fa0.adithya-42a.workers.dev/";
const clean = (v) => { let d = String(v || "").replace(/\D/g, ""); if (d.length === 12 && d.startsWith("91")) d = d.slice(2); if (d.length === 11 && d[0] === "0") d = d.slice(1); return /^[6-9]\d{9}$/.test(d) ? d : ""; };
const mem = { get: async (k) => (await chrome.storage.session.get(k))[k], set: (k, v) => chrome.storage.session.set({ [k]: v }), del: (k) => chrome.storage.session.remove(k) };
async function mycTab() { const t = (await chrome.tabs.query({ url: MYC + "*" })).filter((x) => !/\/register\.html/.test(x.url || x.pendingUrl || "")); return t.find((x) => x.active) || t[0] || null; }
async function front(tab) { try { await chrome.tabs.update(tab.id, { active: true }); await chrome.windows.update(tab.windowId, { focused: true }); } catch (e) {} }
async function send(tabId, msg) {
  try { await chrome.tabs.sendMessage(tabId, msg); return; } catch (e) { /* the tab was open before the add-on was installed or reloaded */ }
  try { await chrome.scripting.executeScript({ target: { tabId }, files: ["mycelium.js"] }); await chrome.tabs.sendMessage(tabId, msg); } catch (e) { await mem.set("m" + tabId, msg); chrome.tabs.reload(tabId); }
}
async function call(raw, cap, from, pl, kind) {
  const ph = clean(raw); if (!ph && kind !== "add") return { ok: false };
  cap = cap && typeof cap === "object" ? { source: String(cap.source || "").slice(0, 30), job: String(cap.job || "").slice(0, 80), text: String(cap.text || "").slice(0, 3000) } : null;
  const tab = await mycTab();
  if (tab) { await front(tab); await send(tab.id, { t: kind === "add" ? "add" : "dial", ph, cap, from, pl: !!pl }); return { ok: true, how: "sent" }; }
  const nt = await chrome.tabs.create({ url: MYC, active: true }); await mem.set("m" + nt.id, { t: kind === "add" ? "add" : "dial", ph, cap, from, pl: !!pl });
  return { ok: true, how: "opened" };
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  (async () => {
    if (!m) return reply();
    if (m.t === "call") return reply(await call(m.ph, m.cap, sender.tab ? sender.tab.id : 0, m.pl));
    if (m.t === "add") return reply(await call(m.ph, m.cap, sender.tab ? sender.tab.id : 0, false, "add"));
    if (m.t === "dialResult") { if (m.from) chrome.tabs.sendMessage(m.from, { t: "callNote", text: String(m.text || "").slice(0, 200), bad: !m.ok }).catch(() => {}); return reply(); }
    if (m.t === "ready" && sender.tab) { const k = "m" + sender.tab.id, p = await mem.get(k); await mem.del(k); return reply(p || null); }
    if (m.t === "needMic" && sender.tab) { await front(sender.tab); return reply(); }
    reply();
  })();
  return true;
});
chrome.tabs.onRemoved.addListener((id) => { mem.del("m" + id); });
chrome.action.onClicked.addListener(async () => { const tab = await mycTab(); if (tab) front(tab); else chrome.tabs.create({ url: MYC }); });
chrome.runtime.onInstalled.addListener(async () => {
  try { for (const t of await chrome.tabs.query({ url: MYC + "*" })) chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["mycelium.js"] }).catch(() => {}); } catch (e) {}
  chrome.contextMenus.create({ id: "myc-call", title: "Call with Mycelium", contexts: ["selection"] }, () => void chrome.runtime.lastError);
  chrome.contextMenus.create({ id: "myc-add", title: "➕ Fill the Spore form with this candidate", contexts: ["selection"] }, () => void chrome.runtime.lastError);
});
const PORT = [["workindia.in", "WorkIndia"], ["naukri.com", "Naukri"], ["apna.co", "Apna"], ["jobhai.com", "Job Hai"], ["indeed.com", "Indeed"], ["shine.com", "Shine"], ["foundit.in", "Foundit"], ["quikr.com", "QuikrJobs"], ["olx.in", "OLX"], ["linkedin.com", "LinkedIn"], ["facebook.com", "Facebook"]];
const portalOf = (u) => { try { const h = new URL(u).hostname.toLowerCase(); for (const [d, n] of PORT) if (h === d || h.endsWith("." + d)) return n; } catch (e) {} return ""; };
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "myc-call") call(info.selectionText);
  if (info.menuItemId === "myc-add") { const t = String(info.selectionText || ""); const ph = (t.match(/(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}/) || [""])[0];
    call(ph, { source: portalOf(tab && tab.url || info.pageUrl || ""), job: "", text: t.replace(/\s{2,}/g, "\n") }, tab ? tab.id : 0, false, "add"); }
});
chrome.runtime.onStartup && chrome.runtime.onStartup.addListener(() => { chrome.contextMenus.create({ id: "myc-add", title: "➕ Fill the Spore form with this candidate", contexts: ["selection"] }, () => void chrome.runtime.lastError); });
