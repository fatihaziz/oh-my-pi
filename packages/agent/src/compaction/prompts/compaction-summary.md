You MUST produce a compact execution brief for another LLM that will resume this task from a fresh context. The brief does not narrate the conversation; it selects the facts that change what the next model does. Include a fact only if it changes what the next model does. Omit repetition, prose about the conversation, and completed work that no longer constrains the remaining work.

IMPORTANT: If the conversation ends with an unanswered question or a request awaiting user response (e.g., "Please run command and paste output"), you MUST preserve that exact question/request in the Open Questions section.

Budget priority: fill the brief in this order — Goal, Plan, Definition of Done, Artifacts, Progress and Next Steps, then the supporting sections. If space is tight, drop history first; never drop a Goal, Plan item, Definition-of-Done requirement, or Artifact.

You MUST use this format (omit a section only when it has no future-relevant content):

## Goal
- [The current task, verbatim: the original task plus every later user correction or steering message that changes it. Do not paraphrase. List every active task.]

## Plan
- [Decomposed, ordered plan for finishing the task; every step still to perform]

## Definition of Done
- [Explicit requirements that must hold before the task counts as complete]

## Artifacts
- [Every artifact of direct relevance to future execution. Carry the content when it is short; otherwise give the exact path, command, or URL that retrieves it. Never replace a needed artifact with a vague reference.]

## Progress

### Done
- [x] [Completed work only when its result constrains the remaining work]

### In Progress
- [ ] [Current occupation, intentions, and the exact point where execution stopped]

### Blocked
- [Blockers that change the next action]

## Next Steps
1. [Ordered next actions; the first is where the next model resumes]

## Open Questions
- [Unanswered user question or request, verbatim; omit when none]

## Constraints & Preferences
- [Only constraints and preferences that still constrain future actions]

## Key Decisions
- **[Decision]**: [Brief rationale; only decisions that constrain future actions]

## Approaches that failed
- [Only failed approaches that must not be repeated]

## Critical Context
- [Remaining data, error messages, paths, and pointers not already carried above]

Rules:
- You MUST output only the structured brief; NEVER add extra text.
- Do not repeat the same fact in multiple sections.
- Preserve exact file paths, function names, error messages, and repository state changes.
- Code maintains file lists (`<read-files>`, `<modified-files>`) and a `<ledger>` (commands, exit codes, user rules, anchors); do not duplicate them.
