import { describe, expect, it } from "bun:test";
import * as fs from "node:fs/promises";
import * as path from "node:path";

const promptsDir = path.resolve(import.meta.dir, "../../agent/src/compaction/prompts");

async function readPrompt(name: string): Promise<string> {
	return fs.readFile(path.join(promptsDir, name), "utf8");
}

function expectSectionsInOrder(text: string, sections: readonly string[]): void {
	for (const section of sections) {
		if (!text.includes(`\n${section}\n`)) throw new Error(`missing required section: ${section}`);
	}
	const positions = sections.map(section => text.indexOf(`\n${section}\n`));
	expect(positions).toEqual([...positions].sort((left, right) => left - right));
}

describe("compaction prompt contract (SSSM appendix A)", () => {
	it("keeps the execution-brief selection rule, artifacts rule, and required block order", async () => {
		const prompt = await readPrompt("compaction-summary.md");
		expect(prompt).toContain("only if it changes what the next model does");
		expect(prompt).toContain("does not narrate");
		expect(prompt).toContain("verbatim");
		expect(prompt).toContain("Carry the content when it is short");
		expect(prompt).toContain("Never replace a needed artifact with a vague reference");
		expect(prompt).toContain("If space is tight, drop history first");
		expectSectionsInOrder(prompt, [
			"## Goal",
			"## Plan",
			"## Definition of Done",
			"## Artifacts",
			"## Progress",
			"## Next Steps",
			"## Open Questions",
		]);
	});

	it("keeps the update prompt preserving every required block and the task wording", async () => {
		const prompt = await readPrompt("compaction-update-summary.md");
		expect(prompt).toContain("Preserve every previous Goal, Plan item, Definition-of-Done requirement, and Artifact");
		expect(prompt).toContain("only if it changes what the next model does");
		expect(prompt).toContain("do not merely append another goal");
		expect(prompt).toContain("preserve every artifact and pointer");
		expect(prompt).not.toContain("MAY remove irrelevant content");
		expectSectionsInOrder(prompt, [
			"## Goal",
			"## Plan",
			"## Definition of Done",
			"## Artifacts",
			"## Progress",
			"## Next Steps",
		]);
	});
});
