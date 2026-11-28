import { addDays, currentWeekStart, isValidDate, weekdayOf } from '../core/dates';
import { getConfig } from './db/config-repo';
import { getWeek } from './db/weeks-repo';
import type { Weekday } from '../core/types';
import type { PlannerDeps } from './planner-service';

export interface WeekContext {
	weekStart: string;
	prevWeek: string;
	nextWeek: string;
	history: boolean; // starts on a day other than the main session day: read-only
}

// Right after a change of main day, the week being cooked may still start on the old day.
function defaultWeek(deps: Pick<PlannerDeps, 'db' | 'today'>, main: Weekday): string {
	const current = currentWeekStart(deps.today, main);
	if (getWeek(deps.db, current)) return current;
	for (let back = 0; back < 7; back++) {
		const start = addDays(deps.today, -back);
		if (start !== current && getWeek(deps.db, start)) return start;
	}
	return current;
}

// A stored week keeps its start after the main day changes, so old links still reach it.
export function resolveWeek(
	deps: Pick<PlannerDeps, 'db' | 'today'>,
	param: string | null
): WeekContext {
	const main = getConfig(deps.db).mainSessionDay;
	const valid =
		param !== null &&
		isValidDate(param) &&
		(weekdayOf(param) === main || getWeek(deps.db, param) !== null);
	const weekStart = valid ? param : defaultWeek(deps, main);
	const history = weekdayOf(weekStart) !== main;
	const start = currentWeekStart(weekStart, main);
	return {
		weekStart,
		prevWeek: history ? currentWeekStart(addDays(weekStart, -1), main) : addDays(weekStart, -7),
		nextWeek: addDays(start, 7),
		history
	};
}
