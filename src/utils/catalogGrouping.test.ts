import test from 'node:test';
import assert from 'node:assert/strict';
import { groupProductsByCategory, normalizeCategoryKey } from './catalogGrouping.ts';
import type { Game } from '../types/index.ts';

const makeGame = (id: string, name: string, category: string, categoryLabel = category): Game => ({
  id,
  slug: id,
  name,
  category,
  categoryLabel,
  image: '',
  bannerImage: '',
  description: '',
  deliveryTime: 'Instant',
  productType: 'game_key',
  fields: [],
  packages: [{ id: `${id}-1d`, name: '1 Day', originalPrice: 100, price: 80, inStock: true }],
});

test('normalizeCategoryKey normalizes category spelling variants cleanly', () => {
  assert.equal(normalizeCategoryKey('non-root'), 'non_root');
  assert.equal(normalizeCategoryKey('NON ROOT'), 'non_root');
  assert.equal(normalizeCategoryKey('iphone'), 'ios');
  assert.equal(normalizeCategoryKey('iPhone / iOS'), 'ios');
  assert.equal(normalizeCategoryKey('PC'), 'pc');
});

test('groupProductsByCategory groups All products in exact vertical section order', () => {
  const mixed: Game[] = [
    makeGame('1', 'Drip iOS', 'ios', 'iPhone & iOS'),
    makeGame('2', 'Bala Root', 'root', 'Root Panel'),
    makeGame('3', 'Drip Wire', 'non_root', 'Non Root Panel'),
    makeGame('4', 'VIP PC', 'pc', 'PC Software'),
    makeGame('5', 'Phantom', 'non_root', 'Non Root Panel'),
  ];

  const sections = groupProductsByCategory(mixed, 'all');
  assert.deepEqual(
    sections.map((s) => s.title),
    ['NON-ROOT PANELS', 'ROOT PANELS', 'PC PANELS', 'iOS / iPHONE PANELS']
  );
  assert.equal(sections[0].items.length, 2);
  assert.equal(sections[1].items[0].name, 'Bala Root');
  assert.equal(sections[2].items[0].name, 'VIP PC');
  assert.equal(sections[3].items[0].name, 'Drip iOS');
});

test('groupProductsByCategory omits section headers with zero products', () => {
  const onlyRootAndPc: Game[] = [
    makeGame('2', 'Bala Root', 'root'),
    makeGame('4', 'VIP PC', 'pc'),
  ];

  const sections = groupProductsByCategory(onlyRootAndPc, 'all');
  assert.deepEqual(
    sections.map((s) => s.title),
    ['ROOT PANELS', 'PC PANELS']
  );
});

test('groupProductsByCategory filters cleanly to a single category when selected', () => {
  const mixed: Game[] = [
    makeGame('1', 'Drip iOS', 'ios'),
    makeGame('2', 'Bala Root', 'root'),
    makeGame('3', 'Drip Wire', 'non_root'),
  ];

  const rootOnly = groupProductsByCategory(mixed, 'root');
  assert.equal(rootOnly.length, 1);
  assert.equal(rootOnly[0].title, 'ROOT PANELS');
  assert.equal(rootOnly[0].items.length, 1);

  const emptyPc = groupProductsByCategory(mixed, 'pc');
  assert.equal(emptyPc.length, 0);
});

test('groupProductsByCategory preserves custom admin categories after core sections', () => {
  const mixed: Game[] = [
    makeGame('1', 'Drip Wire', 'non_root'),
    makeGame('2', 'FF Diamonds', 'topup', 'Top-Up Packages'),
  ];

  const sections = groupProductsByCategory(mixed, 'all', [
    { id: 'topup', label: 'Diamond Top-Up', labelBn: 'টপ-আপ', icon: 'zap', visible: true, order: 10 },
  ]);

  assert.deepEqual(
    sections.map((s) => s.title),
    ['NON-ROOT PANELS', 'DIAMOND TOP-UP']
  );
});
