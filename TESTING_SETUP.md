# Browser verification (GitHub Actions)

This project includes a Playwright browser suite and a GitHub Actions workflow.

## What is checked

- The home screen loads and the main controls are enabled.
- Settings open, save a changed value to local storage, and close.
- Starting a new game opens the table and deals five cards to each player before bidding.
- The main-menu button returns to the home screen.
- Uncaught browser JavaScript errors fail the relevant tests.

## Enable the remote browser tests

Copy the contents of this project into the root of the `belot-premium` GitHub repository and commit/push them to `main`. The workflow at `.github/workflows/verify.yml` then installs Chromium on a GitHub-hosted runner and runs both the rules tests and the browser tests. The Playwright HTML report and failure traces are uploaded as workflow artifacts.

The GitHub connection available in this work session denied repository writes (HTTP 403), so the workflow could not be activated remotely from here. No repository files were changed by this session.
