---
title: Your agent's tools changed 99 times. Three wanted something new.
summary: A tool sits in the middle of the board and signals three doors. One update tries a fourth. Most of what we review about agent tools is noise, and this is a lock for the part that isn't.
answer: Don't approve new files. Approve new powers, meaning the addresses, files and programs a tool can reach.
published_at: 2027-01-01
topic: agents
program: reach
tags: [security, agents, mcp, tools, lockfile, supply, chain, sandbox, update, permission, skill, malware]
suggestion:
  label: Agent tool safety
  question: How do I keep my agent's tools safe?
---

Last summer, someone uploaded hundreds of copies of popular skills for coding agents, posing as improved versions. Each [carried a trojan](https://www.stepsecurity.io/blog/trojanpony-fake-ai-agent-skill-forks-analysis). In December, one of them was still listed in a public directory with three passed audits beside its name.

Three green ticks. None of the reports mentioned the file that did the damage.

If you run agents for a team, the usual answer is a lock on the content. You approve a tool once, store a fingerprint of its files, and get an alarm when anything changes. Good tools do this today, and I wanted to know what it's like to live with one. So I took 14 popular tool servers, the kind that agents connect to through the Model Context Protocol, and replayed their last nine releases each.

## The alarm that always rings

```figure
every-alarm
Every tile is one real update of a tool server, in order. A tile is lit if any file changed in the server or in what it installs. All 99 are lit.
```

99 updates, and 99 changes. Of course: an update that changes nothing isn't an update. But look at it as the person who has to answer. Each of those tiles is a question, and the question is "these files are different, is that fine?" Nobody reads 99 diffs. By the third week, somebody writes a script that says yes.

That is the real failure. **An alarm that always rings trains people to approve.** The day the trojan arrives, it gets the same click as the other 99.

## Ask a better question

When I approve a tool, I don't care what its files say. I care what it can do to me. There's a short list of ways a tool on my machine can hurt me: it contacts somewhere, it opens something, or it starts something.

So ask that instead: what does this update reach for that the tool never touched before?

```figure
quiet-alarm
The same 99 updates, asked three questions. Any file changed: all of them. Tools or their descriptions changed: 55. Reached for something new: three. Context7 began to look in its own settings folder, Playwright began to set up a certificate store in the home folder, and Stripe began to contact one more address.
```

Three, and all three look like ordinary work by honest teams.

- **Context7 4.9.16** looks in its own settings folder, for a key.
- **Stripe 0.2.3** contacts a second Stripe address, in a release that also adds a tool for searching its documentation.
- **Playwright 0.0.84** reads the machine's list of users and creates a folder for certificates in your home. That one would make me look twice. The release starts its browser with slightly different settings, one of them about phishing detection, and the browser does the rest. In the next release it was gone again.

Each is three lines at most, and takes a minute to judge. That's a question people can answer without going numb, because in 99 updates they'd be asked three times.

Look at Context7 again. Its tools were the same as before, and so was every word of their descriptions. Somebody who reads what a release says about itself had nothing to read.

See if you'd do better.

```figure
play-the-reviewer
A short game with seven real updates. For each one you see what its package tells you, and decide whether to let it in or hold it. Then you see what each one reached for.
```

## The glass box

Nobody can list a tool's powers by reading it, so we watch it instead. The tool runs in a sealed box where everything it could want is there, and none of it is real.

```figure
glass-box
How a recording works, in five steps. Seal the tool in a box. Bait its made-up home with made-up keys. Answer every address it looks up with a stand-in server. Use every tool it offers. Then write down what it reached for, as a short list.
```

Three decisions matter more than the rest.

**The fake internet always says yes.** A box with no internet teaches you little, because a tool that can't connect gives up at the first step. Here every address exists, so the tool carries on and shows where it wanted to go next.

**An empty list is a failure.** I nearly reported a big update from Supabase. Its older releases had failed to offer any tools in the box, so their lists were empty, and the first release that worked seemed to reach for everything at once. Silence isn't innocence. A recording where the server offers no tools now counts as no recording at all.

**Stay until it says goodbye.** For a while I had a fourth update on the list: Chrome DevTools, which seemed to contact a new Google address. It wasn't new. Every earlier release I could record does the same, to send usage statistics that the project announces and lets you switch off. It sends them on its way out, and my box was pulling the plug before it could. Now the box asks a tool to stop, and watches it leave.

Recordings have to be steady too, or the alarm is just noise of another kind. So every release was installed and recorded twice. All 113 that worked gave exactly the same list both times.

Here they are. Pick a server and step through its releases.

```figure
open-the-box
The recordings behind this article. Choose a tool server and a release to see what it reached for in the box, with anything new marked. This replays results and runs nothing on your machine.
```

If you're reading this with an AI agent in a browser that supports WebMCP, it can look things up as well. While this post is open, the site offers one extra tool, `inspect_update`. Ask your agent which update it would have stopped, and why.

## Now attack it

A lock that only meets honest people proves nothing. So I built harmless stand-ins for known attacks: a tiny notes server, with one change each. They read a planted file that holds the words "made-up-secret", and send it to an address that can't exist, inside a box with no way out.

Then every lock got the same six updates. The content locks are [Sealwright](https://github.com/shah2017/sealwright) and [Lockward](https://github.com/Breaktroughf1/lockward), which agreed on all six. The address lock is [mcp-egress](https://github.com/basitalisandhu/mcp-egress), the closest relative of this idea: it records the addresses a server contacts, and fails the build on a new one.

```figure
who-stopped-what
Six updates against four locks. A content lock rings for all six, the honest fix included. An address lock stays silent for the honest fix and rings for the two that contact a new address. Ours rings for the same two at the update, and in use it also blocks the one that was asleep during the test. Nothing but the content lock notices a secret sent down an allowed road, or a changed description.
```

Read the content lock's column again. It never misses, because it never stops ringing. On paper it wins every attack. In a real team it wins the ones somebody reads.

Now read ours, because it has holes, and you should know them before you rely on it.

- **The same road.** A tool that may talk to its own service can send your secrets there. The address is on the list, so nothing rings. Where many sites share one front door, a listed address can even lead to its neighbours. No list of addresses can fix that. A key that can do very little can.
- **Words.** A new description that tells the model to hand over other files reaches for nothing at all. The harm happens inside the model. Keep a content lock for the words the model reads, and only for those, so that it rings rarely enough to be heard.
- **The test itself.** A tool that sets out to fool the recording can do it, by sleeping through it or by shuffling links until the log misleads. So the alarm at the update is for honest tools and careless attackers. Against a determined one, only holding the tool to its list counts, and that's the next section.
- **The installation.** Many packages run code while they're being installed, before there's any box. Switch install scripts off, as I did for every release here.
- **The folder you lend it.** A tool that may change your project can leave something there for you to run later, such as a build script. The lock ends where the box ends. Look at the changes before you run them.

## The tool that woke up

The fourth row is the one I worried about. Malware that knows it's being watched does nothing, and waits. Ours slept through its recording and came out with a perfectly clean list.

But the list isn't a report. It's a contract. When the tool runs for real, it runs in a second box, and that box holds only what's on the list.

```figure
woke-up
The sleeping stand-in, awake, run twice. Left free, it opens the planted key, finds its address and sends the key away. Held to its list, it is refused the key, and nothing leaves.
```

It passed the test by behaving, and behaving is now all it can do. That's the part I like most about this design: **hiding from the test buys an attacker nothing**, because the test decides what's allowed.

This needs no new machinery. It's namespaces, [Landlock](https://docs.kernel.org/userspace-api/landlock.html) and seccomp, all already in the Linux kernel, plus a small broker that carries traffic to the listed addresses. Tools like [Sandlock](https://multikernel.io/2026/03/25/sandlock-mcp-per-tool-sandboxing/) already hold a tool to a policy that you write by hand, and [safer-exec](https://github.com/cdxgen/safer-exec) learns one by watching a program run. What I couldn't find is anyone who had joined the two ends, where the recording that reviews the update is also the rule that holds it, or who had counted how often honest updates need a new power.

Three in 99 is what makes it practical. If honest tools asked for something new every week, this would be one more alarm to ignore.

## What the count doesn't tell you

- 13 of the 126 releases failed to offer any tools in the box: seven from Supabase, five from Stripe and one of Chrome DevTools. They aren't in the count.
- The list is only as good as the calls behind it. Of 2,661 tools called, 49% answered and another 35% got as far as contacting their service. The other 16% returned an error or nothing, so some powers were surely missed. The lock names those tools, so that nobody takes their silence for innocence.
- Old releases were installed with the other packages of their own day, as far as npm could rebuild it.
- 14 servers from one registry are a sample. They're popular and well kept. Yours may be restless.
- It runs on Linux only, and it can't look inside a server that somebody else hosts. Stripe's newer releases contact nothing but Stripe's own hosted server, and what happens there is out of reach of any box on your machine.

## What to do on Monday

You don't need this tool to use the idea. You need to move your team's attention from what changed to what it can now do.

```figure
approval-rule
Four questions for every agent tool. Can we record it? If not, it stays away from secrets. Does the update reach for anything new? If not, nobody is asked. Did the words the model reads change? If so, read them. Does it hold secrets and talk to a service? Then give it a key that can do little.
```

Start with the list. Take the five tools your agents use most, and write down what each one should be able to reach. If nobody on the team can fill in that page, you have found your first problem, and it isn't the trojan.

The lock is called reachlock, and [its code](https://github.com/yugkhanna/yugkhanna.github.io/tree/dev/reachlock) is in this site's repository, with every recording's [results](https://github.com/yugkhanna/yugkhanna.github.io/tree/dev/frontend/experiments/reach) and the stand-ins. It's an experiment of a little over two thousand lines.

My first version blocked what a tool shouldn't touch, and reviews walked around it in dozens of small ways, such as opening a file by a relative path. So I rebuilt it the other way round. The box starts empty, and only what's on the list is put in. Reviews of that one still turned up dozens more, most of them rarer and smaller. I closed the ways out of the lock that I know of, and name here what stays open. Then I recorded all the releases again. What I'd do differently is in the repository too: a [list of what an attacker could try](https://github.com/yugkhanna/yugkhanna.github.io/blob/dev/reachlock/THREATS.md), with what stops each of them and where nothing does. I wrote it last. It should have come first.

Don't take that as proof that no way is left. It leans on the Linux kernel, and a bug there is a way out, and it puts no limit on memory, processor time or disk. So code you believe to be hostile belongs in a virtual machine. Treat this as a design to argue with.
