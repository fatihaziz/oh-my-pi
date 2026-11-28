import { isRecord } from "@oh-my-pi/pi-utils";

/** `modelTemperatures`: per-model sampling temperature overrides. */
export type ModelTemperatureMap = Record<string, number>;

export const EMPTY_MODEL_TEMPERATURES: ModelTemperatureMap = {};

const MIN_MODEL_TEMPERATURE = -1;
const MAX_MODEL_TEMPERATURE = 2;

function checkModelTemperatureKey(key: string): string | undefined {
	const star = key.indexOf("*");
	if (star !== -1 && star !== key.length - 1) return "`*` is only allowed as the last character";
	const slash = key.indexOf("/");
	if (slash <= 0 || slash === key.length - 1) return "expected `provider/model-id` or a `provider/…*` prefix";
	return undefined;
}

/**
 * Validate `modelTemperatures`: keys are an exact `provider/model-id` or a
 * `*`-terminated prefix of one; values are `-1` (provider default) or `0`-`2`.
 */
export function validateModelTemperatures(value: unknown): ModelTemperatureMap {
	if (value === undefined || value === null) return EMPTY_MODEL_TEMPERATURES;
	if (!isRecord(value)) {
		const received = Array.isArray(value) ? "an array" : `a ${typeof value}`;
		throw new Error(`Invalid modelTemperatures: expected a map of model selector to temperature, got ${received}.`);
	}
	const map: ModelTemperatureMap = {};
	for (const [key, entry] of Object.entries(value)) {
		const keyError = checkModelTemperatureKey(key);
		if (keyError) throw new Error(`Invalid modelTemperatures key "${key}": ${keyError}.`);
		if (
			typeof entry !== "number" ||
			!Number.isFinite(entry) ||
			entry < MIN_MODEL_TEMPERATURE ||
			entry > MAX_MODEL_TEMPERATURE
		) {
			const received = Array.isArray(entry) ? "an array" : typeof entry === "string" ? `"${entry}"` : String(entry);
			throw new Error(
				`Invalid modelTemperatures.${key}: expected -1 (provider default) or a number in [0, 2], got ${received}.`,
			);
		}
		map[key] = entry;
	}
	return map;
}

const parsedModelTemperatures = new WeakMap<object, ModelTemperatureMap>();

function modelTemperaturesOf(raw: unknown): ModelTemperatureMap {
	if (!isRecord(raw)) return EMPTY_MODEL_TEMPERATURES;
	let parsed = parsedModelTemperatures.get(raw);
	if (!parsed) {
		parsed = validateModelTemperatures(raw);
		parsedModelTemperatures.set(raw, parsed);
	}
	return parsed;
}

/**
 * The `modelTemperatures` entry for `model`: an exact `provider/model-id` key
 * wins, else the longest `*`-terminated prefix matching it.
 */
export function matchModelTemperature(
	raw: unknown,
	model: { provider: string; id: string },
): number | undefined {
	const temperatures = modelTemperaturesOf(raw);
	const selector = `${model.provider}/${model.id}`;
	if (Object.hasOwn(temperatures, selector)) return temperatures[selector];
	let best: { key: string; temperature: number } | undefined;
	for (const key in temperatures) {
		if (!key.endsWith("*") || !selector.startsWith(key.slice(0, -1))) continue;
		if (!best || key.length > best.key.length) best = { key, temperature: temperatures[key] };
	}
	return best?.temperature;
}

/**
 * `options` with the per-model temperature applied. A negative value removes
 * the shared temperature (provider default); a non-matching model keeps the
 * options unchanged, so the shared `temperature` setting still applies.
 */
export function applyModelTemperature<T extends { temperature?: number } | undefined>(
	options: T,
	raw: unknown,
	model: { provider: string; id: string } | null | undefined,
): T {
	if (options === undefined || !model) return options;
	const temperature = matchModelTemperature(raw, model);
	if (temperature === undefined) return options;
	return { ...options, temperature: temperature >= 0 ? temperature : undefined };
}
