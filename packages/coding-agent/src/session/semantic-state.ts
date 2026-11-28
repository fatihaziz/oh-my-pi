import type { SessionEntry } from "./session-entries";
import { AUTO_COMPACTION_NOTE_MARKER, CONTEXT_NOTES_ENTRY_TYPE, type ContextNotesEntry } from "./context-notes";

/** Index of the last real user message on the branch, or -1. */
export function lastUserMessageIndex(entries: readonly SessionEntry[]): number {
	for (let index = entries.length - 1; index >= 0; index--) {
		const entry = entries[index];
		if (entry.type === "message" && entry.message.role === "user") return index;
	}
	return -1;
}

/**
 * Whether the latest notebook revision after `afterIndex` was written by the
 * model rather than by the automatic compaction mirror. A latest auto-only
 * note does not count: the mirror's section starts with its marker, while a
 * model-written notebook carries its own text before that section.
 */
export function hasFreshSemanticState(entries: readonly SessionEntry[], afterIndex: number): boolean {
	for (let index = entries.length - 1; index > afterIndex; index--) {
		const entry = entries[index];
		if (entry.type !== "custom" || entry.customType !== CONTEXT_NOTES_ENTRY_TYPE) continue;
		const data = entry.data as Partial<ContextNotesEntry> | undefined;
		const text = typeof data?.text === "string" ? data.text.trim() : "";
		return text.length > 0 && !text.startsWith(AUTO_COMPACTION_NOTE_MARKER);
	}
	return false;
}
