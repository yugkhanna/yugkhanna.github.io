# Working in this repository

The README covers the layout, commands, branches and deployment.

## Before a pull request merges into `dev`

Every pull request needs all of these, including small ones and Dependabot's:

1. **Tests:** CI is green.
2. **Code review:** review the full diff for bugs (in Claude Code, `/code-review`). Fix what
   is real.
3. **Security review:** review the full diff for security problems (`/security-review`). Fix
   what is real.
4. **Scans:** the secret scan, CodeQL and the dependency review are green. Never silence a
   finding to get a green check. If a secret was ever committed, tell Yug to revoke it.
   Deleting it from the code is not enough.

Record both reviews in the pull request's description, one line each, for the newest commit:

```
Code review of 1a2b3c4: one bug found and fixed, dates were off by a day.
Security review of 1a2b3c4: nothing found.
```

The "Reviews recorded" check looks for those lines. A new commit needs both reviews again, at
least of what changed. Never write a line for a review that was not done.

## Releases

Only Yug approves and merges the pull request from `dev` into `master`.
