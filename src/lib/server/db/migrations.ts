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
	// Gave weeks stored before planned meals their second session day; applied, kept for positions.
	`SELECT 1;`,
	// Weeks keep freezer item ids after the freezer is emptied: a new item must never reuse one.
	`
	CREATE TABLE freezer_items_new (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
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
	INSERT INTO freezer_items_new SELECT * FROM freezer_items;
	DROP TABLE freezer_items;
	ALTER TABLE freezer_items_new RENAME TO freezer_items;
	CREATE INDEX freezer_items_reserved_week ON freezer_items (reserved_week);
	CREATE INDEX freezer_items_created_by_week ON freezer_items (created_by_week);
	`,
	// Gave the language to configs of the Spanish-only planner; applied, kept so positions stay put.
	`SELECT 1;`,
	// Renamed internal names to English and added the Mealie map; applied, kept so positions stay put.
	`SELECT 1;`,
	// Set batch cooking on the config and weeks stored before cooking modes; applied, kept for positions.
	`SELECT 1;`,
	`CREATE TABLE secrets (name TEXT PRIMARY KEY, value BLOB NOT NULL);`,
	`CREATE TABLE recipe_cache (id TEXT PRIMARY KEY, updated_at TEXT NOT NULL, json TEXT NOT NULL);`
];
