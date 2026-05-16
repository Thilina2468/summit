// data.jsx — demo content

const PROJECTS = [
  { id: 'acme', title: 'Acme Corp', count: 4, desc: 'SaaS product launch — pricing, timeline, and GTM.', tag: 'saas', last: '3d' },
  { id: 'pod',  title: 'Podcast Studio', count: 1, desc: 'Weekly podcast production and content planning.', tag: 'media', last: '5d' },
  { id: 'api',  title: 'API Gateway', count: 1, desc: 'Backend infrastructure and API design.', tag: 'web-service', last: '2d' },
];

const MEETINGS = [
  { id: 'm1', title: 'Kickoff — Pricing & Timeline', type: 'In-person', dur: '3 min',  date: 'May 10, 2026', short: 'May 10' },
  { id: 'm2', title: 'Pricing Review',                type: 'Online',    dur: '42 min', date: 'May 12, 2026', short: 'May 12' },
  { id: 'm3', title: 'Episode 12 Planning',           type: 'In-person', dur: '30 min', date: 'May 11, 2026', short: 'May 11' },
  { id: 'm4', title: 'API Design Review',             type: 'Online',    dur: '35 min', date: 'May 13, 2026', short: 'May 13' },
];

const TRANSCRIPT = [
  { spk: 'Priya', ts: '00:00', txt: "Alright everyone, let's kick off. We have three items on the agenda — pricing model, Q3 timeline, and the GDPR question that came up last week." },
  { spk: 'Dex',   ts: '00:09', txt: "On pricing, I've been looking at the numbers. The per-meeting model is confusing buyers in every demo. I think we should switch to flat per-seat." },
  { spk: 'Priya', ts: '00:18', txt: "I agree. Let's go with ninety-nine dollars per seat per month. Simple to quote, simple to forecast. Sara, any pushback from finance?" },
  { spk: 'Sara',  ts: '00:26', txt: "No objections on the price point, but we need to decide on the trial period. Fourteen or thirty days?" },
  { spk: 'Dex',   ts: '00:34', txt: "Fourteen days works. I'll update the billing integration by Friday and remove the per-meeting metering code path." },
  { spk: 'Priya', ts: '00:42', txt: "Great. Moving to Q3 timeline. We originally said August first for beta, but the onboarding redesign is bigger than we scoped." },
  { spk: 'Adel',  ts: '00:52', txt: "The backend is on schedule, but the onboarding flow redesign is taking longer. Realistically we're looking at August fifteenth." },
  { spk: 'Sara',  ts: '01:18', txt: "One concern — we're blocked on the SSO integration with the vendor. Their support has been slow. Two enterprise deals depend on it." },
  { spk: 'Priya', ts: '01:45', txt: "Let's escalate that. Sara, can you get the vendor's VP on a call this week? GDPR — three customers asked about EU data residency. Adding it to Q3 scope." },
  { spk: 'Dex',   ts: '02:12', txt: "I'll draft a one-pager on the residency story so sales has something to send. Should be ready by tomorrow." },
];

const HIGHLIGHTS = [
  { t: 'Pricing model decision: flat $99/seat', d: 'Key revenue decision — shifted from per-meeting to per-seat', ts: '00:09–00:34' },
  { t: 'Beta delayed to Aug 15',                d: 'Timeline change driven by onboarding redesign',              ts: '00:42–01:12' },
  { t: 'SSO vendor blocker escalation',         d: 'Enterprise deal risk if not resolved within a week',         ts: '01:18–01:45' },
  { t: 'GDPR urgency from customer demand',     d: '3 customers asking — added to Q3 scope',                      ts: '01:45–02:12' },
];

const DECISIONS = [
  { t: 'Adopt flat $99/seat/month pricing model',     d: 'Per-meeting model was confusing for buyers' },
  { t: '14-day free trial, no credit card required',  d: 'Lower friction for signups' },
  { t: 'Beta launch pushed to August 15',             d: 'Onboarding redesign needs 2 more weeks' },
  { t: 'Add EU data residency to Q3 scope',           d: '3 customers asked about GDPR this week' },
];

const ACTIONS = [
  { t: 'Update billing integration to flat pricing',   who: 'Dex',  due: '2026-05-16', prio: 'high'   },
  { t: 'Onboarding wireframes ready for review',       who: 'Adel', due: '2026-05-19', prio: 'high'   },
  { t: 'Escalate SSO vendor through their VP',         who: 'Sara', due: '2026-05-16', prio: 'urgent' },
  { t: 'Draft GDPR data residency one-pager',          who: 'Dex',  due: '2026-05-15', prio: 'medium' },
];

const RECENT = [
  { title: 'Kickoff — Pricing & Timeline', short: 'May 10', dur: '3 min'  },
  { title: 'Pricing Review',                short: 'May 12', dur: '42 min' },
  { title: 'Episode 12 Planning',           short: 'May 11', dur: '30 min' },
  { title: 'API Design Review',             short: 'May 13', dur: '35 min' },
];

Object.assign(window, { PROJECTS, MEETINGS, TRANSCRIPT, HIGHLIGHTS, DECISIONS, ACTIONS, RECENT });
