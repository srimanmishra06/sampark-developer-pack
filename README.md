# Sampark CP visit tracker: developer pack for demo

Reference build of the Sampark CP visit tracker (Arvind SmartSpaces CP outreach).
It is a working prototype: use it as the functional spec and, if useful, as starting code for your own platform.
Read `docs/Sampark-how-it-works.pdf` first for what each screen does.

## What is in here

| Path | What it is |
|---|---|
| `demo/index.html` + `demo/tessdata/` | Self-contained demo on sample data (stored in the browser). |
| `sampark-app.html` | The same app, one file. Runs in demo mode until a backend is configured (see below). |
| `src/` | Source. `build.py` concatenates it into one HTML file. |
| `apps-script/` | Google Apps Script build (Code.gs + index.html), one possible backend. |
| `templates/` | Excel templates for bulk upload of People and the CP list. |
| `docs/Sampark-how-it-works.pdf` | User guide with screenshots. |

## Run the demo

The OCR language file is loaded over HTTP, so open it through a local web server, not by double-clicking:

```
cd demo
python3 -m http.server 8000
# open http://localhost:8000/?page=sm     (SM visit app)
# open http://localhost:8000/?page=admin  (dashboard and admin)
```

Demo PINs: admin `1111`, manager (read only) `2222`, every SM / TL / coach `1234`.
Sample data: try coach "Virat Vandre" and TL "Sumit Mishra" to see the scoping.
Demo data lives in localStorage (`sampark_demo_v17`); clear site data to reset.

External libraries load from CDNs: Chart.js, exifr, tesseract.js v5, Google Fonts.

## Build

```
python3 build.py     # writes dist/index.html and dist/apps-script/{index.html,Code.gs}
```

Source files:

- `core.js`: all business logic in `SamparkCore(store)`: tables, seed data, validation, photo checks, scoping, follow-ups. It has no UI and no storage code, so it runs in the browser or on a server.
- `common.js`: UI helpers and the `api(req)` adapter.
- `sm.js`: SM visit app (6-step form, draft on phone, follow-ups, revisit prefill).
- `admin.js`: dashboard, visit log, CP page, setup tables, question editor, Excel import/export.
- `insights.js`: Summary tab (rule-based written summary, business opportunities, alerts, high-capability CPs).
- `demo.js`: localStorage store and sample data.
- `gas.js`: Google Sheets store.
- `sp.js`: SharePoint / Microsoft Graph store.
- `xlsx.js`, `style.css`, `shell.html`.

## Plugging in your own backend

The front end sends every call as one JSON object `{action, ...}` through `api(req)` in `common.js`.
The simplest route is to set `window.SAMPARK_API_URL` to an endpoint that accepts `POST` with a JSON body and returns JSON. Then do one of these:

1. Run `core.js` on your server (Node works) with your own store, or
2. Re-implement the actions below in your stack, using `core.js` as the reference.

The store interface that `SamparkCore` needs:

| Method | What it does |
|---|---|
| `all(table)` | Return all rows as objects. |
| `append(table, row)` | Add one row. |
| `appendMany(table, rows)` | Add many rows. |
| `upsert(table, row)` | Update by `id` (Settings by `key`). |
| `remove(table, id)` | Delete one row. |
| `savePhoto(dataUrl, name)` | Store the photo and return its URL. |
| `now()` | Return the current time. |

### Actions

| Action | Used by | Purpose |
|---|---|---|
| `bootstrap` | SM app | Settings, regions, people (no PINs), CPs (with `qPending` flag), projects, competitors, questions. |
| `login` | SM app | Name + PIN check, returns SM home data (FTD/LTD counts, follow-ups). |
| `submitVisit` | SM app | Validates and saves a visit, runs photo checks, sets flags. A met visit closes that SM's open not-met visits for the same CP. |
| `followUpDone` | SM app | Remark is required. An optional `nextDate` moves the follow-up date and keeps it open. Without one, it sets `followUpDone`. History goes into `followUpRemark`, newest first. |
| `cpLast` | SM app | The CP's latest met visit, used to prefill a revisit (the photo is never prefilled). |
| `adminLogin` / `adminData` | Dashboard | Role from PIN (admin, viewer) or name + PIN (coach, TL). Returns only the data in that person's scope. |
| `saveRow` / `deleteRow` / `bulkCPs` / `bulkRows` | Admin | Setup tables and bulk Excel uploads (admin PIN only). |

### Tables

Column lists are in `SAMPARK_COLS` at the top of `core.js`:
- Settings, Regions, People, MicroMarkets, CPs, Projects, Competitors and Questions hold the setup.
- Visits holds one row per visit; a revisit is a new row.
- `answers` is a JSON string keyed by question id, e.g. N1, W1, B1, C1.
- Questions support `showIf` (e.g. `C8=Yes`) and `screen` (profile, status, final). An option value of `{projects}` or `{competitors}` expands per region.

## Rules to keep

**Roles and scope**
- Admin: everything, plus setup.
- Manager (viewer PIN): everything, read only.
- Coach: own region, plus regions of the TLs who report to them.
- TL: own reportees, in own region only.
- Region is a hard boundary.
- A region with no TL or coach is seen only by admin and manager.

**Follow-ups shown on the dashboard**
- Admin and manager: due today or past date.
- TL: past date.
- Coach: pending `escalateDays` (default 3) or more.

**Photo checks** (`SAMPARK_FLAGS`)
- Photo age above `maxPhotoAgeHours`.
- Distance between photo GPS and phone GPS above `maxDistanceM`.
- Typed-in GPS.
- Duplicate photo.
- City mismatch.
- Far from the CP's office seen earlier.

**High-capability CPs**
- The criteria are in Settings: `hcCategories`, `hcTeamSize`, `hcYearly`, `hcBookings`, `hcMinMatch`.
- They are shown in one place only, the list on the Summary tab.

**Wording**
- App text is a crisp fact. TLs also get a "Suggested:" line.
- Coaches, admin and manager see facts only.
- Text is never commanding or blaming.

**Data**
- No AI service is used. Summaries are rule-based (`insights.js`), so CP data stays on your platform.

## Settings (admin can edit)

| Setting | Default |
|---|---|
| eventName | Sampark |
| eventStart / eventEnd | (event dates) |
| adminPin / viewerPin | (set yours) |
| requirePin | TRUE |
| maxPhotoAgeHours | 24 |
| maxDistanceM | 500 |
| tzOffset | +05:30 |
| followUpDays | 7 |
| escalateDays | 3 |
| hcCategories | P0, P1 |
| hcTeamSize | 21 to 50 |
| hcYearly | 50 to 100 Cr |
| hcBookings | More than 10 |
| hcMinMatch | 2 |
