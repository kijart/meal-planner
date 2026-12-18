// Spanish is the reference dictionary: its shape is the `Messages` type every language follows.
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const day = (weekday: number) => DAYS[weekday].toLowerCase();
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const list = (items: string[]) =>
	items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items.at(-1)}`;

export const es = {
	app: {
		skipLink: 'Saltar al contenido',
		name: 'Meal Planner',
		title: (page: string) => `${page} · Meal Planner`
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
		legumes: 'Legumbre',
		fish: 'Pescado',
		'oily-fish': 'Pescado azul',
		eggs: 'Huevo',
		meat: 'Carne',
		'white-meat': 'Carne blanca'
	},
	requirements: { 'baby-safe': 'Aptas para bebé', 'low-salt': 'Bajas en sal' },
	labels: {
		weekHeading: (fromDay: number, fromMonth: string, toDay: number, toMonth: string) =>
			fromMonth === toMonth
				? `Semana del ${fromDay} al ${toDay} de ${toMonth}`
				: `Semana del ${fromDay} de ${fromMonth} al ${toDay} de ${toMonth}`,
		unmet: (missing: number, tag: string) =>
			`${missing === 1 ? 'Falta 1 receta' : `Faltan ${missing} recetas`} de ${tag.toLowerCase()}: añade más recetas en Mealie o revisa Recetas en Ajustes`,
		mealieUnreachable:
			'Mealie no responde. Comprueba que está arrancado y que MEALIE_URL en el archivo .env es correcta.',
		mealieToken: 'Mealie no acepta el token. Revisa MEALIE_TOKEN en el archivo .env.',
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
		loggedOutOthers: 'Sesión cerrada en los demás dispositivos',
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
		dailyCooking: (first: number) => `Día a día · la semana empieza el ${day(first)}`,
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
		duplicateMealieTag: (name: string) => `Etiqueta repetida: ya se usa para «${name}»`,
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
		pickLanguage: 'Elige un idioma',
		pickCookingMode: 'Elige una forma de cocinar',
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
		unresolvedTag: (name: string) => `«${name}» no tiene etiqueta de Mealie: elígela en`,
		unresolvedCategory: 'Falta la categoría de Mealie de los platos principales: elígela en',
		tagsLink: 'Ajustes → Etiquetas de Mealie',
		favoritesFailed:
			'Mealie no ha aceptado la consulta de favoritas (puede que por una versión nueva de Mealie): la semana se planifica sin preferirlas.',
		swapping: (where: string) => `Cambiando ${where}…`,
		title: 'Semana',
		summary: 'Resumen de la semana',
		quotas: 'Reparto de la semana',
		sessions: 'Sesiones',
		dishes: (n: number) => `${n} ${plural(n, 'plato', 'platos')}`,
		generate: 'Generar semana',
		generateAgain: 'Generar de nuevo',
		generating: 'Generando…',
		generatingStatus: 'Generando semana…',
		generated: 'Semana generada',
		confirm: 'Confirmar semana',
		confirming: 'Confirmando…',
		confirmingStatus: 'Confirmando semana…',
		confirmed: 'Confirmada',
		draft: 'Borrador',
		unusable: (n: number) =>
			`${n} ${plural(n, 'receta no se puede usar', 'recetas no se pueden usar')}`,
		showWhich: (n: number) => plural(n, 'Ver cuál', 'Ver cuáles'),
		issuesHint: 'Les falta información en Mealie. Complétala allí y volverán a salir.',
		open: 'Abrir',
		inMealie: 'en Mealie',
		missing: 'Falta'
	},
	slot: {
		noDish: 'Sin plato',
		noRecipe: (where: string) => `No hay receta para la ${where}`,
		recipeUnavailable: 'Receta no disponible',
		fromFreezer: 'Del congelador',
		noAlternative: 'No hay otra receta que encaje',
		swap: 'Cambiar',
		pin: 'Fijar',
		pinned: 'Fijado',
		outOfFreezer: 'Sale del congelador',
		forBaby: 'Para el bebé',
		openInMealie: 'Abrir en Mealie'
	},
	sessions: {
		title: 'Sesiones de cocina',
		draftNotice: 'Borrador sin confirmar: confirma la semana en',
		dailyWeek:
			'Esta semana se planificó para cocinar día a día: no tiene sesiones de cocina. La forma de cocinar se cambia en',
		goToWeek: 'Ir a Semana',
		show: 'Mostrar',
		whatToCook: 'Qué cocinar',
		ingredients: 'Ingredientes',
		bases: 'Bases',
		ticked: (n: number, total: number) => `${n} de ${total} en casa`
	},
	freezer: {
		title: 'Congelador',
		dailyNotice:
			'Cocinando día a día, la planificación no usa el congelador. La forma de cocinar se cambia en',
		empty: 'El congelador está vacío',
		total: (n: number, portions: string) => `${n} ${plural(n, 'plato', 'platos')} · ${portions}`,
		addTitle: 'Añadir al congelador',
		dish: 'Plato',
		pickDish: 'Elige un plato',
		portions: 'Raciones',
		frozenOnOptional: 'Congelado el (opcional)',
		add: 'Añadir',
		adding: 'Añadiendo…',
		listHeading: 'Platos en el congelador, primero los que caducan antes',
		gone: (name: string) => `${name}: ya no queda en el congelador`,
		removePortion: (name: string) => `Quitar una ración de ${name}`,
		addPortion: (name: string) => `Añadir una ración de ${name}`,
		portionsOf: (name: string) => `Raciones de ${name}`,
		savePortionsOf: (name: string) => `raciones de ${name}`,
		frozen: (date: string) => `Congelado ${date}`,
		expiresSoon: (date: string) => `Caduca pronto · ${date}`,
		bestBefore: (date: string) => `Hasta ${date}`,
		reserved: (text: string) => `Reservado · ${text}`,
		remove: 'Quitar',
		removeWhat: (name: string) => `quitar ${name}`,
		removing: 'Quitando…'
	},
	login: {
		title: 'Entrar',
		username: 'Usuario',
		password: 'Contraseña',
		remember: 'Recordarme en este dispositivo',
		submit: 'Entrar',
		entering: 'Entrando…'
	},
	settings: {
		mealieTags: 'Etiquetas de Mealie',
		mealieTagsSummary: (n: number, total: number) => `${n} de ${total} asignadas`,
		mealieTagsHint:
			'Qué etiqueta o categoría de tu Mealie corresponde a cada cosa. Si falta alguna, créala en Mealie y vuelve aquí.',
		mainCategory: 'Plato principal (categoría)',
		planTypes: 'Tipos del reparto',
		requirementTags: 'Requisitos',
		notChosen: '— Sin elegir —',
		mealieTagsOffline:
			'No se pueden leer las etiquetas de Mealie ahora; se conservan las elegidas.',
		title: 'Ajustes',
		household: 'Configuración de la casa',
		householdHint: 'Vale para toda la casa. Los cambios se guardan con el botón del final.',
		language: 'Idioma',
		languageNames: { es: 'Español', en: 'English' },
		errorSummary: 'Revisa los campos con errores:',
		family: 'Familia',
		membersHint: 'Cuánto come cada uno: 1 = un adulto, 0,5 = la mitad.',
		name: 'Nombre',
		portion: 'Ración',
		person: (n: number) => `Persona ${n}`,
		personName: (n: number) => `Nombre de la persona ${n}`,
		personPortion: (n: number) => `Ración de la persona ${n}`,
		thePerson: (n: number) => `la persona ${n}`,
		removePerson: (name: string) => `Quitar a ${name}`,
		addPerson: 'Añadir persona',
		total: 'Total',
		quotas: 'Reparto semanal',
		quotasSummary: (n: number, meals: number) => `${n} de ${meals} comidas repartidas`,
		quotaHint: (meals: number) => `Cuántas comidas de cada tipo. Debe sumar ${meals}.`,
		removeQuota: (tag: string) => `Quitar una comida de ${tag}`,
		addQuota: (tag: string) => `Añadir una comida de ${tag}`,
		plannedMeals: 'Comidas que se planifican',
		dayLetters: ['D', 'L', 'M', 'X', 'J', 'V', 'S'],
		mealOnDay: (meal: string, day: string) => `${meal} del ${day.toLowerCase()}`,
		mealsPlanned: 'Comidas repartidas',
		mealsCount: (n: number, meals: number) => `${n} de ${meals} comidas`,
		cookingDays: 'Días de cocina',
		mainSession: 'Sesión principal',
		mainSessionHint: 'La semana del planificador empieza este día.',
		secondSession: 'Segunda sesión',
		cookingMode: 'Forma de cocinar',
		cookingModes: { daily: 'Día a día', batch: 'Batch cooking' },
		cookingModeHint:
			'Día a día: cada plato se cocina el día que se come. Batch cooking: se cocina en una o dos sesiones y se guarda en nevera o congelador.',
		weekStart: 'La semana empieza el',
		none: 'Ninguna',
		variety: 'Variedad',
		varietyWeeks: 'No repetir un plato durante (semanas)',
		favoriteWeight: 'Preferir favoritas',
		favoriteHint:
			'Las que marca cualquiera de la casa en Mealie. 2 = el doble de probable que otro plato.',
		repeatWeight: 'Repetir en la semana',
		repeatHint: '2 = el doble de probable cocinar un plato para dos días.',
		recipes: 'Recetas',
		recipesHint: 'Solo recetas que sean:',
		save: 'Guardar configuración',
		more: 'Más opciones',
		mealieConnected: (group: string) => `Conectado (grupo ${group})`,
		mealieOffline: 'Sin conexión',
		mealieAbout: 'El planificador lee las recetas de Mealie y guarda allí la semana y la compra.',
		export: 'Exportar configuración',
		exportSummary: 'Toda la configuración de la casa',
		download: 'Descargar config.json',
		import: 'Importar configuración',
		importSummary: 'Desde un config.json',
		importFile: 'Archivo de configuración',
		importButton: 'Importar',
		importing: 'Importando…',
		appearance: 'Apariencia',
		theme: 'Tema',
		themes: { system: 'Automático (según el sistema)', light: 'Claro', dark: 'Oscuro' },
		themesShort: { system: 'Automático', light: 'Claro', dark: 'Oscuro' },
		saveTheme: 'Guardar tema',
		clear: 'Borrar datos',
		clearSummary: 'Semanas, congelador o configuración',
		clearQuestion: '¿Borrar estos datos?',
		cannotUndo: 'No se puede deshacer.',
		exportFirst: 'Exportar la configuración antes',
		clearYes: 'Sí, borrar',
		clearing: 'Borrando…',
		whatToClear: 'Qué borrar',
		clearButton: 'Borrar…',
		clearOptions: {
			weeks: {
				label: 'Semanas',
				hint: 'Borra todas las semanas, también el historial: pueden volver a salir platos recientes. En Mealie se borran el menú, los avisos de descongelar y las listas de la compra que creó el planner.'
			},
			freezer: {
				label: 'Congelador',
				hint: 'Vacía el congelador. Las semanas guardadas siguen mostrando esos platos, pero ya no descuentan raciones.'
			},
			config: {
				label: 'Configuración',
				hint: 'Familia, reparto, días de cocina, variedad y recetas vuelven a los valores por defecto. Las semanas ya generadas no cambian.'
			}
		},
		session: 'Sesión',
		sessionSummary: 'Cerrar sesión aquí o en los demás dispositivos',
		logout: 'Cerrar sesión',
		logoutOthers: 'Cerrar sesión en los demás dispositivos',
		logoutOthersHint: 'Este dispositivo sigue dentro.'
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
		cookDouble: 'Cocinar doble para congelar',
		save: 'Guardar',
		cancel: 'Cancelar',
		confirm: 'Confirmar',
		close: 'Cerrar',
		dismiss: 'Cerrar aviso',
		hide: 'Ocultar',
		newTab: '(se abre en una pestaña nueva)'
	},
	ingredients: {
		toTaste: (food: string) => `${food} (al gusto)`,
		withUnit: (quantity: string, food: string) => `${quantity} de ${food}`
	},
	mealie: {
		noDish: 'Sin plato',
		recipeUnavailable: 'Receta no disponible',
		thaw: (name: string) => `Descongelar: ${name}`,
		shoppingList: (weekday: number, dm: string) => `Compra ${day(weekday)} ${dm}`,
		weekShoppingList: (dm: string) => `Compra semana ${dm}`
	},
	recipeProblems: {
		fridgeDays: 'Días en nevera',
		freezable: 'Si se congela',
		servings: 'Raciones',
		proteinTag: 'Tipo de proteína'
	}
};

export type Messages = typeof es;
