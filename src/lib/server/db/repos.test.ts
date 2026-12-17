import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_CONFIG, defaultConfig } from '../../core/types';
import type { PlannedSlot, WeekPlan } from '../../core/types';
import { openDb } from './db';
import { migrations } from './migrations';
import { getConfig, saveConfig } from './config-repo';
import {
	getWeek,
	hasRecentBatchWeek,
	markConfirmed,
	recentRecipeIds,
	saveDraft
} from './weeks-repo';
import { rotateSessionSecret, sessionSecret } from './secrets-repo';
import { addFreezerItem, listFreezer, removeFreezerItem, updatePortions } from './freezer-repo';
import { recipeCacheStore } from './recipe-cache-repo';

const recipeSlot = (day: 0 | 1 | 2, recipeId: string): PlannedSlot => ({
	slot: { day, meal: 'dinner' },
	kind: 'recipe',
	recipeId,
	quotaTag: 'legumes',
	pinned: false,
	freezerItemId: null
});
const plan = (weekStart: string, ...ids: string[]): WeekPlan => ({
	weekStart,
	slots: ids.map((id, i) => recipeSlot(i as 0 | 1 | 2, id)),
	unmet: [],
	meals: ids.map((_, i) => ({ day: i as 0 | 1 | 2, meal: 'dinner' as const })),
	secondSessionDay: 3,
	mode: 'batch'
});

const item = {
	recipeId: 'r1',
	recipeName: 'Lentejas',
	portions: 3.1,
	frozenOn: '2026-11-01',
	bestBefore: '2027-02-01',
	reservedFor: null
};

describe('openDb', () => {
	it('creates the parent directory and migrates a file database once', () => {
		const dir = mkdtempSync(join(tmpdir(), 'planner-db-'));
		try {
			const path = join(dir, 'nested', 'planner.db');
			const db = openDb(path);
			expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: migrations.length });
			expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' });
			saveConfig(db, DEFAULT_CONFIG);
			db.close();
			const again = openDb(path);
			expect(getConfig(again)).toEqual(DEFAULT_CONFIG);
			again.close();
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe('recipe cache', () => {
	const recipe = (id: string, name = id) => ({ id, slug: id, name, recipeCategory: [], tags: [] });

	it('keeps recipes between openings, replaces updated ones and forgets the rest', () => {
		const dir = mkdtempSync(join(tmpdir(), 'planner-db-'));
		try {
			const path = join(dir, 'planner.db');
			let db = openDb(path);
			recipeCacheStore(db).update(
				[
					{ updatedAt: 't1', recipe: recipe('a') },
					{ updatedAt: 't1', recipe: recipe('b') }
				],
				['a', 'b']
			);
			db.close();

			db = openDb(path);
			const store = recipeCacheStore(db);
			expect([...store.load().keys()].sort()).toEqual(['a', 'b']);
			store.update([{ updatedAt: 't2', recipe: recipe('a', 'A again') }], ['a']);
			const rows = store.load();
			expect([...rows.keys()]).toEqual(['a']);
			expect(rows.get('a')).toEqual({ updatedAt: 't2', recipe: recipe('a', 'A again') });
			db.close();
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe('session secret', () => {
	it('is created once, 32 random bytes', () => {
		const db = openDb(':memory:');
		const secret = sessionSecret(db);
		expect(secret).toHaveLength(32);
		expect(sessionSecret(db).equals(secret)).toBe(true);
	});

	it('is replaced by a rotation', () => {
		const db = openDb(':memory:');
		const before = sessionSecret(db);
		const after = rotateSessionSecret(db);
		expect(after.equals(before)).toBe(false);
		expect(sessionSecret(db).equals(after)).toBe(true);
	});
});

describe('language', () => {
	it('a new install defaults to English with English member names', () => {
		const db = openDb(':memory:');
		expect(getConfig(db).language).toBe('en');
		expect(getConfig(db).members[0].name).toBe('Adult 1');
		expect(defaultConfig('es').members.map((m) => m.name)).toEqual([
			'Adulto 1',
			'Adulto 2',
			'Niño (4)',
			'Bebé (1)'
		]);
	});

	it('rejects an unknown language', () => {
		const db = openDb(':memory:');
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, language: 'fr' as 'en' })).toThrow();
	});
});

describe('cooking mode', () => {
	it('a new install cooks day to day', () => {
		expect(getConfig(openDb(':memory:')).cookingMode).toBe('daily');
	});

	it('the second session day may match the first only in day-to-day cooking', () => {
		const db = openDb(':memory:');
		const same = { mainSessionDay: 0, secondSessionDay: 0 } as const;
		expect(() =>
			saveConfig(db, { ...DEFAULT_CONFIG, ...same, cookingMode: 'daily' })
		).not.toThrow();
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, ...same, cookingMode: 'batch' })).toThrow(
			/sameSessionDay/
		);
	});
});

describe('hasRecentBatchWeek', () => {
	it('finds a batch week that started in the last seven days', () => {
		const db = openDb(':memory:');
		const save = (weekStart: string, mode: 'daily' | 'batch') =>
			saveDraft(db, { weekStart, plan: { ...plan(weekStart), mode }, cookDouble: [] });
		save('2026-11-08', 'batch');
		save('2026-11-15', 'daily');
		expect(hasRecentBatchWeek(db, '2026-11-17')).toBe(false);
		save('2026-11-16', 'batch');
		expect(hasRecentBatchWeek(db, '2026-11-17')).toBe(true);
		expect(hasRecentBatchWeek(db, '2026-11-23')).toBe(false);
	});
});

describe('config-repo', () => {
	it('returns DEFAULT_CONFIG on an empty database', () => {
		expect(getConfig(openDb(':memory:'))).toEqual(DEFAULT_CONFIG);
	});

	it('getConfig keeps the key order of a saved config', () => {
		const db = openDb(':memory:');
		saveConfig(db, DEFAULT_CONFIG);
		expect(Object.keys(getConfig(db))).toEqual(Object.keys(DEFAULT_CONFIG));
	});

	it('saves an empty requirements list', () => {
		const db = openDb(':memory:');
		saveConfig(db, { ...DEFAULT_CONFIG, requirements: [] });
		expect(getConfig(db).requirements).toEqual([]);
	});

	it('rejects unknown or repeated requirement tags', () => {
		const db = openDb(':memory:');
		const bad = (requirements: unknown) =>
			saveConfig(db, { ...DEFAULT_CONFIG, requirements } as typeof DEFAULT_CONFIG);
		expect(() => bad(['sin-gluten'])).toThrow();
		expect(() => bad(['baby-safe', 'baby-safe'])).toThrow();
	});

	it('saves and reads back a valid config', () => {
		const db = openDb(':memory:');
		const c = {
			...DEFAULT_CONFIG,
			varietyWeeks: 2,
			mainSessionDay: 6 as const,
			secondSessionDay: null
		};
		saveConfig(db, c);
		expect(getConfig(db)).toEqual(c);
	});

	it('rejects a second session on the main day', () => {
		const db = openDb(':memory:');
		expect(() =>
			saveConfig(db, { ...DEFAULT_CONFIG, cookingMode: 'batch', mainSessionDay: 3 })
		).toThrow();
	});

	it('requires quotas to sum the planned meals', () => {
		const db = openDb(':memory:');
		const plannedMeals = [
			...DEFAULT_CONFIG.plannedMeals,
			{ weekday: 1 as const, meal: 'lunch' as const }
		];
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, plannedMeals })).toThrow('quotasSum');
	});

	it('rejects no planned meals', () => {
		const db = openDb(':memory:');
		const quotas = DEFAULT_CONFIG.quotas.map((q) => ({ ...q, count: 0 }));
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, quotas, plannedMeals: [] })).toThrow();
	});

	it('rejects quotas that do not total the planned meals', () => {
		const db = openDb(':memory:');
		const quotas = DEFAULT_CONFIG.quotas.map((q) => (q.tag === 'legumes' ? { ...q, count: 1 } : q));
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, quotas })).toThrow();
		expect(getConfig(db)).toEqual(DEFAULT_CONFIG);
	});

	it('rejects duplicate planned meals', () => {
		const db = openDb(':memory:');
		const plannedMeals = [
			...DEFAULT_CONFIG.plannedMeals.slice(1),
			{ weekday: 1 as const, meal: 'dinner' as const }
		];
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, plannedMeals })).toThrow();
		expect(getConfig(db)).toEqual(DEFAULT_CONFIG);
	});

	it('rejects duplicate quota tags', () => {
		const db = openDb(':memory:');
		const quotas = [
			...DEFAULT_CONFIG.quotas.filter((q) => q.tag !== 'eggs'),
			{ tag: 'eggs' as const, count: 1 },
			{ tag: 'eggs' as const, count: 1 }
		];
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, quotas })).toThrow();
		expect(getConfig(db)).toEqual(DEFAULT_CONFIG);
	});

	it('rejects a member with a non-positive factor', () => {
		const db = openDb(':memory:');
		const members = [{ name: 'Adulto', factor: 0 }];
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, members })).toThrow();
	});
});

describe('weeks-repo', () => {
	it('upserts drafts and keeps them unconfirmed', () => {
		const db = openDb(':memory:');
		expect(getWeek(db, '2026-11-15')).toBeNull();
		saveDraft(db, { weekStart: '2026-11-15', plan: plan('2026-11-15', 'a'), cookDouble: [] });
		saveDraft(db, { weekStart: '2026-11-15', plan: plan('2026-11-15', 'b'), cookDouble: ['b'] });
		expect(getWeek(db, '2026-11-15')).toEqual({
			weekStart: '2026-11-15',
			plan: plan('2026-11-15', 'b'),
			cookDouble: ['b'],
			mealie: null,
			confirmedAt: null
		});
	});

	it('recentRecipeIds ignores unconfirmed weeks and weeks older than the window', () => {
		const db = openDb(':memory:');
		const refs = { planEntryIds: [], shoppingListIds: [] };
		const weeks: [string, string, boolean][] = [
			['2026-10-25', 'too-old', true],
			['2026-11-01', 'old-ok', true],
			['2026-11-08', 'draft', false],
			['2026-11-15', 'same-week', true]
		];
		for (const [ws, id, confirmed] of weeks) {
			saveDraft(db, { weekStart: ws, plan: plan(ws, id), cookDouble: [] });
			if (confirmed) markConfirmed(db, ws, refs, '2026-11-01T10:00:00.000Z');
		}
		// 3 weeks before 2026-11-22 = 2026-11-01 inclusive.
		expect(recentRecipeIds(db, '2026-11-22', 3)).toEqual(new Set(['old-ok', 'same-week']));
		expect(recentRecipeIds(db, '2026-11-15', 3)).toEqual(new Set(['too-old', 'old-ok']));
		// A confirmed week that overlaps (after a change of main day) counts too.
		expect(recentRecipeIds(db, '2026-11-14', 3)).toContain('same-week');
	});
});

describe('freezer-repo', () => {
	it('consumes items reserved for a past slot and sorts by best-before', () => {
		const db = openDb(':memory:');
		const past = addFreezerItem(db, {
			...item,
			reservedFor: { weekStart: '2026-11-15', slot: { day: 2, meal: 'dinner' } }
		});
		const future = addFreezerItem(db, {
			...item,
			bestBefore: '2027-03-01',
			reservedFor: { weekStart: '2026-11-15', slot: { day: 6, meal: 'lunch' } }
		});
		const free = addFreezerItem(db, { ...item, bestBefore: '2027-01-01' });
		const list = listFreezer(db, '2026-11-20', 3.1);
		expect(list.map((i) => i.id)).toEqual([free, future]);
		expect(list[1].reservedFor).toEqual({
			weekStart: '2026-11-15',
			slot: { day: 6, meal: 'lunch' }
		});
		expect(listFreezer(db, '2026-11-20', 3.1).map((i) => i.id)).not.toContain(past);
	});

	it('consumes one household portion from a multi-portion item and unreserves it', () => {
		const db = openDb(':memory:');
		const id = addFreezerItem(db, {
			...item,
			portions: 6,
			reservedFor: { weekStart: '2026-11-15', slot: { day: 2, meal: 'dinner' } }
		});
		expect(listFreezer(db, '2026-11-20', 3.1)).toEqual([
			{ ...item, id, portions: 2.9, reservedFor: null }
		]);
		expect(listFreezer(db, '2026-11-21', 3.1)[0].portions).toBe(2.9);
	});

	it('keeps an item reserved for today', () => {
		const db = openDb(':memory:');
		addFreezerItem(db, {
			...item,
			reservedFor: { weekStart: '2026-11-15', slot: { day: 5, meal: 'dinner' } }
		});
		expect(listFreezer(db, '2026-11-20', 3.1)).toHaveLength(1);
	});

	it('updates portions, deleting at zero, and removes items', () => {
		const db = openDb(':memory:');
		const a = addFreezerItem(db, item);
		const b = addFreezerItem(db, item);
		const c = addFreezerItem(db, item);
		updatePortions(db, a, 1.5);
		updatePortions(db, b, 0);
		removeFreezerItem(db, c);
		expect(listFreezer(db, '2026-11-20', 3.1)).toEqual([{ ...item, id: a, portions: 1.5 }]);
	});
});
