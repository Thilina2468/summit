/**
 * Seed script: populates the local SQLite DB with 3 demo projects,
 * meetings, transcripts, decisions, action items, highlights, and files.
 *
 * Run with: bun run seed
 *
 * Uses NO live AI calls — all data is pre-baked fixtures.
 */
import { db } from "../db/client";
import { projects } from "../db/schema/projects";
import { meetings } from "../db/schema/meetings";
import { transcriptSegments } from "../db/schema/segments";
import { files } from "../db/schema/files";
import { decisions } from "../db/schema/decisions";
import { actionItems } from "../db/schema/action-items";
import { highlights } from "../db/schema/highlights";
import { topics, meetingTopics } from "../db/schema/topics";
import { speakers } from "../db/schema/speakers";
import { conversations, messages } from "../db/schema/conversations";
import fixture from "../lib/ai/fixtures/transcript-kickoff.json";

async function seed() {
  console.log("Seeding database...");

  // --- Projects ---
  const projectData = [
    {
      id: "proj_acme_demo_001",
      name: "Acme Corp",
      category: "saas" as const,
      description: "SaaS product launch — pricing, timeline, and GTM.",
    },
    {
      id: "proj_podcast_demo01",
      name: "Podcast Studio",
      category: "media" as const,
      description: "Weekly podcast production and content planning.",
    },
    {
      id: "proj_apigateway_01",
      name: "API Gateway",
      category: "web-service" as const,
      description: "Backend infrastructure and API design.",
    },
  ];

  for (const p of projectData) {
    await db
      .insert(projects)
      .values({ ...p, createdAt: new Date().toISOString() })
      .onConflictDoNothing();
  }
  console.log(`  ${projectData.length} projects`);

  // --- Meetings for Acme ---
  const meetingData = [
    {
      id: "mtg_acme_kickoff01",
      projectId: "proj_acme_demo_001",
      title: "Kickoff — Pricing & Timeline",
      type: "in_person" as const,
      status: "ready" as const,
      durationSec: 145,
      recordedAt: "2026-05-10T14:00:00Z",
    },
    {
      id: "mtg_acme_review_01",
      projectId: "proj_acme_demo_001",
      title: "Pricing Review",
      type: "online" as const,
      status: "ready" as const,
      durationSec: 2520,
      recordedAt: "2026-05-12T10:30:00Z",
    },
    {
      id: "mtg_podcast_ep_01",
      projectId: "proj_podcast_demo01",
      title: "Episode 12 Planning",
      type: "in_person" as const,
      status: "ready" as const,
      durationSec: 1800,
      recordedAt: "2026-05-11T09:00:00Z",
    },
    {
      id: "mtg_api_design_01",
      projectId: "proj_apigateway_01",
      title: "API Design Review",
      type: "online" as const,
      status: "ready" as const,
      durationSec: 2100,
      recordedAt: "2026-05-13T15:00:00Z",
    },
  ];

  for (const m of meetingData) {
    await db
      .insert(meetings)
      .values({ ...m, createdAt: new Date().toISOString() })
      .onConflictDoNothing();
  }
  console.log(`  ${meetingData.length} meetings`);

  // --- Transcript segments (from fixture) ---
  for (const seg of fixture.segments) {
    await db
      .insert(transcriptSegments)
      .values({
        id: seg.id,
        meetingId: "mtg_acme_kickoff01",
        startMs: seg.startMs,
        endMs: seg.endMs,
        speaker: seg.speaker,
        text: seg.text,
        confidence: seg.confidence,
      })
      .onConflictDoNothing();
  }
  console.log(`  ${fixture.segments.length} transcript segments`);

  // --- Speakers ---
  const speakerData = [
    {
      id: "spk_priya_acme_01",
      projectId: "proj_acme_demo_001",
      label: "Priya",
      resolvedName: "Priya Sharma",
      totalTalkMs: 52000,
      turnCount: 7,
    },
    {
      id: "spk_dex_acme_0001",
      projectId: "proj_acme_demo_001",
      label: "Dex",
      resolvedName: "Dex Chen",
      totalTalkMs: 38000,
      turnCount: 5,
    },
    {
      id: "spk_sara_acme_001",
      projectId: "proj_acme_demo_001",
      label: "Sara",
      resolvedName: "Sara Kim",
      totalTalkMs: 32000,
      turnCount: 4,
    },
    {
      id: "spk_adel_acme_001",
      projectId: "proj_acme_demo_001",
      label: "Adel",
      resolvedName: "Adel Osman",
      totalTalkMs: 18000,
      turnCount: 2,
    },
  ];

  for (const s of speakerData) {
    await db
      .insert(speakers)
      .values({ ...s, createdAt: new Date().toISOString() })
      .onConflictDoNothing();
  }
  console.log(`  ${speakerData.length} speakers`);

  // --- Topics ---
  const topicData = [
    { id: "top_pricing_acme1", projectId: "proj_acme_demo_001", name: "Pricing Strategy" },
    { id: "top_timeline_acme", projectId: "proj_acme_demo_001", name: "Launch Timeline" },
    { id: "top_onboarding_ac", projectId: "proj_acme_demo_001", name: "Onboarding Flow" },
    { id: "top_compliance_ac", projectId: "proj_acme_demo_001", name: "GDPR Compliance" },
  ];

  for (const t of topicData) {
    await db
      .insert(topics)
      .values({ ...t, createdAt: new Date().toISOString() })
      .onConflictDoNothing();
  }

  await db
    .insert(meetingTopics)
    .values([
      { meetingId: "mtg_acme_kickoff01", topicId: "top_pricing_acme1" },
      { meetingId: "mtg_acme_kickoff01", topicId: "top_timeline_acme" },
      { meetingId: "mtg_acme_kickoff01", topicId: "top_onboarding_ac" },
      { meetingId: "mtg_acme_kickoff01", topicId: "top_compliance_ac" },
    ])
    .onConflictDoNothing();
  console.log(`  ${topicData.length} topics`);

  // --- Decisions ---
  const decisionData = [
    {
      id: "dec_flatprice_001",
      meetingId: "mtg_acme_kickoff01",
      statement: "Adopt flat $99/seat/month pricing model",
      rationale: "Per-meeting model was confusing for buyers",
      citations: JSON.stringify([{ segmentId: "seg_fixture_003", startMs: 18500, endMs: 26000 }]),
      confidence: 0.95,
    },
    {
      id: "dec_14daytrial01",
      meetingId: "mtg_acme_kickoff01",
      statement: "14-day free trial, no credit card required",
      rationale: "Lower friction for signups",
      citations: JSON.stringify([{ segmentId: "seg_fixture_004", startMs: 26500, endMs: 34000 }]),
      confidence: 0.92,
    },
    {
      id: "dec_aug15_beta01",
      meetingId: "mtg_acme_kickoff01",
      statement: "Beta launch pushed to August 15",
      rationale: "Onboarding redesign needs 2 more weeks",
      citations: JSON.stringify([{ segmentId: "seg_fixture_007", startMs: 52500, endMs: 63000 }]),
      confidence: 0.94,
    },
    {
      id: "dec_eugdpr_scope",
      meetingId: "mtg_acme_kickoff01",
      statement: "Add EU data residency to Q3 scope",
      rationale: "3 customers asked about GDPR this week",
      citations: JSON.stringify([{ segmentId: "seg_fixture_014", startMs: 115500, endMs: 125000 }]),
      confidence: 0.91,
    },
  ];

  for (const d of decisionData) {
    await db
      .insert(decisions)
      .values({ ...d, status: "active", createdAt: new Date().toISOString() })
      .onConflictDoNothing();
  }
  console.log(`  ${decisionData.length} decisions`);

  // --- Action Items ---
  const actionData = [
    {
      id: "act_billing_fri01",
      meetingId: "mtg_acme_kickoff01",
      projectId: "proj_acme_demo_001",
      title: "Update billing integration to flat pricing",
      ownerSpeaker: "Dex",
      dueDate: "2026-05-16",
      priority: "high" as const,
      evidence: JSON.stringify({
        quote: "I'll update the billing integration by Friday",
        segmentId: "seg_fixture_005",
        startMs: 34500,
      }),
      confidence: 0.93,
    },
    {
      id: "act_wireframes_01",
      meetingId: "mtg_acme_kickoff01",
      projectId: "proj_acme_demo_001",
      title: "Onboarding wireframes ready for review",
      ownerSpeaker: "Adel",
      dueDate: "2026-05-19",
      priority: "high" as const,
      evidence: JSON.stringify({
        quote: "I'll have the wireframes done by Monday",
        segmentId: "seg_fixture_009",
        startMs: 72500,
      }),
      confidence: 0.95,
    },
    {
      id: "act_sso_escalate1",
      meetingId: "mtg_acme_kickoff01",
      projectId: "proj_acme_demo_001",
      title: "Escalate SSO vendor through their VP of partnerships",
      ownerSpeaker: "Sara",
      dueDate: "2026-05-16",
      priority: "urgent" as const,
      evidence: JSON.stringify({
        quote: "I'll reach out to their VP of partnerships today",
        segmentId: "seg_fixture_012",
        startMs: 96500,
      }),
      confidence: 0.91,
    },
    {
      id: "act_gdpr_onepgr1",
      meetingId: "mtg_acme_kickoff01",
      projectId: "proj_acme_demo_001",
      title: "Draft GDPR data residency one-pager",
      ownerSpeaker: "Dex",
      dueDate: "2026-05-15",
      priority: "medium" as const,
      evidence: JSON.stringify({
        quote: "I'll have the GDPR one-pager ready by Thursday",
        segmentId: "seg_fixture_015",
        startMs: 125500,
      }),
      confidence: 0.95,
    },
  ];

  for (const a of actionData) {
    await db
      .insert(actionItems)
      .values({ ...a, status: "open", createdAt: new Date().toISOString() })
      .onConflictDoNothing();
  }
  console.log(`  ${actionData.length} action items`);

  // --- Highlights ---
  const highlightData = [
    {
      id: "hlt_pricing_flip1",
      meetingId: "mtg_acme_kickoff01",
      startMs: 9000,
      endMs: 34000,
      label: "Pricing model decision: flat $99/seat",
      rationale: "Key revenue decision — shifted from per-meeting to per-seat",
    },
    {
      id: "hlt_beta_delay_01",
      meetingId: "mtg_acme_kickoff01",
      startMs: 42500,
      endMs: 72000,
      label: "Beta delayed to Aug 15",
      rationale: "Timeline change driven by onboarding redesign",
    },
    {
      id: "hlt_sso_blocker01",
      meetingId: "mtg_acme_kickoff01",
      startMs: 78500,
      endMs: 105000,
      label: "SSO vendor blocker escalation",
      rationale: "Enterprise deal risk if not resolved within a week",
    },
    {
      id: "hlt_gdpr_urgency1",
      meetingId: "mtg_acme_kickoff01",
      startMs: 105500,
      endMs: 132000,
      label: "GDPR urgency from customer demand",
      rationale: "3 customers asking — added to Q3 scope",
    },
  ];

  for (const h of highlightData) {
    await db
      .insert(highlights)
      .values({ ...h, createdAt: new Date().toISOString() })
      .onConflictDoNothing();
  }
  console.log(`  ${highlightData.length} highlights`);

  // --- Files ---
  const masterContent = `# Acme Corp — Master Document

## Decisions
- **Flat $99/seat/month pricing** — replaces per-meeting model [seg:seg_fixture_003]
- **14-day free trial**, no credit card required [seg:seg_fixture_004]
- **Beta launch: August 15** (delayed from Aug 1 due to onboarding redesign) [seg:seg_fixture_007]
- **EU data residency** added to Q3 scope [seg:seg_fixture_014]

## Open Actions
- [ ] Update billing integration (Dex, by May 16) [seg:seg_fixture_005]
- [ ] Onboarding wireframes (Adel, by May 19) [seg:seg_fixture_009]
- [ ] Escalate SSO vendor (Sara, today) [seg:seg_fixture_012]
- [ ] GDPR one-pager (Dex, by May 15) [seg:seg_fixture_015]

## Blockers
- SSO integration blocked — vendor unresponsive for 2 weeks [seg:seg_fixture_010]
  - Fallback: Auth0 [seg:seg_fixture_012]

## Risks
- GDPR non-compliance could lose 3 enterprise deals [seg:seg_fixture_013]
`;

  await db
    .insert(files)
    .values([
      {
        id: "file_master_acme1",
        projectId: "proj_acme_demo_001",
        kind: "master",
        title: "Master Document",
        content: masterContent,
        version: 1,
        createdAt: new Date().toISOString(),
      },
      {
        id: "file_summary_k_01",
        projectId: "proj_acme_demo_001",
        meetingId: "mtg_acme_kickoff01",
        kind: "summary",
        title: "Kickoff — Pricing & Timeline — Summary",
        content:
          "The team decided on flat $99/seat pricing with a 14-day free trial. Beta launch was pushed to August 15 due to onboarding redesign delays. SSO vendor is a blocker being escalated. EU data residency was added to Q3 scope based on customer demand.",
        version: 1,
        createdAt: new Date().toISOString(),
      },
    ])
    .onConflictDoNothing();
  console.log("  2 files (master + summary)");

  // --- Chat conversation ---
  await db
    .insert(conversations)
    .values({
      id: "conv_acme_gen_001",
      projectId: "proj_acme_demo_001",
      title: "General",
      createdAt: new Date().toISOString(),
    })
    .onConflictDoNothing();

  await db
    .insert(messages)
    .values([
      {
        id: "msg_demo_user_001",
        conversationId: "conv_acme_gen_001",
        role: "user",
        content: "What did we decide on pricing?",
        createdAt: new Date().toISOString(),
      },
      {
        id: "msg_demo_asst_001",
        conversationId: "conv_acme_gen_001",
        role: "assistant",
        content:
          "In the Kickoff meeting, the team agreed to adopt a **flat $99/seat/month** pricing model [seg:seg_fixture_003], replacing the per-meeting model which Dex noted was confusing for buyers [seg:seg_fixture_002]. Sara suggested a **14-day free trial** with no credit card required [seg:seg_fixture_004], and this was approved.",
        citations: JSON.stringify([
          { segmentId: "seg_fixture_003", startMs: 18500, endMs: 26000 },
          { segmentId: "seg_fixture_002", startMs: 9000, endMs: 18000 },
        ]),
        createdAt: new Date().toISOString(),
      },
    ])
    .onConflictDoNothing();
  console.log("  1 conversation with 2 messages");

  console.log("\nSeed complete!");
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
