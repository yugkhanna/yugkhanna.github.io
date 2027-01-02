# What happens when a shared AI server has a rush?

The experiment behind "The rush ended. The AI server never recovered." Four teams of agents share
one server. It compares five rules for the entrance (`none`, `line`, `equal`, `lend`, `pay`), each
with honest teams and with one team that cheats.

## The simulation

`src/figures/rush/simulate.ts` is the simulation. The article's game runs the same file in the
browser. This runs every rule against every cheat, 24 times each, and then again with nine changes
of size, and writes `simulated.json`:

```bash
cd frontend
node --experimental-strip-types --no-warnings experiments/rush/simulate.js --write
```

## The real server

`real.py` sends agents to a real [vLLM](https://github.com/vllm-project/vllm) server and puts the
same entrance in front of it. It needs only Python. Each run takes 20 minutes and should start on a
fresh server:

```bash
docker run -d --network host --cpuset-cpus 0-2 --shm-size 2g --security-opt seccomp=unconfined \
  --cap-add SYS_NICE -v ./models:/m -e VLLM_CPU_KVCACHE_SPACE=1 -e VLLM_CPU_OMP_THREADS_BIND=0-1 \
  vllm/vllm-openai-cpu:latest-x86_64 /m/135m --served-model-name m --host 127.0.0.1 --port 8100 \
  --max-model-len 8192 --enable-prefix-caching --dtype bfloat16 --enable-prompt-tokens-details

python3 real.py --rule line --cheats 1 --seed 1 --out runs/line_cheat_1.json
python3 summarise.py runs   # writes measured.json
```

`/m/135m` is SmolLM2 with 135 million parameters. The memory limit of 1 GB is what makes the server
run out of room, as a busy one does. The times are those of two processor cores, so compare the
rules with each other, and don't read them as what a graphics card would do.

`measured.json` holds ten runs, all on one machine. An earlier `real.py` didn't note when the `pay`
rule sent an agent back to the line, so agents still waiting there at the end were missing from the
average. Every pause comes from a seed, which made it possible to replay the four `pay` runs: two
agents of the cheating team in one run were missing, and are counted now (181 s became 188 s).
Agents sent back in the last moments can't be told from busy ones, which leaves an error of at most
two seconds. Repeating those runs on a later day wasn't possible: the machine had another processor,
and the same server was about 20 times slower there. Compare runs only on the same machine.
