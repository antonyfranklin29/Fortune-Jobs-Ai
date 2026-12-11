import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseCandidate, renderMap } from '../scripts/sync-company-logos.mjs';

test('accepts one exact company identity, including legal suffix', () => {
  assert.equal(chooseCandidate('Acme, Inc.', [{ name: 'Acme', domain: 'acme.com' }]), 'acme.com');
  assert.equal(chooseCandidate('Acme Staffing', [{ name: 'Acme', domain: 'acme.com' }]), null);
  assert.equal(chooseCandidate('Acme', [{ name: 'Acme', domain: 'acme.com' }, { name: 'Acme', domain: 'acme.co' }]), null);
  assert.equal(chooseCandidate('Accenture', [{ name: 'Accenture', domain: 'accenture.com' }, { name: 'Accenture', domain: 'accenturealumni.com' }]), 'accenture.com');
  assert.equal(chooseCandidate('ABC', [{ name: 'ABC', domain: 'abc.com' }, { name: 'ABC', domain: 'abc.net' }]), null);
  assert.equal(chooseCandidate('Acme Labs', [{ name: 'Acme Labs', domain: 'unrelated.com' }, { name: 'Acme Labs', domain: 'acmelabs.com' }]), null);
  assert.equal(chooseCandidate('1-800 Contacts', [{ name: '1-800 Contacts', domain: 'southvalleyoptical.com' }]), null);
  assert.equal(chooseCandidate('Actalent', [{ name: 'Actalent', domain: 'e4holdings.com' }]), null);
});

test('publishes only matched domains and never includes the secret key', () => {
  const result = renderMap({ acme: { status: 'matched', domain: 'acme.com' }, unknown: { status: 'review' } }, 'pk_public123');
  assert.match(result, /img\.logo\.dev\/acme\.com/);
  assert.match(result, /fallback=404/);
  assert.doesNotMatch(result, /unknown/);
  assert.doesNotMatch(result, /SECRET/);
});

test('reviewed aliases publish their domain and skip invalid entries', async () => {
  const { cleanAliases } = await import('../scripts/sync-company-logos.mjs');
  const aliases = cleanAliases({ _note: 'x', 'Bayada  Home Health Care': 'bayada.com', bad: 'not a domain', also: 42 });
  assert.deepEqual({ ...aliases }, { 'bayada home health care': 'bayada.com' });
  const result = renderMap({ 'bayada home health care': { status: 'review' }, acme: { status: 'matched', domain: 'acme.com' } }, 'pk_public123', aliases);
  assert.match(result, /"bayada home health care": "https:\/\/img\.logo\.dev\/bayada\.com\?/);
  assert.match(result, /img\.logo\.dev\/acme\.com/);
  assert.doesNotMatch(result, /not a domain/);
});

test('every committed alias is a valid domain', async () => {
  const { readFile } = await import('node:fs/promises');
  const raw = JSON.parse(await readFile(new URL('../data/company-logo-aliases.json', import.meta.url), 'utf8'));
  for (const [name, domain] of Object.entries(raw)) {
    if (name.startsWith('_')) continue;
    assert.equal(name, name.toLowerCase().trim().replace(/\s+/g, ' '), name);
    assert.match(domain, /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/, name);
  }
});
