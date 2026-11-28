import { describe, expect, it } from "bun:test";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import path from "node:path";
import { prepareCompaction, resolveThresholdTokens } from "@oh-my-pi/pi-agent-core/compaction";
import type { Model } from "@oh-my-pi/pi-ai";
import { getProjectAgentDir } from "@oh-my-pi/pi-utils";
import {
	matchModelCompactionThreshold,
	parseCompactionPointInput,
	validateAgentCompactionThresholdOverrides,
} from "@oh-my-pi/pi-coding-agent/config/compaction-threshold";
import { Settings } from "@oh-my-pi/pi-coding-agent/config/settings";
import {
	cfgCompactionModelThresholds,
	cfgCompactionRetainedPercent,
} from "@oh-my-pi/pi-coding-agent/session/context-settings";
import { SessionManager } from "@oh-my-pi/pi-coding-agent/session/session-manager";
import {
	describeModelCompactionPoint,
	planModelCompactionPoint,
	previewModelCompactionPoint,
	resolveModelCompactionSettings,
	setModelCompactionPoint,
} from "@oh-my-pi/pi-coding-agent/session/model-compaction-threshold";
import { compactionThresholdSettings, createSubagentSettings } from "@oh-my-pi/pi-coding-agent/task/executor";
import { cfgTaskAgentCompactionThresholdOverrides } from "@oh-my-pi/pi-coding-agent/task/settings";

async function withConfigDirs(run: (dirs: { root: string; agentDir: string; cwd: string }) => Promise<void>) {
	const root = await fs.mkdtemp(path.join(os.tmpdir(), "omp-compaction-threshold-"));
	const agentDir = path.join(root, "agent");
	const cwd = path.join(root, "project");
	await fs.mkdir(agentDir, { recursive: true });
	await fs.mkdir(cwd, { recursive: true });
	try {
		await run({ root, agentDir, cwd });
	} finally {
		await fs.rm(root, { recursive: true, force: true });
	}
}

function overridesYaml(value: unknown): string {
	return JSON.stringify({ task: { agentCompactionThresholdOverrides: value } });
}

describe("task.agentCompactionThresholdOverrides", () => {
	it("normalizes token counts and percentages into both threshold fields", () => {
		expect(validateAgentCompactionThresholdOverrides(undefined)).toEqual({});
		expect(validateAgentCompactionThresholdOverrides(null)).toEqual({});
		expect(
			validateAgentCompactionThresholdOverrides({ scout: "80%", task: 90000, eval: " 12.5% ", cleared: null }),
		).toEqual({
			scout: { thresholdPercent: 80, thresholdTokens: -1 },
			task: { thresholdPercent: -1, thresholdTokens: 90000 },
			eval: { thresholdPercent: 12.5, thresholdTokens: -1 },
		});
	});

	it("rejects malformed maps and entries with the offending setting path", () => {
		const malformed: [unknown, string][] = [
			["scout: 80%", "Invalid task.agentCompactionThresholdOverrides:"],
			[[], "Invalid task.agentCompactionThresholdOverrides:"],
			[{ scout: { thresholdPercent: 80 } }, "task.agentCompactionThresholdOverrides.scout"],
			[{ scout: [] }, "task.agentCompactionThresholdOverrides.scout"],
			[{ scout: "80" }, "task.agentCompactionThresholdOverrides.scout"],
			[{ scout: "0%" }, "task.agentCompactionThresholdOverrides.scout"],
			[{ scout: "101%" }, "task.agentCompactionThresholdOverrides.scout"],
			[{ scout: 0 }, "task.agentCompactionThresholdOverrides.scout"],
			[{ scout: -1 }, "task.agentCompactionThresholdOverrides.scout"],
			[{ scout: 1.5 }, "task.agentCompactionThresholdOverrides.scout"],
			[{ scout: Number.POSITIVE_INFINITY }, "task.agentCompactionThresholdOverrides.scout"],
		];
		for (const [value, message] of malformed) {
			expect(() => validateAgentCompactionThresholdOverrides(value)).toThrow(message);
		}
	});

	it("rejects malformed values while loading settings", async () => {
		await withConfigDirs(async ({ agentDir, cwd }) => {
			const configPath = path.join(agentDir, "config.yml");
			for (const value of [[], { scout: { thresholdPercent: 80 } }, { scout: "80" }]) {
				await Bun.write(configPath, overridesYaml(value));
				await expect(Settings.loadReadOnly({ agentDir, cwd })).rejects.toThrow(
					"task.agentCompactionThresholdOverrides",
				);
			}
		});
	});

	it("lets a higher-priority layer replace or clear a lower-priority entry", async () => {
		await withConfigDirs(async ({ root, agentDir, cwd }) => {
			await Bun.write(path.join(agentDir, "config.yml"), overridesYaml({ scout: 90000, task: 50000 }));
			const overlay = path.join(root, "overlay.yml");
			await Bun.write(overlay, overridesYaml({ scout: "80%", task: null }));

			const settings = await Settings.loadReadOnly({ agentDir, cwd, configFiles: [overlay] });
			expect(
				validateAgentCompactionThresholdOverrides(cfgTaskAgentCompactionThresholdOverrides.get(settings)),
			).toEqual({ scout: { thresholdPercent: 80, thresholdTokens: -1 } });
		});
	});

	it("rejects invalid set and override calls without changing the effective value", () => {
		const settings = Settings.isolated();
		cfgTaskAgentCompactionThresholdOverrides.override(settings, { scout: 90000 });

		expect(() => cfgTaskAgentCompactionThresholdOverrides.set(settings, { scout: "eighty" })).toThrow(
			"task.agentCompactionThresholdOverrides.scout",
		);
		expect(() => cfgTaskAgentCompactionThresholdOverrides.override(settings, { scout: Number.NaN })).toThrow(
			"task.agentCompactionThresholdOverrides.scout",
		);
		expect(cfgTaskAgentCompactionThresholdOverrides.get(settings)).toEqual({ scout: 90000 });
	});
});

describe("compaction.modelThresholds", () => {
	it("parses typed compaction points into persisted entries", () => {
		expect(parseCompactionPointInput("90000")).toBe(90000);
		expect(parseCompactionPointInput("90k")).toBe(90000);
		expect(parseCompactionPointInput("2M")).toBe(2_000_000);
		expect(parseCompactionPointInput("1b")).toBe(1_000_000_000);
		expect(parseCompactionPointInput(" 12.5% ")).toBe("12.5%");
		expect(parseCompactionPointInput("  ")).toBeNull();
		expect(parseCompactionPointInput("f400k")).toBe("f400000");
		expect(parseCompactionPointInput("F2M")).toBe("f2000000");
		for (const input of ["abc", "0", "1.5m", "90 kb", "101%", "-5", "f0", "ff1", "f80%"]) {
			expect(() => parseCompactionPointInput(input)).toThrow("Invalid compaction point");
		}
	});

	it("prefers the exact model key, then the longest matching prefix", () => {
		const raw = { "openrouter/*": 50000, "openrouter/anthropic/*": "60%", "openrouter/anthropic/opus": 90000 };
		expect(matchModelCompactionThreshold(raw, { provider: "openrouter", id: "anthropic/opus" })?.key).toBe(
			"openrouter/anthropic/opus",
		);
		expect(matchModelCompactionThreshold(raw, { provider: "openrouter", id: "anthropic/sonnet" })?.key).toBe(
			"openrouter/anthropic/*",
		);
		expect(matchModelCompactionThreshold(raw, { provider: "openrouter", id: "google/gemini" })?.key).toBe(
			"openrouter/*",
		);
		expect(matchModelCompactionThreshold(raw, { provider: "anthropic", id: "opus" })).toBeUndefined();
		expect(() => cfgCompactionModelThresholds.set(Settings.isolated(), { opus: 1000 })).toThrow(
			'compaction.modelThresholds key "opus"',
		);
	});

	it("lets a per-agent override outrank model entries without hiding them from that agent's children", () => {
		const deepseek = { provider: "deepseek", id: "v4" };
		const root = Settings.isolated({
			"compaction.thresholdPercent": 80,
			"compaction.modelThresholds": { "deepseek/*": 90000 },
		});
		expect(resolveModelCompactionSettings(root, deepseek)).toMatchObject({ baseWindowTokens: 90000 });

		const agent = createSubagentSettings(
			root,
			compactionThresholdSettings({ thresholdPercent: 50, thresholdTokens: -1 }),
		);
		expect(resolveModelCompactionSettings(agent, deepseek)).toMatchObject({
			thresholdPercent: 50,
			thresholdTokens: -1,
		});

		// An exact entry added while the agent runs (the /models hub) must not take over.
		cfgCompactionModelThresholds.override(root, { "deepseek/*": 90000, "deepseek/v4": 120000 });
		expect(resolveModelCompactionSettings(root, deepseek)).toMatchObject({ baseWindowTokens: 120000 });
		expect(resolveModelCompactionSettings(agent, deepseek)).toMatchObject({
			thresholdPercent: 50,
			thresholdTokens: -1,
		});

		const grandchild = createSubagentSettings(agent);
		expect(resolveModelCompactionSettings(grandchild, deepseek)).toMatchObject({ baseWindowTokens: 120000 });
	});

	it("scales the configured policy from a token entry instead of triggering at it", () => {
		const terra = { provider: "openai", id: "gpt-5.6-terra" };
		const window = 1_050_000;
		const byDefault = Settings.isolated({ "compaction.modelThresholds": { "openai/gpt-5.6-terra": 400_000 } });
		// Reserve policy: the base minus max(15%, 16384).
		expect(resolveThresholdTokens(window, resolveModelCompactionSettings(byDefault, terra))).toBe(340_000);

		const byPercent = Settings.isolated({
			"compaction.thresholdPercent": 80,
			"compaction.modelThresholds": { "openai/gpt-5.6-terra": 400_000 },
		});
		expect(resolveThresholdTokens(window, resolveModelCompactionSettings(byPercent, terra))).toBe(320_000);

		// A global fixed trigger is not a scale; the model's base replaces it.
		const byFixed = Settings.isolated({
			"compaction.thresholdTokens": 40_000,
			"compaction.modelThresholds": { "openai/gpt-5.6-terra": 400_000 },
		});
		expect(resolveThresholdTokens(window, resolveModelCompactionSettings(byFixed, terra))).toBe(340_000);

		// A percentage entry still scales the real window.
		const byModelPercent = Settings.isolated({ "compaction.modelThresholds": { "openai/gpt-5.6-terra": "50%" } });
		expect(resolveThresholdTokens(window, resolveModelCompactionSettings(byModelPercent, terra))).toBe(525_000);

		// An `f`-prefixed entry is the exact trigger, whatever the policy.
		const byModelFixed = Settings.isolated({
			"compaction.thresholdPercent": 80,
			"compaction.modelThresholds": { "openai/gpt-5.6-terra": "f400000" },
		});
		expect(resolveThresholdTokens(window, resolveModelCompactionSettings(byModelFixed, terra))).toBe(400_000);
		// Agent entries are always exact triggers, so the prefix is not part of their syntax.
		expect(() => validateAgentCompactionThresholdOverrides({ task: "f90000" })).toThrow(
			"task.agentCompactionThresholdOverrides.task",
		);
	});

	it("refuses a hub edit that a project entry for the same model would shadow", async () => {
		await withConfigDirs(async ({ agentDir, cwd }) => {
			await Bun.write(
				path.join(getProjectAgentDir(cwd), "settings.json"),
				JSON.stringify({ compaction: { modelThresholds: { "deepseek/v4": 50000 } } }),
			);
			const settings = await Settings.loadReadOnly({ agentDir, cwd });
			const deepseek = { provider: "deepseek", id: "v4" } as Model;
			const other = { provider: "deepseek", id: "r2" } as Model;

			expect(() => setModelCompactionPoint(settings, deepseek, "90k")).toThrow("project config");
			expect(resolveModelCompactionSettings(settings, deepseek)).toMatchObject({ baseWindowTokens: 50000 });
			expect(setModelCompactionPoint(settings, other, "90k")).toMatchObject({ kind: "saved", entry: 90000 });
			expect(resolveModelCompactionSettings(settings, other)).toMatchObject({ baseWindowTokens: 90000 });
		});
	});

	it("writes a point past the standard window only once confirmed, and rejects one past the largest window", () => {
		const settings = Settings.isolated({ extendedContext: false });
		const model = {
			provider: "openai",
			id: "gpt-5.6-terra",
			contextWindow: 272_000,
			cost: { longContext: { inputThreshold: 272_000 } },
		} as Model;
		const tiers = { standard: 272_000, extended: 1_050_000 };

		// Opening the extended window needs a second Enter; the warning says when input reaches the premium tier.
		expect(setModelCompactionPoint(settings, model, "400k", { tiers })).toMatchObject({
			kind: "confirm",
			extendedWindow: 1_050_000,
			premiumFrom: 272_000,
		});
		expect(resolveModelCompactionSettings(settings, model).baseWindowTokens).toBeUndefined();
		// The premium note follows the scaled trigger: a 300k base compacts at 255k, inside the standard tier.
		const insideTier = setModelCompactionPoint(settings, model, "300k", { tiers });
		expect(insideTier).toMatchObject({ kind: "confirm", extendedWindow: 1_050_000 });
		expect(insideTier).not.toHaveProperty("premiumFrom");

		// Saved: 400k minus the 60k reserve, on the extended window.
		expect(setModelCompactionPoint(settings, model, "400k", { tiers, confirmed: true })).toMatchObject({
			kind: "saved",
			entry: 400_000,
			trigger: { kind: "scaled", tokens: 340_000, share: 85, scaledFrom: 400_000, fromBase: true },
		});
		expect(resolveModelCompactionSettings(settings, model).baseWindowTokens).toBe(400_000);
		expect(setModelCompactionPoint(settings, model, "200k", { tiers })).toMatchObject({
			kind: "saved",
			entry: 200_000,
		});

		expect(() => setModelCompactionPoint(settings, model, "1100k", { tiers, confirmed: true })).toThrow();
		// Without tiers the current window is the ceiling.
		expect(() => setModelCompactionPoint(settings, model, "300k")).toThrow();
		expect(resolveModelCompactionSettings(settings, model).baseWindowTokens).toBe(200_000);
	});

	it("needs room above a fixed trigger: the standard window opens the extended one and the max is rejected", () => {
		const settings = Settings.isolated({ extendedContext: false });
		const model = { provider: "openai", id: "gpt-5.6-terra", contextWindow: 272_000, cost: {} } as Model;
		const tiers = { standard: 272_000, extended: 1_050_000 };

		// A base equal to the standard window fits it; a fixed trigger there needs the extended one.
		expect(setModelCompactionPoint(settings, model, "272k", { tiers })).toMatchObject({
			kind: "saved",
			entry: 272_000,
		});
		expect(setModelCompactionPoint(settings, model, "f272k", { tiers })).toMatchObject({
			kind: "confirm",
			extendedWindow: 1_050_000,
		});
		expect(setModelCompactionPoint(settings, model, "f272k", { tiers, confirmed: true })).toMatchObject({
			kind: "saved",
			entry: "f272000",
			trigger: { kind: "fixed", tokens: 272_000 },
		});
		expect(resolveModelCompactionSettings(settings, model)).toMatchObject({ thresholdTokens: 272_000 });
		expect(() => setModelCompactionPoint(settings, model, "f1050k", { tiers, confirmed: true })).toThrow();
	});

	it("skips the warning when extended context is already on", () => {
		const settings = Settings.isolated({ extendedContext: true });
		const model = { provider: "openai", id: "gpt-5.6-terra", contextWindow: 1_050_000 } as Model;
		expect(
			setModelCompactionPoint(settings, model, "400k", { tiers: { standard: 272_000, extended: 1_050_000 } }),
		).toMatchObject({ kind: "saved", entry: 400_000 });
	});

	it("plans where each kind of typed limit compacts, and nothing for input submit would reject", () => {
		const settings = Settings.isolated({ extendedContext: false });
		const model = { provider: "openai", id: "gpt-5.6-terra", contextWindow: 272_000 } as Model;
		const tiers = { standard: 272_000, extended: 1_050_000 };
		const plan = (input: string) => planModelCompactionPoint(settings, model, input, tiers);

		expect(plan("400k")).toMatchObject({
			window: 1_050_000,
			trigger: { kind: "scaled", tokens: 340_000, scaledFrom: 400_000, fromBase: true },
		});
		// A base inside the standard window keeps the model on it.
		expect(plan("200k")).toMatchObject({ window: 272_000, trigger: { tokens: 170_000, fromBase: true } });
		expect(plan("f400k")).toMatchObject({ window: 1_050_000, trigger: { kind: "fixed", tokens: 400_000 } });
		expect(plan("50%")).toMatchObject({ window: 272_000, trigger: { tokens: 136_000, share: 50, fromBase: false } });
		expect(plan("")).toMatchObject({ reset: true, window: 272_000, trigger: { tokens: 231_200, fromBase: false } });
		for (const rejected of ["abc", "1100k", "f1050k"]) {
			expect(plan(rejected)).toBeUndefined();
			expect(previewModelCompactionPoint(settings, model, rejected, tiers)).toBeUndefined();
		}
	});

	it("reports fractional shares exactly", () => {
		const settings = Settings.isolated({ extendedContext: false });
		const model = { provider: "openai", id: "gpt-5.6-terra", contextWindow: 272_000 } as Model;
		const tiers = { standard: 272_000, extended: 1_050_000 };
		expect(planModelCompactionPoint(settings, model, "12.5%", tiers)?.trigger).toMatchObject({ share: 12.5 });
		expect(planModelCompactionPoint(settings, model, "0.5%", tiers)?.trigger).toMatchObject({ share: 1 });
		// The reserve policy's share is the exact ratio, not a rounded percentage: 100k − 16,384 of 100k.
		expect(planModelCompactionPoint(settings, model, "100k", tiers)?.trigger).toMatchObject({ share: 83.616 });
	});

	it("shows a fixed trigger at or past the window as capped at the window less its reserve", () => {
		// A provider capping the window below the configured trigger (Factory serves Kimi K3 with 196,608).
		const capped = { provider: "factory-droid", id: "kimi-k3", contextWindow: 196_608 } as Model;
		const global = Settings.isolated({ "compaction.thresholdTokens": 300_000 });
		const point = describeModelCompactionPoint(global, capped);
		expect(point).toMatchObject({ tokens: 167_117, source: "global" });
		expect(point.basis).toContain("capped by window");
		const wide = { provider: "anthropic", id: "claude-opus-5-5", contextWindow: 1_000_000 } as Model;
		expect(describeModelCompactionPoint(global, wide)).toMatchObject({ tokens: 300_000, basis: "fixed" });
		// One token below the window is still the user's exact trigger.
		const justBelow = Settings.isolated({ "compaction.thresholdTokens": 196_607 });
		expect(describeModelCompactionPoint(justBelow, capped)).toMatchObject({ tokens: 196_607, basis: "fixed" });

		// A prefix entry the model falls back to; an entry below the window stays exact.
		const prefixed = Settings.isolated({ "compaction.modelThresholds": { "factory-droid/*": "f300000" } });
		expect(planModelCompactionPoint(prefixed, capped, "", undefined)?.trigger).toEqual({
			kind: "fixed",
			tokens: 167_117,
			cappedFrom: 300_000,
		});
		expect(planModelCompactionPoint(prefixed, capped, "f190k", undefined)?.trigger).toEqual({
			kind: "fixed",
			tokens: 190_000,
		});
	});

	it("plans and saves a reset as the prefix entry the model falls back to", () => {
		const settings = Settings.isolated({ extendedContext: false });
		cfgCompactionModelThresholds.set(settings, { "openai/*": "f100000", "openai/gpt-5.6-terra": 400_000 });
		const model = { provider: "openai", id: "gpt-5.6-terra", contextWindow: 1_050_000 } as Model;
		const tiers = { standard: 272_000, extended: 1_050_000 };
		expect(planModelCompactionPoint(settings, model, "", tiers)).toMatchObject({
			reset: true,
			trigger: { kind: "fixed", tokens: 100_000 },
		});
		expect(setModelCompactionPoint(settings, model, "", { tiers })).toMatchObject({
			kind: "saved",
			entry: undefined,
			trigger: { kind: "fixed", tokens: 100_000 },
		});
	});
});

describe("compaction.retainedPercent", () => {
	it("derives both retained budgets from the active window across a model switch", () => {
		const settings = Settings.isolated({
			"compaction.retainedPercent": 17,
			"compaction.keepRecentTokens": 12_000,
			"compaction.v2RetainedMessageBudget": 12_000,
		});
		const resolved = (contextWindow?: number) =>
			resolveModelCompactionSettings(settings, { provider: "deepseek", id: "v4", contextWindow });
		expect(resolved(200_000)).toMatchObject({ keepRecentTokens: 34_000, v2RetainedMessageBudget: 34_000 });
		expect(resolved(1_000_000)).toMatchObject({ keepRecentTokens: 170_000, v2RetainedMessageBudget: 170_000 });
		expect(resolved(1_048_576)).toMatchObject({ keepRecentTokens: 178_258, v2RetainedMessageBudget: 178_258 });
		expect(resolved(922_000)).toMatchObject({ keepRecentTokens: 156_740, v2RetainedMessageBudget: 156_740 });
		// Nearest integer, never below one token.
		expect(resolved(200_003).keepRecentTokens).toBe(34_001);
		expect(resolved(3).keepRecentTokens).toBe(1);

		// The share is a retained-budget target, not a trigger: per-model triggers stay put.
		const model = { provider: "deepseek", id: "v4", contextWindow: 200_000 };
		const noShare = Settings.isolated({ "compaction.keepRecentTokens": 12_000 });
		expect(resolveThresholdTokens(200_000, resolved(200_000))).toBe(
			resolveThresholdTokens(200_000, resolveModelCompactionSettings(noShare, model)),
		);
	});

	it("reuses the resolved policy while the snapshot, share, and window are unchanged", () => {
		const settings = Settings.isolated({ "compaction.retainedPercent": 17 });
		const model = { provider: "deepseek", id: "v4", contextWindow: 200_000 };
		expect(resolveModelCompactionSettings(settings, model)).toBe(resolveModelCompactionSettings(settings, model));
	});

	it("keeps the configured counts when disabled or when the window is unknown or not finite", () => {
		const configured = { "compaction.keepRecentTokens": 125_829, "compaction.v2RetainedMessageBudget": 125_829 };
		for (const model of [
			{ provider: "deepseek", id: "v4" },
			{ provider: "deepseek", id: "v4", contextWindow: 0 },
			{ provider: "deepseek", id: "v4", contextWindow: Number.NaN },
			{ provider: "deepseek", id: "v4", contextWindow: Number.POSITIVE_INFINITY },
		]) {
			expect(resolveModelCompactionSettings(Settings.isolated(configured), model)).toMatchObject({
				keepRecentTokens: 125_829,
				v2RetainedMessageBudget: 125_829,
			});
		}
		const off = Settings.isolated({ ...configured, "compaction.retainedPercent": -1 });
		expect(
			resolveModelCompactionSettings(off, { provider: "deepseek", id: "v4", contextWindow: 1_000_000 }),
		).toMatchObject({ keepRecentTokens: 125_829, v2RetainedMessageBudget: 125_829 });
	});

	it("rejects nonsensical shares at the settings boundary", () => {
		for (const percent of [0, -2, 100.1, Number.NaN, Number.POSITIVE_INFINITY, "17"]) {
			expect(() => Settings.isolated({ "compaction.retainedPercent": percent })).toThrow(
				"compaction.retainedPercent",
			);
			expect(() => cfgCompactionRetainedPercent.set(Settings.isolated(), percent as never)).toThrow(
				"compaction.retainedPercent",
			);
		}
		const settings = Settings.isolated();
		cfgCompactionRetainedPercent.set(settings, 17);
		expect(cfgCompactionRetainedPercent.get(settings)).toBe(17);
		expect(() => cfgCompactionRetainedPercent.set(settings, 0)).toThrow("compaction.retainedPercent");
		expect(cfgCompactionRetainedPercent.get(settings)).toBe(17);
	});

	it("leaves per-model triggers and per-agent overrides independent of the share", () => {
		const model = { provider: "deepseek", id: "v4", contextWindow: 200_000 };
		const root = Settings.isolated({
			"compaction.retainedPercent": 17,
			"compaction.thresholdPercent": 80,
			"compaction.modelThresholds": { "deepseek/*": 90_000 },
		});
		const rootSettings = resolveModelCompactionSettings(root, model);
		expect(rootSettings).toMatchObject({ baseWindowTokens: 90_000, keepRecentTokens: 34_000 });
		expect(resolveThresholdTokens(200_000, rootSettings)).toBe(72_000);

		const agent = createSubagentSettings(
			root,
			compactionThresholdSettings({ thresholdPercent: 50, thresholdTokens: -1 }),
		);
		const agentSettings = resolveModelCompactionSettings(agent, model);
		expect(agentSettings).toMatchObject({ thresholdPercent: 50, keepRecentTokens: 34_000 });
		expect(agentSettings.baseWindowTokens).toBeUndefined();
		expect(resolveThresholdTokens(200_000, agentSettings)).toBe(100_000);
	});

	it("carries the resolved share into the retained tail compaction actually keeps", () => {
		const manager = SessionManager.inMemory();
		const filler = "x".repeat(20_000);
		for (let turn = 0; turn < 10; turn++) {
			manager.appendMessage({
				role: "user",
				content: [{ type: "text", text: filler }],
				timestamp: turn * 2,
			});
			manager.appendMessage({
				role: "assistant",
				content: [{ type: "text", text: filler }],
				api: "anthropic-messages",
				provider: "anthropic",
				model: "claude-sonnet-4-5",
				stopReason: "stop",
				usage: {
					input: 10,
					output: 10,
					cacheRead: 0,
					cacheWrite: 0,
					totalTokens: 20,
					cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
				},
				timestamp: turn * 2 + 1,
			});
		}
		const branch = manager.getBranch();
		const model = { provider: "deepseek", id: "v4", contextWindow: 200_000 } as Model;
		const resolved = resolveModelCompactionSettings(
			Settings.isolated({ "compaction.retainedPercent": 17 }),
			model,
		);
		expect(resolved.keepRecentTokens).toBe(34_000);

		const preparation = prepareCompaction(branch, resolved, model);
		const fixed = prepareCompaction(
			branch,
			{ ...resolved, keepRecentTokens: 20_000, v2RetainedMessageBudget: 20_000 },
			model,
		);
		if (!preparation || !fixed) throw new Error("expected both preparations to find history to summarize");
		// Cut points land only on turn boundaries, so the kept tail is the
		// largest whole-turn suffix under each target: three turns for the 17%
		// share, two for the fixed default. The target is a budget, not the
		// guarantee; summary and system-prompt tokens are not part of it.
		expect(preparation.recentMessages.length).toBeGreaterThan(fixed.recentMessages.length);
		expect(preparation.recentMessages.slice(-fixed.recentMessages.length)).toEqual(fixed.recentMessages);
		expect(preparation.firstKeptEntryId).not.toBe(fixed.firstKeptEntryId);
		expect(preparation.messagesToSummarize.length).toBeGreaterThan(0);
	});
});
