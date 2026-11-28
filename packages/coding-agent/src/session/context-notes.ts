import { prompt } from "@oh-my-pi/pi-utils";
import type { CustomEntry, SessionEntry } from "./session-entries";
import contextNotesPrompt from "../prompts/system/context-notes.md" with { type: "text" };

export const CONTEXT_NOTES_ENTRY_TYPE = "experimental_context_notes";
export const MAX_CONTEXT_NOTES_BYTES = 16_384;

export interface ContextNotesEntry {
	version: 1;
	text: string;
}

export interface ContextNotesRevision {
	text: string;
	entryId: string;
}

function isContextNotesEntry(entry: SessionEntry): entry is CustomEntry<unknown> {
	return entry.type === "custom" && entry.customType === CONTEXT_NOTES_ENTRY_TYPE;
}

function isContextNotesData(data: unknown): data is ContextNotesEntry {
	if (data === null || typeof data !== "object") return false;
	const candidate = data as Record<string, unknown>;
	const keys = Object.keys(candidate);
	return (
		keys.length === 2 &&
		keys.includes("version") &&
		keys.includes("text") &&
		candidate.version === 1 &&
		typeof candidate.text === "string" &&
		Buffer.byteLength(candidate.text, "utf8") <= MAX_CONTEXT_NOTES_BYTES
	);
}

/**
 * Returns the latest valid notebook revision visible after the active context-reset boundary.
 * Invalid historical custom entries are ignored so a malformed journal record cannot mask an
 * earlier valid notebook revision.
 */
export function getContextNotes(entries: readonly SessionEntry[]): ContextNotesRevision | undefined {
	for (let index = entries.length - 1; index >= 0; index--) {
		const entry = entries[index];
		if (entry.type === "reset_boundary") return undefined;
		if (!isContextNotesEntry(entry) || !isContextNotesData(entry.data)) continue;
		return { text: entry.data.text, entryId: entry.id };
	}
	return undefined;
}

/**
 * Renders the context injection for the latest visible non-empty notebook revision.
 * An absent or explicitly cleared notebook returns an empty string so callers add no context.
 */
export function renderContextNotes(entries: readonly SessionEntry[]): string {
	const notes = getContextNotes(entries);
	if (!notes || notes.text.length === 0) return "";
	return prompt.render(contextNotesPrompt, { notes: notes.text }).trim();
}

/** Marks the auto-maintained section so repeated compactions replace it in place. */
export const AUTO_COMPACTION_NOTE_MARKER = "<!-- omp:auto-compaction -->";

/** The compaction summary as a notebook section; empty when the summary is empty. */
export function buildCompactionNote(summary: string, tokensBefore: number, at: Date = new Date()): string {
	const text = summary.trim();
	if (text.length === 0) return "";
	return `${AUTO_COMPACTION_NOTE_MARKER}\n## Compaction note ${at.toISOString()} (before: ${tokensBefore} tokens)\n${text}`;
}

function truncateUtf8(text: string, maxBytes: number): string {
	if (maxBytes <= 0) return "";
	if (Buffer.byteLength(text, "utf8") <= maxBytes) return text;
	let bytes = 0;
	let end = 0;
	for (const char of text) {
		const size = Buffer.byteLength(char, "utf8");
		if (bytes + size > maxBytes) break;
		bytes += size;
		end += char.length;
	}
	const cut = text.slice(0, end);
	const lastLine = cut.lastIndexOf("\n");
	return (lastLine > 0 ? cut.slice(0, lastLine) : cut).trimEnd();
}

/**
 * `existing` with its previous auto-compaction section replaced by `note`, or
 * `undefined` when the note cannot fit without shrinking the rest of the
 * notebook. Text written through `context_notes` is always preserved.
 */
export function mergeCompactionNote(existing: string, note: string): string | undefined {
	if (note.length === 0) return undefined;
	const markerAt = existing.indexOf(AUTO_COMPACTION_NOTE_MARKER);
	const base = (markerAt === -1 ? existing : existing.slice(0, markerAt)).trimEnd();
	const separator = base.length > 0 ? "\n\n" : "";
	const room = MAX_CONTEXT_NOTES_BYTES - Buffer.byteLength(base + separator, "utf8");
	if (room <= 0) return undefined;
	const fitted = truncateUtf8(note, room);
	if (!fitted.startsWith(AUTO_COMPACTION_NOTE_MARKER)) return undefined;
	return `${base}${separator}${fitted}`;
}
