# Warrior Field Ops — Watering & Weather — Design Document

**Date:** 2026-06-08
**Status:** Draft for user review
**Phase:** 1.5 (enhancement layered on the v1 maintenance core loop)
**Extends:** `2026-06-07-warrior-field-ops-design.md` — this document adds a subsystem; it does not replace any base decision. All base conventions (org-scoping, Zod validation, thin handlers, the Usability Charter, lazy materialization) carry forward unchanged.

---

## 1. Purpose

Turn watering from a logged event into something the app can **reason about**, and bring the weather to the crew instead of making them go find it.

Three capabilities:

1. **Reverse-lookup watering computation** — the crew chooses *how much water to put down* (a depth, in inches) and the app returns *the machine setting to dial in* (travel speed, in feet per hour) for the gun/nozzle/pressure in use.
2. **Automatic rainfall history** — observed daily rainfall at the complex, pulled automatically, so the water record counts rain the sky already delivered.
3. **Weather glance** — a quick read on whether it's worth heading out to the complex.

**Posture (inherited from base §1):** records, not prescriptions. This is the club's **first year** with irrigation. The goal is to *measure how much water each field actually receives* — irrigation plus rain — and build an honest season of data. There are **no watering targets, no "you're short" deficits, and no skip recommendations** in this design. Targets may come later, derived from this data, only if the numbers justify them.

---

## 2. Scope

### In (Phase 1.5)

1. **Irrigation chart reference data** for three traveling-gun configurations (Komet Twinmax, Sime Hidra, Nelson SR75), seeded from manufacturer charts.
2. **Reverse lookup**: (gun, nozzle, pressure, desired depth) → travel speed.
3. **Bespoke watering completion form** — the first deliberate exception to the base doc's "one form renders any activity" rule.
4. **Standalone speed calculator** — the reverse lookup as a quick tool that writes nothing, available without a task (for planning or an unscheduled run).
5. **Rainfall ingestion** from Open-Meteo, attributed to the single complex location, fetched lazily.
6. **Water ledger** — per-field totals of irrigation depth + observed rainfall over any date range, surfaced in the existing History tab.
7. **Weather glance** — current conditions + short forecast on the Today header.

### Explicitly NOT in this phase (deferred; design supports all)

- Watering targets, deficits, ET/crop-coefficient models, "skip today" recommendations.
- A chart-editing admin UI (charts are seeded; a desktop editor is a clean future add when a new gun is purchased — the club is adding no guns now).
- Per-field soil/infiltration attributes ("some fields hold water better"). Crew knowledge for now; becomes a data-driven field attribute later only if observation justifies it.
- Partial-coverage / multi-lane math. A watering session records one depth for the field (see §6.1); lane-by-lane coverage is not tracked year one.
- Interpolation to off-chart depths (see Decision B).
- A background weather worker / cron (see §7.3 — lazy fetch, consistent with base §6).

---

## 3. Core Concepts

### The reverse lookup
Every manufacturer chart shares one structure: a **(gun model, nozzle size, sprinkler pressure)** row, and within that row each **depth of application** (0.3″–1.6″) maps to a **travel speed in feet/hour**. Operating loop:

> Crew picks gun → nozzle → pressure → *"I want 0.6 inches"* → app returns the feet-per-hour to set on the reel.

Pressure is captured as **two values** the club knows for its setup: the **inlet pressure** (at the machine) and the **sprinkler/output pressure** (at the gun). The charts carry both columns; storing both lets the crew verify their pump is delivering the operating point the chart assumes.

### The water ledger
For any field over any range:

```
total water received = Σ(irrigation depth from watering logs) + Σ(observed daily rainfall)
```

Rainfall is identical for all fields (one complex, one sky). This answers the season's real question: *"Field 3 received ~3.5 in this month and stayed green; Field 5 got 2.1 in and browned out."*

### The weather glance
A compact strip answering *"is it worth driving out?"* via four crew-chosen signals: **rain** (recent + next few hours), **wind** (application uniformity, not just comfort), **temperature/heat** (volunteer safety on a shadeless field), and **lightning/storms** (safety — nobody drags metal pipe across an open field in a storm).

---

## 4. Irrigation Charts (reference data)

### Deliberate decision: seeded, not user-entered (Decision A)
The three charts are transcribed once from the manufacturer PNGs in `docs/Sprinkler docs/` and shipped as **seed data**. No chart-editing UI in v1 — hand-entering ~3 charts × ~10 rows × 8 columns through an admin screen is error-prone busywork, and the charts are fixed reference data. An admin only toggles which gun(s) are **in use**. A desktop chart editor is a future add (the app is web-based, so a desktop-friendly editor is cheap to bolt on later).

### Deliberate decision: charted depths only (Decision B)
The crew picks from the **printed depth columns** (0.3, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6 in) and the app returns the **exact charted travel speed**. No interpolation in v1.

Rationale and the physics that makes this safe: within a fixed row, **depth is inversely proportional to travel speed** — same flow, same spray pattern, you simply drive faster to lay down less. So **depth × travel_speed = K**, a constant for that row. Spot-checked on the Komet 0.51″ / 40 PSI row: 0.3→85, 0.4→64, 0.6→43, 0.8→32 all give depth×speed ≈ 25.6.

`K` is taken **empirically from each row's own charted cells** — *not* recomputed from GPM and the printed width. The underlying relation is `depth ≈ 96.3 × GPM ÷ (effective_width_ft × speed)`, but the manufacturer's *effective* application width differs from the **80%-wetted** width printed in the table (recomputing from the printed width lands ~10% off the charted speeds). The chart is ground truth; we read K off it. Two consequences:

- **Charted-only costs nothing later.** "Any depth" is a trivial future upgrade (`speed = K ÷ depth`, with K read from the row), so this choice paints into no corner.
- **The printed grid encodes mechanical limits for free.** Blank high-depth cells are depths the machine can't reach within its speed range — storing the grid respects those limits; a pure formula would happily suggest an impossible setting.

### Chart column structure (as printed)
Each row carries: nozzle size, sprinkler PSI, GPM, throw diameter (DIA), irrigated width & length (80% wetted), inlet PSI, and travel speed under each of the 8 depth columns. Nozzle units differ by gun: Komet and Nelson are inches; **Sime Hidra is metric (mm)** — the app displays the gun's native nozzle unit.

### Transcription accuracy plan
Reference data must be exact. At seed time:
1. Each chart is transcribed from its PNG into the seed file.
2. A seed-validation test derives **K from each row's own cells** and asserts every cell in that row shares the same **depth × speed product (±1 ft/hr for rounding)**; a cell that breaks its row's constant flags a transcription typo. This turns the physics relation into an automatic proofreader.
3. A handful of cells are spot-checked by eye against the PNG.

---

## 5. Data Model Additions

PostgreSQL via Prisma, every table org-scoped (base §5). Additions:

```
irrigation_models      id, org_id, name (e.g. "T200L Komet Twinmax"),
                       nozzle_unit (in|mm), in_use (bool), active

irrigation_chart_rows  id, org_id, model_id,
                       nozzle_size (numeric), sprinkler_psi (int),
                       gpm (numeric), diameter_ft (numeric),
                       wetted_width_ft (numeric), wetted_length_ft (numeric),
                       inlet_psi (int),
                       depth_speeds (JSONB)   -- { "0.3": 85, "0.4": 64, ... }; absent key = depth not achievable

daily_rainfall         id, org_id, observed_date, precip_in (numeric),
                       source (enum: openmeteo_forecast | openmeteo_archive),
                       fetched_at
                       -- unique (org_id, observed_date); archive may overwrite forecast value

organizations  += latitude (numeric), longitude (numeric)   -- the complex; one point
```

**Watering captured in the existing `completion_logs.measurements` JSONB** — no new log table. The Watering activity type's `measurement_template` is revised to:

- `model_id` (select — in-use guns), `nozzle_size` (select — depends on model), `sprinkler_psi` (select — depends on model+nozzle), `depth_in` (select — charted depths for the chosen row), and two **read-from-the-row** values shown for confirmation, never typed: `inlet_psi` (the pressure that row assumes at the machine — lets the crew check their pump) and the **computed** `travel_speed_ft_per_hr` (the answer). Both are stored on the log for the record. Plus the base's optional free-text note.

This template is **special-cased**: its fields are interdependent (nozzle options depend on model; depth options depend on the selected row) and one field is computed, not entered. That is the deliberate exception called out in §6.1.

---

## 6. Core Flows

### 6.1 Plan / log a watering — the one bespoke form
This is the deliberate exception to base §5's "one completion form renders any activity" principle. The Watering completion sheet is a **custom component**, not the generic template renderer:

1. Crew opens the Watering task → sheet prefills **gun / nozzle / pressure from the last watering log** (base Usability Charter rule #5 — smart defaults do the typing; the club's standard operating point fills itself in).
2. Crew sets/confirms the depth they want to put down.
3. The sheet shows the **computed travel speed live** ("Set the reel to **43 ft/hr**").
4. Done → a completion log is written with `model_id, nozzle_size, sprinkler_psi, inlet_psi, depth_in, travel_speed_ft_per_hr` + optional note, plus the base's identity/timestamp.

**Operating assumption (confirmed with user):** one completed watering log = the whole field covered once at the chosen depth. The crew covers the entire field — one strip, or all the lanes it takes — *before* logging, so every point of grass received `depth_in`. This is precisely what lets the ledger be a simple sum. Per-lane / partial-coverage logging is therefore out of scope: it would only matter under a different operating pattern the club doesn't use. (If that ever changes — a field logged across multiple partial sessions — the ledger would over-count, and the watering log would need to capture coverage. Flagged so a future change is a conscious one.)

Validation (base convention): Zod validates the submitted combination against the chart — unknown model/nozzle/pressure rejected, `depth_in` must exist in the selected row's `depth_speeds`, and `travel_speed_ft_per_hr` is recomputed server-side from the chart (never trusted from the client).

### 6.2 Rainfall ingestion — lazy fetch (deliberate decision)
Mirrors base §6 lazy materialization: **no background worker, no cron.** When a request needs rainfall for a date window (water ledger or weather glance), the service:

1. Determines which `observed_date`s in the window are missing or stale.
2. Fetches them from Open-Meteo in one call (`past_days` covers up to 92 days with no lag).
3. Upserts `daily_rainfall` rows (unique on `org_id, observed_date`).
4. Returns the window.

Older gaps (beyond the forecast window) backfill from the archive endpoint (§7). Rationale, verbatim from base §6: a cron generator is a second moving part that can fail silently — lazy fetch keeps rainfall correct whenever the app is used, with no hidden machinery.

### 6.3 The water ledger
Surfaced inside the existing **History** tab (no new tab — base Usability Charter: four tabs are the volunteer's whole world). A per-field view sums irrigation depth from watering logs and observed rainfall over a chosen range, e.g. *"Field 3 — June: 2.1 in irrigation + 1.4 in rain = 3.5 in total."*

**Ledger unit:** the ledger groups by the **asset a watering was logged against** — normally a `field`, but a watering scheduled on an `irrigation_zone` reports under that zone. v1 models **no zone→field rollup** (YAGNI — add only if the club waters by zone *and* wants field-level totals). Observed rainfall is location-wide, so it adds equally to every watered asset's total. Soft-deleted logs (base §6) are excluded.

### 6.4 Standalone speed calculator
The reverse lookup as a write-nothing tool, available **without an open task** — for planning a run or an unscheduled watering. Setup runs are long (a 0.6 in pass at the Komet 0.51″/40 PSI setting is ~43 ft/hr over a ~679 ft pull ≈ 16 hours), so the crew needs the travel-speed answer at the machine, hours before any completion is logged. Same inputs and same computation as §6.1 (gun → nozzle → pressure → depth → travel speed), but it writes no log.

- **Where it lives:** a bottom sheet launched from the **Today** tab (one tap from Today, opens at depth 2 — respects the Usability Charter; *not* a fifth tab and *not* buried in Settings, since it's an operational need, not a weekly chore).
- **Implementation note:** the in-use chart rows are fetched once (`GET /api/irrigation-charts`, in-use models only) and the lookup runs **client-side**, so changing the depth updates the speed instantly with no round-trip. The completion form (§6.1) still recomputes server-side for the authoritative log; the calculator needs only read access to chart data and writes nothing.

---

## 7. Weather Integration

### 7.1 Provider: Open-Meteo (Decision C — start free)
Chosen for: free non-commercial tier (no API key), native inch/°F/mph units, and — critically — **observed** daily precipitation, not just forecast.

- **Forecast endpoint** (`api.open-meteo.com/v1/forecast`): current conditions, multi-day forecast, and `past_days` (0–92) with **no lag** — covers the rolling season ledger and the glance.
- **Archive endpoint** (`archive-api.open-meteo.com/v1/archive`): ERA5 observed history back to 1940, ~5-day lag — backfill backstop for older gaps.

**Licensing:** start on the free non-commercial tier. A private club's internal tool is a gray area in that tier; upgrading to a paid commercial key (well inside the $10–50/mo budget) is a **one-line env change** (`OPENMETEO_API_KEY`), no redesign. The club will fund a key if/when it wants to be unambiguous.

### 7.2 Signal → API field mapping (the glance)
| Glance signal | Open-Meteo source |
|---|---|
| Rain (recent + next few hrs) | `daily.precipitation_sum` (past_days) + `hourly.precipitation` / `precipitation_probability` |
| Wind | `current.wind_speed_10m`, `current.wind_gusts_10m` |
| Temperature / heat | `current.temperature_2m`, `current.apparent_temperature` (feels-like) |
| Lightning / storms | `weather_code` (WMO thunderstorm codes 95/96/99) ± `cape` |

Units requested as `temperature_unit=fahrenheit`, `wind_speed_unit=mph`, `precipitation_unit=inch`. Location = `organizations.latitude/longitude`.

### 7.3 Fetch & cache strategy
- **Rainfall** persists to `daily_rainfall` (lazy upsert, §6.2) — it is the historical record and must survive.
- **Current/forecast glance data** is transient: fetched on Today-view load and **short-cached** (e.g. ~15 min) in memory/edge, not persisted — it has no archival value.

---

## 8. UI Additions

All subject to the base Usability Charter (tab bar persists, max depth 2, outdoor-readable, plain language).

- **Watering completion sheet** (§6.1) — bespoke; depth picker + live "set it to X ft/hr."
- **Speed calculator** (§6.4) — bottom sheet from the **Today** tab; same depth → speed lookup, writes nothing.
- **Weather glance** — compact strip on the **Today** header: the four signals at a glance, each collapsing to a one-line plain-language read ("☔ 0.4 in overnight · 💨 12 mph gusts 22 · 🌡️ 91° feels 98 · ⚡ storms 3–6pm").
- **Water ledger** — a view within **History**, filterable by field and date range.

---

## 9. Error Handling

- **Weather API unavailable:** the glance degrades gracefully (shows last-known with a staleness note); the **water ledger still works** from logged irrigation, with rainfall marked "unavailable" for missing days rather than counted as zero (zero would silently understate water received — an honest gap is better than a wrong number).
- **Lookup edge cases:** depths absent from the selected row (`depth_speeds` key missing) are disabled in the picker, so the app never suggests an unachievable setting.
- **Server-authoritative computation:** travel speed is always recomputed from the chart server-side; the client value is display-only.
- Base error envelope `{ "error": { "code", "message" } }` and 401/403 conventions apply.

---

## 10. Testing Strategy

Aimed at what can lie silently (base §11 spirit):

- **Unit:** reverse lookup returns the exact charted speed; the **depth × speed = K invariant** across every seeded row (proofreads transcription); charted-depth validation rejects off-chart depths; rainfall upsert idempotency; ledger summation (irrigation + rainfall) over ranges.
- **Integration:** watering completion writes a correct log; rainfall lazy-fetch fills missing days and is idempotent under concurrent requests; ledger reflects both sources.
- **Resilience:** weather API down → glance degrades, ledger still computes, missing rainfall shows as a gap not a zero.
- **Manual:** crew member completes "pick depth → read the travel speed → set the reel" without instruction.

---

## 11. Decisions Log

| Decision | Choice | Driver |
|---|---|---|
| Watering model | Records/ledger, not targets/deficits | User: first year with irrigation; measure before prescribing |
| Lookup direction | Reverse: depth → travel speed | User: "select how much to put down, app gives the setting" |
| Pressure capture | Both inlet + sprinkler/output PSI | User knows both for the club's setup; charts carry both |
| Gun coverage | All three (Komet, Sime, Nelson) seeded | User runs/evaluates all three |
| Chart entry (A) | Seeded from PNGs; no edit UI v1 | Fixed reference data; no new guns now |
| Depth selection (B) | Charted depths only; no interpolation | Manufacturer-validated; K-formula makes "any depth" a trivial future add |
| Watering form | Bespoke component; deliberate exception to generic template | Interdependent fields + a computed output |
| Coverage model | One log = whole field at one depth; ledger sums logs | User: crew covers a field fully before logging |
| Speed lookup | In the completion form **and** a standalone write-nothing calculator | User: long runs need the setting at setup, sometimes task-less |
| Weather provider (C) | Open-Meteo, free tier first | Free, no key, has observed rainfall; paid key is a one-line upgrade |
| Rainfall ingestion | Lazy fetch, no cron | Consistency with base §6 lazy materialization |
| Ledger surface | Inside History tab, no new tab | Base Usability Charter — four tabs only |
| Ledger unit | Per watered asset; no zone→field rollup in v1 | YAGNI; rainfall is location-wide so it applies to all |
| Glance signals | Rain, wind, temp/heat, lightning | User-selected; wind matters for gun uniformity |
| Container | Own spec, Phase 1.5 | Keep approved base doc clean; own plan/PR cycle |
