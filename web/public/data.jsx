// data.jsx — demo content

const PROJECTS = [
  {
    id: "acme",
    title: "Acme Corp",
    count: 4,
    desc: "SaaS product launch — pricing, timeline, and GTM.",
    tag: "saas",
    last: "3d",
    icon: "A",
    kind: "saas",
  },
  {
    id: "pod",
    title: "Podcast Studio",
    count: 1,
    desc: "Weekly podcast production and content planning.",
    tag: "media",
    last: "5d",
    icon: "P",
    kind: "media",
  },
  {
    id: "api",
    title: "API Gateway",
    count: 1,
    desc: "Backend infrastructure and API design notes.",
    tag: "web-service",
    last: "2d",
    icon: "G",
    kind: "web",
  },
];

const MEETINGS = [
  {
    id: "m1",
    n: "M-01",
    title: "Kickoff — Pricing & Timeline",
    type: "In-person",
    dur: "3 min",
    date: "May 10, 2026",
    short: "May 10",
    status: "ready",
  },
  {
    id: "m2",
    n: "M-02",
    title: "Episode 12 Planning",
    type: "In-person",
    dur: "30 min",
    date: "May 11, 2026",
    short: "May 11",
    status: "ready",
  },
  {
    id: "m3",
    n: "M-03",
    title: "Pricing Review",
    type: "Online",
    dur: "42 min",
    date: "May 12, 2026",
    short: "May 12",
    status: "ready",
  },
  {
    id: "m4",
    n: "M-04",
    title: "API Design Review",
    type: "Online",
    dur: "35 min",
    date: "May 13, 2026",
    short: "May 13",
    status: "ready",
  },
];

const TRANSCRIPT = [
  {
    spk: "Priya",
    cls: "spk-priya",
    ts: "00:00",
    txt: "Alright everyone, let's kick off. We have three items on the agenda — pricing model, Q3 timeline, and the GDPR question.",
  },
  {
    spk: "Dex",
    cls: "spk-dex",
    ts: "00:09",
    txt: "On pricing, I've been looking at the numbers. The per-meeting model is confusing buyers in every demo.",
  },
  {
    spk: "Priya",
    cls: "spk-priya",
    ts: "00:18",
    txt: "I agree. Let's go with $99 per seat per month. Simple to quote, simple to forecast.",
  },
  {
    spk: "Sara",
    cls: "spk-sara",
    ts: "00:26",
    txt: "No objections on the price point. But we need to decide on the trial period — fourteen or thirty days?",
  },
  {
    spk: "Dex",
    cls: "spk-dex",
    ts: "00:34",
    txt: "Fourteen days works. I'll update the billing integration by Friday and remove the per-meeting metering.",
  },
  {
    spk: "Priya",
    cls: "spk-priya",
    ts: "00:42",
    txt: "Great. Moving to Q3 timeline. We originally said August 1 for beta, but the onboarding redesign is bigger than scoped.",
  },
  {
    spk: "Adel",
    cls: "spk-adel",
    ts: "00:52",
    txt: "Backend is on schedule. Onboarding redesign is the bottleneck — realistically August 15.",
  },
  {
    spk: "Sara",
    cls: "spk-sara",
    ts: "01:18",
    txt: "One concern — we're blocked on SSO integration with the vendor. Two enterprise deals depend on it.",
  },
  {
    spk: "Priya",
    cls: "spk-priya",
    ts: "01:45",
    txt: "Let's escalate. Sara, can you get the vendor's VP on a call this week? GDPR is also in scope now — three customers asked.",
  },
  {
    spk: "Dex",
    cls: "spk-dex",
    ts: "02:12",
    txt: "I'll draft a one-pager on EU data residency so sales has something to send. Ready tomorrow.",
  },
];

const HIGHLIGHTS = [
  {
    t: "Pricing model decision: flat $99/seat",
    d: "Shifted from per-meeting to per-seat — clearer to forecast",
    ts: "00:09–00:34",
  },
  {
    t: "Beta delayed to Aug 15",
    d: "Timeline change driven by onboarding redesign",
    ts: "00:42–01:12",
  },
  {
    t: "SSO vendor blocker escalation",
    d: "Enterprise deal risk if not resolved within a week",
    ts: "01:18–01:45",
  },
  {
    t: "GDPR urgency from customer demand",
    d: "3 customers asking — added to Q3 scope",
    ts: "01:45–02:12",
  },
];

const DECISIONS = [
  { t: "Adopt flat $99/seat/month pricing", d: "Per-meeting model was confusing for buyers" },
  { t: "14-day free trial, no credit card", d: "Lower friction for signups, matches competitors" },
  { t: "Beta launch pushed to August 15", d: "Onboarding redesign needs two more weeks" },
  { t: "Add EU data residency to Q3 scope", d: "Three customers asked about GDPR this week" },
];

const ACTIONS = [
  { t: "Update billing integration to flat pricing", who: "Dex", due: "May 16", prio: "high" },
  { t: "Onboarding wireframes ready for review", who: "Adel", due: "May 19", prio: "high" },
  { t: "Escalate SSO vendor through their VP", who: "Sara", due: "May 16", prio: "urgent" },
  { t: "Draft GDPR data residency one-pager", who: "Dex", due: "May 15", prio: "medium" },
];

const RECENT = [
  { project: "Acme Corp", title: "Kickoff — Pricing & Timeline", short: "May 10", dur: "3 min" },
  { project: "Podcast Studio", title: "Episode 12 Planning", short: "May 11", dur: "30 min" },
  { project: "Acme Corp", title: "Pricing Review", short: "May 12", dur: "42 min" },
  { project: "API Gateway", title: "API Design Review", short: "May 13", dur: "35 min" },
];

const SPK_COLORS = { Priya: "spk-priya", Dex: "spk-dex", Sara: "spk-sara", Adel: "spk-adel" };

const SOURCES = [
  {
    id: "s1",
    name: "Kickoff transcript",
    sub: "10 segments · auto-generated",
    kind: "transcript",
    ext: "txt",
  },
  { id: "s2", name: "Pricing analysis Q3", sub: "PDF · 4 pages · 320 KB", kind: "pdf", ext: "pdf" },
  { id: "s3", name: "Agenda — May 10", sub: "Doc · 1 page · 18 KB", kind: "doc", ext: "doc" },
  { id: "s4", name: "Customer feedback", sub: "CSV · 24 rows · 12 KB", kind: "data", ext: "csv" },
  { id: "s5", name: "SRS draft v0.2", sub: "Markdown · 6 KB", kind: "md", ext: "md" },
  { id: "s6", name: "SSO vendor brief", sub: "PDF · 2 pages · 180 KB", kind: "pdf", ext: "pdf" },
  { id: "s7", name: "GDPR one-pager", sub: "Draft · linked Google Doc", kind: "link", ext: "link" },
];

const NOTIFICATIONS = [
  {
    id: "n1",
    who: "Summit",
    avatar: "AI",
    kind: "grad",
    t: (
      <>
        New <strong>Master Doc</strong> generated for Acme Corp · 2 changes
      </>
    ),
    when: "2m ago",
    unread: true,
  },
  {
    id: "n2",
    who: "Sara",
    avatar: "SR",
    kind: "sara",
    t: (
      <>
        Reassigned <strong>SSO escalation</strong> to you
      </>
    ),
    when: "14m ago",
    unread: true,
  },
  {
    id: "n3",
    who: "Dex",
    avatar: "DX",
    kind: "dex",
    t: (
      <>
        Completed task: <strong>Update billing integration</strong>
      </>
    ),
    when: "1h ago",
    unread: false,
  },
  {
    id: "n4",
    who: "Summit",
    avatar: "AI",
    kind: "grad",
    t: (
      <>
        Transcript ready for <strong>API Design Review</strong>
      </>
    ),
    when: "3h ago",
    unread: false,
  },
  {
    id: "n5",
    who: "Adel",
    avatar: "AD",
    kind: "adel",
    t: (
      <>
        Posted comment on <strong>Onboarding wireframes</strong>
      </>
    ),
    when: "yesterday",
    unread: false,
  },
];

const DOC_CONTENT = {
  "Meeting Summary": {
    icon: "doc",
    meta: "Generated · 2m ago · 4 sources",
    sections: [
      {
        h: "Overview",
        body: (
          <p>
            Acme Corp kickoff on May 10. Four attendees aligned on three high-impact items: pricing
            model, Q3 timeline, and EU data residency. One enterprise blocker — SSO vendor — was
            escalated. The meeting ran 3 minutes; outcomes will reshape the next sprint.
          </p>
        ),
      },
      {
        h: "Key discussion points",
        body: (
          <ul>
            <li>Per-meeting pricing is confusing buyers in every demo (Dex, 00:09)</li>
            <li>Onboarding redesign is bigger than scoped (Adel, 00:52)</li>
            <li>SSO vendor blocking two enterprise deals (Sara, 01:18)</li>
            <li>GDPR / EU residency requested by 3 customers (Priya, 01:45)</li>
          </ul>
        ),
      },
      {
        h: "Important outcomes",
        body: (
          <ul>
            <li>Switch to flat $99 per seat per month</li>
            <li>Beta launch pushed from August 1 → August 15</li>
            <li>Add EU data residency to Q3 scope</li>
          </ul>
        ),
      },
      {
        h: "Next steps",
        body: (
          <ul>
            <li>Dex: ship updated billing integration by Friday</li>
            <li>Sara: escalate SSO vendor through their VP this week</li>
            <li>Adel: deliver onboarding wireframes for review by May 19</li>
          </ul>
        ),
      },
    ],
  },
  "Action Items": {
    icon: "table",
    meta: "Generated · 4 tasks · 1 urgent",
    sections: [
      {
        h: "Open tasks",
        body: (
          <table>
            <thead>
              <tr>
                <th>Task</th>
                <th>Owner</th>
                <th>Due</th>
                <th>Priority</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Update billing integration to flat pricing</td>
                <td>Dex</td>
                <td>May 16</td>
                <td>High</td>
              </tr>
              <tr>
                <td>Onboarding wireframes ready for review</td>
                <td>Adel</td>
                <td>May 19</td>
                <td>High</td>
              </tr>
              <tr>
                <td>Escalate SSO vendor through VP</td>
                <td>Sara</td>
                <td>May 16</td>
                <td>Urgent</td>
              </tr>
              <tr>
                <td>Draft GDPR data residency one-pager</td>
                <td>Dex</td>
                <td>May 15</td>
                <td>Medium</td>
              </tr>
            </tbody>
          </table>
        ),
      },
      {
        h: "Notes",
        body: (
          <p>
            All tasks are sourced from the May 10 kickoff. Three are pre-beta blockers; one (GDPR
            one-pager) is a sales enablement asset.
          </p>
        ),
      },
    ],
  },
  "Decision Log": {
    icon: "check",
    meta: "Generated · 4 decisions",
    sections: [
      {
        h: "Decisions",
        body: (
          <>
            <p>
              <strong>Adopt flat $99/seat/month pricing</strong>{" "}
              <span className="cite">Priya 00:18</span>
              <br />
              Per-meeting model was confusing for buyers. Agreed by Priya, Dex, Sara.
            </p>
            <p>
              <strong>14-day free trial, no credit card required</strong>{" "}
              <span className="cite">Sara 00:26</span>
              <br />
              Lower friction for signups, matches competitor norms.
            </p>
            <p>
              <strong>Beta launch pushed to August 15</strong>{" "}
              <span className="cite">Adel 00:52</span>
              <br />
              Onboarding redesign needs two more weeks.
            </p>
            <p>
              <strong>Add EU data residency to Q3 scope</strong>{" "}
              <span className="cite">Priya 01:45</span>
              <br />
              Three customers asked about GDPR this week.
            </p>
          </>
        ),
      },
    ],
  },
  "Follow-up Email": {
    icon: "send",
    meta: "Draft · ready to send · 14m ago",
    sections: [
      {
        h: "To: priya@acme.co, dex@summit.so, sara@summit.so, adel@summit.so",
        body: (
          <p>
            <strong>Subject: Kickoff recap — pricing, timeline, GDPR</strong>
          </p>
        ),
      },
      {
        h: "Body",
        body: (
          <>
            <p>Hi team,</p>
            <p>
              Thanks for the kickoff today. Quick recap so we're aligned heading into the sprint:
            </p>
            <p>
              <strong>Decisions</strong>
            </p>
            <ul>
              <li>Pricing: flat $99 per seat per month (replacing per-meeting)</li>
              <li>Trial: 14 days, no credit card</li>
              <li>Beta launch: August 15 (was August 1)</li>
              <li>Scope: EU data residency now in Q3</li>
            </ul>
            <p>
              <strong>Action items</strong>
            </p>
            <ul>
              <li>Dex — update billing integration by Friday</li>
              <li>Adel — onboarding wireframes for review by May 19</li>
              <li>Sara — escalate SSO vendor through their VP this week</li>
              <li>Dex — GDPR one-pager by EOD tomorrow</li>
            </ul>
            <p>Next sync next Tuesday at the usual time. Let me know if I missed anything.</p>
            <p>— Priya</p>
          </>
        ),
      },
    ],
  },
  "Requirements Doc": {
    icon: "cards",
    meta: "Draft · v0.2 · functional + non-functional",
    sections: [
      {
        h: "Functional requirements",
        body: (
          <ul>
            <li>Subscription billing supports flat per-seat pricing</li>
            <li>Sign-up flow does not require credit card for trial</li>
            <li>Trial expires automatically after 14 days unless converted</li>
            <li>EU customers can opt in to data residency at workspace creation</li>
          </ul>
        ),
      },
      {
        h: "Non-functional requirements",
        body: (
          <ul>
            <li>P95 page load &lt; 2.5s for the onboarding flow</li>
            <li>Billing operations idempotent — no duplicate charges on retry</li>
            <li>EU data stays inside EU region (Frankfurt) end-to-end</li>
          </ul>
        ),
      },
      {
        h: "Constraints",
        body: (
          <ul>
            <li>SSO vendor must respond on enterprise tickets within 24h SLA</li>
            <li>Stripe is the only billing provider in scope for v1</li>
          </ul>
        ),
      },
      {
        h: "Open questions",
        body: (
          <ul>
            <li>Does the trial reset if a workspace is deleted and recreated?</li>
            <li>Will EU residency apply to historical exports?</li>
          </ul>
        ),
      },
      {
        h: "Acceptance criteria",
        body: (
          <ul>
            <li>
              A new EU customer can complete signup and stay within EU region for 100% of requests
            </li>
            <li>A trial workspace converts to paid in &lt; 60s with no card on file</li>
          </ul>
        ),
      },
    ],
  },
  "Briefing Doc": {
    icon: "star",
    meta: "One-pager · for missed attendees",
    sections: [
      {
        h: "Context",
        body: (
          <p>
            The Acme team met on May 10 to lock down go-to-market decisions before the August beta.
            This brief is for anyone who couldn't make the call.
          </p>
        ),
      },
      {
        h: "What changed",
        body: (
          <ul>
            <li>Pricing simplified from per-meeting to flat $99 per seat</li>
            <li>Beta launch slipped two weeks to August 15</li>
            <li>EU data residency moved from "later" to Q3 scope</li>
          </ul>
        ),
      },
      {
        h: "Important decisions",
        body: (
          <ul>
            <li>14-day trial, no card</li>
            <li>Onboarding redesign is the new bottleneck — not backend</li>
          </ul>
        ),
      },
      {
        h: "Risks",
        body: (
          <ul>
            <li>SSO vendor blocker — two enterprise deals at risk if not resolved within a week</li>
            <li>GDPR one-pager owed to three customers waiting on a sales response</li>
          </ul>
        ),
      },
      {
        h: "Next actions",
        body: (
          <p>
            Watch <strong>Sara</strong> for vendor escalation and <strong>Adel</strong> for
            onboarding wireframes. Both unblock the August 15 beta.
          </p>
        ),
      },
    ],
  },
};

const WEEK_TASKS = [
  {
    day: "Today",
    items: [
      { t: "Update billing integration to flat pricing", project: "Acme Corp", prio: "urgent" },
      { t: "Draft GDPR data residency one-pager", project: "Acme Corp", prio: "high" },
    ],
  },
  {
    day: "Tomorrow",
    items: [
      { t: "Escalate SSO vendor through their VP", project: "Acme Corp", prio: "urgent" },
      { t: "Episode 12 — final cut review", project: "Podcast Studio", prio: "medium" },
    ],
  },
  {
    day: "Wed",
    items: [{ t: "Onboarding wireframes ready for review", project: "Acme Corp", prio: "high" }],
  },
  {
    day: "Fri",
    items: [
      { t: "API rate-limit policy doc", project: "API Gateway", prio: "medium" },
      { t: "Q3 planning prep deck", project: "Acme Corp", prio: "medium" },
    ],
  },
];

const ATTENTION = [
  {
    kind: "revised",
    label: "2 decisions revised",
    sub: "Pricing model changed last week",
    glyph: "↻",
  },
  {
    kind: "overdue",
    label: "3 action items overdue",
    sub: "Past due date, still open",
    glyph: "!",
  },
  {
    kind: "failed",
    label: "1 meeting failed to process",
    sub: "Audio cut off at 14:22",
    glyph: "×",
    retry: true,
  },
  { kind: "quiet", label: "Acme Corp · 9 days quiet", sub: "Last meeting was May 7", glyph: "◌" },
];

const UPCOMING = [
  {
    title: "Weekly Acme sync",
    project: "Acme Corp",
    when: "Tomorrow · 10:00",
    reason: "Pattern · every Tuesday",
  },
  {
    title: "Episode 13 planning",
    project: "Podcast Studio",
    when: "Thu · 14:30",
    reason: "Suggested follow-up",
  },
];

const SUGGESTED_QUERIES = [
  "What's blocking the launch?",
  "Decisions from last week",
  "What did Priya commit to?",
];

Object.assign(window, {
  PROJECTS,
  MEETINGS,
  TRANSCRIPT,
  HIGHLIGHTS,
  DECISIONS,
  ACTIONS,
  RECENT,
  SPK_COLORS,
  SOURCES,
  NOTIFICATIONS,
  DOC_CONTENT,
  WEEK_TASKS,
  ATTENTION,
  UPCOMING,
  SUGGESTED_QUERIES,
});
