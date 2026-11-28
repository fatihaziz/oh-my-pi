import { describe, expect, it } from "bun:test";
import { AUTO_COMPACTION_NOTE_MARKER, CONTEXT_NOTES_ENTRY_TYPE } from "@oh-my-pi/pi-coding-agent/session/context-notes";
import { hasFreshSemanticState, lastUserMessageIndex } from "@oh-my-pi/pi-coding-agent/session/semantic-state";
import type { SessionEntry } from "@oh-my-pi/pi-coding-agent/session/session-entries";

const NOW = "2026-11-28T00:00:00.000Z";

function message(id: string, role: "user" | "assistant" | "toolResult"): SessionEntry {
	return { type: "message", id, parentId: null, timestamp: NOW, message: { role } } as unknown as SessionEntry;
}

function notes(id: string, text: string): SessionEntry {
	return {
		type: "custom",
		id,
		parentId: null,
		timestamp: NOW,
		customType: CONTEXT_NOTES_ENTRY_TYPE,
		data: { version: 1, text },
	} as unknown as SessionEntry;
}

describe("semantic-state boundaries", () => {
	it("finds the last user message", () => {
		const branch = [message("u1", "user"), message("a1", "assistant"), message("u2", "user"), message("t1", "toolResult")];
		expect(lastUserMessageIndex(branch)).toBe(2);
		expect(lastUserMessageIndex([])).toBe(-1);
		expect(lastUserMessageIndex([message("a1", "assistant")])).toBe(-1);
	});

	it("counts only a model-written notebook revision after the user message", () => {
		const userIndex = 0;
		const branch = [message("u1", "user"), message("t1", "toolResult"), notes("n1", "Goal: ship it\nNext: test")];
		expect(hasFreshSemanticState(branch, userIndex)).toBe(true);
		expect(hasFreshSemanticState([message("u1", "user"), message("t1", "toolResult")], userIndex)).toBe(false);
		expect(hasFreshSemanticState([notes("n0", "old state"), message("u1", "user")], 1)).toBe(false);
		expect(
			hasFreshSemanticState([message("u1", "user"), notes("n1", `${AUTO_COMPACTION_NOTE_MARKER}\nsummary`)], userIndex),
		).toBe(false);
		expect(hasFreshSemanticState([message("u1", "user"), notes("n1", "   ")], userIndex)).toBe(false);
	});

	it("uses the latest notebook revision when several exist in the turn", () => {
		const branch = [message("u1", "user"), notes("n1", "state one"), notes("n2", "state two")];
		expect(hasFreshSemanticState(branch, 0)).toBe(true);
		const autoOnly = [
			message("u1", "user"),
			notes("n1", "state one"),
			notes("n2", `${AUTO_COMPACTION_NOTE_MARKER}\nsummary`),
		];
		expect(hasFreshSemanticState(autoOnly, 0)).toBe(false);
	});
});
