import { describe, expect, it } from 'vitest';
import { meetsRequirements } from './requirements';

describe('meetsRequirements', () => {
	it('meets requirements only with every required tag', () => {
		expect(meetsRequirements({ requirements: ['apto-bebe'] }, [])).toBe(true);
		expect(meetsRequirements({ requirements: [] }, ['apto-bebe'])).toBe(false);
		expect(meetsRequirements({ requirements: ['apto-bebe'] }, ['apto-bebe', 'bajo-en-sal'])).toBe(
			false
		);
		expect(
			meetsRequirements({ requirements: ['bajo-en-sal', 'apto-bebe'] }, [
				'apto-bebe',
				'bajo-en-sal'
			])
		).toBe(true);
	});
});
