# Trail map UI redesign: design

Date: 2026-12-09 · Status: approved by the owner 2026-12-09

Marks used below:
- **(owner)** means the owner decided it during the mockup rounds of 2026-12-09.
- **(Claude's call)** means Claude chose it and the owner can still change it.

Reference mockup: `mockups/public/guide.html?v=3` ("Briefing"). It will be copied into the repo as `docs/prototypes/trail-map-briefing-mockup.html` when this design is approved. **It is the reference for layout and look.** It is throwaway static HTML with made-up progress data and 8 placeholder sections; it is not code to port.

---

## 1. Intent: what this is and why

The owner was not satisfied with the whole UI. It should be modern and concise, easy to use and easy to look at, "the most useful but at the same time most concise", and "do not overwhelm the user" **(owner)**. It must be **systematic**, so that more sections and lessons can be added later without redesigning **(owner)**.

After several mockup rounds, the owner chose:
- **The "Map cards" layout:** a sidebar of sections, a home page that shows one section's map, and a lesson page with a way back to the map **(owner)**.
- **The "Trail map" look:** a hiking map, with waypoint pins on a footpath, contour-line paper, and altitude rising to a summit flag **(owner)**.
- **The "Briefing" version of it:** a wide trail on the left and, on the right, a mission briefing for the selected waypoint **(owner)**.

**Why it matters:** today's home page is a grid of cards and the lesson page is a dense terminal-style screen. The map shows progress at a glance, makes the course feel like a journey, and the briefing tells a learner exactly what a lesson asks of them before they start.

**Success looks like:** a learner opening the site sees where they are and what's next in under five seconds, can read what any lesson is about without opening it, and can always get back to the map from a lesson in one click.

## 2. Goals, non-goals, anti-goals

**Goals**
- Replace the home page and the lesson page shell with the Map cards + Trail map + Briefing design.
- Introduce a small, named design system (tokens + components) so new sections and lessons slot in by data alone.
- Keep every existing lesson, the simulator and the six-part lesson flow working exactly as now.

**Non-goals (later, separate projects, in this order) (Claude's call)**
1. Fixing the lesson-content findings in `../audit/SUMMARY.md` (factual errors, sim batch-size distortion, untested concepts).
2. The progressive quiz chains (easy concept first, each next question adds a restriction) **(owner asked for these; order is Claude's call)**.
3. Writing new sections. The 8 sections in the mockup were a stress test. Their names and lesson list echo Designed to Scale's outline (see `docs/inspiration.md`), so the real future curriculum must be planned fresh, not copied from the mockup.

**Anti-goals**
- **Overwhelming the screen:** no duplicate controls. The owner removed the section buttons from the middle of the page, the lesson-part lists from the sidebar and the repeated Continue card **(owner)**.
- **Looking like the inspiration site, or like Duolingo's lesson path:** no isometric drawings, no neon or dark terminal look, no big round "game buttons" zig-zagging down a plain page, no mascot **(owner raised copyright; Claude's call on what to avoid)**.
- **Changing how lessons teach or score:** this is a UI project only.
- **Dark mode:** the site stays light-only, as before.

## 3. Constraints

- Stack stays: React 19, TypeScript, Vite, Vitest + Testing Library, plain CSS (no UI library, no Tailwind) **(Claude's call, matching the existing site)**.
- Fonts are Bitter (headings), Inter (body) and JetBrains Mono (numbers). All three are SIL Open Font License, free for commercial use. They are **self-hosted** (woff2 under `public/fonts/`), not loaded from Google, so the site makes no third-party requests **(Claude's call)**.
- All art is drawn in SVG or CSS by us: pins, path, contours, flag, diagrams. No icon packs, stock art or copied assets.
- Progress storage (`sdl.progress.v1`) stays compatible: existing learners keep their progress.
- Lessons still unlock in order, and `?unlockAll` still works.
- Accessibility at least as good as now: keyboard use, visible focus, reduced-motion respect, and colour never the only signal.

## 4. Approaches considered

1. **Restyle in place (chosen) (Claude's call).** Keep `App`, routing, the progress store, the simulator and all stage components. Replace `HomePage`, the `LessonPage` shell (header, tabs, layout), `Nav`, and the CSS tokens. Add the new components and two small lesson fields. This gives the smallest risk to the working sim and lesson logic, and the most reuse.
2. **Port the mockup app (`mockups/src`).** It already has a shared lesson engine and shells. But it was built for fast option-switching, not production; porting brings over switcher code and per-option CSS scoping we don't want.
3. **Start a fresh app with a component library.** Fastest-looking start, but it fights the custom canvas sim and adds a heavy dependency for a small site.

## 5. The design

### 5.1 Look: design tokens

Replace `src/styles/tokens.css` with the Trail map tokens from the mockup:
- **Paper:** background `#f4efe2` with a faint contour-line pattern; sidebar `#fbf8ef`; cards `#fffdf6`; lines `#e2d8c0`.
- **Ink:** `#2f2a20` / `#5d5444` / `#7a705c` (all AA on the paper colours; the builder verifies contrast).
- **Accent (done, primary buttons):** forest green `#3f7d3a`. **You are here:** orange `#e8590c`. **Footpath and idle:** brown `#8a6a43` and `#b8a985`.
- **Section hues:** `--h0`…`--h7` (green, teal, brown, amber, blue, wine, olive, plum), one per section in order, used for its badge and progress bar.
- **Radii:** 16px cards, 10px buttons and rows, 999px pills.
- **Type:** Bitter for headings and lesson names on the map; Inter for body at 15px; JetBrains Mono for numbers, times and kickers.

The simulator canvas keeps its own palette for now (white panel, coloured servers) **(Claude's call)**. If it clashes once the new shell is in place, it gets its own follow-up.

### 5.2 App shell (every page)

Two columns: a **sidebar** (280px) and the **main area**.

The sidebar contains, top to bottom:
- **Brand:** the site name. Clicking it goes home.
- **Overall progress:** "3 of 15 lessons done" with a thin bar.
- **Sections as dropdowns** **(owner)**. Each row shows the section badge (number, in the section hue), the title, a small progress bar and "2/6". Rules:
  - Clicking a section row opens it and shows that section's map on the home page.
  - Only one section is open at a time.
  - Clicking the open section again while on its map collapses it.
- **Inside an open section:** lesson **names only**, no parts **(owner)**.
  - Each name has a status dot: filled when done, ringed when it's the current lesson, hollow when open, or a lock when locked.
  - Clicking an unlocked lesson opens the lesson. Clicking a locked lesson shows its briefing on the map.

The main area has a sticky top bar holding the breadcrumb, or on lesson pages the "← Map" button.

The old terminal-style `Nav` (`./lessons` command line) and the "SYSTEM DESIGN // LEARN BY DOING" hero are removed. A filter box was in the mockup, but it is **left out** until there are enough lessons to need it **(Claude's call)**.

### 5.3 Home: the section map with the briefing

**Map header:**
- Section badge and title in Bitter.
- Three stat pills:
  - "2/6 waypoints";
  - "~38 min to summit", the sum of the time left on unfinished lessons;
  - "▲ 1,200 m", the summit altitude.
- A **Resume** button for the learner's current lesson anywhere in the course: "Resume Load Balancing →". It is hidden when there is nothing to resume.
- There is **no separate Continue card** **(owner chose Briefing, which removes it)**.

**Below the header are two columns:**

**Left: the trail.** A footpath winds down the card with one waypoint per lesson, in order.
- **Pins** are map-marker shapes with the waypoint number inside. **Waypoints are numbered within their section (1, 2, 3…)** everywhere in the new UI: pins, the briefing kicker, the strip stops, accessible names and tests. The course-wide lesson order is not shown **(Claude's call: the map shows one section at a time, so 1…n reads as a trail)**.
  - **done** (lesson accepted): filled green with ✓. If any of its six parts is still undone, a small orange dot sits on the pin.
  - **current** (first unlocked lesson not yet accepted): filled orange with a soft pulse, labelled "You are here".
  - **open:** a lesson with no progress that the unlock rule still allows. Rare, but `?unlockAll` makes every lesson open. Hollow pin.
  - **locked:** a hollow, faded pin with a small lock.
- **Labels** sit beside each pin, on the side away from the path's curve:
  - the lesson name (Bitter 15);
  - a mono line with status, time and altitude, e.g. "✓ 83% · 15 min · ▲ 320 m" or "You are here · 12 min left · ▲ 500 m".
  - When a pin is selected, its label moves further out so it clears the selection ring.
- **The path** is dashed brown, and solid green from the start up to the current waypoint. The last waypoint carries a red summit flag.
- **Selecting a pin** (click, Enter or Space) draws a dashed ring around it and shows its briefing.
- **The default selection** is the current lesson if it is in this section, otherwise the first lesson that isn't done, otherwise the first lesson.

**Right: the briefing** (340px, sticky). Content for the selected lesson, top to bottom:
1. Kicker: "Briefing · Waypoint 3 · Moderate".
2. Lesson title.
3. **The job:** one line with the real numbers of the build challenge, e.g. "Peak 3,000 req/s, survive losing one server, under $700/month." It sits in a dashed amber box.
4. **A mini diagram of where you start:** a small static drawing of the lesson's starting setup (its `problem.topology`), captioned "Where you start", in the sim's visual language. **It never shows the answer** **(Claude's call)**. The site deliberately hides the passing design (after a pass the learner is told what it costs, not what it is), and in several lessons the answer is a policy that the topology labels would print (retries, circuit breakers, rate limiting).
5. The lesson's `lede`.
6. **The six parts as a list.** Each row has a status circle, the part name and a one-line description:
   - Problem: "See what breaks"
   - Learn: "The idea in 2 minutes"
   - Build: "Design it in the simulator"
   - Submit: "Run it under real load"
   - Math: "Check it with numbers"
   - Check: "Quick quiz"

   Done rows show ✓, and the next part to do is highlighted orange. **Clicking a row opens the lesson at that part** if the lesson is unlocked.
7. **The action button:**
   - "Start →" (no parts done);
   - "Continue at Build →" (the first undone part);
   - "Review →" (all done).

   Beside it: the time left (or total), and "Best 83%" when the lesson has a quiz score.
8. **Next on the trail:** the next lesson's name. Clicking it selects that pin. On the last lesson, it reads "🚩 Summit: finishing this completes Scaling basics."

**Locked lessons:** the briefing shows the kicker, title, job, diagram, lede and the part list as a preview. Part rows are not clickable. The button is disabled and reads "Finish Caching to unlock" **(Claude's call: previews make the next lesson tempting)**.

**The route note** (e.g. "Finish the lessons before it to unlock this one.") still shows as a dismissible bar above the map.

### 5.4 The lesson page

- **Top bar:** a "← Map" button, then the breadcrumb "Scaling basics / Load Balancing / Build". "← Map" and the section name go to that section's map with this lesson selected.
- **Trail strip:** a thin card under the top bar showing the section's waypoints as small numbered stops on a line, done ones filled. Only the current lesson's name is shown, plus a "See full map" link. Stops are clickable for unlocked lessons **(owner asked for a way back to the map; the strip is from the chosen mockup)**.
- **Body:** the simulation in the centre, the stage panel on the right (380px), and the **part stepper** under the simulation. The stepper has the six parts with ✓ for done ones and the current one highlighted, and keeps the per-part times from `lesson.times`. This replaces today's top tabs and left panel **(owner chose this layout in the Map cards mockup)**.
- The Quick check stage keeps replacing the sim with the quiz, as now.
- The old lesson header (kicker, h1, lede) goes away. The title is in the breadcrumb, and the lede was already shown in the briefing.

### 5.5 Routing

The existing routes stay: `#/` is home, `#/lesson/<id>/<stage>` is a lesson. Add:
- `#/map/<sectionId>` and `#/map/<sectionId>/<lessonId>` open a section's map with an optional selected lesson. This means refresh, back and forward, and "← Map" all keep the selection **(Claude's call)**.
- `#/` shows the section that holds the learner's current lesson, or the first section.
- Unknown ids fall back to `#/` with the existing note pattern.

### 5.6 Small screens (Claude's call)

- **Home, below 1024px:** the sidebar becomes a slide-over drawer, opened from a menu button in the top bar.
- **Lesson page, below 1280px:** the sidebar is a drawer, so the simulator keeps at least about 560px of width. Its canvas is a fixed 760×420, scaled to fit, and smaller becomes hard to read **(Claude's call, from the builder check)**.
- **Below 900px:**
  - On the home page, the briefing moves under the map and is no longer sticky. Selecting a pin scrolls the briefing into view.
  - On the lesson page, the sim, stepper and stage panel stack in that order.
- The trail SVG scales to the width of its column. Labels never go below 12px; if the column gets too narrow, long names are cut short with an ellipsis and the full name shown on hover.

### 5.7 Accessibility

- Each pin is a focusable button with an accessible name, e.g. "Waypoint 3 of 6, Load Balancing, in progress, 2 of 6 parts". Enter or Space selects it, and arrow keys move to the previous or next waypoint.
- The briefing is a labelled region and announces the selected lesson politely.
- Every state uses shape or text as well as colour: ✓, lock, "You are here", the ring.
- The pulse, dashed-ring and request-flow animations stop under `prefers-reduced-motion`.
- Focus outlines are visible on every control. Text contrast is AA.

### 5.8 Lesson data: two new fields

These go into `Lesson` (`src/lessons/types.ts`), and each of the 15 lesson files gets them **(Claude's call)**:
- `difficulty: 1 | 2 | 3` (Easy, Moderate, Hard). This drives the kicker and the altitude. Altitude restarts in each section: the first lesson is at 200 m, and each later lesson adds 120, 180 or 260 m by its difficulty. Values are set per lesson, not guessed from position.
- `brief.job: string`: one plain line naming the build challenge's real numbers. It must match the lesson's actual `build.task`, `build.budget` and `submit` rules; a unit test checks that the numbers it quotes appear in the lesson's build task.
- No diagram field is needed: the mini diagram draws the existing `problem.topology`, which shows the starting setup and never the answer.

Times come from the existing `lesson.times` strings (e.g. "~3 min"). Parse them once into minutes, and have the map, the briefing, the strip and the stats all use that one source, so the numbers never disagree.

### 5.9 Design-system pieces

These are the named components and CSS classes (a builder may rename them). New sections and lessons need data only, no component changes.
- `AppShell`, `Sidebar`, `SectionList`
- `SectionMap` (`TrailMap` + `Pin` + labels)
- `Briefing` (`JobBox`, `MiniDiagram`, `PartList`)
- `LessonTopBar`, `TrailStrip`, `PartStepper`
- Shared: `Card`, `Button` (primary and ghost), `Badge`, `StatPill`, `ProgressBar`

The map must handle 1–12 lessons per section. The trail grows taller and the page scrolls; past about 12, a section should be split.

## 6. Testing

- All simulator, lesson, progress and route tests keep passing.
- Home and lesson-page tests are rewritten for the new structure:
  - sections open and close;
  - pin states match progress, including locked lessons and `?unlockAll`;
  - selecting a pin updates the briefing;
  - part rows open the lesson at the right stage;
  - "← Map" and the strip return to the right section and selection;
  - the Resume button.
- Keyboard tests: pin focus, arrow keys, Enter or Space.
- A data test that every lesson has `difficulty` and `brief.job`, and that the job's numbers appear in the build task.
- Manual check at 1440, 1024 and 390 px widths before the owner reviews.

## 7. Left to the builder

- How the trail is laid out (the curve formula, spacing and label side), as long as it matches the mockup's feel and never overlaps labels for 1–12 lessons.
- How the mini diagram is drawn: a small static SVG from `problem.topology`, or the existing canvas renderer at small size.
- Component file layout, CSS organisation and class names.
- Exact breakpoints, within the rules in 5.6.
- Exact wording of microcopy not quoted above.
