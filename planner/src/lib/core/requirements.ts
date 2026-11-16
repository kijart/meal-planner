import type { RequirementTag } from './types';

export function meetsRequirements(
	item: { requirements: RequirementTag[] },
	required: RequirementTag[]
): boolean {
	return required.every((tag) => item.requirements.includes(tag));
}
