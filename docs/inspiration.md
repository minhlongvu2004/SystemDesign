# Inspiration & prior art

Saved 2026-12-05 during brainstorming.

## Main inspiration: Designed to Scale, by Dilum Sanjaya

- Site: https://designed-to-scale.vercel.app/
- Author: Dilum Sanjaya (credited in the site's meta tags; links to their X profile)
- Found via a Facebook reel: https://www.facebook.com/reel/1078998685182739

**What it is:** "An interactive system design course: each idea is an animated diagram
you step through — load balancing, caching, sharding, consensus, queues and whole-system
designs, from one server to millions of users." It's a vanilla JS + Vite single-page app
with an isometric diagram style.

**Structure:** about 48 lessons in 9 sections:
Foundations (How a Request Travels, Latency & Throughput, Napkin Math) ·
Scaling (Vertical vs Horizontal, Load Balancing, Stateless Services, Caching, Content Delivery) ·
Data & Storage (SQL vs NoSQL, Indexes, Storage Engines, Replication, Sharding, Consistent Hashing,
Unique IDs, CAP & Consistency, Consensus & Leaders, Transactions & Isolation, Files & Media) ·
Communication (REST, Message Queues, Pub/Sub & Events, Real-time Updates) ·
Reliability (Redundancy & Failover, Rate Limiting, Timeouts & Retries, Observability) ·
Architecture (Monolith vs Microservices, Service Discovery, Sagas, Batch & Stream Processing) ·
Security (Authentication, Authorization, Encryption & Secrets) ·
Shipping (Testing, CI/CD & Deployments) ·
Whole Systems (HLD & LLD, URL Shortener, News Feed, Chat).

**How a lesson works:** a short story told in clickable steps. For example, Load Balancing goes:
Three servers → Put a load balancer in front → Round robin → When requests aren't equal →
Least connections → Health checks → Who balances the balancer? → Standby/failover →
Route by content → Case: deploying without downtime → Recap.
The diagram shows metrics (users, req/s, p95, errors, healthy servers), but they appear
to be **scripted per step**. There are no sliders.

**What it lacks, which is our opportunity:** its "Practice" and "Design Lab" sections are
both marked "coming soon." Learners can't turn the knobs, build anything themselves, or
stress-test a design.

**Our rule:** borrow the teaching idea (a guided story plus a live diagram), never its
look, illustrations or wording. Our site should feel like its own thing.

## Visual style: the owner's personal "cyber" style

- Reference: https://minhlongvu.com/ (the owner's own site; the look to match)
- Mood reference: a neon-city game the owner likes, used only for its overall mood
  (rain-slick neon city, magenta plus cyan). No assets or specifics are borrowed.
- Tokens taken from the site's CSS:
  - Night: bg `#05070f`, panel `#03050b`, card `#050a14`, lines `#12233a` / `#1b2f4a` / `#1d4a6a`,
    text `#d8e6ff`, muted `#9cb6d6`, accent cyan `#00f0ff` (soft `#7fdcff`),
    glitch magenta `#ff2bd6`, status mint `#7dffb3`
  - Fonts: Inter (headings and body), JetBrains Mono (labels, numbers, code)
- Traits: sharp corners, 1px hairline borders, HUD panel headers (`SIM // LOAD_BALANCER · ● LIVE`),
  a terminal prompt in the nav, uppercase letter-spaced mono labels, a faint grid background,
  glow used sparingly, a left accent border on cards.
- (Earlier: Night plus Day themes. Superseded below.)
- **Readability wins (decided 2026-12-06):** the owner finds a white background with dark text
  easier to read, so the site is **Day mode only**: a light page and a light simulation, with no
  dark panels. Lesson text uses plain Inter at about 16px; mono and uppercase are only for labels,
  numbers and code, and reading text never glows.
- **No neon at all (decided 2026-12-06):** neon redrawn for a light page was tried and rejected
  ("this look not good"), as were the dark simulation panel and the neon-city backdrop. The
  direction now is light and **fun**, with clear icons, symbols or diagrams.
- **Chosen simulation style (2026-12-06): "Friendly icons" (option A)** — soft rounded cards on a
  white dot grid, simple line icons (server rack, split-arrow balancer), load bars, colored request
  dots, a pulsing red "!" on overloaded servers.
- **Shopper icon (2026-12-06):** a **single outline-face line icon** (the "calm eyes" option), not a
  crowd and not cartoon faces (both rejected as creepy / too cartoon). Moods react live:
  *happy* (closed, relaxed arc eyes + small smile, blue) → *waiting…* (dot eyes, flat mouth, amber;
  replies over ~200 ms or a few failures) → *angry!* (brows, frown, red, slight shake; over ~5% of
  requests failing). The card tint follows the mood. No speech bubbles.
  This replaces the earlier "must have Night and Day" note.
- Rejected during brainstorming: 3D (felt heavy and odd), busy "metaphor" dashboards
  (mission control, radar, mixing desk and similar), and generic navy-and-neon dashboards.

## Other prior art (from research)

- Sam Who's animated load balancing essay (built with PixiJS): https://samwho.dev/load-balancing/
  It covers one concept per page with beautifully tuned animations, but you mostly watch.
- Build-your-own sandboxes, where you drag components onto a blank canvas and raise traffic
  until something breaks. They're powerful but intimidating for beginners:
  - Breakscale: https://community.vercel.com/t/breakscale-a-system-design-simulator-where-every-number-is-measured/49917
  - ServerSloth: https://peerlist.io/codemaverick143/project/serversloth
  - FlowFrame: https://peerlist.io/ndk18/project/flowframe--distributed-systems-simulator
  - SystemDesignSim (Go): https://github.com/javanhut/SystemDesignSim
- Beginner concept lists:
  - System Design Primer: https://github.com/donnemartin/system-design-primer
  - freeCodeCamp: https://www.freecodecamp.org/news/systems-design-for-interviews/
  - DesignGurus: https://www.designgurus.io/blog/system-design-concepts-for-beginners
