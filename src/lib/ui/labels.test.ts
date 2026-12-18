import { describe, expect, it } from 'vitest';
import { dateText, expiresSoon, labelsFor } from './labels';

const {
	eatDaysText,
	familySummary,
	freezeChips,
	cookingText,
	keepingText,
	thawText,
	formStatusText,
	mealieErrorText,
	noWeekText,
	historyText,
	portionsText,
	requirementsSummary,
	reservedText,
	sessionHeading,
	slotWhere,
	mayNotKeepText,
	shortDateText,
	tags: TAG_LABELS,
	unmetMessage,
	varietySummary,
	clearLines,
	clearedText,
	cookingDaysSummary,
	weekHeading
} = labelsFor('es');

const SUN = '2026-11-15';
const SAT = '2026-11-14';

describe('labels', () => {
	it('formats the week heading within one month', () => {
		expect(weekHeading('2026-11-15')).toBe('Semana del 15 al 21 de noviembre');
	});

	it('formats the week heading across months and years', () => {
		expect(weekHeading('2026-11-29')).toBe('Semana del 29 de noviembre al 5 de diciembre');
		expect(weekHeading('2026-12-27')).toBe('Semana del 27 de diciembre al 2 de enero');
	});

	it('explains a week from before changing the main day', () => {
		expect(historyText('2026-11-15')).toBe(
			'Esta semana empieza el domingo, de antes de cambiar el día de la sesión principal.'
		);
	});

	it('says "esta semana" only for the current week', () => {
		expect(noWeekText('2026-11-08', '2026-11-14')).toBe('Aún no hay plan para esta semana');
		expect(noWeekText('2026-11-14', '2026-11-17')).toBe('Aún no hay plan para esta semana');
		expect(noWeekText('2026-11-15', '2026-11-14')).toBe(
			'Aún no hay plan para la semana del 15 al 21 de noviembre'
		);
		expect(noWeekText('2026-11-01', '2026-11-14')).toBe(
			'Aún no hay plan para la semana del 1 al 7 de noviembre'
		);
	});

	it('tells a silent Mealie from a rejected token and a rejected operation', () => {
		const down =
			'Mealie no responde. Comprueba que está arrancado y que MEALIE_URL en el archivo .env es correcta.';
		const token = 'Mealie no acepta el token. Revisa MEALIE_TOKEN en el archivo .env.';
		const rejected =
			'Mealie rechazó la operación. Puede que una receta se haya borrado o cambiado en Mealie: revisa la semana.';
		expect(mealieErrorText(null)).toBe(down);
		expect(mealieErrorText(502)).toBe(down);
		expect(mealieErrorText(503)).toBe(down);
		expect(mealieErrorText(504)).toBe(down);
		expect(mealieErrorText(401)).toBe(token);
		expect(mealieErrorText(403)).toBe(token);
		expect(mealieErrorText(404)).toBe(rejected);
		expect(mealieErrorText(422)).toBe(rejected);
		expect(mealieErrorText(500)).toBe(rejected);
	});

	it('labels every protein tag in Spanish', () => {
		expect(TAG_LABELS).toEqual({
			legumes: 'Legumbre',
			fish: 'Pescado',
			'oily-fish': 'Pescado azul',
			eggs: 'Huevo',
			meat: 'Carne',
			'white-meat': 'Carne blanca'
		});
	});

	it('explains an unmet quota', () => {
		expect(unmetMessage({ tag: 'oily-fish', missing: 2 })).toBe(
			'Faltan 2 recetas de pescado azul: añade más recetas en Mealie o revisa Recetas en Ajustes'
		);
		expect(unmetMessage({ tag: 'eggs', missing: 1 })).toBe(
			'Falta 1 receta de huevo: añade más recetas en Mealie o revisa Recetas en Ajustes'
		);
	});

	it('formats session headings and portions', () => {
		expect(sessionHeading('2026-11-15', 0)).toBe('Domingo 15/11');
		expect(sessionHeading('2026-11-15', 3)).toBe('Miércoles 18/11');
		expect(sessionHeading(SAT, 0)).toBe('Sábado 14/11');
		expect(portionsText(6.2)).toBe('6,2 raciones');
		expect(portionsText(1)).toBe('1 ración');
		expect(portionsText(1.001)).toBe('1 ración');
	});
});

describe('freezer labels', () => {
	it('formats dates, expiry and reservations', () => {
		expect(dateText('2026-11-05')).toBe('05/11/2026');
		expect(expiresSoon('2026-11-28', '2026-11-14')).toBe(true);
		expect(expiresSoon('2026-11-29', '2026-11-14')).toBe(false);
		expect(reservedText(null)).toBe('—');
		expect(reservedText({ weekStart: '2026-11-15', slot: { day: 1, meal: 'dinner' } })).toBe(
			'Semana del 15/11 · Cena del lunes'
		);
		expect(reservedText({ weekStart: SAT, slot: { day: 2, meal: 'dinner' } })).toBe(
			'Semana del 14/11 · Cena del lunes'
		);
	});
});

describe('formStatusText', () => {
	it('maps action results to their status text', () => {
		expect(formStatusText({ confirmed: true })).toBe('Semana guardada en Mealie');
		expect(formStatusText({ noAlternative: true })).toBe(
			'No hay otra receta que encaje para esta comida.'
		);
		expect(formStatusText({ saved: true, action: 'save' })).toBe('Configuración guardada');
		expect(formStatusText({ saved: true, action: 'import' })).toBe('Configuración importada');
		expect(formStatusText({ themeSaved: true })).toBe('Tema guardado');
		expect(formStatusText({ generated: true })).toBe('Semana generada');
		expect(formStatusText({ loggedOutOthers: true })).toBe(
			'Sesión cerrada en los demás dispositivos'
		);
	});

	it('is empty for errors and missing results', () => {
		expect(formStatusText({ error: 'x' })).toBe('');
		expect(formStatusText(null)).toBe('');
		expect(formStatusText(undefined)).toBe('');
	});
});

describe('dish detail texts', () => {
	it('says when a dish is cooked, by session day', () => {
		expect(cookingText(SUN, 0)).toBe('Se cocina el domingo');
		expect(cookingText(SUN, 3)).toBe('Se cocina el miércoles');
		expect(cookingText(SAT, 3)).toBe('Se cocina el martes');
	});
	it('warns when a pinned dish may not keep until its last day', () => {
		expect(mayNotKeepText(SAT, [{ day: 5, meal: 'dinner' }])).toBe(
			'⚠ Puede no aguantar hasta el jueves'
		);
	});
	it('names a slot from its real date', () => {
		expect(slotWhere(SUN, { day: 1, meal: 'dinner' })).toBe('cena del lunes');
		expect(slotWhere(SAT, { day: 2, meal: 'lunch' })).toBe('comida del lunes');
	});
	it('dates the thaw reminder with its weekday', () => {
		expect(thawText('2026-11-21')).toBe('Descongelar el sábado 21');
		expect(thawText('2026-11-02')).toBe('Descongelar el lunes 2');
	});
	it('describes keeping, in singular and plural', () => {
		expect(keepingText(true, 3)).toBe('Se congela · aguanta 3 días en nevera');
		expect(keepingText(false, 1)).toBe('No se congela · aguanta 1 día en nevera');
	});

	it('names the days a dish is eaten', () => {
		expect(
			eatDaysText(SUN, [
				{ day: 0, meal: 'lunch' },
				{ day: 1, meal: 'dinner' }
			])
		).toBe('Domingo y lunes');
		expect(
			eatDaysText(SAT, [
				{ day: 0, meal: 'dinner' },
				{ day: 2, meal: 'lunch' }
			])
		).toBe('Sábado y lunes');
		expect(
			eatDaysText(SUN, [
				{ day: 6, meal: 'lunch' },
				{ day: 6, meal: 'dinner' }
			])
		).toBe('Sábado');
		expect(
			eatDaysText(SUN, [
				{ day: 2, meal: 'dinner' },
				{ day: 3, meal: 'dinner' },
				{ day: 4, meal: 'dinner' }
			])
		).toBe('Martes, miércoles y jueves');
	});

	it('says how many portions to freeze for each day', () => {
		expect(
			freezeChips(SUN, [
				{ day: 4, meal: 'dinner' },
				{ day: 6, meal: 'lunch' },
				{ day: 6, meal: 'dinner' }
			])
		).toEqual(['❄ Congela 1 para el jueves', '❄ Congela 2 para el sábado']);
		expect(freezeChips(SAT, [{ day: 6, meal: 'dinner' }])).toEqual(['❄ Congela 1 para el viernes']);
	});

	it('writes short dates, with the year only when it is not this year', () => {
		expect(shortDateText('2026-11-02', '2026-11-17')).toBe('2 nov');
		expect(shortDateText('2027-02-02', '2026-11-17')).toBe('2 feb 2027');
	});

	it('summarises the settings sections', () => {
		expect(familySummary([{ factor: 1 }, { factor: 1.3 }, { factor: 0.5 }, { factor: 0.3 }])).toBe(
			'4 personas · comen 3,1 raciones de adulto'
		);
		expect(familySummary([{ factor: 1 }])).toBe('1 persona · come 1 ración de adulto');
		expect(varietySummary(3, 2, 2)).toBe(
			'No repetir en 3 semanas · favoritas ×2 · repetir en la semana ×2'
		);
		expect(varietySummary(0, 1.5, 0.5)).toBe(
			'Se puede repetir · favoritas ×1,5 · repetir en la semana ×0,5'
		);
		expect(varietySummary(1, NaN, 2)).toBe('No repetir en 1 semana · repetir en la semana ×2');
		expect(cookingDaysSummary(0, 3)).toBe('Domingo · segunda el miércoles');
		expect(cookingDaysSummary(0, null)).toBe('Domingo · sin segunda sesión');
		expect(requirementsSummary(['baby-safe', 'low-salt'])).toBe('Aptas para bebé · Bajas en sal');
		expect(requirementsSummary([])).toBe('Todas las recetas');
	});
});

describe('clearing data', () => {
	it('lists what will be deleted with counts', () => {
		expect(clearLines({ weeks: 12, confirmedWeeks: 3, freezerItems: 5, config: true })).toEqual([
			'12 semanas, 3 de ellas confirmadas en Mealie',
			'5 platos del congelador',
			'La configuración'
		]);
		expect(clearLines({ weeks: 1, confirmedWeeks: 1, freezerItems: 1, config: false })).toEqual([
			'1 semana, confirmada en Mealie',
			'1 plato del congelador'
		]);
		expect(clearLines({ weeks: 2, confirmedWeeks: 1, freezerItems: null, config: false })).toEqual([
			'2 semanas, 1 de ellas confirmada en Mealie'
		]);
		expect(clearLines({ weeks: 0, confirmedWeeks: 0, freezerItems: 0, config: false })).toEqual([
			'0 semanas',
			'0 platos del congelador'
		]);
	});

	it('says what was deleted', () => {
		expect(clearedText(['weeks', 'freezer', 'config'])).toBe(
			'Datos borrados: semanas, congelador y configuración.'
		);
		expect(clearedText(['freezer'])).toBe('Datos borrados: congelador.');
		expect(formStatusText({ action: 'clear', cleared: ['weeks'] })).toBe(
			'Datos borrados: semanas.'
		);
	});
});

describe('labels in English', () => {
	const en = labelsFor('en');

	it('builds the same texts in English', () => {
		expect(en.weekHeading('2026-11-15')).toBe('Week of 15–21 November');
		expect(en.weekHeading('2026-11-29')).toBe('Week of 29 November – 5 December');
		expect(en.portionsText(1.5)).toBe('1.5 portions');
		expect(en.portionsText(1)).toBe('1 portion');
		expect(en.formStatusText({ loggedOutOthers: true })).toBe('Signed out on every other device');
		expect(en.unmetMessage({ tag: 'fish', missing: 1 })).toBe(
			'1 recipe short of fish: add more recipes in Mealie or check Recipes in Settings'
		);
		expect(en.familySummary([{ factor: 1 }, { factor: 1.3 }])).toBe(
			'2 people · eat 2.3 adult portions'
		);
		expect(en.cookingDaysSummary(0, 3)).toBe('Sunday · second on Wednesday');
		expect(
			en.eatDaysText('2026-11-15', [
				{ day: 1, meal: 'dinner' },
				{ day: 3, meal: 'dinner' }
			])
		).toBe('Monday and Wednesday');
		expect(en.varietySummary(3, 2, 1.5)).toBe(
			'No repeats for 3 weeks · favourites ×2 · repeat in the week ×1.5'
		);
		expect(en.clearLines({ weeks: 2, confirmedWeeks: 1, freezerItems: 1, config: true })).toEqual([
			'2 weeks, 1 of them confirmed in Mealie',
			'1 dish in the freezer',
			'The settings'
		]);
		expect(en.formStatusText({ cleared: ['weeks', 'config'] })).toBe(
			'Data deleted: weeks and settings.'
		);
		expect(en.shortDateText('2026-11-20', '2026-11-20')).toBe('20 Nov');
	});
});
