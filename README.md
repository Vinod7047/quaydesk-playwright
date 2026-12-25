# Quaydesk: a Playwright test framework with an app to test

[![Tests](https://github.com/Vinod7047/quaydesk-playwright/actions/workflows/tests.yml/badge.svg)](https://github.com/Vinod7047/quaydesk-playwright/actions/workflows/tests.yml)

**[Live demo](https://quaydesk-playwright.vercel.app)** · **[Latest test report](https://vinod7047.github.io/quaydesk-playwright/)**

Quaydesk is the pass office of Port Aldermoor, a port that does not exist. Employers, agents and individuals apply for, renew, hold and cancel the passes people need to work there. Port officers review the applications.

This is my personal project for learning and practising Playwright with TypeScript. It draws on my background in testing multi-step enterprise workflows. The app, its rules, its names and its data are all invented.

## Run it

You need Node.js 22.13 or newer.

```bash
npm install
npx playwright install
npm test
npm run report
```

Playwright starts the app by itself. To click around, run `npm start` and open http://localhost:3000. The sign-in page lists the demo accounts.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the API, Chromium, mobile and Cucumber tests |
| `npm run test:smoke` | Runs only the tests tagged `@smoke` |
| `npm run test:api` or `test:ui` or `test:bdd` | Runs one group |
| `npm run test:all-browsers` | Adds smoke tests in Firefox and WebKit |
| `npx playwright test --project=chromium --ui` | Opens Playwright's UI mode, the best way to explore the tests |
| `npm run lint` and `npm run typecheck` | Check the code without running it |

## What is tested

| Area | Examples | Where |
| --- | --- | --- |
| Full workflow | Apply, pay in an iframe, approve in a second browser window | `tests/ui/new-pass.spec.ts` |
| Existing passes | Late renewal fee, cancel, hold, PDF download | `tests/ui/existing-pass.spec.ts` |
| API | Access rules, validation limits, fee tables | `tests/api` |
| Database | SQL checks that the right rows were saved | `tests/api/lifecycle.spec.ts` |
| Failures | Server errors, slow payments, declined cards | `tests/ui/pass-list.spec.ts`, `application.spec.ts` |
| Time | Idle sign-out, using a fake clock | `tests/ui/login.spec.ts` |
| Accessibility | axe scans and keyboard use | `tests/ui/accessibility.spec.ts` |
| Business scenarios | Gherkin feature file | `tests/bdd` |

## Testing skills in this project

| Skill | Where to look |
| --- | --- |
| Page Object Model | `tests/pages` |
| End-to-end workflows with several user roles | `tests/ui/new-pass.spec.ts` |
| BDD with Cucumber and Gherkin | `tests/bdd` |
| Data-driven testing from a spreadsheet-style file | `tests/data`, `tests/api/fees.spec.ts` |
| REST API testing in code | `tests/api` |
| REST API testing in Postman | `postman` |
| Test data created through backend calls | `createAccount` in `tests/support/fixtures.ts` |
| SQL checks on saved data | `tests/api/lifecycle.spec.ts` |
| Smoke and full regression runs | `@smoke` tag, `npm test` |
| Cross-browser and mobile-size testing | `playwright.config.ts` |
| Pipelines in Jenkins and GitHub Actions | `Jenkinsfile`, `.github/workflows` |

## How it is organised

```
app.js, server/, public/   The app: Express, SQLite and plain JavaScript
tests/support/             Fixtures, test data, API client, database reader
tests/pages/               Page objects
tests/ui, api, bdd         The tests
tests/data/                Expected fees as a CSV file
tests/live/                Read-only checks for a deployed copy
postman/                   The API checks as a Postman collection
```

## Design choices

- **Every test makes its own account.** The `createAccount` fixture calls an endpoint that exists only while testing. No test depends on another, so they all run in parallel and in any order.
- **Set up through the API, check through the UI.** A test about refunds starts from an application that is already paid. Only one test clicks through the whole journey.
- **No fixed waits.** Playwright waits for elements by itself, and `expect` retries until the page is right or time runs out.
- **Locators use what people see**, such as labels, roles and button names. They survive redesigns and catch missing labels.
- **Cucumber only where it helps.** One feature file covers rules that business people care about. Everything else is plain Playwright, which is quicker to read and debug.

## Continuous integration

GitHub Actions runs lint, type checks and the tests on every push. Two machines share the tests, then their results are merged into one HTML report and published to GitHub Pages. A failed test includes a trace: a recording of every step, with page snapshots and network calls.

The `Jenkinsfile` runs the same tests in Playwright's Docker image. It offers a smoke or regression run, starts a regression run each weekday night, and publishes the results. Jenkins needs the Docker Pipeline and JUnit plugins.

## Postman

Import `postman/quaydesk.postman_collection.json` into Postman and set `baseUrl`. To run it from the command line, start the app with `npm start`, then in another terminal:

```bash
npx newman run postman/quaydesk.postman_collection.json
```

## The live demo

The app deploys to Vercel with no build step. Its database lives in memory there, so data goes back to the starting set whenever Vercel restarts the app, and it can differ if Vercel runs more than one copy. That is fine for a demo and keeps it free. A real service would use a hosted database.

After each deployment, a GitHub Actions job runs `tests/live` against the public site. To run those checks yourself:

```bash
# macOS and Linux
LIVE_URL=https://quaydesk-playwright.vercel.app npm run test:live
# Windows PowerShell
$env:LIVE_URL="https://quaydesk-playwright.vercel.app"; npm run test:live
```

## Not covered

There are no load tests or screenshot comparison tests. Payments are simulated and accept only two demo card numbers.
