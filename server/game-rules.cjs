'use strict';

const crypto = require('crypto');

const SUPPORTED_PATTERNS = new Set([
  'anyLine',
  'anyTwoLines',
  'horizontalLine',
  'verticalLine',
  'diagonalTLBR',
  'diagonalTRBL',
  'fourCorners',
  'xPattern',
  'anyLineAndFourCorners',
  'fullHouse',
  'specialCombo',
  'specialComboWithOutInerplus',
  'specialComboWithOutInercorner',
  'specialComboWithOuterCorners',
  'anyTwoLinesWithOuterCorners',
  'anyTwoLinesWithOuterInnerCorners',
  'anyTwoLinesWithOuterCornerAndPlus',
  'anyTwoLinesWithCornersAndPlus',
  'innerFourCorners',
  'plusPattern',
  'custom',
]);

function secureShuffle(values, randomInt = crypto.randomInt) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function validateCustomPattern(grid) {
  return Array.isArray(grid) &&
    grid.length === 5 &&
    grid.every((row) => Array.isArray(row) && row.length === 5 && row.every((cell) => typeof cell === 'boolean')) &&
    grid.some((row, r) => row.some((cell, c) => cell && !(r === 2 && c === 2)));
}

function getWinningLines(markedGrid, patternName, customPatternGrid = null) {
  if (!Array.isArray(markedGrid) || markedGrid.length !== 5 ||
      !markedGrid.every((row) => Array.isArray(row) && row.length === 5)) {
    return false;
  }

  const lineMarked = (line) => line.every(Boolean);
  const horizontal = () => markedGrid.flatMap((row, index) => lineMarked(row) ? [`row_${index}`] : []);
  const vertical = () => Array.from({ length: 5 }, (_, column) =>
    lineMarked(markedGrid.map((row) => row[column])) ? `col_${column}` : null).filter(Boolean);
  const diagonals = () => {
    const lines = [];
    if (lineMarked(markedGrid.map((row, index) => row[index]))) lines.push('diag_tlbr');
    if (lineMarked(markedGrid.map((row, index) => row[4 - index]))) lines.push('diag_trbl');
    return lines;
  };
  const allLines = () => [...horizontal(), ...vertical(), ...diagonals()];
  const outerCorners = () => markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4];
  const innerCorners = () => markedGrid[1][1] && markedGrid[1][3] && markedGrid[3][1] && markedGrid[3][3];
  const plus = () => markedGrid[1][2] && markedGrid[2][1] && markedGrid[2][3] && markedGrid[3][2];
  const appendShape = (lines, condition, name) => condition ? [...lines, name] : lines;
  const atLeastTwo = (includeOuter, includeInner, includePlus) => {
    let lines = allLines();
    if (includeOuter) lines = appendShape(lines, outerCorners(), 'four_corners');
    if (includeInner) lines = appendShape(lines, innerCorners(), 'inner_four_corners');
    if (includePlus) lines = appendShape(lines, plus(), 'plus_pattern');
    return lines.length >= 2 ? lines : [];
  };

  let winningLines = [];
  switch (patternName) {
    case 'anyLine': winningLines = allLines(); break;
    case 'anyTwoLines': winningLines = allLines().length >= 2 ? allLines() : []; break;
    case 'horizontalLine': winningLines = horizontal(); break;
    case 'verticalLine': winningLines = vertical(); break;
    case 'diagonalTLBR': winningLines = diagonals().includes('diag_tlbr') ? ['diag_tlbr'] : []; break;
    case 'diagonalTRBL': winningLines = diagonals().includes('diag_trbl') ? ['diag_trbl'] : []; break;
    case 'fourCorners': winningLines = outerCorners() ? ['four_corners'] : []; break;
    case 'innerFourCorners': winningLines = innerCorners() ? ['inner_four_corners'] : []; break;
    case 'plusPattern': winningLines = plus() ? ['plus_pattern'] : []; break;
    case 'xPattern': winningLines = diagonals().length === 2 ? diagonals() : []; break;
    case 'fullHouse': winningLines = horizontal().length === 5 ? ['full_house'] : []; break;
    case 'anyLineAndFourCorners':
      winningLines = allLines().length > 0 && outerCorners() ? [...allLines(), 'four_corners'] : [];
      break;
    case 'specialCombo':
      winningLines = allLines();
      winningLines = appendShape(winningLines, outerCorners(), 'four_corners');
      winningLines = appendShape(winningLines, innerCorners(), 'inner_four_corners');
      winningLines = appendShape(winningLines, plus(), 'plus_pattern');
      break;
    case 'specialComboWithOutInerplus':
      winningLines = appendShape(appendShape(allLines(), outerCorners(), 'four_corners'), innerCorners(), 'inner_four_corners');
      break;
    case 'specialComboWithOutInercorner':
      winningLines = appendShape(appendShape(allLines(), outerCorners(), 'four_corners'), plus(), 'plus_pattern');
      break;
    case 'specialComboWithOuterCorners':
      winningLines = appendShape(allLines(), outerCorners(), 'four_corners');
      break;
    case 'anyTwoLinesWithOuterCorners': winningLines = atLeastTwo(true, false, false); break;
    case 'anyTwoLinesWithOuterInnerCorners': winningLines = atLeastTwo(true, true, false); break;
    case 'anyTwoLinesWithOuterCornerAndPlus': winningLines = atLeastTwo(true, false, true); break;
    case 'anyTwoLinesWithCornersAndPlus': winningLines = atLeastTwo(true, true, true); break;
    case 'custom': {
      if (!validateCustomPattern(customPatternGrid)) return false;
      const matches = customPatternGrid.every((row, r) => row.every((required, c) => !required || markedGrid[r][c]));
      winningLines = matches ? ['custom_win'] : [];
      break;
    }
    default: return false;
  }

  return winningLines.length > 0 ? winningLines : false;
}

function parseReportRange(from, to) {
  const fromDate = from ? new Date(from) : new Date(0);
  const toDate = to ? new Date(to) : new Date();
  if (typeof to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    toDate.setUTCHours(23, 59, 59, 999);
  }
  if (!Number.isFinite(fromDate.getTime()) || !Number.isFinite(toDate.getTime()) || fromDate > toDate) {
    return null;
  }
  return { fromDate, toDate };
}

function isValidCalledNumberList(numbers) {
  return Array.isArray(numbers) &&
    numbers.every((number) => Number.isInteger(number) && number >= 1 && number <= 75) &&
    new Set(numbers).size === numbers.length;
}

function walletTransactionDelta(transaction) {
  const amount = Number(transaction?.amount || 0);
  if (transaction?.type === 'deposit' && transaction?.notes !== 'Starter Credit') return amount;
  if (transaction?.type === 'commission_refund') return amount;
  if (transaction?.type === 'win' && !(transaction?.notes || '').includes('Phase 2')) return amount;
  if (['withdrawal', 'deactivation_charge', 'commission_charge'].includes(transaction?.type)) return -amount;
  // Ticket sales, cancellations, prizes paid to players, and disqualifications
  // do not change the retailer's platform-credit wallet.
  return 0;
}

function calculateWalletBalance(transactions) {
  return transactions.reduce((balance, transaction) => balance + walletTransactionDelta(transaction), 0);
}

function calculateFrozenPrize(totalTicketValue, commissionAmount) {
  const pot = Number(totalTicketValue);
  const commission = Number(commissionAmount);
  if (!Number.isFinite(pot) || !Number.isFinite(commission) || pot < 0 || commission < 0) return null;
  return Number(Math.max(0, pot - commission).toFixed(2));
}

module.exports = {
  SUPPORTED_PATTERNS,
  calculateFrozenPrize,
  calculateWalletBalance,
  getWinningLines,
  isValidCalledNumberList,
  parseReportRange,
  secureShuffle,
  validateCustomPattern,
  walletTransactionDelta,
};
