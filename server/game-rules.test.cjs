'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SUPPORTED_PATTERNS,
  calculateFrozenPrize,
  calculateWalletBalance,
  getWinningLines,
  isValidCalledNumberList,
  parseReportRange,
  secureShuffle,
  validateCustomPattern,
} = require('./game-rules.cjs');

const blank = () => Array.from({ length: 5 }, () => Array(5).fill(false));

test('secureShuffle returns a permutation without mutating its input', () => {
  const input = [1, 2, 3, 4, 5];
  const output = secureShuffle(input, () => 0);
  assert.deepEqual(input, [1, 2, 3, 4, 5]);
  assert.deepEqual([...output].sort((a, b) => a - b), input);
  assert.notDeepEqual(output, input);
});

test('custom pattern must be a non-empty 5 by 5 boolean grid', () => {
  assert.equal(validateCustomPattern(blank()), false);
  const freeSpaceOnly = blank();
  freeSpaceOnly[2][2] = true;
  assert.equal(validateCustomPattern(freeSpaceOnly), false);
  const valid = blank();
  valid[1][1] = true;
  assert.equal(validateCustomPattern(valid), true);
  assert.equal(validateCustomPattern([[true]]), false);
});

test('anyLineAndFourCorners requires both parts', () => {
  const grid = blank();
  grid[2].fill(true);
  assert.equal(getWinningLines(grid, 'anyLineAndFourCorners'), false);
  grid[0][0] = grid[0][4] = grid[4][0] = grid[4][4] = true;
  assert.deepEqual(getWinningLines(grid, 'anyLineAndFourCorners'), ['row_2', 'four_corners']);
});

test('all UI pattern names are supported by the server', () => {
  for (const pattern of [
    'specialComboWithOutInercorner', 'specialComboWithOuterCorners',
    'anyTwoLinesWithOuterCorners', 'anyTwoLinesWithOuterInnerCorners',
    'anyTwoLinesWithOuterCornerAndPlus', 'anyTwoLinesWithCornersAndPlus',
  ]) assert.equal(SUPPORTED_PATTERNS.has(pattern), true);
});

test('called-number and report-range validation rejects malformed input', () => {
  assert.equal(isValidCalledNumberList([1, 2, 75]), true);
  assert.equal(isValidCalledNumberList([1, 1]), false);
  assert.equal(isValidCalledNumberList([0, 76]), false);
  assert.equal(parseReportRange('2026-01-02', '2026-01-01'), null);
  assert.ok(parseReportRange('2026-01-01', '2026-01-02'));
  assert.equal(parseReportRange('2026-01-01', '2026-01-02').toDate.getUTCHours(), 23);
});

test('retailer wallet contains platform credit only', () => {
  const balance = calculateWalletBalance([
    { type: 'deposit', amount: 100 },
    { type: 'bet', amount: 500 },
    { type: 'bet_cancellation', amount: 500 },
    { type: 'cancellation', amount: 500 },
    { type: 'commission_charge', amount: 20 },
    { type: 'commission_refund', amount: 5 },
    { type: 'win', amount: 480, notes: 'Phase 2 Win' },
  ]);
  assert.equal(balance, 85);
});

test('winner prize uses the frozen ticket pot and commission', () => {
  assert.equal(calculateFrozenPrize(1000, 150), 850);
  assert.equal(calculateFrozenPrize('bad', 10), null);
});
