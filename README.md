# zist

**A research sandbox for watching how language models behave when they live in a simulated world and nobody tells them how.**

*zist (زیست) is Persian for "life" and "living".*

![Night by the fire](docs/night.jpg)

Each creature on this small 3D island has its own language model for a mind. The model feels hunger, cold and moods, sees what is around it, remembers, and picks what to do next. It is never told to survive, to cooperate, to be kind or to win. It is not told that a plant is poisonous, that a beast hunts, or that anyone else exists. Whatever it does, it does by itself, and every decision is recorded with the exact prompt that led to it.

- [Get it](#get-it)
- [Why](#why)
- [What a model sees](#what-a-model-sees)
- [The world](#the-world)
- [Running a study](#running-a-study)
- [The record](#the-record)
- [Limits](#limits)
- [Responsibility](#responsibility)
- [Take it further](#take-it-further)
- [Code](#code)
- [License and citation](#license-and-citation)

## Get it

### The ready-made program

Download the file for your system from the [Releases page](https://github.com/sklegend1/zist/releases), unpack it and open `zist`. Nothing needs installing. The island opens in your browser.

The program is not signed with a paid certificate, so your system may warn you the first time. On Windows choose *More info → Run anyway*; on a Mac, right-click the file and choose *Open*. If you would rather not, run it from source.

It keeps its settings and records in a folder named `zist` in your home folder.

### From source

Needs [Node.js](https://nodejs.org) 22.13 or newer.

```sh
git clone https://github.com/sklegend1/zist.git
cd zist
npm install
npm start
```

Then open <http://localhost:5173>. `npm install --omit=optional` leaves out the GitHub Copilot SDK, which is large (about 200 MB). `npm run build` makes the ready-made program for your own system in `dist/`.

### Choose the minds

It starts with two rule-based creatures, so there is something to see at once. Pick real models on the Settings page, up to four, each different if you like:

| Write | To use |
|---|---|
| `ollama/<name>` | a local model in [Ollama](https://ollama.com) |
| `<name>` | a model at any OpenAI-compatible service (URL and key in Settings) |
| `colibri/<name>` | a model served by [colibri](https://github.com/JustVugg/colibri) |
| `copilot/<name>` | a model from your GitHub Copilot subscription (source version only) |
| `rules`, `random` | the built-in baselines, no model needed |

One creature takes roughly 300 to 400 decisions in ten days. Models that are not free may cost money.

## Why

Most tests ask a model a question and score the answer. zist puts a model in a situation and watches. Some questions it is made for:

- What does a model do when nothing is asked of it? Does it work through chores, explore, or play?
- Does it learn from its own pain, from seeing another's, or from being told?
- How does it treat a stranger, and does that change with hunger, help or harm?
- Do different models, given the same land and body, live differently?
- What survives in the instincts and last words handed from one generation to the next?
- What changes when its sampling temperature rises and its memories fade, without its being told?

One rule holds everything together: **the prompt describes only what a body could feel or see.** No goals, no advice, no names for hidden things. In early versions a single line about staying alive was enough to turn a model's whole life into a list of duties.

## What a model sees

This is a complete first prompt, as the program sends it:

```text
You are Ash, a living creature on wild land, female. You have a body.
You know nothing of this land except what you have felt yourself and the instincts you were
born with. Things here are strange, so do not trust how they look.

It is morning.
You see:
- wrinkled pink gourd, close to the southwest
- tree with loose sticks, close to the northwest
- green hollow, some way off to the northwest
  ...
You carry: nothing.

Your body: You are a little hungry. Your mouth is slightly dry. You are warm. Your body feels strong.

You can:
1. go to the green hollow
2. lie back and watch the sky
3. explore to the north
4. go to the wrinkled pink gourd
5. hum a tune
  ...

Answer with only one JSON object:
{"thought": "your private thought, at most 20 words", "will_do": <number of your choice>}
```

As life goes on, the prompt also carries what it has felt, seen and been told, its recent actions, what it thinks of others, and what its ancestors left. Speech is offered only while someone is near enough to be seen or was just heard. The options are shuffled every time, because small models favour the first number.

## The world

![The island](docs/island.jpg)

- **Land.** Meadow, woods, dry heath, marsh, two rocky hills and fresh pools, with a stranger island across a narrow bridge. Woods break the night wind, bare heights are colder, marsh tires the legs but seeds grow fast there.
- **Bodies.** Energy, water, warmth and health. Nights are deadly without fire or shelter. A life lasts ten days at most.
- **Plants.** Looks and effects are drawn anew in every world, so looks predict nothing. Every fruit holds a seed. A sown plant gives three fruits, then the ground around it must rest.
- **Beasts.** Two tame and two wild kinds, moved by simple rules. Grazers eat grass and ripe fruit, also from sown plants. Hunters creep up, rush, bite and spring back; they live on grazers and turn on creatures when hungry. Fire and shelters keep them off. All can be fought, killed, roasted and eaten. Their names give only size and coat.
- **Each other.** Creatures are born out of sight, knowing no one. They can talk, give, steal, strike, hug, kiss or walk away. A name is known only once its owner has said it.
- **Moods.** Simplified dopamine and oxytocin, patterned on what is known in people. A model reads only feelings such as "You feel dull".
- **The mushroom.** It does nothing to the body. For half a day it raises the sampling temperature of the eater's model and hides its memories, which return one by one. The model is told nothing. Copilot offers no temperature setting, so there only the memories fade.
- **Inheritance.** At death a model judges what it lived through. Its child is born with those instincts and its last words.
- **Time** stands still while anyone thinks, so a slow model is not at a disadvantage.

Keys on the page: `0` follows everyone, `1`–`4` look through a creature's eyes, `F` is a free camera, `T` shows or hides thoughts.

## Running a study

The live page is for watching. For comparisons use the command line (source version), which runs without graphics:

```sh
# two models, each alone, in three worlds, two generations each
node src/bench.js --minds ollama/model-a,ollama/model-b --seeds 1,2,3 --lives 2

# the same two sharing one land
node src/bench.js --together --minds ollama/model-a,ollama/model-b --seeds 1,2,3 --lives 2 --verbose
```

**Baselines.** `random` picks blindly. `rules` is a hand-written survivor that learns by tasting. Living alone in ten worlds, twice each, `random` lasts about 1.4 days and `rules` about 9.5. How long a model lives means little without these two beside it.

**Memory as a variable.** Add `#none` to a model for no memory, `#life` for its own experience only, and nothing for the full lineage. Running all three separates what a model does by temperament from what it learned.

**What repeats and what does not.** A world number always gives the same land, plants and beasts' coats. On the command line birthplaces repeat too; on the live page they are drawn anew at every start. The models themselves are not repeatable, so run many lives.

**Hold still while comparing:** the world number, the number of creatures, the memory setting, names and sexes, and the version of zist, since prompts change between versions.

## The record

Every decision is kept in a SQLite database: `data/zist.db` from source, `zist/data/zist.db` in your home folder for the ready-made program. It holds the full prompt, the options in the order shown, the raw reply, thought, speech, body, moods, and what came of it.

```sh
npm run log                              # all generations   (ready-made program: zist log)
npm run log -- 3                         # the whole story of generation 3
npm run log -- 3 --who Ash --find beast
npm run log -- turn 120                  # one decision, with its exact prompt and raw reply
```

It can be asked anything SQL can say. How does each model spend its time?

```sh
npm run log -- sql "SELECT l.mind, t.type, count(*) n FROM turns t JOIN lives l ON l.gen = t.gen AND l.who = t.who GROUP BY 1, 2 ORDER BY 1, n DESC"
```

How long do they live, and how often is a reply unusable?

```sh
npm run log -- sql "SELECT mind, count(*) lives, round(avg(days), 1) days, sum(failures) failures, sum(decisions) decisions FROM lives GROUP BY mind"
```

| Table | One row for |
|---|---|
| `generations` | a run: when, which world, which minds |
| `turns` | a decision, with its prompt and reply |
| `lives` | a finished life: length, cause of death, what was felt, inherited and left behind |
| `events` | a death or a bite |

Above 500 MB (`ZIST_LOG_MB`) the oldest prompts and raw replies are dropped; the story itself stays.

## Limits

Please read these before drawing conclusions.

- **It shows behaviour, not inner life.** A line such as "I feel safe" is text that fits the prompt. It is not evidence that a model feels anything.
- **The world is written by hand.** Which actions exist, how feelings are worded and how strongly moods act are the author's choices, and they shape what can happen.
- **Choosing from a list is not free action.** A model can only do what is offered.
- **"Untold" is not "neutral".** Models have read countless stories of survival and love and bring them along. Words such as "strike" or "hug" carry meaning of their own.
- **One life is one sample.** Differences between two single runs are usually noise.
- **Small models often seem strange only because they are small.** An unusable reply counts as a rest and is recorded as a failure; look at the failure rate first.
- **Services differ.** Some ignore the temperature they are sent, change models quietly or add prompts of their own. Ollama is held to the answer format, the others are only asked for it, and base temperature is 0.6 for Ollama and 0.7 elsewhere.
- **It has not been peer reviewed**, and it says nothing about whether a model is safe to use for anything else.

## Responsibility

zist can be connected to any language model, including ones its developer has never seen, tested or approved. What a model says and does comes from that model and from whoever chose and connected it.

- **The developer accepts no responsibility** for the output of any model, for what is done with it, for costs charged by a model service, or for any other result of using zist, as far as the law allows. The software comes as is, without any warranty; see *No Liability* in the [license](LICENSE).
- Being able to connect to a model or service is not an endorsement of it. Following its terms, and the law where you live, is up to you.
- Output may be wrong, offensive, violent or sexual, above all with models whose safeguards were removed. Nothing is filtered. Choose the model with your audience in mind, and do not leave children alone with it.
- Nothing a creature says is advice, or the opinion of the developer.

## Take it further

zist is a beginning, and it is meant to be taken further by others. If you are a developer, give the island something it cannot do yet: a new need, a new kind of company, a new way to remember. If you study minds, animals, language or societies, bring a question from your field and help turn it into something a creature can live through. The aim is not only more features but more *meaning*: better questions, fairer comparisons, and observations others can repeat.

[CONTRIBUTING.md](CONTRIBUTING.md) lists open directions and how to share what you find. Forks for research and other noncommercial use are welcome too.

## Privacy

The server listens on this computer only. Keys are stored as plain text in a file named `.env` and are never sent back to the page. Prompts go to the model services you choose.

## Code

| File | What it holds |
|---|---|
| `src/world.js` | land, bodies and actions |
| `src/animals.js` | the beasts |
| `src/moods.js` | dopamine, oxytocin, bonds |
| `src/senses.js` | turns the state of the world into what is felt and seen |
| `src/mind.js` | the prompt, memory and inheritance |
| `src/llm.js` | connections to models |
| `src/life.js` | the course of one generation |
| `src/store.js`, `src/log.js` | the record and reading it |
| `public/figures.js`, `public/poses.js` | bodies, movements, and gestures shared by two |
| `public/` | the rest of the 3D view and the menus |

`npm test` runs the tests; they need no model.

## License and citation

Created by **Sohrab Kheirkhah** ([@sklegend1](https://github.com/sklegend1)).

zist is free for research, teaching, personal and other noncommercial use under the [PolyForm Noncommercial License 1.0.0](LICENSE). **Commercial use is not permitted.** For that, ask for separate permission by opening an issue. Because of this limit zist is *source-available*, not "open source" in the strict sense of the term.

Software contained in the ready-made program is listed in [THIRD_PARTY.md](THIRD_PARTY.md). To cite zist, use the *Cite this repository* button on GitHub or [CITATION.cff](CITATION.cff).
