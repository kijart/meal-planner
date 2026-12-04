# Security policy

## Supported versions

Only the latest release gets security fixes. The `latest` image tag follows `master`; the version tags (`:1`, `:1.2.3`) follow releases.

## Reporting a vulnerability

Report it privately through GitHub: the repository's **Security** tab → **Report a vulnerability**. Please do not open a public issue, pull request or discussion for it.

A useful report says:

- the planner version (the image tag, or the commit when built from the folder) and the Mealie version;
- how the planner is reached (home network, reverse proxy, VPN) and whether `PLANNER_PASSWORD` is set;
- the steps to reproduce it and what an attacker gains.

Reports are answered within a week. This is a project maintained in spare time, so a fix may take longer; the report stays private until a fixed release is out, and the reporter is credited unless they prefer otherwise.

## Scope

In scope: the planner itself (this repository and its published images), for example authentication and sessions, access to the Mealie token, cross-site request forgery, injection, and data from Mealie shown unescaped.

Out of scope:

- Mealie itself: report those to [Mealie](https://github.com/mealie-recipes/mealie/security).
- Setups that expose the planner to the internet without a password or without HTTPS. The planner is meant for the home network; away from home it belongs behind HTTPS (a reverse proxy) or a VPN, as the README says.
- The recipe tools in `tools/recipes/`, which run by hand on a trusted machine.
