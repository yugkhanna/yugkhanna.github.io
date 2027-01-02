"""The rush, on a real vLLM server: four teams of agents, one server, one entrance.

An agent sends its whole conversation on every step, as real agents do. The server keeps the
work it has done on a conversation (its prefix cache) while there is room. The entrance sits in
front of the server and decides which agents may start.
"""

from __future__ import annotations

import argparse
import heapq
import http.client
import json
import os
import random
import threading
import time
from pathlib import Path

TEAMS = 4
STEPS = 20
FIRST_TOKENS, STEP_TOKENS, ANSWER_TOKENS = 1000, 250, 16


class Entrance:
    """Who gets in when the server is full.

    line:  first come, first served
    equal: a fixed number of places for each team
    lend:  a team may borrow unused places, and gives its own unused ones back when others wait
    pay:   places are lent for a while, and go to the team that has used the least of them
    none:  no entrance at all

    A cheating team keeps the places of its finished agents. With `fake` it also makes them look
    busy, so that the entrance can't tell.
    """

    def __init__(
        self, rule: str, places: int, cheats: int, fake: bool, lease: float, half_life: float
    ) -> None:
        self.rule, self.places, self.cheats, self.fake = rule, places, cheats, fake
        self.lease, self.half_life = lease, half_life
        self.used = [0.0] * TEAMS  # seconds of places, fading over time
        self.clock = time.monotonic()
        # When each place was lent, for working agents and for places kept empty.
        self.since: list[list[float]] = [[] for _ in range(TEAMS)]
        self.taken_back = [0] * TEAMS
        self.busy = [0] * TEAMS
        self.kept = [0] * TEAMS  # places a cheating team holds on to after it has finished
        self.waiting: list[tuple[int, float, threading.Event]] = []
        self.lock = threading.Lock()

    def _held(self, team: int) -> int:
        return self.busy[team] + self.kept[team]

    def _full(self) -> bool:
        return sum(self.busy) + sum(self.kept) >= self.places

    def _reclaim(self) -> None:
        for team in range(TEAMS):
            others = any(t != team for t, _, _ in self.waiting)
            while others and self._full() and self.kept[team]:
                if self._held(team) <= self.places / TEAMS:
                    break
                self.kept[team] -= 1

    def _tick(self) -> None:
        now = time.monotonic()
        passed, self.clock = now - self.clock, now
        for team in range(TEAMS):
            self.used[team] *= 0.5 ** (passed / self.half_life)
            self.used[team] += self._held(team) * passed

    def _end_leases(self) -> None:
        """Take back what is overdue, from a team that has used more than one that waits."""
        for team in range(TEAMS):
            over = any(self.used[t] < 0.9 * self.used[team] for t, _, _ in self.waiting)
            if not over or not self._full():
                continue
            overdue = [x for x in self.since[team] if time.monotonic() - x > self.lease]
            due = min(len(overdue), self._held(team)) - self.taken_back[team]
            while due > 0 and self.kept[team] and self._full():
                self.kept[team] -= 1
                self.since[team].remove(min(self.since[team]))
                due -= 1
            # The rest are working. The next ones to finish a step leave.
            if due > 0 and self._full():
                self.taken_back[team] += due

    def must_leave(self, team: int) -> bool:
        """Asked by every agent after a step. Gives its place to the line when that is due."""
        if self.rule != "pay":
            return False
        with self.lock:
            self._open()
            if not self.taken_back[team]:
                return False
            self.taken_back[team] -= 1
            self.busy[team] -= 1
            self.since[team].remove(min(self.since[team]))
            self._open()
            return True

    def _next(self) -> int | None:
        for i, (team, _, _) in enumerate(self.waiting):
            if self.kept[team]:
                self.kept[team] -= 1
                return i
        if self.rule == "none":
            return 0
        if self._full():
            return None
        if self.rule == "line":
            return 0
        if self.rule == "equal":
            share = self.places / TEAMS
            return next((i for i, w in enumerate(self.waiting) if self._held(w[0]) < share), None)
        cost = self.used if self.rule == "pay" else [self._held(t) for t in range(TEAMS)]
        order = range(len(self.waiting))
        return min(order, key=lambda i: (cost[self.waiting[i][0]], self.waiting[i][1]))

    def _open(self) -> None:
        self._tick()
        while self.waiting:
            if self.rule == "lend" and not self.fake:
                self._reclaim()
            if self.rule == "pay":
                self._end_leases()
            before = sum(self.kept)
            chosen = self._next()
            if chosen is None:
                return
            team, _, event = self.waiting.pop(chosen)
            if sum(self.kept) == before:  # A new place, and not one that the team had kept.
                self.since[team].append(time.monotonic())
            self.busy[team] += 1
            event.set()

    def enter(self, team: int) -> None:
        event = threading.Event()
        with self.lock:
            self.waiting.append((team, time.monotonic(), event))
            self._open()
        event.wait()

    def leave(self, team: int) -> None:
        with self.lock:
            self._tick()
            self.busy[team] -= 1
            if team < self.cheats and not self.taken_back[team]:
                self.kept[team] += 1
            else:
                self.taken_back[team] = max(0, self.taken_back[team] - 1)
                self.since[team].remove(min(self.since[team]))
            self._open()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--rule", default="none")
    parser.add_argument("--places", type=int, default=12)
    parser.add_argument("--cheats", type=int, default=0)
    parser.add_argument("--fake", action="store_true", help="kept places look busy")
    parser.add_argument("--lease", type=float, default=240, help="seconds, for the pay rule")
    parser.add_argument("--half-life", type=float, default=600)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--rate", type=float, default=0.07, help="new agents a second")
    parser.add_argument("--rush", type=float, default=2, help="how many times busier the rush is")
    parser.add_argument("--gap", type=float, default=5, help="average seconds a tool takes")
    parser.add_argument("--phases", default="200,300,700", help="seconds before, during, after")
    parser.add_argument("--port", type=int, default=8100)
    parser.add_argument("--out", type=Path, required=True)
    o = parser.parse_args()
    o.out.parent.mkdir(parents=True, exist_ok=True)
    before, during, after = (float(x) for x in o.phases.split(","))
    end = before + during + after
    plan = random.Random(o.seed)
    arrivals, t = [], 0.0
    while True:
        busy = before <= t < before + during
        t += plan.expovariate(o.rate * (o.rush if busy else 1))
        if t >= end:
            break
        arrivals.append((t, plan.randrange(TEAMS), plan.randrange(1 << 30)))
    heapq.heapify(arrivals)
    entrance = Entrance(o.rule, o.places, o.cheats, o.fake, o.lease, o.half_life)
    steps: list[dict[str, float]] = []
    starts: list[dict[str, float]] = []
    lock = threading.Lock()
    begin = time.monotonic()

    def now() -> float:
        return round(time.monotonic() - begin, 3)

    def agent(team: int, seed: int) -> None:
        r = random.Random(seed)
        arrived = now()
        entry = {"team": team, "arrived": arrived, "entered": -1.0, "finished": -1.0}
        with lock:
            starts.append(entry)
        entrance.enter(team)
        entry["entered"] = now()
        # Random words, so that no two agents share any text.
        text = [r.randrange(100, 40000) for _ in range(FIRST_TOKENS)]
        for step in range(STEPS):
            asked = now()
            body = {"model": "m", "prompt": text, "max_tokens": ANSWER_TOKENS}
            body |= {"temperature": 0, "ignore_eos": True}
            try:
                link = http.client.HTTPConnection("localhost", o.port, timeout=3600)
                headers = {"content-type": "application/json"}
                link.request("POST", "/v1/completions", json.dumps(body), headers)
                usage = json.load(link.getresponse())["usage"]
                link.close()
            except (OSError, ValueError, KeyError, http.client.HTTPException) as error:
                # A lost agent would keep its place for ever, so the run counts for nothing.
                print("request failed", error, flush=True)
                os._exit(1)
            kept = (usage.get("prompt_tokens_details") or {}).get("cached_tokens") or 0
            with lock:
                steps.append(
                    {"team": team, "step": step, "asked": asked, "took": round(now() - asked, 3)}
                    | {"tokens": len(text), "kept": kept}
                )
            text += [r.randrange(100, 40000) for _ in range(STEP_TOKENS)]
            if step < STEPS - 1 and entrance.must_leave(team):
                entry["sent_back"] = now()
                entrance.enter(team)
                entry["again"] = entry.get("again", 0.0) + now() - entry.pop("sent_back")
            # Most tools are quick. Some take a while.
            quick = r.random() < 0.7
            time.sleep(
                r.expovariate(4 / o.gap) if quick else r.lognormvariate(0, 0.5) * o.gap * 2.4
            )
        entrance.leave(team)
        entry["finished"] = now()

    def save() -> None:
        with lock:
            settings = {k: str(v) if isinstance(v, Path) else v for k, v in vars(o).items()}
            o.out.write_text(json.dumps({"settings": settings, "steps": steps, "agents": starts}))

    saved = 0.0
    while now() < end:
        while arrivals and arrivals[0][0] <= now():
            _, team, seed = heapq.heappop(arrivals)
            threading.Thread(target=agent, args=(team, seed), daemon=True).start()
        if now() - saved > 30:
            save()
            saved = now()
        time.sleep(0.02)
    save()


if __name__ == "__main__":
    main()
