import { describe, expect, it } from 'vitest';
import {
	forecastLineText,
	portionsText,
	sessionHeading,
	TAG_LABELS,
	unmetMessage,
	weekHeading
} from './labels';

describe('labels', () => {
	it('formats the week heading within one month', () => {
		expect(weekHeading('2026-11-15')).toBe('Semana del 15 al 21 de noviembre');
	});

	it('formats the week heading across months and years', () => {
		expect(weekHeading('2026-11-29')).toBe('Semana del 29 de noviembre al 5 de diciembre');
		expect(weekHeading('2026-12-27')).toBe('Semana del 27 de diciembre al 2 de enero');
	});

	it('labels every protein tag in Spanish', () => {
		expect(TAG_LABELS).toEqual({
			legumbre: 'Legumbre',
			pescado: 'Pescado',
			'pescado-azul': 'Pescado azul',
			huevo: 'Huevo',
			carne: 'Carne',
			'carne-blanca': 'Carne blanca'
		});
	});

	it('explains an unmet quota', () => {
		expect(unmetMessage({ tag: 'pescado-azul', missing: 2 })).toBe(
			'Faltan 2 recetas de pescado azul: añade más recetas en Mealie'
		);
	});

	it('formats session headings, portions and forecast lines', () => {
		expect(sessionHeading('2026-11-15', 0)).toBe('Domingo 15/11');
		expect(sessionHeading('2026-11-15', 3)).toBe('Miércoles 18/11');
		expect(portionsText(6.2)).toBe('6,2 raciones');
		expect(forecastLineText({ food: 'lentejas', unit: 'g', quantity: 300 })).toBe('300 g lentejas');
		expect(forecastLineText({ food: 'zanahoria', unit: null, quantity: 1.5 })).toBe(
			'1,5 zanahoria'
		);
		expect(forecastLineText({ food: 'sal', unit: null, quantity: null })).toBe('al gusto sal');
	});
});
