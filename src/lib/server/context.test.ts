import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

const dir = mkdtempSync(join(tmpdir(), 'planner-context-'));
vi.mock('./app-env', () => ({ getEnv: () => ({ DATA_DIR: dir }) }));

const { closeDb, getDb } = await import('./context');

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('closeDb', () => {
	it('closes the database and folds the WAL file back into it', () => {
		getDb().exec('CREATE TABLE t (x)');
		expect(existsSync(join(dir, 'planner.db-wal'))).toBe(true);

		closeDb();

		expect(existsSync(join(dir, 'planner.db-wal'))).toBe(false);
	});

	it('opens the database again on the next use', () => {
		const db = getDb();
		closeDb();
		expect(db.isOpen).toBe(false);
		expect(getDb().isOpen).toBe(true);
		closeDb();
	});

	it('does nothing when the database is not open', () => {
		expect(() => closeDb()).not.toThrow();
	});
});
