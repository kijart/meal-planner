import { labelsFor, type Labels } from '../ui/labels';
import { plannerDeps } from './context';
import { getConfig } from './db/config-repo';

/** Texts in the household language, for messages built on the server. */
export const householdLabels = (): Labels => labelsFor(getConfig(plannerDeps().db).language);
