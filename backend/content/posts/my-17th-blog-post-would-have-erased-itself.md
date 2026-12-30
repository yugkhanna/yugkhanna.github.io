---
title: My 17th blog post would have erased itself
summary: Sixteen lamps light sixteen tiles. Plug in one more and the first goes dark. How The Stack was designed and built.
answer: Draw every plate on one hidden surface, then copy the picture out.
published_at: 2026-12-30
topic: software
program: lamps
tags: [stack, website, site, design, webgl, canvas, plate, block, browser]
suggestion:
  label: This site
  question: How was this website built?
---

Picture this blog a year or two from now. Sixteen posts, each with its own little machine running beside it. I publish number 17, open the page, and the newest post is an empty white box.

```figure
blog-without-its-newest-post
Two builds of this blog's real page, filled with 17 made-up posts. In the first, post 17 is a blank box. In the second, its plate is there. The only difference is how the plates are drawn.
```

There is no error on the page. Nothing in post 17 is wrong. The first sixteen posts used up something the browser hands out in small amounts, and nobody was counting.

It never happened here, because the site was built around that limit. But the limit makes no sense until you know what the plates are and why there are so many of them. So let's build the site from its smallest part and then break it.

## Start with a block

Everything you see on this site is made of one thing: a block. A block shows one value. The larger the value, the taller the block. When a program is working on that value right now, the block takes on colour.

```figure
one-block
A single block on a small base. The first slider sets its value, which is its height. The second says how busy it is, which is its colour.
```

That is the whole alphabet: height is a value, colour is attention. The site is meant to show how software thinks, and software thinks in values that change. A block is about the smallest honest picture of that. You can read it without a legend, and it doesn't care whether the value is a temperature, a test result or a word's importance.

## Fill a canvas

One block says little, so put 576 of them on a board, 24 along each side. That board is a plate, and **every post gets exactly one**. A post is an idea, and its plate is that idea running.

The board never changes. Only the program does.

```figure
one-board
One board of 24 by 24 blocks. It can run a maze with an agent in it, a wave, or a queue that winds back and forth. Shape your own has three sliders for the rings, height and speed of a ripple.
```

The code under the plate is the heart of each program, trimmed to a few lines. None of them know anything about 3D. A program fills in two grids, heights and glows, and stops there. It has no idea there is a camera.

This is the rule that holds the design together, because it does two jobs. For the reader, every post starts from the same board, so you learn to read it once. For the code, a new post needs one small file and no new drawing.

What moves is real, too. The maze on this site isn't a recording of a search. It is a search, running in your browser as you read.

## Stack them in time

A blog is a pile. New things land on top and rest on whatever came before. So the plates are stacked, and depth means time: deeper is older.

```figure
layers-in-time
A made-up stack, with the newest plate on top and a list of its months beside it. Write a post and a plate lands on top. Let a month pass and only a mark is added. At the very bottom is 2018.
```

The quiet months count. On the [blog page](/blog) a thread runs down through the plates, and a month without a post leaves a small mark on it. Most blogs hide their gaps. A gap is information, and a stack that skipped it would be lying about its own depth.

At the bottom is bedrock: my old website, from 28 December 2018. Everything here is built on top of that.

## Ask it something

A pile is a poor way to find anything, so the stack needed a way in. On the home page you can ask it a question. The question becomes a light that falls through the layers. Each layer brightens by how well it matches, and the best one slides out with an answer.

```figure
falling-question
Four made-up posts in a stack. Each question is compared with the words of every post, and the bars show how well each one matched. The best match lights up and slides out.
```

There is no AI model behind this. It compares words, and the scores you see come from a cut-down version of the same rule the home page uses.

AI agents use the same door. The site offers its question box as a tool through WebMCP, a new way for web pages to hand tools to an agent in the browser. When an agent asks on the home page, the same light falls and you can watch it work.

## The design meets the browser

Now count the plates. One per post, forever. That is lovely as an idea, and it is a problem for the browser.

A plate is drawn with WebGL, which lets a page use the graphics card. To use it, a canvas opens a *surface*: a private connection, with memory of its own. The obvious way to build this site is to let every plate open its own surface. It works on the first day. It works with ten posts.

Then you meet the limit.

```figure
surface-limit-chart
Plates that went dark, measured in Chromium with 1 to 32 plates on a page. With a surface each, none are dark up to 16 plates, then one more goes dark for every plate added. With one shared surface, none ever do.
```

Chromium keeps 16 surfaces open per page. Ask for one more and you get it, but the oldest one is closed to make room. The test redrew the oldest plate just before opening the seventeenth, and it was closed all the same.

Here is the cruel part. This blog lists the newest post first, so the newest post's plate is the first to open. **The oldest surface on the page belongs to the newest post.** Post 17 would open first, and the plate of post 1, far down at the bottom, would switch it off.

You don't have to take my word for it. This runs in your browser, with real surfaces.

```figure
break-the-blog
Choose how many plates to draw, from 1 to 32, and whether each gets a surface or all share one. The experiment draws them for about a second and counts the ones your browser switched off. Your number may not be 16.
```

If you are reading this with an AI agent in a browser that supports WebMCP, it can run the experiment as well. While this post is open, the site offers one extra tool, `run_plate_experiment`. Ask your agent to find the largest number of plates your browser can keep lit, and watch it try.

## One lamp for every room

The way out is to stop giving every room its own lamp, and carry one lamp from room to room.

This site opens a single surface and never puts it on the page. For each plate, it draws there, copies the finished picture to an ordinary canvas, wipes the surface and moves on.

```figure
one-frame
One frame in five steps: the program runs a step, its values become a list of 577 boxes, the hidden surface draws the list, the picture is copied to the page, and the surface is used again for the next plate. The numbers in the second step are the real ones.
```

You are looking at the result right now. The plate at the top of this post and every 3D picture in it came off the same hidden surface. While the experiment above runs, that surface is handed back to the browser, so that the test can't switch off the site it is running on.

Nothing about the design had to bend. A plate still looks and behaves as if it has the graphics card to itself.

## What it cost

Copying isn't free. So the same plates were timed three ways: a surface each, one shared surface, and the plain 2D canvas the site falls back to when there is no WebGL.

```figure
cost-chart
Time for 16 plates, in milliseconds. Opening them takes 93.1 with a surface each, 33.0 with a shared one and 39.5 on a plain canvas. Drawing them all once takes 75.9, 82.5 and 64.6.
```

With 16 plates, sharing makes each frame about 9% slower, and opening the page almost three times faster. That is a good trade when the other choice ends in a blank post.

Read those numbers with care. They come from a cloud machine with no graphics card, where the processor does all the work. That is also why the plain canvas wins a round. Compare the bars with each other, and don't expect the same times on your laptop. The limit of 16 is Chromium's too. Safari and Firefox haven't been tested.

Three smaller decisions keep the cost down:

- **One instruction per plate.** All 577 boxes go to the graphics card in one list and are drawn at once, instead of one by one.
- **Nothing is drawn off the screen.** A plate you can't see stands still.
- **There is a plan for failure.** If WebGL is missing, or the browser takes it away, the same boxes are drawn on a plain canvas as a still picture, with a button to play it.

The [experiment and its results](https://github.com/yugkhanna/yugkhanna.github.io/tree/dev/frontend/experiments/webgl-limit) are in the site's repository.

## One cohesive thing

This is what each part means, now that you have met them all:

| What you see | What it means |
| --- | --- |
| A block | One value. Taller is more. |
| Colour | Where the program is working. The colour is the post's topic. |
| A plate | One post, with its idea running. |
| Movement | The idea computed as you watch, not a video of it. |
| Depth | Time. Deeper is older. |
| A mark on the thread | A month I wrote nothing. |
| Bedrock | My website from 2018. |
| A falling light | A question, from you or your agent. |

There is one camera angle, one light and one set of shading rules for all of it. That began as a design choice, so that a maze and a wave would look like parts of the same object. It turned out to be the engineering answer as well. One hidden surface can draw every plate *because* every plate is the same list of boxes, seen from the same place, under the same light. If each post had its own style of picture, there would be nothing to share.

I should say who did the work. AI agents designed, wrote and tested this site, and this article's experiment, under my direction. I chose the design, and I decide what ships.

So here is the site as it stands, with this post as its newest layer. The programs below it are written and waiting for their posts.

```figure
whole-stack
A stack of five plates. The top one is this post's, lit, with its row of lamps. The four below are other programs, faded until they have something to say.
```

Sixteen more to go. The seventeenth will be fine.
