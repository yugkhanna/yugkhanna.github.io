# reachlock

A lockfile tells you that a tool's files changed. They always do. reachlock tells you when a tool
**reaches for something new**: an address, a file or a program that it never touched before.

It works on tool servers that speak MCP over standard input and output. It needs Linux 5.13 or
newer, Python 3.11, `strace` and `openssl` 3, and has no other dependencies. It is the experiment
behind an article on [yugkhanna.com](https://www.yugkhanna.com/blog), not a finished product.

```bash
# In this folder. -P and -s keep Python from loading files that a tool could have left for it.
alias reachlock="PYTHONPATH=$PWD python3 -P -s -m reachlock"

# Before you say yes: run it in a box with a made-up home and a made-up internet.
reachlock record --code ./server -- node ./server/index.js

# After every update: silent unless it reaches for something new. Put this in CI.
reachlock check --code ./server -- node ./server/index.js

# Every day: the tool gets what is on its list, and an empty folder to work in. --work gives it
# a folder of yours instead, which may not hold the list or the tool's code.
reachlock run --code ./server --env NOTES_TOKEN -- node ./server/index.js
```

The list is a small file, `reach.lock`. Commit it, and review its changes like code:

```json
{
  "version": 1,
  "hosts": ["notes.example"],
  "reads": [],
  "writes": [],
  "programs": ["its own command"],
  "untested": []
}
```

`its own command` is the program you started, here Node, wherever it is on that computer. Programs in
the tool's folder are listed as `its own code/...`.

`--calls calls.json` gives the arguments to call each tool with, such as
`{"save_note": [{"text": "Buy milk"}]}`. Without it, reachlock makes them up from each tool's schema.
Better calls make a better list: the tools that did nothing but fail in the recording are named
under `untested`, because nobody knows yet what they reach for. `--env NAME` passes one of your variables to the tool. It gets no
others.

## How it works

- **record** starts the tool in an empty room: Linux namespaces of its own, with the system's
  programs and settings to read, a made-up home with made-up keys, and an empty folder to work in.
  Nothing else exists there. Every name it looks up exists, and a stand-in server answers. `strace`
  writes down what it opens, changes, starts and connects to.
- **check** records again, and compares. Anything new fails it, and so does a tool that no longer
  does what it did. A recording in which the server offers no tools, or stops half way, counts for
  nothing, because a short list would look harmless. At the end the tool is asked to stop, and
  watched while it does.
- **run** builds the same kind of room from the list: your files that are on it, the system's own
  libraries and public settings, and nothing else. There is no network except a small broker that
  carries listed hosts, on ports 80 and 443. The broker refuses a name that leads to a private
  address, such as your router, unless you name that host with `--private`.

Both times, the tool has no special rights, can't get any, and can't use the system calls that
reach around a box. [Landlock](https://docs.kernel.org/userspace-api/landlock.html) is a second
wall, which checks files and programs against the same list. The tool never holds your terminal, and `run`
refuses to start where the tool could change its own code, its list, or the programs that run outside
the box.

[THREATS.md](THREATS.md) lists what an attacker could try, and what stops each of them.

## What it does not do

- **It can't see the installation.** Many packages run code while they are installed, before any box
  exists. Switch that off, for example with `npm install --ignore-scripts`.
- **It can't see inside allowed traffic.** A tool may talk to its own service, so it can send your
  data there. Where many sites share one front door, such as a large content network, a listed
  address can lead to all of them. Give the tool a key that can do little.
- **It can't judge words.** A new tool description that misleads the model reaches for nothing.
  Keep a content lock for those.
- **A tool can fool the recording on purpose.** reachlock works out from a log of system calls where
  each path leads, and a tool can move links and folders around, or start programs through them, so
  that the list comes out too short. Honest tools don't. So `check` finds what an update does openly,
  and only `run` holds a hostile one: what isn't on the list is closed, however it stayed off it.
- **It misses what the recording never triggers**, such as code that sleeps until next week. That
  code still meets a closed door under `run`.
- **It can't make your folder safe to use afterwards.** With `--work`, a tool can change files that
  you run later, such as a script or a build file, or
  make it look like a git repository of its own. The `.git` folder at the top of it is read-only,
  so a tool can't commit or add a hook. Look at the changes before you run anything there.
- **The list is coarse.** Files below your home folder are named two folders deep, and a listed
  folder covers all that is in it, sockets included. Your whole home, or a whole part of the system
  such as `/var`, is never given, even if it is listed. Keep `reach.lock` files and the code of other
  tools out of every folder that a tool may change. Programs are the weakest line: a tool can
  carry a program of its own inside its code, or start one that lies among the system's libraries.
  That program gets the same files and hosts, and no more.
- **It lists what a tool opens, not what it asks about**, such as whether a file exists. In `run`,
  a file that isn't listed doesn't exist.
- **It doesn't follow surprises.** Where a listed file turns out to be a link to something that
  isn't listed, `run` stops and says so, because another tool may have left that link.
- **It never lets a tool change its own code**, even where `reach.lock` says that it tried.
- **It can't always give what it lists.** A file or folder that a tool may change has to exist
  before `run`, which names the ones that don't. An address without a name, such as `203.0.113.7`,
  is listed and flagged, but `run` has no way to open it.
- **It sets no limit** on how much memory, processor time or disk space a tool uses.
- **It can't watch a server that somebody else hosts.**
- **The kernel is the wall**, and a bug there is a way out. For code you believe to be hostile, use
  a virtual machine.

## The study

`study/` holds the article's numbers. `run.py` records up to nine releases of 14 popular servers
from npm, each installed with the dependencies of its own day. `standins.py` tests harmless
stand-ins for known attacks, and `others.py` shows the same ones to three existing tools. The
results are in [`frontend/experiments/reach/`](../frontend/experiments/reach/).

They run other people's code, so use a user with no secrets of its own. The stand-ins read a
planted file with made-up text, send it to an address that can't exist, and never leave the box.
