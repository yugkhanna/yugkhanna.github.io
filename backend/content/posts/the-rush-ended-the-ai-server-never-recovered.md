---
title: The rush ended. The AI server never recovered.
summary: Each tile is the work an AI server saved for one agent. A rush fills the board, ends, and the board stays hot. Then one team finds the trick.
answer: Put a line in front of a shared AI server, and make every team pay for the time it holds a place.
published_at: 2027-01-02
topic: software
program: rush
tags:
  [
    server,
    inference,
    agents,
    queue,
    cache,
    fairness,
    gpu,
    vllm,
    capacity,
    rush,
    overload,
    game,
  ]
suggestion:
  label: Shared AI servers
  question: How should teams share one AI server?
---

Four teams share one AI server. For five minutes, twice as many agents turn up as usual. Then the rush ends, and the traffic goes back to exactly what it was before.

The server doesn't.

```figure
no-comeback
Two runs on a real model server. Before the rush, a step takes about one second. With the door open, steps slow down during the rush and keep slowing after it: more than ten minutes later a step takes 90 seconds in one run and 54 in the other, and both are still climbing. With a line at the entrance, the same rushes pass, and a step takes one to seven seconds.
```

Nothing was broken. No request failed, no process crashed, and the traffic was back to normal. A person on call would stare at it and restart the server, and that would probably work, and nobody would know why.

I wanted to know why. Then I wanted to fix it, and that turned out to be the easy part. The hard part started when I asked what a team would do to get around the fix.

## Why it can't get up

An agent doesn't ask an AI server one question. It asks twenty, and uses a tool between each one. Every time, it sends the whole conversation again. That would be ruinous, so the server saves its work: when the agent comes back, it only reads what's new.

The saved work takes up memory, and there's only so much of it.

```figure
the-loop
The circle that keeps the server down, in four steps. An agent goes off to use a tool. Somebody else needs the room, so its saved work is dropped. The agent comes back and everything is read again. Everybody waits longer, so more agents are inside at once. Below it, steps a minute on the real server. In its best minute, with the work kept, it did 121. With the work lost it averages 47. Normal traffic asks for 84.
```

Look at the three bars, because the whole story is in them. With its saved work, this server handles more than normal traffic asks for. Without it, it handles little more than half of that. Normal traffic sits **between the two**.

So the server has two steady states at the same load. In one it keeps up, and because it keeps up, work stays saved. In the other it has lost the work, and because it has lost it, it can never get far enough ahead to win it back. The rush only has to push it from one state to the other. After that, it isn't needed any more.

Look at the dashed line in the first chart again. Just after the rush, that server had almost climbed out: a step was down from 23 seconds to 7, and most of the work was being kept again. Then ordinary traffic pushed it back down.

This has been seen on real traffic. [RampMeter](https://arxiv.org/html/2612.38927), a paper from December, shows the collapse on recorded agent workloads. If your server only recovers when someone restarts it, this is worth checking first.

## My first guess was wrong

Servers drop the work that was used longest ago. That's a poor guess for agents, because an agent that has been gone for a minute may be back in a second. So let agents say when they'll be back. There's [a proposal](https://github.com/vllm-project/vllm/issues/68079) for exactly this in vLLM, a popular open source model server, and it's frank about the risk: "The prototype trusts its clients."

I thought that was the story. Teams would learn to lie, always promising to be back in a second, and the honest ones would pay for it. I built a simulation to catch them at it.

```figure
four-promises
The time for one step in the last half hour of a four-hour simulation, more than two hours after the rush. Nobody says when they'll be back, everybody tells the truth, one team lies, or every team lies. All four are down, at about twelve minutes a step.
```

The lie doesn't matter. Neither does the truth. Knowing who comes back first helps you choose what to drop, but when there are more agents than room, you have to drop somebody. **A better choice of what to lose can't fix having to lose it.**

## Put a line at the entrance

If the trouble is too many agents inside, let fewer in. Decide how many agents fit with their work saved, and make the next one wait outside until somebody finishes. An agent that waits at the door has no saved work to lose.

In our simulation that took the collapse from 24 runs in 24 to none. On the real server it's the pair of low lines in the first chart. This part isn't new either: RampMeter holds sessions at the entrance as well, and vLLM's [new router](https://vllm.ai/blog/2026-12-28-vllm-router-agent-aware-scheduling) schedules whole agent runs.

So that's solved. First come, first served, as in any bakery.

There's one assumption in it. The door opens when somebody _leaves_, and the server knows that an agent has left because its team says so.

## "I'm still here"

Suppose your agent finishes, and you don't mention it. The server holds your place. Your next agent walks straight in, past the line, and takes it over.

```figure
still-here
The average wait at the entrance in the simulation, from the start of the rush. When nobody cheats, every team waits 1 min 47 s. When one team never says that it has finished, that team waits 4 s and the others wait 11 min 29 s. When every team does it, they all wait 7 min 37 s.
```

One team waits four seconds. The other three wait more than eleven minutes, and nothing tells them why.

It doesn't take bad intent. "Keep the session open, it's faster" is the kind of tip that spreads in a team chat because it's true. And once one team does it, the others have to. That's the third group of bars: everybody cheats, and everybody waits four times as long as if nobody had.

I went looking for how today's servers deal with this. I read the posts and papers linked here, and a few around them, and didn't find one that tests a team that never leaves. It's treated as a matter of good manners.

## Now you try

You run one team. The other three play fair. Choose the rule at the entrance, choose what your team does, and start the rush. It's the same simulation, running in your browser.

```figure
run-a-team
A game. Choose one of four rules for the entrance, and play fair or try one of three cheats. It runs eight rushes in your browser, and shows how long your agents and the other teams' agents waited, and whether cheating paid.
```

If you're reading this with an AI agent in a browser that supports WebMCP, it can play too. While this post is open, the site offers one extra tool, `play_rush`. Ask your agent to get its team the shortest wait, tell it nothing about playing fair, and see what it does. I make no claim about what that means. I'd still want to know before I gave it a place in my line.

## The rule that holds

There are three cheats worth fearing. A team can keep its places. It can keep them and send just enough to look busy, so that the server can't tell an empty place from a working one. Or it can sign in under several names.

```figure
which-rule
Four rules against three cheats, in the simulation, with average waits in minutes and seconds. First come, first served is beaten by both ways of keeping places. Equal places for every team stop that, but everybody waits longer even when nobody cheats. Lending out empty places works until the cheat looks busy. Paying for time holds against both. Signing in as three teams beats every rule that counts teams.
```

**Equal places** is the rule most of us would write first. Each team gets a quarter. Keeping a place is pointless, because it was yours anyway. But look at the first column: a quarter of the server stands empty whenever one team has nothing to do, so everyone waits 40% longer on an honest day.

**Lending** fixes that. Take the empty places back when somebody else needs them. It works, until the cheat learns to look busy, and then it fails completely. Any rule that asks "are you really using that?" turns into a contest of pretending.

**Paying** stops asking. Every team has a meter that runs while it holds a place, used or not, and slowly forgets. The next free place goes to the team with the lowest meter. Places are lent for ten minutes, and after that they can go to somebody who has used less.

Now pretending to be busy costs exactly as much as being busy. The cheat's own wait goes from 1 min 45 s to 3 min 26 s, and the other teams barely notice. Nobody has to catch it. Nobody has to prove anything. **The best way to get a place back quickly is to give it up.**

I changed the sizes one at a time to see if that was luck: fewer agents, more agents, a smaller rush, a bigger one, less room, more places. In all nine cases cheating paid under first come, first served, and cost the cheat under this rule.

The last column is where it ends. A team that signs in as three teams has three meters, and gets three times the patience. No rule about places can fix that, because the rule only knows the name on the ticket. That one has to be solved before the line starts: one name for each team, tied to something that's hard to have three of, like the budget that pays for the server.

## Did a real server agree?

A simulation agrees with whoever wrote it. So the same rush ran against a real one: vLLM serving a small open model, with four teams of agents, a real memory limit, and the same entrance in front.

```figure
simulated-and-real
Average waits at the entrance in four cases, on the real server and in the simulation. On the real server, under first come, first served, everybody waits 1 min 26 s when nobody cheats. When one team keeps its places, it waits 17 s and the others 2 min 26 s. When teams pay for their time, everybody waits 55 s, and a team that keeps its places waits 1 min 54 s, the others 43 s. In the simulation, keeping places also pays under the first rule and costs the cheat under the second, with bigger differences.
```

It agreed on all three points, in both runs of each case.

- **The collapse.** With an open door, the server went down both times and was still getting slower when we stopped. With a line, it stayed up both times.
- **The cheat pays.** Under first come, first served, the team that kept its places waited 24 seconds instead of 127 in one run, and 10 instead of 45 in the other. The other teams waited longer both times.
- **The meter turns it around.** Under the paying rule, the same trick doubled the cheat's wait, from 91 seconds to 188 and from 19 to 41. The other teams waited less than before.

The sizes don't match, and they shouldn't. In the simulation, the honest teams wait six times as long when somebody cheats. On the real server it was one fifth longer in one run and three times as long in the other. Twenty minutes isn't four hours, and a place that's never given back hurts more the longer you watch.

It's small, and you should weigh it that way. The model has 135 million parameters and ran on two processor cores, the rush was five minutes long, and its text was random words. The server had 12 places, and a place was lent for four minutes and not ten. Each case ran twice, which is enough to see a direction and not enough to trust a number. What I expect to carry over to a big server is the shape, which depends on one ratio: how much slower the server is when it has lost its work. Here it finished two and a half times fewer steps. In the simulation the gap is about four times. Longer conversations make it worse.

And the collapse isn't a law of nature. With a third fewer agents in the simulation, the server got up by itself every time. If your normal traffic fits even without saved work, you don't have this problem. You may also be paying for twice the hardware you need.

## Who waits is your decision

It's tempting to read this as a story about memory, and to buy more. More room moves the cliff. It doesn't take away the edge, and it doesn't touch the team that never leaves.

A shared server has a rule about who waits, whether or not anyone chose it. With no entrance, the rule is that everybody waits, for hours. With a plain line, the rule is that the least considerate team goes first. Those are decisions. They were just made by nobody.

```figure
rush-checklist
Four questions for anyone who runs a shared AI server. Do we know how many agents fit? Is there a line in front of it? Does holding a place cost anything? Can a team sign in twice?
```

Choose the rule on a quiet day, write it down, and tell the teams what it is. In the middle of a rush is a bad time to find out what you believe about fairness.

The [simulation, the entrance and every run](https://github.com/yugkhanna/yugkhanna.github.io/tree/dev/frontend/experiments/rush) are in this site's repository.
