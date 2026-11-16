import { describe, expect, it } from 'vitest';
import { buildSessions } from './sessions';
import { slotKey } from './slot-key';
import { DEFAULT_CONFIG } from './types';
import type { Day, Meal, PlannedSlot, ProteinTag, Recipe, WeekPlan } from './types';
import { quotaSummary, sessionCounts, slotCooking } from './week-summary';

const recipe = (id: string, over: Partial<Recipe> = {}): Recipe => ({
	id,
	slug: id,
	name: id,
	servings: 2,
	tags: [],
	fridgeDays: 5,
	freezable: true,
	freezerMonths: 3,
	toddlerNotes: null,
	requirements: ['apto-bebe'],
	favorite: false,
	ingredients: [],
	baseRecipeIds: [],
	hasImage: false,
	...over
});

const slot = (
	day: Day,
	recipeId: string,
	freezerItemId: number | null = null,
	quotaTag: ProteinTag = 'legumbre',
	meal: Meal = 'dinner'
): PlannedSlot => ({
	slot: { day, meal },
	kind: 'recipe',
	recipeId,
	quotaTag,
	pinned: false,
	freezerItemId
});

const planOf = (...slots: PlannedSlot[]): WeekPlan => ({
	weekStart: '2026-11-15',
	slots,
	unmet: []
});

const sessionsOf = (plan: WeekPlan, ids: string[]) =>
	buildSessions(
		plan,
		new Map(ids.map((id) => [id, recipe(id, { fridgeDays: 2, freezable: false })])),
		{ ...DEFAULT_CONFIG, midweekSessionDay: 3 },
		new Set()
	);

describe('quotaSummary', () => {
	it('counts planned recipe slots per quota, in quota order', () => {
		const plan = planOf(
			slot(0, 'a', null, 'legumbre'),
			slot(1, 'b', null, 'legumbre'),
			slot(2, 'c', null, 'pescado'),
			slot(3, 'd', null, 'pescado'),
			{ slot: { day: 6, meal: 'dinner' }, kind: 'free', pinned: false }
		);
		expect(
			quotaSummary(plan, [
				{ tag: 'legumbre', count: 3 },
				{ tag: 'pescado', count: 2 }
			])
		).toEqual([
			{ tag: 'legumbre', planned: 2, target: 3 },
			{ tag: 'pescado', planned: 2, target: 2 }
		]);
	});
});

describe('sessionCounts', () => {
	it('reports null midweek when nothing is cooked then', () => {
		const plan = planOf(slot(1, 'a'));
		expect(sessionCounts(plan, sessionsOf(plan, ['a']))).toEqual({
			sunday: 1,
			midweek: null,
			fromFreezer: 0
		});
	});

	it('counts freezer slots and the midweek session', () => {
		const plan = planOf(slot(1, 'a'), slot(4, 'b'), slot(2, 'c', 7));
		expect(sessionCounts(plan, sessionsOf(plan, ['a', 'b', 'c']))).toEqual({
			sunday: 1,
			midweek: { day: 3, count: 1 },
			fromFreezer: 1
		});
	});
});

describe('slotCooking', () => {
	it('gives the cook day of a session-cooked slot', () => {
		const plan = planOf(slot(1, 'a'));
		expect(slotCooking(plan, sessionsOf(plan, ['a']))[slotKey({ day: 1, meal: 'dinner' })]).toEqual(
			{
				cookDay: 0,
				fromFreezer: false,
				thawOn: null
			}
		);
	});

	it('marks freezer slots with their thaw date', () => {
		const plan = planOf(slot(2, 'c', 7));
		expect(slotCooking(plan, sessionsOf(plan, []))[slotKey({ day: 2, meal: 'dinner' })]).toEqual({
			cookDay: null,
			fromFreezer: true,
			thawOn: '2026-11-16'
		});
	});
});
