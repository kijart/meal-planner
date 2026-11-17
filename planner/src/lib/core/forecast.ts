import { round2 } from './portions';
import type { Session } from './sessions';
import type { Recipe } from './types';

export interface ForecastLine {
	food: string;
	unit: string | null;
	quantity: number | null; // null = "al gusto"
	recipeNames: string[];
}
export interface Forecast {
	lines: ForecastLine[];
	unparsed: { recipeName: string; text: string }[];
}

/** Aggregates the scaled ingredients of a session's own recipes (base recipes are not expanded). */
export function buildForecast(session: Session, recipesById: Map<string, Recipe>): Forecast {
	const lines = new Map<string, ForecastLine>();
	const unparsed: Forecast['unparsed'] = [];

	for (const item of session.items) {
		const recipe = recipesById.get(item.recipeId);
		if (!recipe) continue;
		for (const ing of recipe.ingredients) {
			if (ing.food === null) {
				unparsed.push({ recipeName: recipe.name, text: ing.display });
				continue;
			}
			const key = ing.food.toLowerCase() + '|' + (ing.unit ?? '');
			const scaled = ing.quantity === null ? null : ing.quantity * item.scale;
			const line = lines.get(key);
			if (!line) {
				lines.set(key, {
					food: ing.food,
					unit: ing.unit,
					quantity: scaled,
					recipeNames: [recipe.name]
				});
				continue;
			}
			line.quantity = line.quantity === null || scaled === null ? null : line.quantity + scaled;
			if (!line.recipeNames.includes(recipe.name)) line.recipeNames.push(recipe.name);
		}
	}

	const result = [...lines.values()].map((l) => ({
		...l,
		quantity: l.quantity === null ? null : round2(l.quantity)
	}));
	result.sort((a, b) => a.food.localeCompare(b.food, 'es'));
	return { lines: result, unparsed };
}

export interface DishIngredients {
	recipeId: string;
	recipeName: string;
	lines: { food: string; quantity: number | null; unit: string | null }[];
	unparsed: string[];
}

export function dishIngredients(
	session: Session,
	recipesById: Map<string, Recipe>
): DishIngredients[] {
	return session.items.flatMap((item) => {
		const recipe = recipesById.get(item.recipeId);
		if (!recipe) return [];
		const lines: DishIngredients['lines'] = [];
		const unparsed: string[] = [];
		for (const ing of recipe.ingredients) {
			if (ing.food === null) unparsed.push(ing.display);
			else
				lines.push({
					food: ing.food,
					quantity: ing.quantity === null ? null : ing.quantity * item.scale,
					unit: ing.unit
				});
		}
		return [{ recipeId: recipe.id, recipeName: recipe.name, lines, unparsed }];
	});
}
