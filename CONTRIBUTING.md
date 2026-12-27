# Contributing

zist is meant to grow beyond its author. If you build things, study minds, or simply wonder what a model does when nobody asks it for anything, you are welcome here. You do not need to be a researcher, and a careful observation is worth as much as code.

## Widen what it can mean

The most valuable contributions make the island able to ask a question it could not ask before. Some that are still open:

- **Needs and feelings.** Sleep, illness, ageing, boredom, curiosity, grief. Which of them change how a model acts, and which only change how it talks?
- **Living together.** Larger groups, children who grow up beside a parent, property, debt, promises, strangers from another land.
- **Culture.** Marks left on stones, songs, customs. Does anything last for ten generations, and does it still mean the same?
- **Language.** What happens when creatures share no common tongue, or when the world is described in Persian, Arabic or Chinese instead of English?
- **Perception.** Other wordings of the same feeling, or pictures instead of words. How much of the behaviour belongs to the model, and how much to our phrasing?
- **Measurement.** Ways to tell temperament from noise, comparisons across many lives, and repetitions of what others found.
- **Views from other fields.** Ethology, psychology, anthropology, linguistics and philosophy all have better questions than ours.

If you try one, open an issue and tell the story, even when nothing came of it. A result that did not hold up is a result.

## The one rule

**Nothing in a prompt may tell a model how to behave or what a thing does.** Describe only what a body could feel or see. If a creature should learn that something is dangerous, let it get hurt.

## Sharing an observation

Please include:

- the version of zist, the world number, and the full model names and services
- the memory setting (`#none`, `#life` or none) and how many lives you ran
- how many replies were unusable
- the prompt behind any striking line (`npm run log -- turn <id>`)

Say what you saw before saying what it might mean. Check a prompt for private text before posting it.

## Changing the code

1. Open an issue first if the change is large.
2. Keep to the style around you: small files, no framework, few dependencies.
3. Add a test for any new rule of the world, and run `npm test`. No model is needed.
4. If you change a prompt or a rule, say so clearly, since old and new runs can then no longer be compared.

Contributions are accepted under the project's [license](LICENSE). You keep the credit for what you wrote.
