/**
 * The plan-save prompt's terminal look: a box titled `Save plan` holding the
 * path field (the suggested path dimmed while it is empty) and the keys.
 */
import { type Block, defineRolePainter, EMPTY_BLOCK } from "@oh-my-pi/pi-tui/term/paint";
import { inputLine } from "@oh-my-pi/pi-tui/term/painters/prefs";
import { truncate, visibleWidth, wrap } from "@oh-my-pi/pi-tui/text/width";
import type { TspInputProps } from "@oh-my-pi/pi-wire";
import { bindingGlyph, boxRows, propsOf, termOf } from "./common";

defineRolePainter("col", "omp.planSave", (node, cx): Block => {
	const theme = cx.theme;
	if (cx.width < 5) return EMPTY_BLOCK;
	const inner = cx.width - 4;
	const { suggested = "", state } = termOf<{
		suggested: string;
		state?: { kind: "editing"; error?: string } | { kind: "saving"; path: string } | { kind: "closed" };
	}>(node);
	if (state?.kind === "closed") return EMPTY_BLOCK;
	if (state?.kind === "saving") {
		const rows = wrap(theme.fg("accent", `Saving ${state.path}`), inner);
		return { rows: boxRows(theme, "Save plan", rows, cx.width) };
	}
	const input = node.children().find(child => child.kind === "input");
	const props = input ? propsOf<TspInputProps>(input) : {};
	const text = props.text ?? "";
	const prompt = theme.fg("dim", typeof props.prompt === "string" ? props.prompt : "");
	const room = inner - visibleWidth(prompt);
	let field: string;
	if (text === "") {
		const suggestion = truncate(suggested, Math.max(0, room - 1), theme.symbols.ellipsis);
		field = `${theme.style("inverse", " ")}${theme.fg("dim", suggestion)}`;
	} else field = inputLine(text, props.cursor ?? text.length, room, "");
	const suggestionHint =
		suggested !== text && suggested.startsWith(text)
			? `${bindingGlyph("tui.input.tab", "tab", theme)} use suggested name · `
			: "";
	const hints = theme.fg(
		"dim",
		`${suggestionHint}${bindingGlyph("tui.input.submit", "enter", theme)} save · ${bindingGlyph("tui.select.cancel", "escape", theme)} cancel`,
	);
	const errorRows = state?.error ? wrap(theme.fg("error", state.error), inner) : [];
	return { rows: boxRows(theme, "Save plan", [`${prompt}${field}`, hints, ...errorRows], cx.width) };
});
