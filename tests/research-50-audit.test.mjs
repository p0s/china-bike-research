import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDataset } from '../src/lib/data.mjs';
import { RESEARCH_APPROACH_AREAS } from '../src/lib/research-approach-areas.mjs';
import { auditResearch50Campaign } from '../scripts/research-50-audit.mjs';

const campaign = JSON.parse(fs.readFileSync(
  new URL('../data/research-campaigns/all-gaps-50-approaches-2026-08-29.json', import.meta.url),
  'utf8'
));

test('the all-gaps campaign freezes every information field and 50 distinct areas', () => {
  assert.equal(campaign.minimum_distinct_approaches, 50);
  assert.equal(campaign.approach_area_ids.length, 50);
  assert.equal(new Set(campaign.approach_area_ids).size, 50);
  assert.deepEqual(campaign.approach_area_ids, RESEARCH_APPROACH_AREAS.map((area) => area.id));
  assert.equal(campaign.field_count, campaign.fields.length);
  assert.equal(new Set(campaign.fields.map((field) => field.key)).size, campaign.field_count);
  assert.ok(campaign.fields.every((field) => !field.initial_gap_codes.includes('candidate-blockers')));
  assert.ok(campaign.fields.every((field) => !field.initial_gap_codes.includes('image-health-unverified')));
});

test('the 50-approach audit retains new live gaps until the campaign is extended', () => {
  const report = auditResearch50Campaign(campaign, loadDataset(), '2026-08-29');
  assert.equal(report.counts.fields, campaign.field_count);
  assert.equal(report.counts.complete + report.counts.incomplete, campaign.field_count);
  const newTargets = ['airwolf-yf-r003', 'camp-gx600-pes', 'mondince-fm316', 'seraph-tt-x68-new-udh', 'twitter-gravel-v3', 'twitter-v3-rs-sensah', 'twitter-v3-wheeltop-eds', 'velobuild-cx-002-2023', 'xlab-rs9', 'lightcarbon-lcg071s-pro-frameset', 'girder-arrow-2025-105-di2', 'girder-arrow-pf-105-di2', 'girder-dash-pro-2025-dura-ace-di2', 'girder-dash-2025-ultegra-di2', 'girder-bison-pro-2025-105-di2', 'girder-bison-2025-105', 'girder-fame-pro-2025-dura-ace-di2', 'girder-fame-2025-ultegra-di2', 'girder-corsa-2025-105', 'girder-titanium-road-2025-105-di2', 'girder-titanium-road-2025-apex-1x12', 'girder-titanium-mtb-2025-xt-1x12', 'girder-titanium-gravel-2025-apex-axs', 'girder-aero-team-dura-ace-di2', 'girder-tsar-ultegra-di2', 'girder-dash-pf-ultegra-di2', 'girder-fame-pf-ultegra-r8020', 'girder-bison-pf-ultegra-r8020', 'girder-corsa-pf-105-alloy', 'girder-glare-ultegra-r8000-rim', 'girder-jaunt-apex-axs', 'girder-fame-105-di2-2023-reference', 'girder-dash-105-di2-2023-reference', 'girder-bison-r7020-2023-reference', 'girder-tsar-105-di2-2023-reference', 'girder-dash-frameset-unresolved-generation', 'kung-mach-frameset', 'kung-mach-complete', 'kung-mach-x-ultegra-di2', 'java-auriga-2027', 'java-siluro6-top-r7120', 'java-volata-r7120', 'pardus-gomera-evo-dura-ace-di2', 'pardus-robin-evo-force-axs', 'pardus-spark-al', 'pardus-spark-evo-gen4-frameset', 'pardus-spark-evo-gen4-ultegra-di2', 'pardus-super-al', 'quick-pro-tr-one-dura-ace-di2', 'seka-exceed-105-di2-dealer-build', 'sunpeed-charon-2026', 'sunpeed-galaxy-2026-r7120', 'sunpeed-mars-a-pro-2026', 'sunpeed-space', 'tavelo-arow-disc-frameset', 'tavelo-arow-sl-frameset', 'xlab-rs8', 'xlab-rs7', 'xlab-rs5', 'xlab-rt9', 'xlab-rt8', 'xlab-dawnbreaker'];
  // The December YOELEO expansion retains unresolved fields on four platforms and 36 builds.
  const expectedTargets = [...newTargets,
    'yoeleo-altera-g21-apex-xplr-axs', 'yoeleo-altera-g21-force-xplr-axs-e1', 'yoeleo-altera-g21-grx717-di2',
    'yoeleo-altera-g21-grx820-1x12', 'yoeleo-altera-g21-grx820-2x12', 'yoeleo-altera-g21-grx827-di2',
    'yoeleo-altera-g21-ltwoo-egr', 'yoeleo-altera-g21-rival-xplr-axs-e1', 'yoeleo-g21-db',
    'yoeleo-g21-db-frameset', 'yoeleo-g21-db-grx600', 'yoeleo-g21-db-grx810',
    'yoeleo-r11-db', 'yoeleo-r11-db-105-di2', 'yoeleo-r11-db-105-r7000',
    'yoeleo-r11-db-105-r7100', 'yoeleo-r11-db-force-axs-e1', 'yoeleo-r11-db-frameset',
    'yoeleo-r11-db-ltwoo-er9', 'yoeleo-r11-db-rival-axs-e1', 'yoeleo-r11-db-ultegra-di2',
    'yoeleo-r11-db-ultegra-r8000', 'yoeleo-r11-vb-105-r7000', 'yoeleo-r11-vb-frameset',
    'yoeleo-r12-db', 'yoeleo-r12-db-105-di2', 'yoeleo-r12-db-105-r7100',
    'yoeleo-r12-db-force-axs-e1', 'yoeleo-r12-db-frameset', 'yoeleo-r12-db-ltwoo-er9',
    'yoeleo-r12-db-rival-axs-e1', 'yoeleo-r12-db-ultegra-di2', 'yoeleo-r12-db-ultegra-di2-r8070',
    'yoeleo-r12-db-ultegra-r8000', 'yoeleo-r21-db-frameset', 'yoeleo-r9-db-frameset',
    'yoeleo-t21-db', 'yoeleo-t21-db-105-di2', 'yoeleo-zen-rs-sl-frameset',
    'yoeleo-zen-rs-standard-frameset'
  ];
  // S-PRO now retains platform-only photo scope, leaving exact-package photo identity unresolved.
  // The fresh GX600 official list price does not establish selected-SKU stock.
  // Official-only Girder candidates (two Arrow generations, eleven 2025 builds and eight ROAD-section builds) still lack an observed price and a published clearance; the five XHS-documented historical and frameset references lack clearance and current prices.
  // KUNG MACH frameset photos are platform-exact; its complete builds lack a price and package weight, and MACH X lacks a clearance figure.
  // The 2026-10-24 Taobao/Tmall sweep adds nineteen listing-priced candidates whose weight, clearance and other fields remain open.
  // Official SEKA pages resolve the Spear RDC frameset and Standard build's clearance, frame and stiffness fields (2026-10-25).
  // The 2026-10-27 X-LAB batch adds six official-source candidates whose observed price, stiffness and (for RS8, RT8 and DAWNBREAKER) clearance remain open.
  const nonPhotoFields = report.uncovered_current_fields.filter((field) => field.field !== 'image');
  assert.ok(report.uncovered_current_fields.some((field) => field.field === 'image' && field.target.record_type === 'candidate'));
  assert.equal(report.counts.uncovered_current_fields, new Set(report.uncovered_current_fields.map((field) => field.key)).size);
  assert.ok(report.uncovered_current_fields.some((field) => field.key === 'variant:camp-gx600-pes:purchase-route'));
  const allTargets = new Set(report.uncovered_current_fields.map((field) => field.target.record_id));
  for (const target of expectedTargets) assert.ok(allTargets.has(target), target);
  assert.ok(nonPhotoFields.every((field) => expectedTargets.includes(field.target.record_id)));
  assert.ok(!report.uncovered_current_fields.some((field) => field.target.record_id === 'sava-gelaro' && field.field === 'bottom-bracket'));
  assert.ok(report.incomplete.every((field) => field.approach_applications < 50 || field.distinct_approach_areas < 50));
});

test('a formally scoped follow-up does not erase its completed 50-approach campaign coverage', () => {
  const beforeData = structuredClone(loadDataset());
  beforeData.researchAttempts = beforeData.researchAttempts.filter((record) =>
    record.id !== 'candidate-sava-f20-hawkeye-price-recheck-2026-09-24');
  const beforeReport = auditResearch50Campaign(campaign, beforeData, '2026-09-24');
  const data = structuredClone(loadDataset());
  const predecessor = data.researchAttempts.find((record) =>
    record.id === 'candidate-sava-f20-hawkeye-price-2026-09-01');
  const followUp = data.researchAttempts.find((record) =>
    record.id === 'candidate-sava-f20-hawkeye-price-recheck-2026-09-24');
  assert.ok(predecessor);
  assert.ok(followUp);

  const report = auditResearch50Campaign(campaign, data, '2026-09-24');
  assert.equal(report.counts.complete, beforeReport.counts.complete);
  assert.equal(report.counts.approach_applications, beforeReport.counts.approach_applications);
  assert.ok(!report.incomplete.some((field) => field.key === 'candidate:sava-f20-hawkeye:price'));
});
