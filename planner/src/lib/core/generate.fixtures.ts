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
	requirements: ['baby-safe'],
	favorite,
	ingredients: [],
	baseRecipeIds: [],
	hasImage: false
});

const AZUL: ProteinTag[] = ['fish', 'oily-fish'];
const BLANCA: ProteinTag[] = ['meat', 'white-meat'];

export const LIBRARY: Recipe[] = [
	recipe('lentejas', ['legumes'], 3, true),
	recipe('garbanzos-espinacas', ['legumes'], 3, false),
	recipe('alubias-blancas', ['legumes'], 4, true),
	recipe('hummus-bowl', ['legumes'], 2, false),
	recipe('potaje', ['legumes'], 5, true),
	recipe('merluza-horno', ['fish'], 1, false),
	recipe('bacalao-tomate', ['fish'], 2, true),
	recipe('dorada-papillote', ['fish'], 1, false),
	recipe('calamares-guiso', ['fish'], 2, true),
	recipe('pescadilla-rebozada', ['fish'], 2, true),
	recipe('salmon-horno', AZUL, 2, true),
	recipe('sardinas', AZUL, 1, false),
	recipe('caballa-tomate', AZUL, 2, false),
	recipe('atun-encebollado', AZUL, 2, true),
	recipe('tortilla-patata', ['eggs'], 2, false),
	recipe('revuelto-setas', ['eggs'], 1, false),
	recipe('huevos-rotos', ['eggs'], 1, false),
	recipe('frittata-verduras', ['eggs'], 3, true),
	recipe('quiche', ['eggs'], 3, true),
	recipe('ternera-guiso', ['meat'], 4, true),
	recipe('albondigas', ['meat'], 3, true),
	recipe('cerdo-mostaza', ['meat'], 3, false),
	recipe('lomo-pimientos', ['meat'], 2, false),
	recipe('estofado', ['meat'], 4, true),
	recipe('pollo-limon', BLANCA, 3, true, true),
	recipe('pollo-curry', BLANCA, 3, true),
	recipe('pavo-verduras', BLANCA, 2, false),
	recipe('pollo-asado', BLANCA, 2, false),
	recipe('muslos-pollo', BLANCA, 3, true),
	recipe('pechuga-plancha', BLANCA, 1, false)
];

// A single, hard-to-place legumbre dish (non-freezable, fridgeDays 2).
export const LONE_LEGUMBRE: Recipe = recipe('lentejas-unicas', ['legumes'], 2, false);
