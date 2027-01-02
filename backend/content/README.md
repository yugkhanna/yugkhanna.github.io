# Writing a post

Add a Markdown file to `posts/`. Its name becomes the address, so
`posts/my-first-post.md` is served at `/blog/my-first-post`. Start the file with:

```
---
title: My first post
summary: One sentence for the blog page. Say what the plate is doing.
answer: The post in one short line.
published_at: 2027-01-15
topic: agents
program: ask
tags: [agents, safety, permission]
draft: true
---
```

- `topic` sets the colour: `agents`, `models` or `software`.
- `program` is the small animation on the post's plate: `agents`, `ask`, `attention`, `cache`,
  `call`, `curve`, `eval`, `lamps`, `life`, `python`, `reach`, `rush`, `small`, `sort`, `test` or `waves`. To write a
  new one, see `frontend/src/stack/programs/`.
- `answer` is what "Ask the stack" replies with. It finds a post by its title, its `tags` and then
  its text, so add the words people would use in a question.
- `suggestion`, with a `label` and a `question`, offers a question as a button on the home page.
  The three newest are shown.
- Start headings inside the post at `##`.

- To place a live visual, add a fenced block marked `figure`, with the visual's name on the first
  line and a caption below it. Say in the caption what the visual shows, because agents and people
  who can't see it only get the words. The visuals are in `frontend/src/figures/`.

Remove `draft: true` to publish it. The tests fail if any post has a mistake in this block.

# Saving an agent's run

While `FEATURE_AGENT` is on, a question that the site suggests is best answered by a saved run,
which costs nothing to show.
Once the question works on the `dev` site, save a real run from `backend/`:

```bash
uv run python -m scripts.record_run https://yugkhanna-dev.vercel.app "The question?" a-name
```

It lands in `runs/`. Read the answer before you commit it, and never edit one by hand: the site
says that it is a real run.

# Changing the home page

Edit `profile.yaml` for the summary about you, the booking link and the footer links. The summary can
hold links, written `[words](https://example.com)` or `[words](/consulting)`. Anything else in
`[square brackets]` is left out of the live site.
