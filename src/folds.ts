import { type App, editorInfoField, editorLivePreviewField } from 'obsidian';
import { foldEffect, foldedRanges } from '@codemirror/language';
import { type EditorState } from '@codemirror/state';
import { type EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { type Block, blockIndex, body, firstBlock, parseHeader } from './blocks';

// Remember a line and a small content fingerprint, never the code or the title.
// This prevents restoring an unrelated block at a reused line number.
type Saved = Record<number, number>;
export function stamp(code: string) {
	let n = 5381;
	for (let i = 0; i < code.length; i++) n = (Math.imul(n, 33) ^ code.charCodeAt(i)) >>> 0;
	return n;
}

export function folds(app: App, path: string) {
	const key = 'tutu-code-block:folds:' + path;
	return {
		load(): Saved {
			if (!path) return {};
			try {
				const saved: unknown = app.loadLocalStorage(key);
				if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
					return Object.fromEntries(Object.entries(saved).filter(([line, hash]) =>
						/^\d+$/.test(line) && Number.isSafeInteger(hash)));
				}
			} catch {
				// A broken preference must never prevent the editor from opening.
			}
			return {};
		},
		save(list: Saved) {
			if (!path) return;
			try {
				app.saveLocalStorage(key, Object.keys(list).length ? list : null);
			} catch {
				// Keep folding usable in this view even when device storage is full.
			}
		}
	};
}

export function folded(state: EditorState, block: Block) {
	const first = state.doc.lineAt(block.start).to;
	const last = state.doc.lineAt(block.end).to;
	let found = false;
	foldedRanges(state).between(first, first, (a, b) => {
		if (a === first && b === last) found = true;
	});
	return found;
}

function note(state: EditorState) {
	return state.field(editorLivePreviewField, false) ? state.field(editorInfoField, false)?.file?.path ?? '' : '';
}

export function rememberFolds(app: App) {
	return ViewPlugin.fromClass(class {
		path = '';
		alive = true;
		constructor(readonly view: EditorView) {
			this.open();
		}
		open() {
			const { state } = this.view;
			this.path = note(state);
			const path = this.path;
			if (!path || !state.field(blockIndex).blocks.length) return;
			// Dispatch after CM has finished mounting/updating its state.
			queueMicrotask(() => {
				if (!this.alive || path !== this.path) return;
				const { state } = this.view;
				const saved = folds(app, path).load();
				if (!Object.keys(saved).length) return;
				const effects = [];
				let anchor: number | undefined;
				for (const block of state.field(blockIndex).blocks) {
					const line = state.doc.lineAt(block.start);
					const id = saved[line.number - 1];
					if (id === undefined || !parseHeader(line.text) || id !== stamp(body(state.doc, block)) || folded(state, block)) continue;
					const to = state.doc.lineAt(block.end).to;
					const cursor = state.selection.main.head;
					if (cursor > line.to && cursor <= to) anchor = block.start;
					effects.push(foldEffect.of({ from: line.to, to }));
				}
				if (effects.length) this.view.dispatch({ effects, selection: anchor === undefined ? undefined : { anchor } });
			});
		}
		update({ startState, state, docChanged }: ViewUpdate) {
			if (note(state) !== this.path || (docChanged && !startState.doc.length)) {
				this.open();
				return;
			}
			if (!this.path || foldedRanges(startState) === foldedRanges(state)) return;
			const ranges = foldedRanges(state);
			if (docChanged && startState.doc.lines === state.doc.lines &&
				foldedRanges(startState).size === ranges.size) return;
			const list: Saved = {};
			// A note can have thousands of blocks but only a few folded ranges.
			const blocks = state.field(blockIndex).blocks;
			ranges.between(0, state.doc.length, (from, to) => {
				const line = state.doc.lineAt(from);
				const block = blocks[firstBlock(blocks, line.from)];
				if (block?.start === line.from && from === line.to && to === state.doc.lineAt(block.end).to &&
					parseHeader(line.text)) list[line.number - 1] = stamp(body(state.doc, block));
			});
			folds(app, this.path).save(list);
		}
		destroy() { this.alive = false; }
	});
}
