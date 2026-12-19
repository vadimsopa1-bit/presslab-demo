import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOW_IT_WORKS_STEPS,
  filterWorkflowSteps,
  getDpiRequirementCards,
  getPrintZoneRequirements,
} from './howItWorksData';
import { DPI_THRESHOLDS, PRINT_ZONES } from '../config/workshopConfig';

test('HOW_IT_WORKS_STEPS covers both site and post-order phases cleanly', () => {
  assert.equal(HOW_IT_WORKS_STEPS.length, 8);
  const siteSteps = filterWorkflowSteps(HOW_IT_WORKS_STEPS, 'site');
  const postOrderSteps = filterWorkflowSteps(HOW_IT_WORKS_STEPS, 'after-order');

  assert.equal(siteSteps.length, 3);
  assert.equal(postOrderSteps.length, 5);
  assert.equal(filterWorkflowSteps(HOW_IT_WORKS_STEPS, 'all').length, 8);

  const ids = new Set<string>();
  HOW_IT_WORKS_STEPS.forEach((step, index) => {
    assert.equal(ids.has(step.id), false, `duplicate id ${step.id}`);
    ids.add(step.id);
    assert.equal(step.step, String(index + 1).padStart(2, '0'));
    assert.ok(step.title.length > 0);
    assert.ok(step.plainExplanation.length > 20);
    assert.ok(step.imageAlt.length > 10);
  });
});

test('getDpiRequirementCards mirrors workshop DPI thresholds and order gating', () => {
  const cards = getDpiRequirementCards();
  assert.equal(cards.length, 3);

  const ok = cards.find((c) => c.status === 'OK');
  const warn = cards.find((c) => c.status === 'WARN');
  const fail = cards.find((c) => c.status === 'FAIL');

  assert.ok(ok && ok.canOrder && ok.rangeText.includes(String(DPI_THRESHOLDS.ok)));
  assert.ok(
    warn &&
      warn.canOrder &&
      warn.rangeText.includes(String(DPI_THRESHOLDS.warn)) &&
      warn.rangeText.includes(String(DPI_THRESHOLDS.ok - 1))
  );
  assert.ok(fail && !fail.canOrder && fail.rangeText.includes(String(DPI_THRESHOLDS.warn)));
});

test('getPrintZoneRequirements converts mm zones to cm accurately', () => {
  const zones = getPrintZoneRequirements();
  assert.equal(zones.length, Object.keys(PRINT_ZONES).length);

  const chest = zones.find((z) => z.id === 'chest');
  const back = zones.find((z) => z.id === 'back');
  const sleeve = zones.find((z) => z.id === 'sleeve');

  assert.equal(chest?.sizeCmText, 'до 28 × 32 см');
  assert.equal(back?.sizeCmText, 'до 34 × 42 см');
  assert.equal(sleeve?.sizeCmText, 'до 9.5 × 26 см');
});
