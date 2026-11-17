// Ordered schema migrations. Index i upgrades PRAGMA user_version i → i + 1. Append only.
export const migrations: string[] = [
	`
	CREATE TABLE config (
		id INTEGER PRIMARY KEY CHECK (id = 1),
		json TEXT NOT NULL
	);
	CREATE TABLE weeks (
		week_start TEXT PRIMARY KEY,
		plan_json TEXT NOT NULL,
		cook_double_json TEXT NOT NULL,
		mealie_json TEXT,
		confirmed_at TEXT
	);
	CREATE TABLE freezer_items (
		id INTEGER PRIMARY KEY,
		recipe_id TEXT NOT NULL,
		recipe_name TEXT NOT NULL,
		portions REAL NOT NULL,
		frozen_on TEXT NOT NULL,
		best_before TEXT NOT NULL,
		reserved_week TEXT,
		reserved_day INTEGER,
		reserved_meal TEXT,
		created_by_week TEXT
	);
	CREATE INDEX freezer_items_reserved_week ON freezer_items (reserved_week);
	CREATE INDEX freezer_items_created_by_week ON freezer_items (created_by_week);
	`,
	// Weeks stored before planned meals existed keep the second session day configured back then.
	`
	UPDATE weeks SET plan_json = json_set(
		plan_json,
		'$.secondSessionDay',
		COALESCE((SELECT json_extract(json, '$.midweekSessionDay') FROM config WHERE id = 1), 3)
	)
	WHERE json_extract(plan_json, '$.meals') IS NULL;
	`
];
