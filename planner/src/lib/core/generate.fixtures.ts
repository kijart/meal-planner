import type { ProteinTag, Recipe } from './types';

const recipe = (
	id: string,
	tags: ProteinTag[],
	fridgeDays: number,
	freezable: boolean,
	favorite = false
): Recipe => ({
	id,
	slug: id,
	name: id,
	servings: 4,
	tags,
	fridgeDays,
	freezable,
	freezerMonths: freezable ? 3 : null,
	toddlerNotes: null,
	favorite,
	ingredients: [],
	baseRecipeIds: []
});

const AZUL: ProteinTag[] = ['pescado', 'pescado-azul'];
const BLANCA: ProteinTag[] = ['carne', 'carne-blanca'];

// 30 recipes: 5 legumbre, 5 pescado, 4 pescado-azul, 5 huevo, 5 carne, 6 carne-blanca.
export const LIBRARY: Recipe[] = [
	recipe('lentejas', ['legumbre'], 3, true),
	recipe('garbanzos-espinacas', ['legumbre'], 3, false),
	recipe('alubias-blancas', ['legumbre'], 4, true),
	recipe('hummus-bowl', ['legumbre'], 2, false),
	recipe('potaje', ['legumbre'], 5, true),
	recipe('merluza-horno', ['pescado'], 1, false),
	recipe('bacalao-tomate', ['pescado'], 2, true),
	recipe('dorada-papillote', ['pescado'], 1, false),
	recipe('calamares-guiso', ['pescado'], 2, true),
	recipe('pescadilla-rebozada', ['pescado'], 2, true),
	recipe('salmon-horno', AZUL, 2, true),
	recipe('sardinas', AZUL, 1, false),
	recipe('caballa-tomate', AZUL, 2, false),
	recipe('atun-encebollado', AZUL, 2, true),
	recipe('tortilla-patata', ['huevo'], 2, false),
	recipe('revuelto-setas', ['huevo'], 1, false),
	recipe('huevos-rotos', ['huevo'], 1, false),
	recipe('frittata-verduras', ['huevo'], 3, true),
	recipe('quiche', ['huevo'], 3, true),
	recipe('ternera-guiso', ['carne'], 4, true),
	recipe('albondigas', ['carne'], 3, true),
	recipe('cerdo-mostaza', ['carne'], 3, false),
	recipe('lomo-pimientos', ['carne'], 2, false),
	recipe('estofado', ['carne'], 4, true),
	recipe('pollo-limon', BLANCA, 3, true, true),
	recipe('pollo-curry', BLANCA, 3, true),
	recipe('pavo-verduras', BLANCA, 2, false),
	recipe('pollo-asado', BLANCA, 2, false),
	recipe('muslos-pollo', BLANCA, 3, true),
	recipe('pechuga-plancha', BLANCA, 1, false)
];

// A single, hard-to-place legumbre dish (non-freezable, fridgeDays 2).
export const LONE_LEGUMBRE: Recipe = recipe('lentejas-unicas', ['legumbre'], 2, false);
