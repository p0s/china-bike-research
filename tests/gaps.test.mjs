import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { buildGapReport } from '../scripts/data-gaps.mjs';
import { loadDataset } from '../src/lib/data.mjs';

test('gap report ranks actionable published and candidate records without mutating data', () => {
  const report = buildGapReport(loadDataset(), '2026-08-16');
  assert.equal(report.as_of, '2026-08-16');
  assert.ok(report.scope.published_variants > 0);
  assert.ok(report.scope.candidates > 0);
  assert.ok(report.records.some((record) => record.platform_id === 'lightcarbon-lcg071s-pro'));
  assert.ok(report.records.some((record) => record.id === 'trinx-gtr-c6'));
  assert.ok(report.records.every((record) => record.gaps.length > 0));
  assert.ok(report.records.every((record) => record.files.length > 0));
  for (let index = 1; index < report.records.length; index += 1) {
    assert.ok(report.records[index - 1].priority_score >= report.records[index].priority_score);
  }
});

test('catalog photo gaps follow visible media and every record path resolves', () => {
  const records = buildGapReport(loadDataset(), '2026-12-02').records;
  assert.ok(records.find((record) => record.id === 'lightcarbon-speedz-complete').gaps.some((gap) => gap.code === 'image-missing'));
  assert.ok(records.some((record) => record.record_type === 'candidate' && record.gaps.some((gap) => gap.code === 'image-missing')));
  for (const record of records) for (const file of record.files) {
    assert.ok(fs.existsSync(new URL('../' + file, import.meta.url)), file);
  }
});

test('gap report exposes the latest atomic research status without hiding the gap', () => {
  const data = structuredClone(loadDataset());
  data.researchAttempts = [{
    id: 'lightcarbon-speedz-complete-geometry-2026-08-17',
    target: { record_type: 'variant', record_id: 'lightcarbon-speedz-complete' },
    field: 'geometry',
    priority: 'high',
    searched_at: '2026-08-17',
    required_channels: ['web'],
    channels: { web: { status: 'temporarily-exhausted', attempts: [] } },
    status: 'temporarily-exhausted',
    retry_after: '2026-11-17',
    notes: 'Fixture for gap report state.'
  }];
  const report = buildGapReport(data, '2026-08-17');
  const record = report.records.find((item) => item.id === 'lightcarbon-speedz-complete');
  const gap = record.gaps.find((item) => item.code === 'geometry-missing');
  assert.equal(gap.research.status, 'temporarily-exhausted');
  assert.equal(report.research_status_counts['temporarily-exhausted'], 1);
});

test('candidate price gaps expose a scoped mainland observed-price research retry', () => {
  const data = structuredClone(loadDataset());
  const candidate = data.candidates.find((item) => item.id === 'missing-china-price-merida-scultura');
  delete candidate.observed_price;
  data.researchAttempts = [
    {
      id: 'candidate-missing-china-price-merida-scultura-price-2026-08-17',
      target: { record_type: 'candidate', record_id: candidate.id },
      field: 'price',
      priority: 'high',
      searched_at: '2026-08-30',
      required_channels: ['web'],
      channels: { web: { status: 'blocked', attempts: [] } },
      status: 'blocked',
      notes: 'Fixture for an earlier price sweep.'
    },
    {
      id: 'candidate-missing-china-price-merida-scultura-mainland-observed-price-2026-09-24',
      target: { record_type: 'candidate', record_id: candidate.id },
      field: 'mainland-observed-price',
      priority: 'medium',
      searched_at: '2026-09-24',
      required_channels: ['web'],
      channels: { web: { status: 'blocked', attempts: [] } },
      status: 'blocked',
      notes: 'Fixture for newer scoped observed-price research state.'
    }
  ];
  const report = buildGapReport(data, '2026-09-24');
  const record = report.records.find((item) => item.id === candidate.id);
  const gap = record.gaps.find((item) => item.code === 'price-not-observed');
  assert.equal(gap.research.attempt_id, 'candidate-missing-china-price-merida-scultura-mainland-observed-price-2026-09-24');
  assert.equal(gap.research.status, 'blocked');
});

test('published price-range gaps expose the latest scoped mainland observed-price research', () => {
  const data = structuredClone(loadDataset());
  const variant = data.variants.find((item) => item.id === 'carbonda-cfr696-frameset');
  data.researchAttempts = [
    {
      id: 'variant-carbonda-cfr696-frameset-price-2026-09-01',
      target: { record_type: 'variant', record_id: variant.id },
      field: 'price',
      priority: 'high',
      searched_at: '2026-09-01',
      required_channels: ['web'],
      channels: { web: { status: 'blocked', attempts: [] } },
      status: 'blocked',
      notes: 'Fixture for an earlier exact-model price sweep.'
    },
    {
      id: 'variant-carbonda-cfr696-frameset-mainland-observed-price-2026-09-24',
      target: { record_type: 'variant', record_id: variant.id },
      field: 'mainland-observed-price',
      priority: 'medium',
      searched_at: '2026-09-24',
      required_channels: ['web'],
      channels: { web: { status: 'blocked', attempts: [] } },
      status: 'blocked',
      notes: 'Fixture for newer scoped observed-price research.'
    }
  ];
  const report = buildGapReport(data, '2026-09-24');
  const record = report.records.find((item) => item.id === variant.id);
  const gap = record.gaps.find((item) => item.code === 'price-reference-range');
  assert.equal(gap.research.attempt_id, 'variant-carbonda-cfr696-frameset-mainland-observed-price-2026-09-24');
  assert.equal(gap.research.status, 'blocked');
});

test('gap report recognizes an exact frame-weight claim stored on a complete-bike variant', () => {
  const report = buildGapReport(loadDataset(), '2026-08-18');
  const record = report.records.find((item) => item.id === 'elves-falath-r7170');
  assert.ok(record);
  assert.doesNotMatch(JSON.stringify(record.gaps), /frame-weight-missing/);
});

test('bottom-bracket evidence can close an exact variant gap without populating a shared platform field', () => {
  const data = structuredClone(loadDataset());
  const s4 = data.variants.find((item) => item.id === 'sava-gelaro-s4-grx400');
  const s4Platform = data.platforms.find((item) => item.id === 'sava-gelaro');
  s4.bottom_bracket = 'BBT47';
  s4Platform.frame.bottom_bracket = undefined;
  const report = buildGapReport(data, '2026-09-24');
  const s4Record = report.records.find((item) => item.id === s4.id);
  const s8Record = report.records.find((item) => item.id === 'sava-gelaro-s8');
  assert.ok(!s4Record.gaps.some((gap) => gap.code === 'bottom-bracket-missing'));
  assert.ok(s8Record.gaps.some((gap) => gap.code === 'bottom-bracket-missing'));
});

test('gap report always exposes decision-critical trim gaps for complete-bike candidates', () => {
  const data = structuredClone(loadDataset());
  const candidate = data.candidates.find((item) => item.type === 'complete-bike');
  candidate.facts = {};
  const record = buildGapReport(data, '2026-08-27').records.find((item) => item.id === candidate.id);
  const codes = new Set(record.gaps.map((gap) => gap.code));
  assert.ok(codes.has('complete-weight-missing'));
  assert.ok(codes.has('clearance-unverified'));
  assert.ok(codes.has('drivetrain-missing'));
});

test('gap report asks frameset candidates for frame weight and clearance, not complete-bike fields', () => {
  const data = structuredClone(loadDataset());
  const candidate = data.candidates.find((item) => item.type === 'frameset');
  candidate.facts = {};
  const record = buildGapReport(data, '2026-08-27').records.find((item) => item.id === candidate.id);
  const codes = new Set(record.gaps.map((gap) => gap.code));
  assert.ok(codes.has('frame-weight-missing'));
  assert.ok(codes.has('clearance-unverified'));
  assert.ok(!codes.has('complete-weight-missing'));
  assert.ok(!codes.has('drivetrain-missing'));
});

test('gap report distinguishes a fitted tire from verified maximum clearance', () => {
  const data = structuredClone(loadDataset());
  const platform = data.platforms.find((item) => item.id === 'camp-gx700');
  platform.tire_clearance = {
    eligibility: 'pass',
    stock_nominal_mm: 45,
    maximum_unverified: true,
    evidence: 'official',
    note: 'Fixture stock tire only.'
  };
  const record = buildGapReport(data, '2026-08-27').records.find((item) => item.platform_id === platform.id);
  assert.ok(record.gaps.some((gap) => gap.code === 'clearance-unverified'));
});

test('gap report keeps a candidate fitted tire observation separate from maximum clearance', () => {
  const data = structuredClone(loadDataset());
  const candidate = data.candidates.find((item) => item.id === 'triaero-a9');
  candidate.facts.tire_clearance_mm = 28;
  candidate.facts.tire_clearance_basis = 'Fitted tire observation: exact routes state 700x28C but no manufacturer maximum.';
  const record = buildGapReport(data, '2026-09-24').records.find((item) => item.id === 'triaero-a9');
  assert.ok(record.gaps.some((gap) => gap.code === 'clearance-unverified'));
  const rs9 = data.candidates.find((item) => item.id === 'xlab-rs9');
  const rs9Record = buildGapReport(data, '2026-09-24').records.find((item) => item.id === rs9.id);
  assert.ok(rs9Record.gaps.some((gap) => gap.code === 'clearance-unverified'));
});

test('gap report preserves weight and selected-price basis as separate research targets', () => {
  const data = structuredClone(loadDataset());
  const candidate = data.candidates.find((item) => item.type === 'complete-bike' && item.observed_price);
  candidate.facts = { ...(candidate.facts ?? {}), complete_weight_g: 8000, drivetrain: 'Shimano 105 Di2 2×12', tire_clearance_mm: 32 };
  delete candidate.facts.complete_weight_basis;
  delete candidate.observed_price.price_basis;
  const record = buildGapReport(data, '2026-08-27').records.find((item) => item.id === candidate.id);
  const codes = new Set(record.gaps.map((gap) => gap.code));
  assert.ok(codes.has('complete-weight-basis-missing'));
  assert.ok(codes.has('price-basis-missing'));
});

test('a coherent historic reference trim does not hide a current observed price from the gap ledger', () => {
  const data = structuredClone(loadDataset());
  const candidate = data.candidates.find((item) => item.id === 'pardus-uragano-evo');
  candidate.reference_price_kind = 'official';
  const record = buildGapReport(data, '2026-08-27').records.find((item) => item.id === candidate.id);
  assert.ok(record);
  assert.ok(!record.gaps.some((gap) => gap.code === 'price-not-observed'));
  assert.ok(!record.gaps.some((gap) => gap.code === 'price-basis-missing'));
});

test('gap report always seeks exact frame material details and meaningful stiffness evidence', () => {
  const data = structuredClone(loadDataset());
  const platform = data.platforms.find((item) => item.frame?.material === 'carbon');
  platform.frame.material = 'carbon';
  delete platform.frame.claimed_fiber;
  delete platform.frame.material_grade;
  delete platform.frame.construction;
  delete platform.frame.stiffness_evidence;
  const records = buildGapReport(data, '2026-08-27').records.filter((item) => item.platform_id === platform.id);
  assert.ok(records.length > 0);
  assert.ok(records.every((record) => record.gaps.some((gap) => gap.code === 'frame-material-detail-missing')));
  assert.ok(records.every((record) => record.gaps.some((gap) => gap.code === 'stiffness-evidence-missing')));
});

test('candidate frame construction and stiffness evidence close their separate gaps', () => {
  const data = structuredClone(loadDataset());
  const candidate = data.candidates.find((item) => item.type === 'complete-bike');
  candidate.facts = { ...(candidate.facts ?? {}), frame_material: 'Toray T800 and M40X carbon', stiffness_evidence: 'Manufacturer comparative torsional test; exact protocol recorded in the linked source.' };
  const record = buildGapReport(data, '2026-08-27').records.find((item) => item.id === candidate.id);
  assert.ok(!record.gaps.some((gap) => gap.code === 'frame-material-detail-missing'));
  assert.ok(!record.gaps.some((gap) => gap.code === 'stiffness-evidence-missing'));
});
