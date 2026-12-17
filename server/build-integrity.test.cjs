'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.join(__dirname, '..');
const bundlePath = path.join(projectRoot, 'dist', 'assets', 'index-d3a2937d.js');

test('browser calls the authoritative server number endpoint', () => {
  const bundle = fs.readFileSync(bundlePath, 'utf8');
  assert.match(bundle, /hameroCallNumber\(D\)/);
  assert.match(bundle, /\/call-number/);
  assert.doesNotMatch(bundle, /From snapshot, taking number/);
});

test('selectable audio languages have a valid mapping and media files', () => {
  const bundle = fs.readFileSync(bundlePath, 'utf8');
  assert.doesNotMatch(bundle, /value:"Oromoo Male"/);
  assert.doesNotMatch(bundle, /children:"Tigrinya \(Male\)"/);
  assert.doesNotMatch(bundle, /children:"Tigray"/);
  assert.doesNotMatch(bundle, /p\("Amharic Male"\)/);

  for (const directory of ['BingoAudioFiles_A', 'afaan_oromoo_male', 'english_male']) {
    const audioDirectory = path.join(projectRoot, 'dist', 'audio', directory);
    const files = Array.from({ length: 75 }, (_, index) => {
      const number = index + 1;
      const letter = number <= 15 ? 'B' : number <= 30 ? 'I' : number <= 45 ? 'N' : number <= 60 ? 'G' : 'O';
      return `${letter}${number}.mp3`;
    });
    for (const file of files) {
      assert.equal(fs.existsSync(path.join(audioDirectory, file)), true, `${directory}/${file} is missing`);
      const header = fs.readFileSync(path.join(audioDirectory, file)).subarray(0, 16).toString('utf8').toLowerCase();
      assert.equal(header.includes('<!doctype html'), false, `${directory}/${file} is HTML, not audio`);
    }
  }
});

test('restore request uses only the server game identifier', () => {
  const bundle = fs.readFileSync(bundlePath, 'utf8');
  assert.match(bundle, /wE\(\{gameId:he\.gameId\}\)/);
  assert.match(bundle, /Loading the verified server session/);
});

test('dashboard requests today and wallet reports ignore ticket turnover', () => {
  const bundle = fs.readFileSync(bundlePath, 'utf8');
  assert.match(bundle, /h==="dashboard".*setHours\(0,0,0,0\)/);
  assert.match(bundle, /"commission_charge"/);
  assert.match(bundle, /"commission_refund"/);
  assert.doesNotMatch(bundle, /\["bet","withdrawal","deactivation_charge"\]/);
});
