/* Spore Manpower — one shared translation between the Spore Recruiter form and Mycelium.
   Used by Mycelium (index.html, register.html) and by the Spore Recruiter add-on, so every tool
   reads and writes the same candidate details. */
(function (root) {
  "use strict";
  // The 15 Spore categories, same order in both tools (website order), plus Overseas in Mycelium only.
  var CATS = ["Home care & domestic", "Healthcare & nursing", "Hotel & restaurant", "Office & corporate", "IT & non-IT",
    "Industrial & factory", "Technical & maintenance", "Construction & civil", "Skilled & unskilled labour",
    "Facility & housekeeping", "Security", "Retail & sales", "Logistics & warehouse", "Contract & bulk hiring", "Customised solutions"];
  var VERTS = ["Home Care & Domestic Staffing", "Healthcare & Medical Recruitment", "Hotel, Restaurant & Catering Staffing",
    "Office & Corporate Staffing", "IT & Non-IT Recruitment", "Industrial & Factory Staffing", "Skilled Technical & Maintenance Staffing",
    "Construction & Civil Manpower", "Skilled & Unskilled Labour Supply", "Facility Management & Housekeeping",
    "Security Guard & Surveillance Staffing", "Retail & Sales Staffing", "Logistics, Warehouse & Delivery Staffing",
    "Contract Staffing & Bulk Hiring", "Customised Manpower Solutions"];
  var SRC_TO_MYC = { "foundit (Monster)": "Foundit", "Quikr Jobs": "QuikrJobs", "sporemanpower.com": "Website" };
  var SRC_TO_SR = { "Foundit": "foundit (Monster)", "QuikrJobs": "Quikr Jobs", "Website": "sporemanpower.com", "Website registration": "sporemanpower.com" };

  function catToVert(c) { var i = CATS.indexOf(c); return i < 0 ? "" : VERTS[i]; }
  function vertToCat(v) { var i = VERTS.indexOf(v); return i < 0 ? "" : CATS[i]; }
  function digits(v) { var d = String(v == null ? "" : v).replace(/\D/g, ""); if (d.length === 12 && d.slice(0, 2) === "91") d = d.slice(2); if (d.length === 11 && d[0] === "0") d = d.slice(1); return d; }
  function empty(v) { return v == null || v === "" || (Array.isArray(v) && !v.length) || (typeof v === "number" && isNaN(v)); }
  function ms(v) { if (empty(v)) return null; if (typeof v === "number") return v; var t = Date.parse(v); return isNaN(t) ? null : t; }
  function iso(v) { if (empty(v)) return ""; var d = new Date(typeof v === "number" ? v : Date.parse(v)); return isNaN(d) ? "" : d.toISOString(); }
  function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return !empty(x); }) : empty(v) ? [] : String(v).split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function uniq(a) { var s = []; a.forEach(function (x) { if (s.indexOf(x) < 0) s.push(x); }); return s; }

  // "Fresher" → 0, "2 years" → 2, "6 months" → 0.5, "3+" → 3
  function expYears(t) {
    if (typeof t === "number") return t;
    var s = String(t || "").toLowerCase().trim(); if (!s) return null;
    if (/fresh|no exp|none|nil/.test(s)) return 0;
    var y = s.match(/(\d+(?:\.\d+)?)\s*(?:\+\s*)?(?:y|yr|yrs|year|years)\b/), m = s.match(/(\d+(?:\.\d+)?)\s*(?:m|mo|mon|month|months)\b/);
    if (y || m) return Math.round(((y ? +y[1] : 0) + (m ? +m[1] / 12 : 0)) * 10) / 10;
    var n = s.match(/\d+(?:\.\d+)?/); return n ? +n[0] : null;
  }
  function expText(y) { if (empty(y)) return ""; y = +y; if (y === 0) return "Fresher"; return (y < 1 ? Math.round(y * 12) + " months" : y + (y === 1 ? " year" : " years")); }

  /* Spore Recruiter record → Mycelium candidate fields (only filled values). */
  function srToMyc(r) {
    r = r || {};
    var phone = digits(r.phone), wa = digits(r.whatsapp), alt = digits(r.altPhone);
    var exp = expYears(r.experience || ((r.roleExperience || [])[0] || {}).experience);
    var c = {
      name: r.name, phone: phone, altPhone: (wa && wa !== phone) ? wa : (alt && alt !== phone ? alt : ""),
      gender: r.gender, age: r.age, email: r.email, location: r.location, hometown: r.native,
      languages: arr(r.languages), role: r.role, vertical: catToVert(r.category), otherRoles: arr(r.otherRoles),
      expYears: exp, currentEmployer: r.company, currentSalary: r.currentSalary, expectedSalary: r.expectedSalary || r.expectedSalaryStay || r.expectedSalaryNonStay,
      availability: r.availability, qualification: r.education, skillsList: arr(r.skills), preferredAreas: arr(r.preferredLocations),
      shiftPref: arr(r.shifts).join(", "), jobType: /Stay \(live-in\)|Both/.test(r.stay || "") ? ["Live-in"] : [],
      relocate: r.overseas ? "Overseas" : r.relocate ? "Anywhere in Tamil Nadu" : (r.travel || ""),
      documents: arr(r.documents), source: SRC_TO_MYC[r.source] || r.source, referredBy: r.referredBy,
      rating: r.rating ? String(r.rating) : "", tags: arr(r.tags), callOutcome: r.status,
      skills: r.notes, consent: !!r.consent, consentAt: r.consent ? (ms(r.consentAt) || ms(r.updatedAt)) : null,
      consentMethod: r.consent ? "Recruiter call (Spore Recruiter)" : "", spmId: r.cid, followUp: r.followUp,
      createdAt: ms(r.createdAt), updatedAt: ms(r.updatedAt)
    };
    Object.keys(c).forEach(function (k) { if (empty(c[k]) || c[k] === false) delete c[k]; });
    return c;
  }

  /* Mycelium candidate → Spore Recruiter record fields (for candidates added in Mycelium or from the website). */
  function mycToSr(c) {
    c = c || {};
    var cat = vertToCat(c.vertical), roles = [c.role].concat(arr(c.otherRoles)).filter(Boolean);
    var age = c.age; if (empty(age) && c.dob) { var d = Date.parse(c.dob + "T00:00"); if (!isNaN(d)) age = Math.floor((Date.now() - d) / (365.25 * 864e5)); }
    var r = {
      name: c.name || "", phone: digits(c.phone), whatsapp: digits(c.phone), altPhone: digits(c.altPhone), gender: c.gender || "", age: empty(age) ? null : +age,
      email: c.email || "", location: c.location || "", preferredLocations: arr(c.preferredAreas), native: c.hometown || "",
      role: roles[0] || "", category: cat, otherRoles: roles.slice(1),
      roleExperience: roles.map(function (x, i) { return { role: x, category: cat, experience: i === 0 ? expText(c.expYears) : "" }; }),
      skills: arr(c.skillsList), languages: arr(c.languages), experience: expText(c.expYears), company: c.currentEmployer || "",
      currentSalary: empty(c.currentSalary) ? null : +c.currentSalary, expectedSalary: empty(c.expectedSalary) ? null : +c.expectedSalary,
      availability: c.availability || "", education: c.qualification || c.education || "", source: SRC_TO_SR[c.source] || c.source || "",
      shifts: arr(c.shiftPref), documents: [], referredBy: c.referredBy || "", rating: +c.rating || 0, tags: arr(c.tags),
      status: c.callOutcome || "", stage: "New", notes: c.skills || "", consent: !!c.consent, consentAt: c.consent ? iso(c.consentAt) : "",
      verticals: cat ? [cat] : [], createdAt: iso(c.createdAt) || new Date().toISOString(), updatedAt: iso(c.updatedAt) || new Date().toISOString()
    };
    return r;
  }

  /* The core fields Mycelium may have edited — laid over the saved Spore form copy when pulling. */
  function overlayCore(sr, c) {
    var back = mycToSr(c), out = {}; Object.keys(sr || {}).forEach(function (k) { out[k] = sr[k]; });
    ["name", "phone", "gender", "email", "location", "native", "role", "category", "company", "currentSalary", "expectedSalary", "availability", "education", "source", "referredBy"].forEach(function (k) {
      if (!empty(back[k])) out[k] = back[k];
    });
    if (!empty(back.age)) out.age = back.age;
    ["languages", "skills", "preferredLocations", "tags"].forEach(function (k) { if (back[k].length) out[k] = uniq(arr(out[k]).concat(back[k])); });
    if (back.otherRoles.length) out.otherRoles = uniq(arr(out.otherRoles).concat(back.otherRoles)).filter(function (x) { return x !== out.role; });
    if (c && c.consent && !out.consent) { out.consent = true; out.consentAt = back.consentAt; }
    return out;
  }

  // Labels for showing the full Spore form inside Mycelium.
  var LABELS = [
    ["Contact", [["whatsapp", "WhatsApp"], ["altPhone", "Alternate"], ["email", "Email"], ["gender", "Gender"], ["age", "Age"]]],
    ["Location & stay", [["location", "Current location"], ["travel", "Can travel up to"], ["preferredLocations", "Preferred job locations"], ["relocate", "Will relocate"], ["overseas", "Overseas"], ["passport", "Passport"], ["native", "Native place"], ["addressLine", "Address / landmark"], ["addrSince", "Staying here since"], ["stayWith", "Staying with"], ["aadhaarSame", "Aadhaar address"], ["aadhaarArea", "Aadhaar area"], ["addrProof", "Address proof"], ["addressStatus", "Address check"]]],
    ["Work & timing", [["role", "Main role"], ["category", "Main category"], ["otherRoles", "Also does"], ["roleExperience", "Experience by role"], ["verticals", "All categories"], ["stay", "Stay preference"], ["shifts", "Shifts"], ["timing", "Specific timing"], ["weeklyOff", "Weekly off"], ["customArrangement", "Custom arrangement"], ["availability", "Can join"], ["needsAccommodation", "Needs accommodation"]]],
    ["Home care", [["duties", "Duties"], ["cookType", "Cooking"], ["cuisines", "Cuisines"], ["patientTypes", "Patient / elder care"], ["patientGender", "Patients"], ["babyAge", "Baby age group"], ["expectedSalaryStay", "Expected – stay ₹"], ["expectedSalaryNonStay", "Expected – non-stay ₹"], ["comfortWith", "Comfortable with"], ["documents", "Documents"]]],
    ["Skills & background", [["skills", "Key skills"], ["education", "Education"], ["motherTongue", "Mother tongue"], ["languages", "Languages"], ["english", "English speaking"], ["hindi", "Hindi speaking"], ["experience", "Total experience"], ["company", "Last employer"], ["currentSalary", "Current salary ₹"], ["expectedSalary", "Expected salary ₹"], ["assets", "Has / owns"], ["reasonForChange", "Reason for change"], ["resume", "Resume"]]],
    ["Referral & sub-agent", [["referredBy", "Referred by"], ["referWilling", "Will refer others"], ["referCount", "How many"], ["referRoles", "Roles they can refer"], ["subAgent", "Sub-agent interest"], ["subType", "They are"], ["subAreas", "Source areas"], ["subCats", "Can supply"], ["subSize", "Network size"], ["subComm", "Commission"]]],
    ["Recruiter", [["cid", "Spore ID"], ["source", "Source"], ["recruiter", "Recruiter"], ["status", "Call status"], ["notIntReason", "Why not interested"], ["followUp", "Follow-up"], ["stage", "Stage"], ["client", "Client / requirement"], ["interviewDate", "Interview / joining"], ["rating", "Rating"], ["communication", "Communication"], ["tags", "Tags"], ["callCount", "Calls"], ["notes", "Profile notes"]]]
  ];
  function show(v) {
    if (empty(v)) return "";
    if (v === true) return "Yes"; if (v === false) return "";
    if (Array.isArray(v)) return v.map(function (x) { return typeof x === "object" && x ? [x.role, x.experience].filter(Boolean).join(" – ") : String(x); }).filter(Boolean).join(", ");
    if (typeof v === "object") return "";
    return String(v);
  }
  // [[section, [[label, text], …]], …] — only filled values
  function details(sr) {
    var out = []; if (!sr) return out;
    LABELS.forEach(function (sec) {
      var rows = sec[1].map(function (f) { return [f[1], show(sr[f[0]])]; }).filter(function (x) { return x[1]; });
      if (rows.length) out.push([sec[0], rows]);
    });
    if (sr.vq && typeof sr.vq === "object") {
      var rows = []; Object.keys(sr.vq).forEach(function (cat) { var q = sr.vq[cat] || {}; Object.keys(q).forEach(function (k) { var t = show(q[k]); if (t) rows.push([k, t]); }); });
      if (rows.length) out.push(["Screening answers", rows]);
    }
    return out;
  }

  root.SPORE_MAP = { CATS: CATS, VERTS: VERTS, catToVert: catToVert, vertToCat: vertToCat, digits: digits, expYears: expYears, expText: expText,
    srToMyc: srToMyc, mycToSr: mycToSr, overlayCore: overlayCore, details: details };
})(typeof window !== "undefined" ? window : globalThis);
