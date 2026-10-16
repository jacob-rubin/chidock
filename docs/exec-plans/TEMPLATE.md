# EP-NN: Title

- **Depends on:** EP-xx, EP-yy (merged to `main` first), or none
- **Branch:** `codex/ep-NN-<slug>`
- **Owns:** List the exact paths this plan may create or modify.
- **May also edit:** List narrowly scoped integration points owned by earlier plans, or nothing else.
- **Human steps:** Yes/No

<!-- Authoring guide: Read docs/exec-plans/PLANS.md in full before using this
template. Save the new plan as docs/exec-plans/EP-NN-<slug>.md, replace all
authoring prompts with concrete details, remove instructional comments, and add
the plan to docs/exec-plans/README.md. PLANS.md is the authoritative standard. -->

## Purpose / Big Picture

Describe what someone can do after this plan that they could not do before, and how they can observe it working.

## Progress

<!-- Replace these prompts with granular, plan-specific steps. Check completed
steps and add UTC timestamps: - [x] (YYYY-MM-DD HH:MMZ) Completed behavior.
Split partially completed steps into completed and remaining work. -->

- [ ] Confirm dependencies are done and create the named branch from up-to-date `main`.
- [ ] Add a focused test for the first behavior and observe the intended failure.
- [ ] Implement that behavior and observe the test passing; refactor with tests green.
- [ ] Repeat red-green-refactor for each additional behavior.
- [ ] Run all acceptance checks, record evidence, update the plan and index, and open the pull request.

## Surprises & Discoveries

None yet.

## Decision Log

<!-- Record each decision as: Decision: ... Rationale: ... Date: YYYY-MM-DD.
Include design decisions made while authoring and deviations during execution. -->

None yet.

## Outcomes & Retrospective

Not started.

## Context and Orientation

Describe the relevant current repository state, key files using full repo-relative paths, and how this work fits the system. Define unfamiliar terms on first use. Include the context needed to execute the plan without chat history, and identify the relevant decisions in `docs/TECHNICAL_DECISIONS.md`.

## Plan of Work

Explain the sequence of edits in prose: which files change, what changes, and why. Fix interface names, values, and behaviors so the implementer can proceed without making unresolved design choices. Describe the red-green-refactor increments for behavior changes.

## Concrete Steps

Provide exact commands, working directories, and expected output for each step. Include focused test commands to run before and after implementation. Clearly separate any credential-requiring commands into a **Human steps** block for a person to run; agents must not execute them.

## Validation and Acceptance

Define completion through observable behavior with exact inputs and expected outputs. Name the tests that must exist and provide every command needed to validate the result, including relevant repository checks. For each behavior change, specify the expected failure before implementation and the passing result afterward.

For documentation-only or formatting-only work, state that a failing test is not required and describe the appropriate validation. If a meaningful automated check cannot run locally, record the limitation and alternative validation before implementation.

## Idempotence and Recovery

Explain which steps can be safely repeated and how to recover or roll back if a step fails halfway. Identify any prerequisites or human actions needed to resume.

## Artifacts and Notes

Include short payloads, expected logs, or snippets that help the implementer. During execution, record actual validation commands and key output, including observed red and green results or explicit exceptions. Record exact installed library versions when dependencies change. Never include coordinates, search queries, destinations, full request URLs, or secrets.

## Interfaces and Dependencies

Specify the exact types, function signatures, file paths, environment variables, libraries and major versions, and resource names that must exist at completion. List earlier plans this work depends on and the interfaces it consumes. Explicitly state when a category does not apply.
