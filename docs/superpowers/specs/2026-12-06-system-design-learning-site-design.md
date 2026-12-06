# System Design, Learned by Doing: design

Date: 2026-12-06 · Status: approved by the owner 2026-12-06

Marks used below:
- **(owner)** means the owner decided it.
- **(Claude's call)** means Claude chose it and the owner can still change it.

Everything else follows from those decisions.

Related files:
- `docs/inspiration.md`: prior art, the visual-style history and every look decision with its reasons.
- `docs/prototypes/load-balancing-lesson-prototype.html`: a working single-file prototype of the Load Balancing lesson that the owner played and approved. **Treat it as the reference for look, feel, lesson flow and simulation behaviour.** It is throwaway code, not a codebase to extend.

---

## 1. Intent: what this is and why

A website that teaches system design to **complete beginners**, through illustration, animation and hands-on building **(owner)**.

The owner's own words:
- "they could actually change the parameter in order for the system work effectively. it should exactly how a request flow and how many request could break the system"
- "the whole point of learning is doing thing"

What makes it special compared with what exists:
- Designed to Scale, the main inspiration (see inspiration.md), has guided animated stories but no hands-on practice. Its "Practice" and "Design Lab" are "coming soon."
- Free-form sandboxes (Breakscale and others) are powerful but scare beginners.

This site combines both: a **guided story** first, then a **constrained build challenge** that feels like LeetCode. You get a budget and limited resources, you run small practice tests, and then you **submit** against hidden, much bigger traffic cases. After that you learn the **math** an engineer would have used, and finish with a short **quiz**.

**Success looks like:** a beginner finishes a lesson able to explain the concept, having *felt* why it matters by watching their own design break and then fixing it, and able to do the napkin math for a new set of numbers.

## 2. Goals, non-goals, anti-goals

**Goals**
- Requests are visible as moving dots, so a learner sees exactly where each one goes, where it queues and where it gets dropped **(owner)**.
- Learners change real parameters and see the system succeed or break live **(owner)**.
- Each lesson is a fixed six-part flow (section 4) **(owner)**.
- A first version with 6 lessons following one growing online shop (section 6) **(owner approved the list)**.
- New topics can be added later mainly by writing one lesson file (section 7) **(owner approved the approach)**.

**Non-goals for the first version**
- A free-build sandbox where you design anything from scratch. It's planned as a later "graduation" feature **(Claude's call, owner agreed)**.
- Accounts, a backend, leaderboards, comments, payments.
- Topics beyond the 6 lessons. Queues, sharding, databases and the rest come later in the same format.
- Mobile-first layout. It must not break on a phone, but it's designed for laptop and desktop **(Claude's call)**.
- A dark mode **(owner)**.

**Anti-goals: failures even if everything technically works**
- **Hard to read.** Neon, glow on text, dark panels and busy "dashboard" metaphors were all tried and rejected **(owner)**.
- **Watch-only.** If learners mostly watch instead of doing, the site has failed its purpose **(owner)**.
- **Intimidating.** A blank canvas, jargon before it has been explained, or walls of text.
- **A copy of Designed to Scale.** Borrow the teaching idea only, never its look, illustrations or wording **(owner)**.
  - This includes titles and step headings. The prototype has a few phrases that match theirs, such as "Put a load balancer in front". Those get reworded when the prototype is ported (see section 6).
  - Teaching topics in the usual order (servers → load balancer → rules → health checks) is fine. The words must be our own.
- **Fake or scripted numbers.** Metrics must come from the actual simulation of the learner's design, not canned per-step values. That's the whole difference from the inspiration.
- **Unwinnable or random grading.** A correct design must pass every time, and a wrong one must fail every time (see 5.4).

## 3. Constraints

- **Browser only: no backend, free static hosting (Claude's call, owner delegated tools: "you pick the tool and do it").**
  - Stack: **React + TypeScript + Vite**.
  - The simulation is drawn on an **HTML canvas (2D)**.
  - Hosting: GitHub Pages, Netlify or Vercel free tier, whichever is simplest. Left to the builder.
- **2D only.** 3D was tried and rejected as "weird and heavy" **(owner)**.
- **Progress is stored in the browser** (localStorage), with no login **(Claude's call)**. Clearing the browser resets progress, and that's acceptable.
- **Lessons unlock in order:** you pass a lesson's Submit to unlock the next one **(Claude's call)**. "Pass" means getting Submit accepted. The math and quiz are encouraged but don't gate the next lesson. Left to the builder: whether to show a "complete" badge only when all six parts are done.
- **The owner and Claude write new lessons together.** Lesson files may be TypeScript. They don't need to be editable by non-programmers **(Claude's call; the owner said "okay cool" when asked)**.
- **Fonts:** Inter (reading text) and JetBrains Mono (labels, numbers, code). These come from the owner's personal site.

## 4. The lesson flow (owner, approved through prototypes)

Every lesson has six parts, shown as tabs along the top of a two-column page:
- **Left column:** text and controls.
- **Right column:** the live simulation, a metrics row and a small traffic chart.

The prototype shows all of this.

1. **Problem.** A short story with a failing system, and one control (usually a traffic slider) that lets the learner break it themselves. The shopper face (section 8) reacts.
2. **Learn.** 4 to 6 clickable steps. Each step sets up the simulation to show one idea. Some steps play an event, like "Server C will crash", and have a replay button. The last step is a recap.
3. **Build.** Fix the system under constraints **(owner: "In real life… we don't have infinite servers")**:
   - **Budget:** a monthly $ budget, with a price on each part.
   - **Parts:** a shop list of parts with counts (+/−), on/off toggles and setting dropdowns (for example the balancing rule).
   - **Practice runs:** only small traffic, like LeetCode's sample cases. A slider is capped low (the prototype allows up to 500 req/s), plus 3 fixed example runs.
   - **Live view:** the simulation shows the learner's design live.
4. **Submit.** Runs the **hidden cases** (5 in the prototype), which go well beyond practice traffic (up to about 3,300 req/s):
   - Each case plays out visibly in the simulation.
   - The run **stops at the first failing case**, like LeetCode. Cases not yet run stay shown as 🔒.
   - **Accepted** means every case keeps failed requests under the lesson's limit (2% in the prototype). It also says how much budget is left.
   - **Failed:** shows the case name, its numbers and **one targeted hint** chosen from what's wrong with the design. Examples: "round robin gives every server the same share…", "quick math: this case needs X, your design handles about Y", "you're almost 100% busy, leave headroom".
   - The learner goes back to Build and tries again. There's no limit on attempts.
5. **The math.** Comes after building **(owner: "the whole point of building is for user get some sense of what is going on")**:
   - A worksheet with a scenario (requests per day, peak multiplier, burst margin, failure tolerance, budget, capacity per part).
   - The learner fills in one row at a time: average → peak → bursts → parts needed → spare capacity → cost.
   - Every row shows its formula and checks the answer. Wrong answers get a specific hint for common mistakes, like dividing by 3,600 instead of 86,400.
   - At the end it compares the math answer with what the learner actually built: "Your instinct and the math agree" or "Try it in Build and see."
6. **Quick check.** About 4 multiple-choice questions with **new numbers** **(owner: questions belong after building)**:
   - Every option, wrong or right, explains itself when picked.
   - A score is shown at the end.

## 5. The simulation

### 5.1 What it must do
- **Requests are dots.** They travel from the shopper card through the parts (load balancer, servers and, in later lessons, cache, database and rate limiter) and back.
  - Each server has a queue.
  - Dots that wait too long, or hit a dead or overloaded part, are **dropped** and drawn in red.
- **One dot stands for a batch of requests.** The prototype uses 1 dot = 50 req/s, so thousands of req/s stay readable. Show this scale somewhere unobtrusive.
- **Live metrics:** traffic (req/s), served, failed %, average reply time (ms), and healthy parts. There's also a small rolling chart of traffic, served and failed.
- **Learn steps can trigger events,** like crashing a server at a given time. Hidden cases can too, like "your biggest server dies at peak".
- The simulation keeps running while the learner changes the traffic slider. Parts can only be changed while no test run is active.

### 5.2 The model the prototype uses (keep its feel; exact numbers are lesson data)
- Each part has a **capacity in req/s**: small server ~1,000, big server ~3,000.
- A server's service time per dot is the dot size ÷ capacity.
- **Queue limit is time-based.** A request is dropped if it would wait more than about 0.5 s.
- A fixed network delay (~40 ms) is added to reply times.
- Arrivals are random (Poisson) at the current traffic rate. Hidden cases ramp up, burst (±10% wobble) or spike.
- Balancing rules: **round robin**, **random**, **least busy**.
- Health checks notice a dead server after about 1.6 s. Requests sent there before that are lost.

### 5.3 Pieces needed for the first version
The prototype has: shoppers, small and big servers, and a load balancer with rules and health checks.

The other lessons add (section 6):
- a **database**, slower and with lower capacity
- a **cache**, with a hit rate that depends on its size or setting
- a **rate limiter**, with a limit per client
- **bot traffic**, a separate kind of shopper whose dots look different
- **standby / failover** behaviour

Every piece is drawn in the same friendly-icon style (section 8).

### 5.4 Fair, repeatable grading (Claude's call; matters a lot)
The prototype's arrivals are random, and near the limit results can wobble. For example, at about 1,050 req/s the shopper sometimes skips "waiting" and goes straight to "angry".

Submit must be **deterministic**: the same design always gets the same verdict. Two ways to get there:
- seeded randomness per case, or
- grading on the underlying numbers while the animation plays.

Which one is left to the builder. Every lesson's numbers must be tuned so that:
- the intended design passes with clear margin,
- the "almost right" designs the hints target fail clearly, and
- at least one sensible design fits the budget.

**Each lesson ships with automated tests that check this.**

The prototype's Load Balancing numbers do this:
- Budget $500: small $100, big $300, LB $50.
- Hidden cases at 800 / 2,000 / 3,000 bursting to 3,300 / a sudden spike / a crash at 2,500.
- Only 4 small servers + a load balancer ($450) is accepted. The worksheet derives that same answer.

## 6. The first version: 6 lessons, one growing shop (owner approved the list)

Each lesson follows the full six-part flow and uses the same shop and shopper. Lesson 3 is fully designed: it's the prototype.

The others are **sketches**. The builder works out the exact Learn steps, prices, hidden cases, worksheet and quiz for each, keeping the spirit below and the fairness rule in 5.4. When the plan reaches each one, the owner reviews its numbers in a playable form (section 9).

1. **Your first server** (working title). One shopper, one server.
   - What a request is, what req/s and ms mean, why a server has a limit, what a queue is, and what "dropped" means.
   - Purpose: learn to read the simulation. It's the gentlest lesson, with an easy Build (pick a server big enough for a given load within budget).
2. **One server isn't enough.** Vertical vs horizontal scaling.
   - Buy one big server or several small ones? Compare cost, capacity and what happens when the single big one dies.
   - Focuses on the limits of one big server: price, a ceiling on size, and a single point of failure.
   - Ends with the cliffhanger from the prototype's first Learn step: extra servers sit idle because shoppers only know one address. That sets up lesson 3. **(Claude's call)**
   - Lesson 2 has no load balancer. A free load balancer would spoil lesson 3's main idea.
3. **Load balancing.** Built and approved: see the prototype and section 5.4. Port it with these changes **(Claude's call)**:
   - **Story:** it continues from lessons 1 and 2. The shop already has several servers and only needs to spread its traffic, so Learn step 1 is a short reminder of lesson 2's cliffhanger, not new teaching.
   - **Wording:** step titles and text are rewritten where they match Designed to Scale. The mechanics, numbers and order stay the same.
   - **Health checks:** basic health checks stay here, since noticing a dead server is part of what a load balancer does. So do the "crash at peak" hidden case and the spare-server quiz question.
   - **Owner review:** the owner plays the ported lesson 3 like the others (section 9).
4. **Caching.** The shop now has a database that is slow and has low capacity. Reply times climb and the database overloads.
   - Add a cache. Some requests are answered from it straight away (hits), and the rest still go to the database (misses).
   - Build trades cache size/cost against database load.
   - Math covers hit rate → database traffic.
5. **Rate limiting.** A bot floods the shop with requests. Real shoppers get crowded out.
   - Add a rate limiter with a per-client limit.
     - Too strict blocks real shoppers.
     - Too loose lets the bot through.
   - Hidden cases mix normal shoppers, a heavy bot and a sale rush.
   - Learn should cover at least one algorithm in plain words (for example a token bucket). Which ones is left to the builder.
6. **When a server dies.** Redundancy and failover.
   - Learners pull the plug mid-run.
   - Lesson 3 already covered spare servers and basic health checks, so this lesson goes further **(Claude's call)**:
     - the load balancer itself failing, and a standby taking over
     - several failures in a row
     - failures in the cache or database from lessons 4 and 5
     - the cost of spares against the budget
   - Hidden cases include crashes at the worst moments.

**Home page:** lists the lessons in sections, with lock and complete state. The first section is *Scaling basics*: these 6 lessons. Left to the builder: whether to show future sections as "coming soon".

## 7. Adding topics later (owner approved the approach)

- **Building blocks.** Simulation parts (server, load balancer, cache, database, rate limiter, …) are reusable building blocks. Each has a behaviour, a drawing and settings. New topics add a block only when they need a new kind of part, for example a queue for Message Queues.
- **One file per lesson** holds all of a lesson's content:
  - its section and order
  - the Problem story and its starting setup
  - the Learn steps, each with text and a setup, plus optional events
  - the Build shop: parts, prices, budget, practice cap and examples
  - the hidden cases (traffic shape, events, pass threshold) and the hint rules
  - the worksheet rows: formula, accepted answer, hints for common mistakes
  - the quiz questions with explanations

  The app reads lesson files and builds the pages. Adding a lesson file adds it to the home page automatically.
- **Workflow for a new topic:** the owner asks for a topic. Claude writes it as a **draft lesson inside the real app**, adding a building block if one is needed. The owner plays it locally and reacts, Claude adjusts it, and then it's published.
  - A throwaway single-file mockup is only for a topic whose look or idea is still unclear.
  - The look and flow are already decided, so these rounds should be short.

## 8. Look and feel (owner; full history and reasons in inspiration.md)

- **Light only:** white page, dark text, plain Inter at about 16px for reading.
  - Mono and uppercase only for small labels, numbers and code.
  - No neon or glow anywhere, no dark panels, no city backdrop.
- **Touches from the owner's personal site that stay:** a terminal-style prompt in the nav, small letter-spaced mono labels, 1px hairlines, a left accent bar on lesson cards, and a "LIVE SIMULATION" header on the sim panel.
- **Simulation style: "Friendly icons"**
  - soft rounded cards on a white dot grid
  - simple line icons: server rack, split-arrow load balancer
  - load bars and coloured request dots: one colour per server, grey on the way in, red when dropped
  - server cards tinted by state: healthy green, busy amber over ~85%, overloaded red with a pulsing "!", idle grey, dead faded
- **The shopper: a single outline face, "calm eyes" style.** It's not a crowd and not cartoonish; both were rejected as creepy or too cartoon.
  - **Moods:**
    - *happy*: closed arc eyes, small smile, blue
    - *waiting…*: dot eyes, flat mouth, amber; when replies take over ~200 ms or a few requests fail
    - *angry!*: brows, frown, red, slight shake; when over ~5% fail
  - **Tint and timing:** the card tint follows the mood. The mood worsens after ~0.4 s and recovers after ~1.2 s, so it doesn't flicker.
  - **Never:** no speech bubbles.
  - The prototype's `face()` and `MOODS` show the exact drawing.
- New building blocks (cache, database, rate limiter, bots) get icons in the same line-icon family. Their exact drawings are left to the builder, and the owner reviews them in the playable check (section 9).

## 9. Left to the builder

- **Code structure:** file layout, state management, the format of a lesson file (TypeScript is fine), and how simulation and rendering are split.
- **Building blocks:** exact behaviour models for cache, database, rate limiter and failover, as long as they're simple enough to explain to a beginner and fair to grade.
- **Lesson content:** exact content for lessons 1, 2, 4, 5 and 6, all tuned per 5.4.
- **Owner checkpoints (Claude's call on the order):**
  - **Build order:**
    1. the engine and lesson format, proven by porting lesson 3
    2. then lessons 1, 2, 4, 5, 6, one at a time, adding each one's building blocks as needed
  - **Review:** each lesson is reviewed **in the real app**: the owner plays it locally and approves its look, wording and difficulty.
  - **Blocking:** work on the next lesson may start before the previous one is approved, but nothing is called done until it is.
  - **If the owner rejects something** (numbers, icons, wording), it gets reworked and reviewed again.
  - These reviews are steps in the plan, not an afterthought.
- **Remaining choices:** the hosting provider, accessibility details, and how the Submit animation is sped up or summarised for long cases.
- **Accessibility minimums (Claude's call):**
  - every control is usable by keyboard
  - text contrast meets WCAG AA
  - colour is never the only signal; for example, failed cases also show ✗ and text
  - motion respects the "reduced motion" setting
