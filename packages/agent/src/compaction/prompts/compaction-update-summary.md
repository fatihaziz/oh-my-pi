Update the existing execution brief in <previous-summary> tags from the new messages above. The brief lets another LLM resume this task from a fresh context; it is a handoff of work still to perform, not a narrative of what happened.

MUST:
- preserve all previous-brief information; add new progress, decisions, and context.
- Progress: move completed "In Progress" items to "Done".
- Goal: keep the verbatim or near-verbatim original task; do not paraphrase it away.
- Plan: preserve and refine the decomposed, ordered plan for finishing the task.
- Definition of Done: preserve the completion requirements; add any newly stated ones.
- update "Next Steps" for completed work; the first step is where the next model resumes.
- preserve exact file paths, function names, error messages, and repository state changes.
- MAY remove irrelevant content.
- If new messages end with an unanswered user question/request: add it to Critical Context; replace any previous pending question if answered.
- output only the structured brief; NEVER extra text.
- keep it concise; favor pointers over copied logs or file bodies.
- Code maintains `<read-files>`, `<modified-files>`, and `<ledger>`; focus on intent, decisions, findings, failed approaches, and next steps.

Format (omit inapplicable sections):

## Goal
[Preserve the verbatim task; add new goals only if the task expanded]

## Constraints & Preferences
- [Preserve existing; add new ones discovered]

## Progress

### Done
- [x] [Include previously done and newly completed items]

### In Progress
- [ ] [Current work and exact stopping point, updated from the new messages]

### Blocked
- [Current blockers, remove if resolved]

## Plan
- [Preserved and refined decomposed plan for finishing the task]

## Definition of Done
- [Preserved completion requirements, with any newly stated ones]

## Key Decisions
- **[Decision]**: [Brief rationale] (preserve all previous, add new)

## Approaches that failed
- [Preserve earlier failed approaches and add new ones]

## Next Steps
1. [Update based on current state]

## Critical Context
- [Preserve important context; add new if needed; include pointers to retrievable artifacts]

## Additional Notes
[Other important info not fitting above]
