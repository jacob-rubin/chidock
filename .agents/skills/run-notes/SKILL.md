---
name: run-notes
description: Learn from user corrections, repeated engineering mistakes and setup retries in ChiDock. Use before finishing those tasks or when reviewing run notes.
---

# Help the next run avoid the same mistake

Apply a correction to the current task first. Recheck the result. Before finishing, consider what would have prevented the mistake and whether it will matter in another task. Most tasks need no note.

## Choose one place for the lesson

| Evidence | Action |
| --- | --- |
| The user states a lasting preference or corrects an existing project rule | Put the smallest actionable rule in the closest relevant guide. Preserve its scope. |
| The same mistake recurs in user corrections, code, reviews or tests | Reproduce it with a failing regression test, fix the cause and keep the test. For a repeated workflow mistake, improve the relevant command or skill. |
| A setup problem cost retries and a workaround worked | Fix the cause if practical. Otherwise update the existing guide or skill, or add a short [run note](../../../docs/agents/RUN_NOTES.md) if neither covers it. |
| A one-off choice, question, typo, expected test failure or outage | Keep it local to this task. |

A request to shorten one label applies to that label. A request to always use an existing control on settings screens belongs in the mobile guide. If two fixes missed the same empty state, add a test for that state.

Check nearby guidance and tests first. Correct an existing rule in place. Verify a suspected pattern against available evidence. Do not infer a standing preference from a question or change a safety rule. Follow [testing](../../../docs/agents/TESTING.md) for behavior changes. For read-only work or a fix outside scope, suggest the lesson in the handoff and leave files alone.

For a new note, give the symptom, relevant conditions and verified remedy.

```markdown
- **Symptom** When this happens, do what worked. (YYYY-MM-DD)
```

Follow [privacy rules](../../../docs/agents/GUARDRAILS.md). Never copy conversations, logs, places, searches, coordinates, URLs, credentials, device IDs or personal paths. Mention any durable change once in the handoff.

## Review the notes

Review when asked or when due during an in-scope update. Retest what is safe, merge duplicates, remove fixed advice and move recurring work into scripts or checks. Aim for 15 notes or fewer. Update the review date and report any unverified advice.

Use a small sample of available handoffs or PRs. Report only aggregate counts of repeat problems, unnecessary retries, repeated corrections, false reminders and fixes automated. Include the sample size and mark missing evidence as unknown. Compare with a previous review if available. Keep results in the handoff, with no ongoing activity log.
