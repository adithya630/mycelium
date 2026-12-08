# Chrome Web Store listing — Mycelium Call Button 1.9.2

**Upload file:** mycelium-call-button-1.9.2-webstore.zip
**Visibility:** Unlisted (only people with the link can install)
**Category:** Workflow & Planning   **Language:** English

## Name
Mycelium Call Button

## Short description (max 132 characters)
Spore Manpower recruiters: call candidates from job portals on the Spore line and save their details in Mycelium in one click.

## Detailed description
Internal tool for Spore Manpower recruiters who use Mycelium.

• A 📞 button appears next to every Indian mobile number on job portals (WorkIndia, Job Hai, Apna, Naukri, Indeed and others). One click starts the call on the Spore line in Mycelium.
• While calling, the candidate's details on that card (name, role, experience, area, salary, education) are saved into Mycelium automatically — nothing is typed by hand.
• Right-click any selected text → "Call with Mycelium" for portals that show the number as plain text.
• Works only with a signed-in Mycelium account. Nothing is sent anywhere except the recruiter's own Mycelium.

## Single purpose (required field)
Lets Spore Manpower recruiters start calls from job-portal pages and save that candidate's details into the company's own recruitment system (Mycelium).

## Permission justifications (required fields)
- **scripting** — re-attaches the add-on to an already-open Mycelium tab after install, so calls start without reloading.
- **contextMenus** — adds "Call with Mycelium" to the right-click menu.
- **storage** — remembers how this laptop calls (Spore line) and holds a pending call for a few seconds while Mycelium opens.
- **Content script on all sites** — job portals differ for every recruiter (WorkIndia, Job Hai, Apna, Naukri, Indeed, Shine, OLX, Google Sheets), so the call button must be able to appear next to phone numbers on any page the recruiter opens. The add-on reads only the card of the candidate the recruiter clicks.
- **Remote code** — No. All code is inside the package.

## Data usage (tick in the form)
- Collects: Personally identifiable information (name, phone number) — only of candidates the recruiter clicks, sent to the publisher's own system (Mycelium).
- Certify: not sold to third parties; not used for unrelated purposes; not used for credit-worthiness or lending.

## Privacy policy URL
https://fancy-wood-0fa0.adithya-42a.workers.dev/privacy.html

## Images (in this folder)
- Store icon 128×128: store-icon-128.png
- Screenshot 1280×800: screenshot-1280x800.png (sample page with demo data)

## Steps (you do these — Google needs your sign-in and the US$5 payment)
1. Open https://chrome.google.com/webstore/devconsole and sign in with adithya@sporemanpower.com.
2. Pay the one-time US$5 developer fee and verify your email (Google asks once).
3. Click **+ New item** → upload **mycelium-call-button-1.9.2-webstore.zip**.
4. **Store listing** tab: copy the name, short and detailed description above; Category = Workflow & Planning; add the icon and the screenshot.
5. **Privacy** tab: single purpose, permission reasons, data usage and privacy URL from above.
6. **Distribution** tab: Visibility = **Unlisted**; all regions.
7. **Submit for review** (usually 1–3 working days).
8. When it is approved, tell Claude — the add-on window in Mycelium gets one **Add to Chrome** button, and every later version installs by itself.
