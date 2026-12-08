/* Spore Manpower — copies each website registration into Mycelium (the Spore ATS), where the team sees it under Registrations.
   It runs at the moment the form saves (the same moment as the CandidateRegistrations insert) and never blocks or changes the form:
   anything that goes wrong here is ignored, so the normal save and the WhatsApp fallback work exactly as before. */
(function () {
  if (typeof buildItem !== "function" || window.__mycHook) return;
  window.__mycHook = true;
  var API = "https://fkcvjwmpkotoxhhmxyjh.supabase.co/rest/v1/rpc/submit_registration";
  var KEY = "sb_publishable_ICoRmYLwYP6R0tzpJTvFfA_X_Qm-6pU"; /* publishable key: it can only add a registration */
  var YRS = { "Fresher": 0, "6 months": 0.5, "1 year": 1, "2 years": 2, "3 years": 3, "5 years": 5, "8 years": 8, "10 years": 10, "15 years": 15 };
  function txt(v) { return v == null ? "" : Array.isArray(v) ? v.filter(Boolean).join(", ") : typeof v === "object" ? "" : String(v); }
  function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string" && x; }) : v ? [String(v)] : []; }
  function line(label, v) { v = txt(v); return v ? label + ": " + v : ""; }
  function toMyc(it) {
    var p = it.profile || {};
    var roles = (p.roles || []).map(function (r) { return r && r.role; }).filter(Boolean);
    var yrs = YRS[it.totalExperience];
    var notes = [txt(it.notes), line("Experience", it.rolesExperience), line("Working now", it.workingNow), line("Reason for change", it.reasonForChange),
      line("Stay", it.stayPreference), line("Food / stay needed", it.needsFoodStay), line("English", it.englishLevel), line("Hindi", it.hindiLevel),
      line("Has", it.assets), line("Job details", it.jobDetails), line("Heard from", it.heardFrom), line("Website ref", it.regRef)].filter(Boolean).join("\n").slice(0, 3000);
    return {
      name: txt(it.fullName), phone: txt(it.mobile), whatsapp: txt(it.whatsapp), gender: txt(it.gender), age: typeof it.age === "number" ? it.age : null,
      location: txt(it.currentLocation), hometown: txt(it.nativePlace), languages: arr(it.languages), role: txt(it.primaryRole), otherRoles: roles.slice(1),
      vertical: txt(it.mainVertical), expYears: yrs == null ? null : yrs, currentEmployer: txt(it.lastWorkplace),
      currentSalary: typeof it.currentSalary === "number" ? it.currentSalary : null, expectedSalary: typeof it.expectedSalary === "number" ? it.expectedSalary : null,
      availability: txt(it.availability), qualification: txt(it.education), skillsList: arr(it.skills), preferredAreas: txt(it.preferredLocations), shiftPref: txt(it.shifts),
      documents: arr(it.documents), referWilling: /yes|already/i.test(txt(it.willingToRefer)),
      referrals: (p.referrals || []).filter(function (r) { return r && r.mobile; }).map(function (r) { return { name: txt(r.name), phone: txt(r.mobile) }; }),
      notes: notes, consent: true, formLang: txt(p.language) || "en"
    };
  }
  function send(it) {
    fetch(API, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", apikey: KEY, Authorization: "Bearer " + KEY }, body: JSON.stringify({ p: toMyc(it) }) }).catch(function () {});
  }
  var original = buildItem;
  buildItem = function (ref) { var it = original(ref); try { send(it); } catch (e) { /* never affects the form */ } return it; };
  window.__mycMap = toMyc;
})();
