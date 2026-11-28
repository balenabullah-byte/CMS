import test from 'node:test';
import assert from 'node:assert/strict';
import {nextDate,campusDay} from '../module/preventive-calendar.js';
test('anchored recurrence handles clamping, leap days, intervals and missed dates',()=>{
  assert.equal(nextDate('2024-01-31','month',1,'2024-01-31'),'2024-02-29');
  assert.equal(nextDate('2024-01-31','month',1,'2024-02-29'),'2024-03-31');
  assert.equal(nextDate('2024-02-29','year',1,'2027-02-28'),'2028-02-29');
  assert.equal(nextDate('2024-01-01','week',2,'2024-01-14'),'2024-01-15');
  assert.equal(nextDate('2024-01-01','day',3,'2024-01-07'),'2024-01-10');
  assert.equal(nextDate('2024-01-01','once',1,'2024-01-01'),null);
  assert.equal(campusDay(new Date('2026-03-01T21:01:00Z'),'Asia/Baghdad'),'2026-03-02');
});
