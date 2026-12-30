# Writing a post

Add a Markdown file to `posts/`. Its name becomes the address, so
`posts/my-first-post.md` is served at `/blog/my-first-post`. Start the file with:

```
---
title: My first post
summary: One sentence for the blog index.
published_at: 2027-01-15
tags: [agents, python]
draft: true
---
```

Remove `draft: true` to publish it. The tests fail if any post has a mistake in this block.
