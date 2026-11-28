import { describe, expect, it } from "bun:test";
import {
	applyModelTemperature,
	matchModelTemperature,
	validateModelTemperatures,
} from "@oh-my-pi/pi-coding-agent/session/model-temperature";

const model = (provider: string, id: string) => ({ provider, id });

describe("modelTemperatures", () => {
	it("matches an exact selector before a prefix and the longest prefix", () => {
		const map = {
			"9router/*": 1.5,
			"9router/openrouter/deepseek/*": 0,
			"9router/openrouter/deepseek/deepseek-v4.1-flash-1017:nitro": 0.7,
		};
		expect(matchModelTemperature(map, model("9router", "openrouter/deepseek/deepseek-v4.1-flash-1017:nitro"))).toBe(0.7);
		expect(matchModelTemperature(map, model("9router", "openrouter/deepseek/other"))).toBe(0);
		expect(matchModelTemperature(map, model("9router", "openrouter/tencent/hy4-flash:nitro"))).toBe(1.5);
		expect(matchModelTemperature(map, model("openai-codex", "gpt-6.2-sol"))).toBeUndefined();
		expect(matchModelTemperature({}, model("9router", "x"))).toBeUndefined();
	});

	it("replaces the shared temperature, clears it for -1, and leaves unmatched models alone", () => {
		const map = { "openai-codex/*": -1, "9router/*": 0.2 };
		expect(applyModelTemperature({ temperature: 0.7 }, map, model("openai-codex", "gpt-6.2-sol")).temperature).toBeUndefined();
		expect(applyModelTemperature({ temperature: 0.7 }, map, model("9router", "x"))).toEqual({ temperature: 0.2 });
		expect(applyModelTemperature({ temperature: 0.7 }, {}, model("9router", "x"))).toEqual({ temperature: 0.7 });
		expect(applyModelTemperature(undefined, map, model("9router", "x"))).toBeUndefined();
	});

	it("rejects invalid keys and values", () => {
		expect(() => validateModelTemperatures({ "no-slash": 0 })).toThrow(/key/);
		expect(() => validateModelTemperatures({ "provider/*/x": 0 })).toThrow(/key/);
		expect(() => validateModelTemperatures({ "provider/model": 2.5 })).toThrow(/modelTemperatures/);
		expect(() => validateModelTemperatures({ "provider/model": -2 })).toThrow(/modelTemperatures/);
		expect(validateModelTemperatures({ "provider/model": -1, "provider/*": 0 })).toEqual({
			"provider/model": -1,
			"provider/*": 0,
		});
	});
});
