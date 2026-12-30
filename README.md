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
| `backend/content/`     | Posts and the home page's words. [How to change them](backend/content/README.md) |
| `frontend/experiments/` | Tests behind an article's numbers, and their results              |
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

Sample posts and text in `[square brackets]` show on your machine (`make dev` sets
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

## WebMCP

Agents get five tools: `ask_the_stack`, `list_posts`, `read_post`, `about_yug` and `open_page`.
Asking goes through `/api/ask`, the same as the question box on the home page. An article can add
a tool of its own while it is open, such as `run_plate_experiment` in
`frontend/src/figures/BreakTheBlog.tsx`.

Chrome offers WebMCP as an origin trial, so visitors' browsers need a trial token on the
site before agents can see the tools. The API is still changing. Its
[change list](https://developer.chrome.com/docs/ai/webmcp/updates) is worth checking before
editing `frontend/src/webmcp/`. Browsers without WebMCP ignore the tools.
