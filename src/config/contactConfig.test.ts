import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BRAND_CONTACTS,
  SOCIAL_LINKS,
  formatPhoneHref,
} from './contactConfig';

test('BRAND_CONTACTS contains valid tel and mailto links', () => {
  assert.ok(BRAND_CONTACTS.hotlineHref.startsWith('tel:+380'));
  assert.ok(BRAND_CONTACTS.phoneHref.startsWith('tel:+380'));
  assert.ok(BRAND_CONTACTS.emailHref.startsWith('mailto:'));
  assert.ok(BRAND_CONTACTS.address.length > 5);
  assert.ok(BRAND_CONTACTS.hoursFull.length > 5);
});

test('SOCIAL_LINKS includes unique ids and valid https URLs', () => {
  assert.equal(SOCIAL_LINKS.length, 4);
  const ids = new Set<string>();
  for (const item of SOCIAL_LINKS) {
    assert.equal(ids.has(item.id), false);
    ids.add(item.id);
    assert.ok(item.href.startsWith('https://'));
    assert.ok(item.label.length > 0);
    assert.ok(item.handle.length > 0);
  }
});

test('formatPhoneHref strips formatting characters safely', () => {
  assert.equal(formatPhoneHref('+38 (067) 440-18-90'), 'tel:+380674401890');
  assert.equal(formatPhoneHref('0 800 300 410'), 'tel:0800300410');
});
