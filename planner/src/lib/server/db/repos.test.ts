import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_CONFIG, defaultConfig } from '../../core/types';
import type { PlannedSlot, WeekPlan } from '../../core/types';
import { openDb } from './db';
import { migrations } from './migrations';
import { getConfig, saveConfig } from './config-repo';
import { getWeek, markConfirmed, recentRecipeIds, saveDraft } from './weeks-repo';
import { addFreezerItem, listFreezer, removeFreezerItem, updatePortions } from './freezer-repo';

const recipeSlot = (day: 0 | 1 | 2, recipeId: string): PlannedSlot => ({
	slot: { day, meal: 'dinner' },
	kind: 'recipe',
	recipeId,
	quotaTag: 'legumbre',
	pinned: false,
	freezerItemId: null
});
const plan = (weekStart: string, ...ids: string[]): WeekPlan => ({
	weekStart,
	slots: ids.map((id, i) => recipeSlot(i as 0 | 1 | 2, id)),
	unmet: [],
	meals: ids.map((_, i) => ({ day: i as 0 | 1 | 2, meal: 'dinner' as const })),
	secondSessionDay: 3
});

const OLD_CONFIG = {
	members: DEFAULT_CONFIG.members,
	quotas: DEFAULT_CONFIG.quotas,
	freeSlots: [{ day: 6, meal: 'dinner' }],
	varietyWeeks: 3,
	favoriteWeight: 2,
	repeatWeight: 2,
	midweekSessionDay: 3,
	requirements: ['apto-bebe']
};
const LEGACY_DAYS: [number, string][] = [
	[0, 'lunch'],
	[0, 'dinner'],
	[1, 'dinner'],
	[2, 'dinner'],
	[3, 'dinner'],
	[4, 'dinner'],
	[5, 'dinner'],
	[6, 'lunch']
];
const LEGACY_PLAN = {
	weekStart: '2026-11-15',
	slots: [
		...LEGACY_DAYS.map(([day, meal], i) => ({
			slot: { day, meal },
			kind: 'recipe',
			recipeId: `r${i}`,
			quotaTag: 'legumbre',
			pinned: false,
			freezerItemId: null
		})),
		{ slot: { day: 6, meal: 'dinner' }, kind: 'free', pinned: false }
	],
	unmet: []
};

// A database as it was before planned meals existed, with the given rows, then opened (migrated).
function legacyDb(dir: string, config: object | null): DatabaseSync {
	const path = join(dir, 'planner.db');
	const old = new DatabaseSync(path);
	old.exec(migrations[0]);
	old.exec('PRAGMA user_version = 1');
	if (config)
		old.prepare('INSERT INTO config (id, json) VALUES (1, ?)').run(JSON.stringify(config));
	old
		.prepare('INSERT INTO weeks (week_start, plan_json, cook_double_json) VALUES (?, ?, ?)')
		.run('2026-11-15', JSON.stringify(LEGACY_PLAN), '[]');
	old.close();
	return openDb(path);
}

function withDir(fn: (dir: string) => void) {
	const dir = mkdtempSync(join(tmpdir(), 'planner-db-'));
	try {
		fn(dir);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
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

	it('a config stored before languages existed becomes Spanish', () =>
		withDir((dir) => {
			const path = join(dir, 'planner.db');
			const old = new DatabaseSync(path);
			for (const m of migrations.slice(0, 3)) old.exec(m);
			old.exec('PRAGMA user_version = 3');
			const { language: _l, ...stored } = defaultConfig('es'); // eslint-disable-line @typescript-eslint/no-unused-vars
			old.prepare('INSERT INTO config (id, json) VALUES (1, ?)').run(JSON.stringify(stored));
			old.close();
			const db = openDb(path);
			expect(getConfig(db).language).toBe('es');
			db.close();
		}));

	it('rejects an unknown language', () => {
		const db = openDb(':memory:');
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, language: 'fr' as 'en' })).toThrow();
	});
});

describe('config-repo', () => {
	it('returns DEFAULT_CONFIG on an empty database', () => {
		expect(getConfig(openDb(':memory:'))).toEqual(DEFAULT_CONFIG);
	});

	it('getConfig defaults requirements for a config saved before they existed', () => {
		const db = openDb(':memory:');
		const legacy: Partial<typeof DEFAULT_CONFIG> = { ...DEFAULT_CONFIG };
		delete legacy.requirements;
		db.prepare('INSERT INTO config (id, json) VALUES (1, ?)').run(JSON.stringify(legacy));
		expect(getConfig(db).requirements).toEqual(['apto-bebe']);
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
		expect(() => bad(['apto-bebe', 'apto-bebe'])).toThrow();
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

	it('reads a config saved before planned meals existed', () => {
		const db = openDb(':memory:');
		// As migration 4 leaves it: an old config gains the Spanish language.
		db.prepare('INSERT INTO config (id, json) VALUES (1, ?)').run(
			JSON.stringify({ ...OLD_CONFIG, language: 'es' })
		);
		const c = getConfig(db);
		expect(c.plannedMeals).toHaveLength(8);
		expect(c.plannedMeals).not.toContainEqual({ weekday: 6, meal: 'dinner' });
		expect(c.mainSessionDay).toBe(0);
		expect(c.secondSessionDay).toBe(3);
		expect('freeSlots' in c).toBe(false);
		expect('midweekSessionDay' in c).toBe(false);
		expect(() => saveConfig(db, getConfig(db))).not.toThrow();
		expect(getConfig(db)).toEqual(c);
	});

	it('rejects a second session on the main day', () => {
		const db = openDb(':memory:');
		expect(() => saveConfig(db, { ...DEFAULT_CONFIG, mainSessionDay: 3 })).toThrow();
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
		const quotas = DEFAULT_CONFIG.quotas.map((q) =>
			q.tag === 'legumbre' ? { ...q, count: 1 } : q
		);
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
			...DEFAULT_CONFIG.quotas.filter((q) => q.tag !== 'huevo'),
			{ tag: 'huevo' as const, count: 1 },
			{ tag: 'huevo' as const, count: 1 }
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

	it('reads a week stored before planned meals existed', () =>
		withDir((dir) => {
			const week = getWeek(legacyDb(dir, OLD_CONFIG), '2026-11-15')!;
			expect(week.plan.meals).toHaveLength(8);
			expect(week.plan.meals).not.toContainEqual({ day: 6, meal: 'dinner' });
			expect(week.plan.slots).toHaveLength(8);
			expect(week.plan.slots.every((s) => s.kind === 'recipe')).toBe(true);
			expect(week.plan.secondSessionDay).toBe(3);
		}));

	it('migrates the second session day of stored weeks from the config', () => {
		withDir((dir) => {
			const db = legacyDb(dir, { ...OLD_CONFIG, midweekSessionDay: 2 });
			expect(getWeek(db, '2026-11-15')!.plan.secondSessionDay).toBe(2);
		});
		withDir((dir) => {
			expect(getWeek(legacyDb(dir, null), '2026-11-15')!.plan.secondSessionDay).toBe(3);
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
