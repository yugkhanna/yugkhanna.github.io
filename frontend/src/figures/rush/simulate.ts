import { createRandom } from "../../stack/grid.ts";

/**
 * One AI server, shared by four teams of agents, as a simulation small enough for a browser.
 *
 * An agent takes 20 steps, and pauses for a tool between them. Each step sends the whole
 * conversation. The server keeps its work on a conversation while there is room, and drops the one
 * that was used longest ago when there isn't. A dropped conversation is computed again from its
 * first word. An entrance in front of the server decides which agents may start.
 */
export const TEAMS = 4;
export const PLACES = 28;
const STEPS = 20;
const FIRST_TOKENS = 10_000;
const STEP_TOKENS = 2_000;
/** Seconds to write one answer, and how fast the server reads what it has not kept. */
const ANSWER_SECONDS = 0.35;
const TOKENS_PER_SECOND = 20_000;
const ROOM = 900_000;
/** New agents a second. */
const RATE = 0.06;
export const MINUTE = 60;
export const RUSH = { start: 60 * MINUTE, end: 80 * MINUTE, times: 2 };
export const END = 240 * MINUTE;
/** In the "pay" rule, a place is lent for this long, and its use is forgotten by halves. */
const LEASE = 10 * MINUTE;
const HALF_LIFE = 30 * MINUTE;

export const RULES = ["none", "line", "equal", "lend", "pay"] as const;
export type Rule = (typeof RULES)[number];

/**
 * keep:  never says that an agent has finished, and uses its place for the next one
 * fake:  the same, and sends just enough to make the empty place look busy
 * names: signs in as three teams instead of one
 */
export const CHEATS = ["honest", "keep", "fake", "names"] as const;
export type Cheat = (typeof CHEATS)[number];

export interface Options {
  rule: Rule;
  /** What each team does. Teams that are not listed are honest. */
  teams?: Cheat[];
  seed?: number;
  /** Changes to the sizes above, to see where a result stops holding. */
  rate?: number;
  rush?: number;
  room?: number;
  places?: number;
  /**
   * Agents say when they will be back, and the server drops the work of whoever is away longest.
   * "one lies" and "all lie" are teams whose agents always say that they will be back in a second.
   */
  returns?: "unknown" | "told" | "one lies" | "all lie";
}

export interface Outcome {
  /** Average seconds at the entrance for each team's agents, from the start of the rush. */
  waits: number[];
  /** For every minute: average seconds for a step, and the share of steps whose work was kept. */
  minutes: { seconds: number; kept: number }[];
  /** Steps finished from the start of the rush. */
  steps: number;
}

interface Agent {
  team: number;
  name: number;
  tokens: number;
  left: number;
  arrived: number;
  /** When it last joined the line, and how long it has stood in it. */
  queued: number;
  waited: number;
  asked: number;
  /** When it says that it will be back. */
  promised: number;
  place: Place | null;
}

interface Place {
  name: number;
  since: number;
  agent: Agent | null;
  isTakenBack: boolean;
}

type Event =
  | { kind: "arrive" }
  | { kind: "done"; agent: Agent; kept: boolean }
  | { kind: "back"; agent: Agent };

/** A queue of events in order of time. */
class Agenda {
  private heap: { at: number; order: number; event: Event }[] = [];
  private order = 0;

  add(at: number, event: Event) {
    const { heap } = this;
    const item = { at, order: this.order++, event };
    let i = heap.push(item) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      const parent = heap[up];
      if (!parent || isBefore(parent, item)) break;
      heap[i] = parent;
      i = up;
    }
    heap[i] = item;
  }

  next() {
    const { heap } = this;
    const first = heap[0];
    const last = heap.pop();
    if (!first || !last || heap.length === 0) return first;
    let i = 0;
    for (;;) {
      let down = 2 * i + 1;
      let child = heap[down];
      const right = heap[down + 1];
      if (child && right && isBefore(right, child)) {
        child = right;
        down++;
      }
      if (!child || isBefore(last, child)) break;
      heap[i] = child;
      i = down;
    }
    heap[i] = last;
    return first;
  }
}

const isBefore = (
  a: { at: number; order: number },
  b: { at: number; order: number },
) => a.at < b.at || (a.at === b.at && a.order < b.order);

/** Decides who may start. It sees names and places, and nothing of what an agent really does. */
class Entrance {
  readonly line: Agent[] = [];
  private places: Place[] = [];
  /** Seconds of places used by each name, fading over time. */
  private used = new Map<number, number>();
  private clock = 0;

  private rule: Rule;
  private size: number;
  private names: number;
  private cheatOf: (name: number) => Cheat;

  constructor(
    rule: Rule,
    size: number,
    cheatOf: (name: number) => Cheat,
    names: number,
  ) {
    this.rule = rule;
    this.size = size;
    this.cheatOf = cheatOf;
    this.names = names;
  }

  private held(name: number) {
    return this.places.filter((place) => place.name === name).length;
  }

  private tick(now: number) {
    const fade = 0.5 ** ((now - this.clock) / HALF_LIFE);
    for (let name = 0; name < this.names; name++)
      this.used.set(
        name,
        (this.used.get(name) ?? 0) * fade +
          this.held(name) * (now - this.clock),
      );
    this.clock = now;
  }

  private isFull() {
    return this.places.length >= this.size;
  }

  /** Takes places back, when the rule allows it and somebody else is waiting. */
  private takeBack(now: number) {
    const waits = (place: Place) =>
      this.line.some(({ name }) => name !== place.name);
    if (this.rule === "lend")
      for (const place of [...this.places]) {
        if (!this.isFull()) return;
        // An empty place above the team's own share, as far as the entrance can see.
        if (
          !place.agent &&
          this.cheatOf(place.name) !== "fake" &&
          this.held(place.name) > this.size / this.names &&
          waits(place)
        )
          this.places.splice(this.places.indexOf(place), 1);
      }
    if (this.rule === "pay") {
      const cost = (name: number) => this.used.get(name) ?? 0;
      for (const place of [...this.places]) {
        if (!this.isFull()) return;
        const isOver = this.line.some(
          ({ name }) => cost(name) < cost(place.name) * 0.9,
        );
        if (now - place.since < LEASE || !isOver) continue;
        // A working agent leaves after its current step. An empty place goes at once.
        if (place.agent) place.isTakenBack = true;
        else this.places.splice(this.places.indexOf(place), 1);
      }
    }
  }

  private choose(): { index: number; place: Place | null } | null {
    for (const [index, { name }] of this.line.entries()) {
      const place = this.places.find(
        (one) => one.name === name && !one.agent && !one.isTakenBack,
      );
      if (place) return { index, place };
    }
    if (this.line.length === 0) return null;
    if (this.rule === "none") return { index: 0, place: null };
    if (this.isFull()) return null;
    if (this.rule === "line") return { index: 0, place: null };
    const first = (rank: (agent: Agent) => number) => {
      let best = -1;
      let low = Infinity;
      for (const [index, agent] of this.line.entries())
        if (rank(agent) < low) {
          low = rank(agent);
          best = index;
        }
      return best < 0 ? null : { index: best, place: null };
    };
    if (this.rule === "equal")
      return first(({ name }) =>
        this.held(name) < this.size / this.names ? 0 : Infinity,
      );
    if (this.rule === "lend") return first(({ name }) => this.held(name));
    return first(({ name }) => this.used.get(name) ?? 0);
  }

  /** Lets in everybody who may start now. */
  open(now: number): Agent[] {
    this.tick(now);
    const started: Agent[] = [];
    for (;;) {
      this.takeBack(now);
      const choice = this.choose();
      if (!choice) return started;
      const [agent] = this.line.splice(choice.index, 1);
      if (!agent) return started;
      const place = choice.place ?? {
        name: agent.name,
        since: now,
        agent,
        isTakenBack: false,
      };
      if (!choice.place) this.places.push(place);
      place.agent = agent;
      agent.place = place;
      agent.waited += now - agent.queued;
      started.push(agent);
    }
  }

  leave(agent: Agent, keep: boolean) {
    const { place } = agent;
    agent.place = null;
    if (!place) return;
    place.agent = null;
    if (!keep || place.isTakenBack)
      this.places.splice(this.places.indexOf(place), 1);
  }
}

export function simulate(options: Options): Outcome {
  const { rule, teams = [], seed = 1 } = options;
  const { rate = RATE, rush = RUSH.times } = options;
  const { room = ROOM, places = PLACES, returns = "unknown" } = options;
  const isLiar = (team: number) =>
    returns === "all lie" || (returns === "one lies" && team === 0);
  const random = createRandom(seed);
  const exponential = (mean: number) => -Math.log(1 - random()) * mean;
  const normal = () =>
    Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

  // A team that signs in under three names adds two after the four real ones.
  const names: number[][] = [];
  let count = TEAMS;
  for (let team = 0; team < TEAMS; team++)
    names.push(teams[team] === "names" ? [team, count++, count++] : [team]);
  const owner = new Map(
    names.flatMap((mine, team) => mine.map((name) => [name, team] as const)),
  );
  const cheatOf = (name: number) => teams[owner.get(name) ?? 0] ?? "honest";

  const agenda = new Agenda();
  const entrance = new Entrance(rule, places, cheatOf, count);
  const agents: Agent[] = [];
  const queue: Agent[] = [];
  /** Saved work, the longest unused first. Maps an agent to its saved tokens. */
  const saved = new Map<Agent, number>();
  let used = 0;
  let isBusy = false;
  let steps = 0;
  const minutes = Array.from({ length: END / MINUTE }, () => ({
    seconds: 0,
    kept: 0,
    steps: 0,
  }));

  const nextArrival = (now: number) => {
    const isRush = now >= RUSH.start && now < RUSH.end;
    return now + exponential(1 / (rate * (isRush ? rush : 1)));
  };
  const ask = (agent: Agent, now: number) => {
    agent.asked = now;
    queue.push(agent);
  };
  const open = (now: number) => {
    for (const agent of entrance.open(now)) ask(agent, now);
  };
  const line = (agent: Agent, now: number) => {
    agent.queued = now;
    entrance.line.push(agent);
  };
  const drop = (agent: Agent) => {
    used -= saved.get(agent) ?? 0;
    saved.delete(agent);
  };

  // Most tools are quick. Some take the best part of a minute.
  const takeBreak = () =>
    random() < 0.7 ? exponential(4) : Math.exp(3.7 + 0.5 * normal());
  /** Work that somebody is waiting for now is kept as long as possible. */
  const makeRoom = (latest: Agent, now: number) => {
    if (used <= room) return;
    const others = [...saved.keys()].filter((old) => old !== latest);
    const idle = others.filter((old) => !queue.includes(old));
    if (returns !== "unknown")
      idle.sort(
        (a, b) => Math.max(now, b.promised) - Math.max(now, a.promised),
      );
    for (const old of [...idle, ...others]) {
      if (used <= room) return;
      if (saved.has(old)) drop(old);
    }
  };

  agenda.add(nextArrival(0), { kind: "arrive" });
  for (;;) {
    const item = agenda.next();
    if (!item || item.at > END) break;
    const { at: now, event } = item;
    if (event.kind === "arrive") {
      agenda.add(nextArrival(now), { kind: "arrive" });
      const team = Math.floor(random() * TEAMS);
      const mine = names[team] ?? [team];
      const agent: Agent = {
        team,
        name: mine[Math.floor(random() * mine.length)] ?? team,
        tokens: FIRST_TOKENS,
        left: STEPS,
        arrived: now,
        queued: now,
        waited: 0,
        asked: now,
        promised: now,
        place: null,
      };
      agents.push(agent);
      line(agent, now);
      open(now);
    } else if (event.kind === "done") {
      const { agent, kept } = event;
      isBusy = false;
      const minute = minutes[Math.floor(now / MINUTE)];
      if (minute) {
        minute.seconds += now - agent.asked;
        minute.kept += Number(kept);
        minute.steps++;
      }
      if (now >= RUSH.start) steps++;
      drop(agent);
      agent.left--;
      if (agent.left === 0) {
        const cheat = cheatOf(agent.name);
        entrance.leave(agent, cheat === "keep" || cheat === "fake");
        open(now);
      } else {
        saved.set(agent, agent.tokens);
        used += agent.tokens;
        agent.tokens += STEP_TOKENS;
        const pause = takeBreak();
        agent.promised = now + (isLiar(agent.team) ? 1 : pause);
        makeRoom(agent, now);
        agenda.add(now + pause, { kind: "back", agent });
      }
    } else if (event.agent.place?.isTakenBack) {
      entrance.leave(event.agent, false);
      line(event.agent, now);
      open(now);
    } else ask(event.agent, now);

    const next = isBusy ? undefined : queue.shift();
    if (next) {
      isBusy = true;
      const have = saved.get(next);
      const seconds =
        ANSWER_SECONDS + (next.tokens - (have ?? 0)) / TOKENS_PER_SECOND;
      agenda.add(now + seconds, {
        kind: "done",
        agent: next,
        kept: have !== undefined,
      });
    }
  }

  // An agent that is still in line has waited as well.
  for (const agent of entrance.line) agent.waited += END - agent.queued;
  return {
    waits: Array.from({ length: TEAMS }, (_, team) => {
      const late = agents.filter(
        (agent) => agent.team === team && agent.arrived >= RUSH.start,
      );
      return (
        late.reduce((sum, { waited }) => sum + waited, 0) /
        Math.max(1, late.length)
      );
    }),
    minutes: minutes.map(({ seconds, kept, steps: n }) => ({
      seconds: n ? seconds / n : 0,
      kept: n ? kept / n : 0,
    })),
    steps,
  };
}
