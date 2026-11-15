import { expect, test } from '@playwright/test';
import { currentWeekStart, todayIn } from '../../src/lib/core/dates';

test('legacy Spanish paths redirect to the English ones keeping the week', async ({ page }) => {
	const week = currentWeekStart(todayIn('Europe/Madrid'));
	await page.goto(`/semana?semana=${week}`);
	await expect(page).toHaveURL(new RegExp(`/week\\?week=${week}$`));
});
