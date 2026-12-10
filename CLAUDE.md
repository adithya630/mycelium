# Mycelium — Spore Manpower ATS + CRM

Owner: Adithya (founder, Spore Manpower, Chennai). Non-technical: give one simple step at a time, do the work yourself, don't ask for permission repeatedly, avoid repeated changes/confusion. Recruiters (first: Aarthi D) work from a monitored laptop; the company mobile stays locked.

## What is where
| Path | What |
|---|---|
| `app/` | The whole web app (static). Deployed as-is to Cloudflare Worker **fancy-wood-0fa0** → https://fancy-wood-0fa0.adithya-42a.workers.dev |
| `app/index.html` | Single-file SPA (~7,500 lines, one big IIFE script). Everything lives here. |
| `app/register.html` | The "Spore form" (candidate intake). Public self-registration AND, with `?rec=1`, the recruiter form inside Mycelium (iframe `#sporeFrame`, route `#sporeform`). |
| `app/upload.html` | Candidate upload page (photo/Aadhaar/resume) via token link → Supabase RPCs `upl_check`/`upl_done`, storage bucket `drive`, folder `upl/<token>/`. |
| `app/privacy.html` | Privacy policy for the Chrome Web Store listing. |
| `app/sw.js` | Service worker. **Bump `VERSION` on every release** (currently `mycelium-v78`). |
| `app/vendor/plivo.js` | Plivo browser SDK (patched: ring/ringback/connect tones point to `/vendor/soft-*.mp3` — nature sounds). Loaded as `vendor/plivo.js?v=soft4`; bump the query when changing it (cached 7 days via `_headers`). |
| `app/config.js` | Supabase URL + anon key + `lineUrl`. Must stay. For local tests use an empty copy. |
| `app/addon/mycelium-call-button.zip` | Chrome add-on served to recruiters from the Set up page. Rebuild from `addon-src/` when the add-on changes (zip must contain a top folder `Mycelium-Call-Button/`). |
| `addon-src/Mycelium-Call-Button/` | Chrome add-on source, v1.9.2 (MV3): `page.js` on all sites (📞 call button only next to Indian mobiles — the ➕ Form button was removed at the owner's request; whole-card capture), keep `ADDON_NEED` in index.html equal to the manifest version, `mycelium.js` on the Mycelium tab (dials, parses the card → `myc-call-capture` / `myc-capture-add` postMessages), `background.js`. Web Store listing text was prepared; publish as Unlisted (owner must pay US$5 and upload). |
| `worker/spore-cloud-line-worker.js` | Voice server for the Spore line (Cloudflare Worker **spore-cloud-line**, Plivo): incoming routing (menu / person / hours), recording notice, AI call capture (Sarvam). **Live since 8 Dec 2026, deployed by Workers Builds from `worker/` (root directory `worker`, own `worker/wrangler.jsonc`).** Secrets PLIVO_AUTH_ID, PLIVO_AUTH_TOKEN, HOOK_SECRET, SARVAM_API_KEY live only on the Worker (re-entered 8 Dec; never put them in the repo). If a deploy ever loses them, roll back on the Deployments tab and ask the owner to re-add them. |
| `supabase/` | SQL run so far in the Supabase SQL editor (project `fkcvjwmpkotoxhhmxyjh`). Files 5–9 (requirements, enquiries, callevents, drive, etc.) were lost — dump the live schema from Supabase before changing the DB. |

## Infrastructure
- Supabase project `fkcvjwmpkotoxhhmxyjh` (RLS, `has_perm`, `role_perms`, vault table + `vault_split()` trigger hiding client contacts/fees from recruiters, `submit_registration`, `submit_call`, upload-link RPCs, backups tables).
- Cloudflare account `42a52b0ee347a1e10e9753f5e6ab3a0b`. **Deploy (from Dec 2026): push to `main` on GitHub → Cloudflare Workers Builds deploys `wrangler.jsonc` (static assets from `app/`) to fancy-wood-0fa0.** Push to main only after the owner says the update is approved. Fallback: upload the `app` folder on the fancy-wood-0fa0 page. Clients pick up a release by themselves (service-worker banner); Ctrl+Shift+R is optional.
- Plivo number **+91 80 6553 9005** ("Spore line"), WebRTC in the browser.
- Company mobile **9176098777**: WhatsApp Business (linked to recruiter laptops via WhatsApp Business desktop) and, when admin chooses it, outgoing calls via Windows Phone Link (setting `settings.main.recDial = "phonelink"`). The Mycelium Android app (WebView wrapper with `window.APP` bridge) logs that phone's calls and attaches the phone recorder's recordings.
- Public website sporemanpower.com is a **Wix headless** static site (site id `cfa284cd-6a83-4256-bba7-5b2b7b785dd8`). Its `register.html` saves to Wix collection `CandidateRegistrations` **and**, since 8 Dec 2026, to Mycelium: `register.html` loads `/assets/reg2-myc.js` (copy in `website-bridge/`), which wraps the page's global `buildItem()` and posts the mapped record to `submit_registration`. The website's source project is not in this repo: if the site is redeployed from its source, re-add the `<script src="/assets/reg2-myc.js?v=1">` tag after `reg2-b.js` and the file itself.

## How index.html is built (read before editing)
- Features are added as **numbered blocks** appended just before the line `if(window.__MYC_TAX_EXPORT)window.__MYC_TAX_EXPORT(`.
- Blocks override earlier behaviour by **reassigning function declarations** (`lnEnd=function(){…}`, `allowed=…`, `drSection=…`, `actCard=…`, `VIEWS.x.body=…`). Always wrap: `{const _x=fn;fn=function(){…_x.apply(this,arguments)…}}`.
- Click actions: `data-act="name"` → `ACT.name(el)`. Each block exports an object (e.g. `V49_ACTS`) that must be added to the merge line `Object.assign(ACT, …, V48_ACTS, V49_ACTS);themeApply()…`. Note: ACT entries captured by reference don't see later reassignments — that's why `V38F_ACTS.lnDispoSave=()=>lnDispoSave()` exists.
- Data: `list(coll)`, `D().coll[id]`, `put(coll,id,obj)`, `patch(coll,id,changes)`, `remove(coll,id)`, `log(text,refs)`. Collections: candidates, jobs, clients, apps, tasks, activity, templates, settings, registrations, requirements, enquiries, callevents, files, vault.
- Roles: `S.admin`, `S.role` ("recruiter" etc.), `can(perm)`, `allowed(route)`. Recruiter menu is limited to `REC_NAV` (My day, Spore form, Calls, Candidates, Interviews, Requirements, Tasks); Set up page hidden from recruiters but reachable at `#setup`.
- After every edit: extract the largest `<script>` and run `node --check`; check there are no duplicate top-level function names.
- Test locally: copy `app/` to a temp folder, empty `config.js`, serve with `python3 -m http.server`, click "demo mode", load sample data, and drive it with Playwright. Expose internals for tests by injecting `window.__T={…}` right after the ACT merge line (test copy only).

## Recent feature blocks (newest last)
- v36/37: Spore line ring keeps ringing fix (`lnQuiet`, 1-second watchdog).
- v38: WhatsApp buttons open WhatsApp Business desktop (`whatsapp://send`, or WhatsApp Web per laptop); WhatsApp note bar; drop box on profiles; recruiters: masked numbers (MutationObserver), no copy/CSV; Phone Link vs Spore line enforced by admin setting `recDial`; laptop/phone call de-duplication (`plTwins`).
- v38d: motivation (voice line while dialling, morning message, milestone cheers, 2-min focus talk) via speechSynthesis.
- v38e/f: portal details auto-saved during a call (`capSave`, card `#capCard`, "Take full details" opens the Spore form prefilled); new call replaces previous person in the Spore form; call quality from Plivo `mediaMetrics` + noise reduction; registration link sent on WhatsApp after each connected call (`regSend`, setting `regAuto`); after-call note optional with quick chips.
- v48: Today's calls list (`tdList`), Shortlist for client (PDF/WhatsApp, no phone numbers), call reviews on Calls page, scorecard columns, weekly automatic backup download.
- v49/50: recruiter workspace — short menu, "My day" home (call target `callTarget`, call-now list, live requirements, profiles to complete).

- v54–v70 (8 Dec 2026): registration link on WhatsApp after calls + queues (v54); shortlist AI/recruiter (v56); documents + AI resume (v57); after-call journey stages `CSTAGE` (v58); exact portal copy + busy-form banner (v59); mark for client (v60); incoming checklist + live listening (v61); match strip in call bar (v62); junk-role guard (v63); call pop-up drag/minimise/Document-PiP pop-out/form buttons (v64); `#modal`/`#drawer` stack above `#lnDispo` via `body.ldOn` (v65); timed follow-ups, suggested reminders (`FU_CAND`/`FU_CLIENT`), Getting-interested board (v66); Recruiter activity page `#team` (v67); owner-only logins with username+password via RPCs in `supabase/13-team-logins.sql` (v68); phone app split CRM/ATS (v69); phones never use the Spore line + recruiter number masking in inputs/iframes, no client calls (v70); Spore line auto-reconnect watchdog `lnWatch` + voice-message missed calls (v71; worker: `/after` hook → voicemail); `callWho` phone index `CW` (v72) — never scan all candidates per lookup; dashboard follow-ups capped at 25. **Incoming calls need SIP registration:** `/token` now also returns a one-time endpoint password and the browser uses `client.login(endpoint,password)` (JWT-only login never registers, so Plivo could not ring the laptop). v73: Requirements page "By role" board (`rqbBody`, one card per line: deadline, salary, timings, wanted, progress Marked→Placed, 🎯 matches, 📣 job post, ❓ ask client) + "📞 From a client call" (call transcript → AI requirement fill). NOTE: `VIEWS.requirements` is defined after the block insertion point — wrap it lazily (`rqbWrap` + setTimeout).

- v75 (9 Dec 2026, local): phone app lead page — `S.mDet` full-screen candidate/client page (action bar, qualifiers + lead score, tasks with ⏰ snooze, duplicates, details, attachments via `drUpload`, timeline, comment bar with 🎤 dictation, 🎙 voice notes via MediaRecorder, 📍 client check-in, 🔗 share card without phone); Follow-ups tab: person selector (admin) + Day/Overdue/7 days/All chips (`S.mFuWho`, `S.mFuF`). `V75_ACTS.cand/client` open the lead page on phones only.
- v76 (10 Dec 2026, local): **Spore AI Recruiter** page `#air` (admin only) — queue of people who applied (candidates ≤90 days), registered (≤90 days) or called (≤7 days), minus clients/placed/do-not-call; "🤖 AI call" inserts a row in `air_calls` (one-time token) and asks the voice server `/air/call`, which calls Sarvam Instant Outbound with webhook `/hook/<HOOK_SECRET>/air`; the hook hands the result to RPC `air_submit` (token-checked; DNC on not-interested/wrong number). Mycelium imports finished rows as callevents `air_*` with `ai` drafts → `aicDeliver` (same Apply flow as recorded calls) + tasks for callbacks/recruiter questions. Two switches (Worker var `AIR_ON=on` + `settings.main.airOn`), 9:30–7 Mon–Sat, 20-call pilot (`airPilotOk`), daily cap `airCap` (50). SQL: `supabase/14-ai-recruiter.sql`. Worker vars: SARVAM_ORG_ID, SARVAM_WORKSPACE_ID, SARVAM_APP_ID, SARVAM_APP_VERSION, SARVAM_CONNECTION_ID, AIR_NUMBER, secret SARVAM_AGENT_KEY.

## Open items
1. Fine-tune portal card parsing (`parseCard` in `addon-src/.../mycelium.js`) on real WorkIndia / Job Hai / Apna / Naukri pages.
2. ~~Connect sporemanpower.com/register.html to Mycelium~~ — done 8 Dec 2026 (see above).
3. Publish the add-on on the Chrome Web Store (unlisted) so it auto-updates, then replace the Load-unpacked steps (add-on window `addonOpen`) with the "Add to Chrome" link. Also move portal parsing rules into Mycelium so the add-on rarely needs a new version.
8. Upgrade plan agreed 8 Dec 2026 (project doc `Mycelium-upgrade-plan-Dec-2026.md`): Stage 2 tasks & projects, Stage 3 workforce (Hyphae data, attendance, targets, daily report), Stage 4 whole-app redesign. Recruiter privacy is still UI-level: full fix = voice server dials by candidate id + DB strips phones for recruiters.
4. ~~Deploy the new voice server~~ — live 8 Dec 2026 (`/health` → ready, ai: sarvam). Next: verify outgoing + incoming + AI drafts on real calls; set the incoming menu on Calls page.
5. Official WhatsApp Business API for fully automatic messages (Meta verification, paid).
6. Android app rebuild (original source/keystore lost; possible keystore in the owner's "signing-key-KEEP-SAFE" folder).
7. Owner noticed a "ChatGPT started debugging this browser" banner on the recruiter laptop — advised to cancel/remove it.

## Rules
- Never touch the archived Mycelium CRM / Spore Workforce OS planning docs unless asked. Keep Spore Manpower and Sri Sai Baba data rules as the owner set them (SSB data is treated as Spore data inside Mycelium).
- Recruiters must never see client phone numbers or fees (enforced in the DB vault, not just the UI).
- Ask before production database changes; give the owner a ready SQL file and the Supabase SQL-editor link instead.
