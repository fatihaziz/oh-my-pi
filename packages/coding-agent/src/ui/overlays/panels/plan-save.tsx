/** @jsxImportSource @oh-my-pi/pi-tui */
/**
 * Where to save a plan: a path field (empty saves to the suggested path),
 * Save (enter) and Cancel (ctrl+g, escape).
 */
import { type Accessor, type JSXNode, onCleanup, signal, untrack } from "@oh-my-pi/pi-tui";
import { sanitizeText } from "@oh-my-pi/pi-utils";
import type { PlanSaveOverlayResult } from "../../../modes/view-model/overlays/plan-save-overlay";
import "../../styles/panels/plan-save";
import { ActionButton, applyEdit, type LineValue } from "./common";
import { matchesSelectCancel } from "../../../config/keybindings/matchers";
import { actionKbd, actionKeyId, cancelKbd } from "../../keys/hints";
import { getKeybindings } from "../../../config/keybindings/keybindings";
import { keyTitle } from "../../styles/panels/common";
import { rowsRole, type SheetAttributes } from "../sheet";

/** Tern's sheet: a small one at the bottom edge, where the plan review's dock is. */
export const PLAN_SAVE_SHEET: SheetAttributes = {
	role: "omp.overlay.planSave",
	anchor: "bottom",
	size: "sm",
	head: "Save plan",
};

export interface PlanSaveProps {
	/** Where an empty path saves. */
	readonly suggestedPath: Accessor<string>;
	onSave(path: string): Promise<string>;
	/** The chosen destination; undefined when cancelled. */
	onDone(result: PlanSaveOverlayResult | undefined): void;
}

type SaveState = { kind: "editing"; error?: string } | { kind: "saving"; path: string } | { kind: "closed" };

export function PlanSave(props: PlanSaveProps): JSXNode {
	const line = signal<LineValue>({ text: "", cursor: 0 });
	const state = signal<SaveState>({ kind: "editing" });
	onCleanup(() => state.set({ kind: "closed" }));
	const save = () => {
		if (state.peek().kind !== "editing") return;
		const path = line.peek().text.trim() || untrack(props.suggestedPath);
		const saving: SaveState = { kind: "saving", path };
		state.set(saving);
		void Promise.try(() => props.onSave(path)).then(
			destination => {
				if (state.peek() !== saving) return;
				state.set({ kind: "closed" });
				props.onDone({ path: destination });
			},
			error => {
				if (state.peek() !== saving) return;
				state.set({ kind: "editing", error: sanitizeText(error instanceof Error ? error.message : String(error)) });
			},
		);
	};
	const cancel = () => {
		if (state.peek().kind !== "editing") return;
		state.set({ kind: "closed" });
		props.onDone(undefined);
	};
	return (
		<col
			role={rowsRole("omp.planSave")}
			gap="md"
			term={() => ({ suggested: props.suggestedPath(), state: state() })}
			onKey={key => {
				if (state.peek().kind !== "editing") return true;
				if (getKeybindings().matches(key, "tui.input.tab")) {
					const suggested = untrack(props.suggestedPath);
					if (suggested.startsWith(line.peek().text)) line.set({ text: suggested, cursor: suggested.length });
					return true;
				}
				if (getKeybindings().matches(key, "tui.input.submit")) save();
				else if (key.id === "ctrl+g" || matchesSelectCancel(key)) cancel();
				else return false;
				return true;
			}}
			onAction={act => {
				if (act === "save") save();
				else if (act === "cancel") cancel();
			}}
		>
			<input
				prompt="Path: "
				text={() => line().text}
				cursor={() => line().cursor}
				readonly={() => state().kind !== "editing"}
				sendable={false}
				onEdit={edit => {
					if (state.peek().kind !== "editing") return;
					const next = applyEdit(line.peek(), edit);
					if (next) line.set(next);
				}}
			/>
			{() => {
				const current = state();
				if (current.kind === "closed") return null;
				if (current.kind === "saving") {
					return (
						<row key="saving" gap="sm">
							<spinner style="dots" />
							<text text={`Saving ${current.path}`} />
						</row>
					);
				}
				const suggested = props.suggestedPath();
				return (
					<>
						{suggested.startsWith(line().text) && suggested !== line().text && (
							<text
								key="suggest"
								truncate="middle"
								spans={[{ s: "dim", t: `${keyTitle(actionKeyId("tui.input.tab", "tab"))} use ${suggested}` }]}
							/>
						)}
						{current.error && (
							<row key="error" gap="sm">
								<icon name="x-circle" tone="error" />
								<text text={current.error} wrap="word" />
							</row>
						)}
					</>
				);
			}}
			{() =>
				state().kind === "editing" && (
					<row key="actions" role="omp.actions" align="center" gap="sm">
						<spacer grow={1} />
						<ActionButton
							id="cancel"
							label="Cancel"
							title={`Cancel  ${keyTitle(actionKeyId("tui.select.cancel", "escape"))}`}
							keys={cancelKbd()}
						/>
						<ActionButton
							id="save"
							label="Save"
							title={`Save  ${keyTitle(actionKeyId("tui.input.submit", "enter"))}`}
							tone="accent"
							keys={actionKbd("tui.input.submit", "enter")}
						/>
					</row>
				)
			}
		</col>
	);
}
