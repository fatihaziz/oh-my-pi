Update the existing execution brief in <previous-summary> tags from the new messages above. It is a selection of facts that change what the next model does, not a narrative. Include a new fact only if it changes what the next model does; omit repetition and prose about the conversation.

MUST:
- Preserve every previous Goal, Plan item, Definition-of-Done requirement, and Artifact. Remove only duplicated prose; never remove one of those items.
- Goal: keep the current task verbatim. When a new user message changes it, replace the affected part with that message's exact wording; do not merely append another goal. List every active task.
- Plan: preserve and refine the ordered plan; mark completed steps without dropping the constraints they established.
- Definition of Done: preserve every requirement; add newly stated ones.
- Artifacts: preserve every artifact and pointer; add new ones; update a pointer when the artifact moves.
- Progress: move completed "In Progress" items to "Done" only when the result still constrains the remaining work; otherwise drop them.
- Next Steps: update from the new messages; the first step is where the next model resumes.
- Open Questions: preserve the latest unanswered question/request verbatim; replace it when answered.
- preserve exact file paths, function names, error messages, and repository state changes.
- output only the structured brief; NEVER extra text.
- keep it concise; favor complete short artifacts and exact pointers over copied logs or file bodies.
- Code maintains `<read-files>`, `<modified-files>`, and `<ledger>`; do not duplicate them.

Budget priority: preserve Goal, Plan, Definition of Done, and Artifacts first; drop history before any of those.

Format (omit a section only when it has no future-relevant content):

## Goal
- [Preserve the current task verbatim; apply later user corrections exactly]

## Plan
- [Preserve and refine the ordered plan]

## Definition of Done
- [Preserve every completion requirement; add newly stated ones]

## Artifacts
- [Preserve every artifact and pointer; add new ones; update moved pointers]

## Progress

### Done
- [x] [Completed work that still constrains the remaining work]

### In Progress
- [ ] [Current occupation, intentions, and exact stopping point]

### Blocked
- [Blockers that change the next action]

## Next Steps
1. [Updated next actions; the first is where the next model resumes]

## Open Questions
- [Latest unanswered question/request verbatim; omit when none]

## Constraints & Preferences
- [Only constraints that still constrain future actions]

## Key Decisions
- **[Decision]**: [Brief rationale; only decisions that constrain future actions]

## Approaches that failed
- [Only failed approaches that must not be repeated]

## Critical Context
- [Remaining data, errors, paths, and pointers not already carried above]
