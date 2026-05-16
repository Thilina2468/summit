# Claude Design Prompt — Summit (All 6 Screens)

Copy everything below this line and paste it into Claude with Figma MCP connected.

---

Design a complete 6-screen web application called **Summit** — an AI-powered meeting intelligence platform. The design is **strictly black and white / grayscale only** (no color). Resolution: **1440×1024** for every screen. Font: **Inter** throughout.

## Color Palette (grayscale only)

- Background: `#FFFFFF`
- Card fill: `#D9D9D9`
- Card fill darker: `#CACACA`
- Nav pill outer: `#D9D9D9`
- Nav pill inner track: `#BCBCBC`
- Nav active tab: `#7E7E7E`
- Back button: `#C5C5C5`
- Bottom bar bg: `#E8E8E8`
- Chat input / buttons: `#999999`
- Text primary: `#000000`
- Text secondary: `#000000` at 50% opacity
- Text faint: `#000000` at 30% opacity
- Borders: `#000000` (2px for filter pills)

## Shared Components (appear on multiple screens)

### Back Button (top-left, screens 2–6)

- 52×52px, rounded-12px, fill `#C5C5C5`
- Contains a left-arrow icon (eva:arrow-back-outline), centered, 38×38px
- Position: 63px from left, 39px from top

### Navigation Pill (center-top, screens 2–6)

- Outer container: 523×52px, rounded-15px, fill `#D9D9D9`
- Inner track: 510×41px, rounded-9px, fill `#BCBCBC`, centered inside outer
- Three tabs: "Dashboard" | "Summit" | "Meetings"
- Each tab: 166×41px, rounded-8px
- Active tab: fill `#7E7E7E`, text Inter Medium 24px black
- Inactive tab: no fill, text Inter Medium 24px black
- Center horizontally on the page

### Bottom Chat Bar (all screens except screen 1)

- Full-width bar: 1440×132px, fill `#E8E8E8`, pinned to bottom
- Contains centered row (998px wide):
  - Text input: 838×72px, rounded-19px, fill `#999999`
  - Send button: 72×72px, rounded-19px, fill `#999999`, contains send arrow icon (material-symbols:send-rounded) 44×44px black
  - Voice button: 72×72px, rounded-19px, fill `#999999`, contains microphone icon (mingcute:voice-fill) 44×44px black
- 8px gap between input and buttons, 8px gap between buttons

---

## Screen 1: Home Page (route: `/`)

**NO back button. NO navigation pill. NO bottom chat bar.** This is the landing/home page.

### Header (118px tall)

- Left: "Summit" — Inter Bold 36px, black, left-aligned at x=82px, vertically centered
- Right (vertically centered):
  - Notification bell icon (mingcute:notification-fill), 42×42px, solid black fill, at x=1276px
  - Avatar circle: 51×51px, rounded-full, fill `#CACACA`, at x=1353px

### Filter Row (at y=144px)

- Left-aligned starting at x=82px, row of 4 pill buttons:
  - **"All"**: 75×51px, rounded-15px, border 2px black, fill `#CACACA` (active state), text Inter Medium 24px
  - **"Saas"**: 102×51px, rounded-15px, border 2px black, NO fill (just border), text Inter Medium 24px
  - **"Media"**: 117×51px, rounded-15px, border 2px black, NO fill, text Inter Medium 24px
  - **"Web Service"**: 191×51px, rounded-15px, border 2px black, NO fill, text Inter Medium 24px
  - 4px gap between each pill
- Right-aligned: **"Create Project +"** button at x=1192px
  - 212×51px, rounded-15px, fill `#CACACA`
  - Text: "Create Project" Inter Medium 24px, followed by a + icon (si:add-fill) 29×29px

### Project Cards (at y=221px)

- 4 cards in a row, starting at x=82px
- Each card: **318×233px**, rounded-15px, fill `#CACACA`
- Gap between cards: 17px
- Card positions: x=82, x=417, x=751, x=1086

**Card 1 content:**

- Title: "Acme Corp" — Inter SemiBold 20px, black, top-left padding 24px
- Subtitle: "4 meetings" — Inter Regular 14px, black 50% opacity
- Description: "SaaS product launch — pricing, timeline, and GTM." — Inter Regular 13px, black 40% opacity, 3 lines max
- Bottom row: pill badge "saas" (border black/20, 12px medium) left, "Last: 3d" text right

**Card 2 content:**

- Title: "Podcast Studio"
- Subtitle: "1 meeting"
- Description: "Weekly podcast production and content planning."
- Badge: "media"

**Card 3 content:**

- Title: "API Gateway"
- Subtitle: "1 meeting"
- Description: "Backend infrastructure and API design."
- Badge: "web-service"

**Card 4:** Empty placeholder — just the 318×233 `#CACACA` rounded rectangle, no text.

### Recent Meetings Section (below cards, ~y=480px)

- Header: "Recent meetings" — Inter Medium 24px, black, at x=82px
- 4 meeting rows below, each:
  - 1276×64px (from x=82 to x=1358), rounded-12px, border 1px black/10
  - Left: black dot (8×8 circle) + meeting title Inter Medium 16px
  - Right: date "May 10" + duration "3 min" — Inter Regular 14px, black 40%

Row data:

1. "Kickoff — Pricing & Timeline" · May 10 · 3 min
2. "Pricing Review" · May 12 · 42 min
3. "Episode 12 Planning" · May 11 · 30 min
4. "API Design Review" · May 13 · 35 min

---

## Screen 2: Dashboard (route: `/dashboard`)

Has: Back button + Nav pill (**"Dashboard" tab active**) + Bottom chat bar

### Content area (between header and chat bar)

**Top row** (starting at y=172px, x=59px):

- Card 1: **552×372px**, rounded-13px, fill `#D9D9D9`
  - Header: "Projects" Inter Medium 16px black/50, then big number "3" Inter Bold 64px
  - Below: 3 white/40% rows (rounded-8px, px-4 py-2) listing:
    - "Acme Corp" — "4 meetings"
    - "Podcast Studio" — "1 meeting"
    - "API Gateway" — "1 meeting"

- Card 2: **748×372px**, rounded-13px, fill `#D9D9D9`, at x=637px
  - Header: "Total Meetings" Inter Medium 16px black/50, then "4" Inter Bold 64px
  - Below: 4 white/40% rows with meeting titles + duration + status pill ("ready" = black bg white text)

**Bottom row** (at y=586px, x=59px):

- Card 3: **357×280px**, rounded-13px, fill `#D9D9D9`
  - "Decisions" header, big number "4", footer "Across all meetings"

- Card 4: **357×280px**, rounded-13px, fill `#D9D9D9`, at x=446px
  - "Action Items" header, big number "4", footer "4 open"

- Card 5: **561×280px**, rounded-13px, fill `#D9D9D9`, at x=824px
  - "Recent Activity" header
  - 3 rows with black dot + "Meeting title — ready"

---

## Screen 3: Summit (route: `/summit`)

Has: Back button + Nav pill (**"Summit" tab active**) + Bottom chat bar

### Content: centered circle visualization

- Circle: **314×314px**, rounded-full, fill `#D9D9D9`
- Centered horizontally and vertically in the content area (between nav and chat bar)
- Inside circle: "4" Inter Bold 48px centered, "meetings" Inter Medium 16px below

### Stats row below circle (centered, 40px below circle):

- Three stat columns separated by 1px vertical dividers (black/10):
  - "3" / "Projects"
  - "4" / "Decisions"
  - "4" / "Action Items"
- Numbers: Inter Bold 36px, labels: Inter Regular 14px black/40

---

## Screen 4: All Meetings (route: `/meetings`)

Has: Back button + Nav pill (**"Meetings" tab active**) + Bottom chat bar

### Header text

- "All Meetings" — Inter Medium 36px, black, at x=63px, y=130px

### Meeting rows (starting at y=212px, x=63px)

- 5 rows, each: **1314×112px**, rounded-20px, fill `#D9D9D9`
- Gap between rows: 18px (so y positions: 212, 342, 472, 602, 732)
- Each row content (centered vertically, px-8):
  - Left: Title Inter Medium 20px black, subtitle below (type · duration · date) Inter 14px black/40
  - Right: Status pill — "ready" = black bg white text rounded-full px-4 py-1.5 13px

Row data:

1. "Kickoff — Pricing & Timeline" · In-person · 3 min · May 10, 2026 → ready
2. "Pricing Review" · Online · 42 min · May 12, 2026 → ready
3. "Episode 12 Planning" · In-person · 30 min · May 11, 2026 → ready
4. "API Design Review" · Online · 35 min · May 13, 2026 → ready
5. Empty placeholder row (just the `#D9D9D9` rectangle)

---

## Screen 5: Meeting Detail — without chat (route: `/meetings/:id`)

Has: Back button (top-left) + Bottom chat bar. **NO navigation pill** on this screen.

### Title

- "Meeting 01" — Inter SemiBold 36px, black, centered horizontally, at y=55px

### Three-column layout (at y=135px)

**Left column — "Sources" (transcript)**

- Position: x=70px, 295×732px, rounded-20px, fill `#D9D9D9`
- Header: "Sources" Inter Medium 24px centered
- Content: scrollable list of transcript segments, each in a white/50 rounded-10px card:
  - Speaker name (Inter SemiBold 13px) + timestamp (11px black/30)
  - Text content (12px black/60, 1.5 line height)
  - Show 8-10 segments:
    1. **Priya** 00:00 — "Alright everyone, let's kick off. We have three items on the agenda..."
    2. **Dex** 00:09 — "On pricing, I've been looking at the numbers. The per-meeting model is confusing..."
    3. **Priya** 00:18 — "I agree. Let's go with ninety-nine dollars per seat per month..."
    4. **Sara** 00:26 — "No objections on the price point, but we need to decide on the trial period..."
    5. **Dex** 00:34 — "Fourteen days works. I'll update the billing integration by Friday..."
    6. **Priya** 00:42 — "Great. Moving to Q3 timeline. We originally said August first..."
    7. **Adel** 00:52 — "The backend is on schedule, but the onboarding flow redesign is taking longer..."
    8. **Sara** 01:18 — "One concern — we're blocked on the SSO integration..."

**Center column — "Summary"**

- Position: x=384px, 672×732px, rounded-20px, fill `#D9D9D9`
- Header: "Summary" Inter Medium 24px centered
- Content sections with headers (14px semibold uppercase tracking-wide black/40):

  **HIGHLIGHTS** section:
  - 4 items in white/50 rounded-10px cards:
    1. ● "Pricing model decision: flat $99/seat" — "Key revenue decision — shifted from per-meeting to per-seat" — 00:09–00:34
    2. ● "Beta delayed to Aug 15" — "Timeline change driven by onboarding redesign" — 00:42–01:12
    3. ● "SSO vendor blocker escalation" — "Enterprise deal risk if not resolved within a week" — 01:18–01:45
    4. ● "GDPR urgency from customer demand" — "3 customers asking — added to Q3 scope" — 01:45–02:12

  **DECISIONS** section:
  - 4 items in white/50 cards:
    1. "Adopt flat $99/seat/month pricing model" — "Per-meeting model was confusing for buyers"
    2. "14-day free trial, no credit card required" — "Lower friction for signups"
    3. "Beta launch pushed to August 15" — "Onboarding redesign needs 2 more weeks"
    4. "Add EU data residency to Q3 scope" — "3 customers asked about GDPR this week"

  **ACTION ITEMS** section:
  - 4 items with checkbox (16×16 border-2 black rounded square) + text:
    1. ☐ "Update billing integration to flat pricing" — Dex · Due: 2026-05-16 · [high] pill
    2. ☐ "Onboarding wireframes ready for review" — Adel · Due: 2026-05-19 · [high] pill
    3. ☐ "Escalate SSO vendor through their VP" — Sara · Due: 2026-05-16 · [urgent] pill (black bg)
    4. ☐ "Draft GDPR data residency one-pager" — Dex · Due: 2026-05-15 · [medium] pill

**Right column — "Documents"**

- Position: x=1075px, 295×732px, rounded-20px, fill `#D9D9D9`
- Header: "Documents" Inter Medium 24px centered
- Content: expandable document cards in white/50 rounded-10px:
  1. "Master Document" [master] badge — expandable
  2. "Kickoff — Summary" [summary] badge — expandable

### Floating chat button

- Bottom-right corner: pill button "Chat" with up-chevron, 44px tall, black bg, white text, rounded-full

---

## Screen 6: Meeting Detail — with chat overlay (route: `/meetings/:id` with chat open)

**Identical to Screen 5** but with a chat overlay panel visible at the bottom center.

### Chat Overlay

- Position: centered horizontally, bottom of content area (above the chat bar), width 998px
- Container: rounded-t-19px (top corners only), fill `#999999`
- Height: ~213px

**Top-right corner:** Collapse button — 30×30px, rounded-10px, fill `#D9D9D9`, contains down-chevron icon

**Message bubbles** (inside the overlay):

- User messages: left-aligned, `#D9D9D9` rounded-11px
  - Row 1: 299×42px bubble (left)
  - Row 2: 453×42px bubble (left)
- Assistant messages: right-aligned, `#D9D9D9` rounded-11px
  - Row 3: 299×42px bubble (right)
  - Row 4: 453×42px bubble (right)

The bottom chat bar (from shared components) is still visible below the overlay.

---

## Design Rules

1. **Grayscale ONLY** — no blues, no greens, no colors. Pure black, white, and grays.
2. **Inter font** everywhere — Bold for titles, SemiBold for section heads, Medium for nav/buttons, Regular for body.
3. **Consistent border radius**: 15px for cards and pills, 20px for large panels, 13px for dashboard cards, 12px for back button, 19px for chat elements, 8-11px for small elements.
4. Every screen is **1440×1024px**.
5. All content uses real demo data as specified above — no "Lorem ipsum".
6. Cards and panels use subtle shadow or no shadow — flat design.
7. The design should feel like Linear/Notion — clean, dense, information-rich, professional.
