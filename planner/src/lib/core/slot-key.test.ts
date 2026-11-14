import { describe, expect, it } from 'vitest';
import { parseSlotKey, slotKey } from './slot-key';

describe('slot keys', () => {
	it('round-trips every planner slot', () => {
		expect(slotKey({ day: 1, meal: 'dinner' })).toBe('1-dinner');
		expect(parseSlotKey('6-lunch')).toEqual({ day: 6, meal: 'lunch' });
	});

	it('rejects keys that are not planner slots', () => {
		for (const k of ['1-lunch', '7-dinner', 'x', '', '0-brunch', '01-dinner']) {
			expect(parseSlotKey(k)).toBeNull();
		}
	});
});
