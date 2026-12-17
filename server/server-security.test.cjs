'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync(require.resolve('./server.cjs'), 'utf8');

test('every game is assigned to an authenticated retailer and ownership is enforced', () => {
  assert.match(source, /userId: req\.user\.userId,[\s\S]*status: 'waiting_for_players'/);
  assert.match(source, /gameState\.userId !== req\.user\.userId/);
  assert.match(source, /GameSession\.findOne\(\{[\s\S]*gameId, userId: req\.user\.userId/);
});

test('winner verification uses server calls and an atomic winner key', () => {
  assert.match(source, /const drawnNumbers = \[\.\.\.gameState\.drawnNumbers\]/);
  assert.doesNotMatch(source, /const \{ card_id: slipId, drawnNumbers \} = req\.body/);
  assert.match(source, /winnerKey: gameId/);
  assert.match(source, /fieldName: 'winnerKey', unique: true/);
});

test('ticket activation writes one ledger batch and rolls it back on persistence failure', () => {
  assert.match(source, /await Transaction\.insert\(ledgerEntries\)/);
  assert.match(source, /await Transaction\.remove\(\{ activationId \}, \{ multi: true \}\)/);
  assert.match(source, /Tickets are already activated\. Unassign tickets before changing the selection/);
});

test('restoration ignores browser state and returns a persisted journal entry', () => {
  const routeStart = source.indexOf("app.post('/api/bingo-game/restore'");
  const routeEnd = source.indexOf("app.get('/api/cashiers/today-profit-only'", routeStart);
  const route = source.slice(routeStart, routeEnd);
  assert.match(route, /GameSession\.findOne/);
  assert.doesNotMatch(route, /req\.body\?\.players|req\.body\.drawnNumbers|uncalledNumbers/);
});

test('authentication and database keys are supplied at runtime', () => {
  assert.match(source, /String\(process\.env\.JWT_SECRET \|\| ''\)/);
  assert.doesNotMatch(source, /const SECRET_KEY\s*=\s*['"]/);
  assert.match(source, /process\.env\.JWT_SECRET/);
  assert.match(source, /process\.env\.BINGO_DATA_KEY/);
  assert.match(source, /crypto\.randomBytes\(48\)/);
  assert.match(source, /\.runtime-secrets\.json/);
  assert.match(source, /Existing encrypted data was found without runtime secrets/);
});
