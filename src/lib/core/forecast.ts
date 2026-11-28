import type { Session } from './sessions';
import type { Recipe } from './types';

export interface DishIngredients {
	recipeId: string;
	recipeName: string;
	lines: {
		food: string;
		foodPlural: string | null;
		quantity: number | null;
		unit: string | null;
		unitPlural: string | null;
	}[];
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
					foodPlural: ing.foodPlural,
					quantity: ing.quantity === null ? null : ing.quantity * item.scale,
					unit: ing.unit,
					unitPlural: ing.unitPlural
				});
		}
		return [{ recipeId: recipe.id, recipeName: recipe.name, lines, unparsed }];
	});
}
