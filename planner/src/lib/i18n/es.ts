// Spanish is the reference dictionary: its shape is the `Messages` type every language follows.
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const day = (weekday: number) => DAYS[weekday].toLowerCase();
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const list = (items: string[]) =>
	items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;

export const es = {
	app: {
		skipLink: 'Saltar al contenido'
	},
	days: DAYS,
	months: [
		'enero',
		'febrero',
		'marzo',
		'abril',
		'mayo',
		'junio',
		'julio',
		'agosto',
		'septiembre',
		'octubre',
		'noviembre',
		'diciembre'
	],
	meals: { lunch: 'Comida', dinner: 'Cena' },
	tags: {
		legumbre: 'Legumbre',
		pescado: 'Pescado',
		'pescado-azul': 'Pescado azul',
		huevo: 'Huevo',
		carne: 'Carne',
		'carne-blanca': 'Carne blanca'
	},
	requirements: { 'apto-bebe': 'Aptas para bebé', 'bajo-en-sal': 'Bajas en sal' },
	labels: {
		weekHeading: (fromDay: number, fromMonth: string, toDay: number, toMonth: string) =>
			fromMonth === toMonth
				? `Semana del ${fromDay} al ${toDay} de ${toMonth}`
				: `Semana del ${fromDay} de ${fromMonth} al ${toDay} de ${toMonth}`,
		unmet: (missing: number, tag: string) =>
			`${missing === 1 ? 'Falta 1 receta' : `Faltan ${missing} recetas`} de ${tag.toLowerCase()}: añade más recetas en Mealie o revisa Recetas en Ajustes`,
		mealieUnreachable:
			'No se puede conectar con Mealie. Revisa MEALIE_URL y MEALIE_TOKEN en el archivo .env.',
		mealieRejected:
			'Mealie rechazó la operación. Puede que una receta se haya borrado o cambiado en Mealie: revisa la semana.',
		noWeekCurrent: 'Aún no hay plan para esta semana',
		noWeekOther: (heading: string) =>
			`Aún no hay plan para la ${heading.charAt(0).toLowerCase()}${heading.slice(1)}`,
		history: (weekday: number) =>
			`Esta semana empieza el ${day(weekday)}, de antes de cambiar el día de la sesión principal.`,
		portions: (n: number, text: string) => `${text} ${plural(n, 'ración', 'raciones')}`,
		reserved: (dm: string, meal: string, weekday: number) =>
			`Semana del ${dm} · ${meal} del ${day(weekday)}`,
		weekConfirmed: 'Semana guardada en Mealie',
		noAlternative: 'No hay otra receta que encaje para esta comida.',
		settingsSaved: 'Configuración guardada',
		settingsImported: 'Configuración importada',
		themeSaved: 'Tema guardado',
		cooking: (weekday: number) => `Se cocina el ${day(weekday)}`,
		staleWeek: 'Esta semana ya no está en el planificador. Abre Semana de nuevo.',
		mayNotKeep: (weekday: number) => `⚠ Puede no aguantar hasta el ${day(weekday)}`,
		slotWhere: (meal: string, weekday: number) => `${meal.toLowerCase()} del ${day(weekday)}`,
		thaw: (weekday: number, date: number) => `Descongelar el ${day(weekday)} ${date}`,
		keeping: (freezable: boolean, fridgeDays: number) =>
			`${freezable ? 'Se congela' : 'No se congela'} · aguanta ${fridgeDays} ${plural(fridgeDays, 'día', 'días')} en nevera`,
		eatDays: (weekdays: number[]) => {
			const text = list(weekdays.map(day));
			return text.charAt(0).toUpperCase() + text.slice(1);
		},
		freezeChip: (n: number, weekday: number) => `❄ Congela ${n} para el ${day(weekday)}`,
		family: (people: number, portions: number, portionsText: string) =>
			`${plural(people, '1 persona', `${people} personas`)} · ${plural(people, 'come', 'comen')} ${portionsText} ${plural(portions, 'ración', 'raciones')} de adulto`,
		variety: (weeks: number, favorite: string | null, repeat: string | null) =>
			[
				weeks > 0
					? `No repetir en ${weeks} ${plural(weeks, 'semana', 'semanas')}`
					: 'Se puede repetir',
				favorite && `favoritas ${favorite}`,
				repeat && `repetir en la semana ${repeat}`
			]
				.filter(Boolean)
				.join(' · '),
		cookingDays: (main: number, second: number | null) =>
			`${DAYS[main]} · ${second === null ? 'sin segunda sesión' : `segunda el ${day(second)}`}`,
		allRecipes: 'Todas las recetas',
		clearWeeks: (weeks: number, confirmed: number) => {
			const text = `${weeks} ${plural(weeks, 'semana', 'semanas')}`;
			if (weeks === 1 && confirmed === 1) return `${text}, confirmada en Mealie`;
			if (confirmed === 0) return text;
			return `${text}, ${confirmed} de ellas ${plural(confirmed, 'confirmada', 'confirmadas')} en Mealie`;
		},
		clearFreezer: (n: number) => `${n} ${plural(n, 'plato', 'platos')} del congelador`,
		clearConfig: 'La configuración',
		cleared: (names: string[]) => `Datos borrados: ${list(names)}.`,
		clearTargets: { weeks: 'semanas', freezer: 'congelador', config: 'configuración' }
	},
	errors: {
		duplicateTag: 'Hay etiquetas repetidas en el reparto',
		duplicateSlot: 'Comida repetida',
		noMeals: 'Marca al menos una comida',
		sameSessionDay: 'La segunda sesión no puede ser el día de la principal',
		quotasSum: (meals: number) => `Las cuotas deben sumar ${meals}`,
		total: (meals: number, total: number) =>
			`El reparto debe sumar ${meals} comidas (ahora ${total})`,
		missingPortions: 'Indica las raciones',
		negativePortions: 'Las raciones no pueden ser negativas',
		missingDish: 'Indica el plato',
		invalidDate: 'Fecha no válida',
		goneFromFreezer: 'Ese plato ya no está en el congelador',
		integer: 'Indica un número entero (0 o más)',
		positive: 'Indica un número mayor que 0',
		memberName: 'Indica el nombre',
		noMembers: 'Añade al menos un miembro',
		invalidMeal: 'Comida no válida',
		pickDay: 'Elige un día',
		pickOtherDay: 'Elige otro día o «Ninguna»',
		invalidRequirement: 'Requisito no válido',
		invalidFile: 'Archivo de configuración no válido',
		historyWeek:
			'Esta semana es de antes de cambiar el día de la sesión principal: no se puede cambiar.',
		invalidRecipe: 'Receta no válida',
		invalidItem: 'Elemento no válido',
		noTarget: 'Marca al menos una opción',
		clearFailed: 'No se pudo borrar en Mealie. No se ha borrado nada; inténtalo de nuevo.',
		tooManyAttempts: 'Demasiados intentos. Espera unos minutos.',
		wrongPassword: 'Contraseña incorrecta'
	},
	week: {
		swapping: (where: string) => `Cambiando ${where}…`
	},
	nav: {
		label: 'Principal',
		week: 'Semana',
		sessions: 'Sesiones',
		freezer: 'Congelador',
		settings: 'Ajustes',
		help: 'Ayuda'
	},
	common: {
		saving: 'Guardando…',
		prevWeek: 'Semana anterior',
		nextWeek: 'Semana siguiente',
		cookDouble: 'Cocinar doble para congelar'
	},
	mealie: {
		noDish: 'Sin plato',
		recipeUnavailable: 'Receta no disponible',
		thaw: (name: string) => `Descongelar: ${name}`,
		shoppingList: (weekday: number, dm: string) => `Compra ${day(weekday)} ${dm}`
	},
	recipeProblems: {
		fridgeDays: 'Días en nevera',
		freezable: 'Si se congela',
		servings: 'Raciones',
		proteinTag: 'Tipo de proteína'
	}
};

export type Messages = typeof es;
