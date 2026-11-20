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
	// Internal names became English; the Mealie tags are chosen per household from now on.
	`
	UPDATE config SET json = json_set(
		replace(replace(replace(replace(replace(replace(replace(replace(json,
			'"pescado-azul"', '"oily-fish"'), '"carne-blanca"', '"white-meat"'),
			'"apto-bebe"', '"baby-safe"'), '"bajo-en-sal"', '"low-salt"'),
			'"legumbre"', '"legumes"'), '"pescado"', '"fish"'), '"huevo"', '"eggs"'), '"carne"', '"meat"'),
		'$.mealie',
		json('{"mainCategory":null,"tags":{"legumes":null,"fish":null,"oily-fish":null,"eggs":null,"meat":null,"white-meat":null,"baby-safe":null,"low-salt":null}}')
	);
	UPDATE weeks SET plan_json =
		replace(replace(replace(replace(replace(replace(plan_json,
			'"pescado-azul"', '"oily-fish"'), '"carne-blanca"', '"white-meat"'),
			'"legumbre"', '"legumes"'), '"pescado"', '"fish"'), '"huevo"', '"eggs"'), '"carne"', '"meat"');
	`
];
