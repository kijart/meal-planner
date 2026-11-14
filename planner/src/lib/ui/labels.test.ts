import { describe, expect, it } from 'vitest';
import { TAG_LABELS, unmetMessage, weekHeading } from './labels';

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
});
