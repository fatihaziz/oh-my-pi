import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import type { PlanSaveOverlayResult } from "@oh-my-pi/pi-coding-agent/modes/view-model/overlays/plan-save-overlay";
import { signal } from "@oh-my-pi/pi-tui";
import { Settings } from "../../../src/config/settings";
import { PlanSave } from "../../../src/ui/overlays/panels/plan-save";
import { mountOverlay } from "../../helpers/overlay-terminal";
import { currentTheme, setCurrentTheme } from "@oh-my-pi/pi-tui/theme/runtime";

const restoreTheme = currentTheme();
afterAll(() => setCurrentTheme(restoreTheme));

describe("plan save overlay", () => {
	beforeAll(async () => {
		await Settings.init({ inMemory: true });
	});

	it("saves the current generated suggestion when the path is empty", async () => {
		const done = Promise.withResolvers<PlanSaveOverlayResult | undefined>();
		const suggested = signal("PLAN.md");
		const term = mountOverlay(
			() => PlanSave({ suggestedPath: suggested, onSave: async path => path, onDone: done.resolve }),
			{
				focusKind: "input",
			},
		);
		try {
			expect(term.screen().join("\n")).toContain("PLAN.md");
			suggested.set("AUTO_QA_PLAN.md");
			term.press("enter");
			expect(await done.promise).toEqual({ path: "AUTO_QA_PLAN.md" });
		} finally {
			term.dispose();
		}
	});

	it("keeps the accepted path editable on a failed write and closes on success", async () => {
		const done = Promise.withResolvers<PlanSaveOverlayResult | undefined>();
		const writes: string[] = [];
		const suggested = signal("AUTO_QA_PLAN.md");
		const first = Promise.withResolvers<string>();
		const term = mountOverlay(
			() =>
				PlanSave({
					suggestedPath: suggested,
					onSave: async path => {
						writes.push(path);
						return writes.length === 1 ? await first.promise : `/saved/${path}`;
					},
					onDone: done.resolve,
				}),
			{ focusKind: "input" },
		);
		try {
			term.press("tab");
			suggested.set("LATE.md");
			term.press("enter");
			expect(writes).toEqual(["AUTO_QA_PLAN.md"]);
			expect(term.screen().join("\n")).toContain("Saving");
			term.press("enter");
			expect(writes).toHaveLength(1);
			first.reject(new Error("Plan file already exists"));
			const rendered = Promise.withResolvers<void>();
			setImmediate(rendered.resolve);
			await rendered.promise;
			term.render();
			expect(term.screen().join("\n")).toContain("Plan file already exists");
			term.paste(".copy");
			term.press("enter");
			expect(await done.promise).toEqual({ path: "/saved/AUTO_QA_PLAN.md.copy" });
		} finally {
			term.dispose();
		}
	});
});
