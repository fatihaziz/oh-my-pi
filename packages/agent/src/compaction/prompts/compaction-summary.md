You MUST produce a compact execution brief for another LLM that will resume this task from a fresh context. This is NOT a narrative of what happened; it is a handoff of the work still to perform. Ground every section in the conversation above.

IMPORTANT: If the conversation ends with an unanswered question or a request awaiting user response (e.g., "Please run command and paste output"), you MUST preserve that exact question/request.

You MUST use this format (omit sections that do not apply):

## Goal
- [Verbatim or near-verbatim copy of the user's original task or request. Do not paraphrase it away.]

## Constraints & Preferences
- [Constraints, requirements, and preferences still in force]

## Progress

### Done
- [x] [Completed work and the state it produced]

### In Progress
- [ ] [Current occupation, intention, and the exact point where execution stopped]

### Blocked
- [Issues preventing progress]

## Plan
- [Decomposed, ordered plan for finishing the task]

## Definition of Done
- [Explicit requirements that must hold before the task counts as complete]

## Key Decisions
- **[Decision]**: [Brief rationale]

## Approaches that failed
- [Attempts that failed and why, so they are not repeated]

## Next Steps
1. [Ordered next actions; the first is where the next model resumes]

## Critical Context
- [Artifacts, file paths, error messages, references, and pointers to information retrievable outside this context]

## Additional Notes
[Anything else required to continue]

Rules:
- You MUST output only the structured brief; NEVER add extra text.
- Keep it concise; favor pointers over copied logs or file bodies.
- Code maintains file lists (`<read-files>`, `<modified-files>`) and a `<ledger>` (commands, exit codes, user rules, anchors); focus on intent, decisions with rationale, findings, failed approaches, and exact file/symbol next steps.
- You MUST preserve exact file paths, function names, error messages, and repository state changes if mentioned.
