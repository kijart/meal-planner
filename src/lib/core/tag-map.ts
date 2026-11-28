import {
	TAG_CONCEPTS,
	type MealieTagMap,
	type Quota,
	type RequirementTag,
	type TagConcept
} from './types';

export interface Organizer {
	id: string;
	name: string;
	slug: string;
}

export interface Organizers {
	tags: Organizer[];
	categories: Organizer[];
}

/** Mealie ids in use for each concept; null when the household has none. */
export interface ResolvedTags {
	mainCategory: string | null;
	tags: Record<TagConcept, string | null>;
}

// Tag and category names the planner proposes when nothing is chosen, in English and Spanish.
const PROPOSALS: Record<TagConcept | 'mainCategory', string[]> = {
	mainCategory: ['main-course', 'plato-principal'],
	legumes: ['legumes', 'legumbre'],
	fish: ['fish', 'pescado'],
	'oily-fish': ['oily-fish', 'pescado-azul'],
	eggs: ['eggs', 'huevo'],
	meat: ['meat', 'carne'],
	'white-meat': ['white-meat', 'carne-blanca'],
	'baby-safe': ['baby-safe', 'apto-bebe'],
	'low-salt': ['low-salt', 'bajo-en-sal']
};

function resolve(
	chosen: string | null,
	options: Organizer[],
	names: string[],
	taken: Set<string> = new Set()
): string | null {
	if (chosen && options.some((o) => o.id === chosen)) return chosen;
	// A tag another concept has chosen is not proposed again, or one recipe would count twice.
	return options.find((o) => names.includes(o.slug) && !taken.has(o.id))?.id ?? null;
}

export function resolveTagMap(map: MealieTagMap, organizers: Organizers): ResolvedTags {
	const taken = new Set(
		TAG_CONCEPTS.map((c) => map.tags[c]).filter((id): id is string => id !== null)
	);
	return {
		mainCategory: resolve(map.mainCategory, organizers.categories, PROPOSALS.mainCategory),
		tags: Object.fromEntries(
			TAG_CONCEPTS.map((c) => [c, resolve(map.tags[c], organizers.tags, PROPOSALS[c], taken)])
		) as Record<TagConcept, string | null>
	};
}

/** Concepts the household needs but has no Mealie tag for, in display order. */
export function unresolvedConcepts(
	resolved: ResolvedTags,
	config: { quotas: Quota[]; requirements: RequirementTag[] }
): (TagConcept | 'mainCategory')[] {
	const needed = new Set<TagConcept>([
		...config.quotas.filter((q) => q.count > 0).map((q) => q.tag),
		...config.requirements
	]);
	return [
		...(resolved.mainCategory === null ? (['mainCategory'] as const) : []),
		...TAG_CONCEPTS.filter((c) => needed.has(c) && resolved.tags[c] === null)
	];
}
