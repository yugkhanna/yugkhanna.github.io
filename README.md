# Yug Khanna's personal website

A React front end and a FastAPI back end, deployed together on Vercel. The design is called The
Stack: every blog post is a plate that runs a small program about its idea, and deeper is older.

## Layout

| Path                   | What it holds                                                       |
| ---------------------- | ------------------------------------------------------------------- |
| `frontend/`            | React and TypeScript, built with Vite                               |
| `frontend/src/stack/`  | The plates: the programs on them, and how they are drawn            |
| `frontend/src/figures/` | The live visuals inside articles                                   |
| `frontend/src/theme/`  | The four colour themes. New visitors see Harbour                    |
| `frontend/src/webmcp/` | The tools AI agents can use on the site, through WebMCP             |
| `backend/`             | FastAPI, serving everything under `/api/`                           |
| `backend/app/agent/`   | The AI: the agent behind "Ask the stack", and the call notes        |
| `backend/content/`     | Posts and the home page's words. [How to change them](backend/content/README.md) |
| `frontend/experiments/` | Tests behind an article's numbers, and their results              |
| `reachlock/`           | A lock for what an agent's tools can reach, from an article. [How it works](reachlock/README.md) |
| `e2e/`                 | Browser tests that run the front end and back end together          |
| `vercel.json`          | Sends `/api/` to the back end and everything else to the front end  |

## Run it

You need [uv](https://docs.astral.sh/uv/) and Node 22.22.2 or later.

```bash
make install
make dev      # site on http://localhost:5173, API docs on http://localhost:8000/api/docs
make check    # lint, type checks and every test
```

The browser tests need Chromium once: `cd e2e && npx playwright install chromium`.

## Placeholders

Text in `[square brackets]` shows on your machine (`make dev` sets
`SHOW_PLACEHOLDERS=1`) and on Vercel previews. The live site leaves them out.

## Branches

1. Branch from `dev` and open a pull request back into `dev`.
2. GitHub Actions keeps a "Release dev to master" pull request open. When `dev` is stable,
   approve and merge it.

`master` only accepts pull requests that Yug approved and whose tests passed. New commits on
`dev` cancel an earlier approval.

`dev` only accepts pull requests that pass the tests and scans, and that record a code review
and a security review. [CLAUDE.md](CLAUDE.md) describes that standard.

The rules for both branches are in `.github/rulesets/`. GitHub doesn't read those files, so
import them again in the repository's settings after a change.

CI runs linting, type checks, unit, integration and browser tests on every pull request
into `dev` and on every push to `dev` and `master`. So do a secret scan with gitleaks, code
scanning with CodeQL and a scan for vulnerable dependencies.

## Deployment

GitHub Actions deploys to Vercel only after every test passes:

| Event                   | Result                                                                       |
| ----------------------- | ---------------------------------------------------------------------------- |
| Pull request into `dev` | A private preview, linked from the pull request                              |
| Push to `dev`           | https://yugkhanna-dev.vercel.app (private), and a GitHub notification to Yug |
| Push to `master`        | https://yugkhanna.vercel.app, then a check that the page and API answer      |

No Vercel token is stored in GitHub. Vercel trusts this repository's workflows through a
[Vercel CLI policy](https://vercel.com/docs/cli/oidc), limited to the `yugkhanna` project.
To undo a bad release, use Instant Rollback in Vercel.

## Messages from visitors

"Send a message", on the home and consulting pages, opens the visitor's email app until the back end has a
`RESEND_API_KEY`. With one, visitors send from the page, and [Resend](https://resend.com) emails the
address behind the site's Email link. Create the Resend account with that same address, because
without a domain set up in Resend it only delivers to the account's owner. To use your own domain,
set `MESSAGES_FROM`, such as `Your website <hello@example.com>`. Nothing is stored on the site.

The back end limits how many messages it accepts. Before you set the key for Production, also add a
rate limit for `/api/messages` in Vercel's firewall.

## Features behind flags

Two features need an AI model. No provider has been chosen, so both are off everywhere:

| Flag                  | What it turns on                                                              |
| --------------------- | ----------------------------------------------------------------------------- |
| `FEATURE_AGENT=1`     | "Ask the stack" runs an agent, and each of its steps shows on the plates      |
| `FEATURE_CALL_PREP=1` | "Prepare for our call" turns a problem into notes to take to the booking page |

These are environment variables of the back end. In Vercel, set one for Preview or Production and
deploy again. While a flag is off, its endpoint answers 404 and the page doesn't mention it.

`backend/app/agent/model.py` says what a provider has to do. Until `get_model` returns one, visitors
see saved runs, and otherwise get the word search and write their own notes. Before turning a flag
on for the live site, limit the rate of requests to `/api/agent/` and cap what the provider can
charge.

## WebMCP

Agents get five tools: `ask_the_stack`, `list_posts`, `read_post`, `about_yug` and `open_page`.
Asking goes through `/api/ask`, the same as the question box on the home page. With
`FEATURE_CALL_PREP` on there is also `prepare_call`. An article can add
a tool of its own while it is open, such as `run_plate_experiment` in
`frontend/src/figures/BreakTheBlog.tsx`.

Chrome offers WebMCP as an origin trial, so visitors' browsers need a trial token on the
site before agents can see the tools. The API is still changing. Its
[change list](https://developer.chrome.com/docs/ai/webmcp/updates) is worth checking before
editing `frontend/src/webmcp/`. Browsers without WebMCP ignore the tools.
