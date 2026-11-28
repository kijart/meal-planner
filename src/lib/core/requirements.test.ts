import { describe, expect, it } from 'vitest';
import { meetsRequirements } from './requirements';

describe('meetsRequirements', () => {
	it('meets requirements only with every required tag', () => {
		expect(meetsRequirements({ requirements: ['baby-safe'] }, [])).toBe(true);
		expect(meetsRequirements({ requirements: [] }, ['baby-safe'])).toBe(false);
		expect(meetsRequirements({ requirements: ['baby-safe'] }, ['baby-safe', 'low-salt'])).toBe(
			false
		);
		expect(
			meetsRequirements({ requirements: ['low-salt', 'baby-safe'] }, ['baby-safe', 'low-salt'])
		).toBe(true);
	});
});
