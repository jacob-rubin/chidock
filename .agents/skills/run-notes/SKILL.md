---
name: run-notes
description: Record a setup, tooling or workflow problem that took more than one try, so later ChiDock runs can skip it. Use before finishing a task that needed retries, backtracking or a search for how something works, or when asked to review the run notes.
---

# Save the next run some time

[Run notes](../../../docs/agents/RUN_NOTES.md) hold problems with tools, the sandbox and the workflow, with what works. Product bugs belong in the PR or handoff.

## Decide what is worth keeping

Look back over the task for commands you had to rerun differently, approaches you dropped, and facts you had to hunt for. Keep one only if another run would likely hit it and you saw the fix work. Skip typos, expected failing tests and one-time outages. Most tasks need no note.

## Put it where the next run will look

1. Fix the cause when it is small and within the task's scope. A fix needs no note.
2. If a guide or skill already covers the topic, correct it there.
3. Otherwise add a line to the run notes. Search them first, and update a matching note instead of adding another.

Write what the next run will see, then what works:

```markdown
- **`the error or symptom`** The cause in one sentence, then what works. (YYYY-MM-DD)
```

Follow the [privacy rules](../../../docs/agents/GUARDRAILS.md). Leave out places, searches, coordinates, request URLs, tokens, personal paths, device IDs and pasted logs.

Mention the note in one line of your final reply. If the task was read-only, suggest the note there and leave the file alone.

## Review the notes

When asked to review, test each note that can be checked safely. Delete notes that are fixed or no longer true. Move one that keeps coming up into a script, setting, guide or skill. Aim for 15 notes or fewer, and report what changed.
