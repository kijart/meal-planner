# Changelog

## [1.1.1](https://github.com/kijart/meal-planner/compare/1.1.0...1.1.1) (2026-12-19)


### Bug Fixes

* **mealie:** give up on requests after 10 seconds and say Mealie is not responding ([b70a620](https://github.com/kijart/meal-planner/commit/b70a62036c45fc1f7cfe3e56218b49acf09d382e))
* **mealie:** tell a Mealie that does not respond from one that refuses the token ([84e207c](https://github.com/kijart/meal-planner/commit/84e207c7b026a59fe8eb3d27470f9f5ca933194d))


### Performance

* **mealie:** keep main-dish recipes in SQLite and fetch only new or edited ones ([422fe84](https://github.com/kijart/meal-planner/commit/422fe84f5bed7289ace8179caeb89877a7f5e676))

## [1.1.0](https://github.com/kijart/meal-planner/compare/1.0.0...1.1.0) (2026-12-09)


### Features

* **help:** explain how to install the planner on the phone ([ed0214e](https://github.com/kijart/meal-planner/commit/ed0214e085a879af7a24a94e0d1b719695e7737f))
* **site:** add the English landing page ([7a11518](https://github.com/kijart/meal-planner/commit/7a11518c6cd94c5ad52e261e24347bac507f578a))
* **site:** add the Spanish landing page ([76aa850](https://github.com/kijart/meal-planner/commit/76aa8501b563be81b1ca8cff2482de5fc33a6f07))


### Bug Fixes

* **db:** close the database when the planner shuts down ([efdfaf6](https://github.com/kijart/meal-planner/commit/efdfaf6eebc1fc520ff179a6f76fee5cc49bf71f))
* **site:** follow the page theme in the browser bar, enlarge screenshots on phones and harden the local server ([e7c973c](https://github.com/kijart/meal-planner/commit/e7c973c44e92d54c1a87384da91884cc7aec389a))
* **site:** give the Spanish call to action a descriptive text and type the close button ([faaa120](https://github.com/kijart/meal-planner/commit/faaa120caedd1c72d6364bf3008a905b72ed717e))
* stop leftover screenshot servers and drop configure-pages from the Pages build ([2fa9bae](https://github.com/kijart/meal-planner/commit/2fa9bae3954345c18f941c6a7e89cdd407b50227))
