import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GILDAN_MODEL_NAME,
  PRINT_FORMAT_SIZES,
  PRODUCT_SPEC_ROWS,
  TECHNICAL_FORMAT_RULES,
  TECHNICAL_REQUIREMENT_BULLETS,
} from './productSpecsData';

test('productSpecsData specifies Gildan Softstyle Midweight 65000 and 183 gsm weight', () => {
  assert.match(GILDAN_MODEL_NAME, /Gildan Softstyle/i);
  assert.match(GILDAN_MODEL_NAME, /Midweight/i);
  const weightRow = PRODUCT_SPEC_ROWS.find((r) => r.label.includes('Щільність'));
  assert.ok(weightRow);
  assert.match(weightRow.value, /183 г\/м²/);
});

test('PRINT_FORMAT_SIZES lists A6, A5, A4, A3 exact mm dimensions', () => {
  assert.deepEqual(
    PRINT_FORMAT_SIZES.map((s) => `${s.code}:${s.sizeMm}`),
    ['A6:105×148 мм', 'A5:148×210 мм', 'A4:210×297 мм', 'A3:297×420 мм']
  );
});

test('technical prepress requirements include CMYK FOGRA39, 300 dpi, and PDF/TIF/JPG/PNG formats', () => {
  const joinedBullets = TECHNICAL_REQUIREMENT_BULLETS.join(' ');
  assert.match(joinedBullets, /1:1/);
  assert.match(joinedBullets, /CMYK/);
  assert.match(joinedBullets, /CoatedFOGRA39\.icc/);
  assert.match(joinedBullets, /300 dpi/i);

  const formats = TECHNICAL_FORMAT_RULES.map((f) => f.format);
  assert.deepEqual(formats, ['PDF', 'TIF', 'JPG', 'PNG']);
});
