import { editorInfoField, editorLivePreviewField, loadPrism, Notice } from 'obsidian';
import { Compartment, EditorState, type Range, StateEffect, StateField, type Text, Transaction } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, keymap, lineNumbers, WidgetType } from '@codemirror/view';
import { foldState } from '@codemirror/language';
import { type Block, blockIndex, codeRange, firstBlock, marked, parseHeader, toggleLine } from './blocks';
import { folded } from './folds';
import { heights } from './height';
import { unwrapped } from './wrap';
import { tr } from './controls';
import type { Prism } from './vue';

// Only shortened blocks get their own viewport. Clipping the outer editor's
// DOM would discard offscreen lines and break its coordinate calculations.
const wrapMode = new Compartment();
const permissions = new Compartment();
const paint = StateEffect.define<DecorationSet>();
const colors = StateField.define<DecorationSet>({
	create: () => Decoration.none,
	update(value, tr) {
		for (const effect of tr.effects) if (effect.is(paint)) return effect.value;
		return tr.docChanged ? value.map(tr.changes) : value;
	},
	provide: f => EditorView.decorations.from(f)
});

function tokens(prism: Prism, language: string, text: string) {
	const grammar = prism.languages[language] ?? (language === 'vue' ? prism.languages.markup : undefined);
	if (!grammar) return Decoration.none;
	const spans: Range<Decoration>[] = [];
	let pos = 0;
	function visit(part: ReturnType<Prism['tokenize']>[number]) {
		if (typeof part === 'string') pos += part.length;
		else if (Array.isArray(part)) part.forEach(visit);
		else {
			const from = pos;
			visit(part.content);
			const cls = ['token', part.type].concat(part.alias ?? []).join(' ');
			if (from < pos) spans.push(Decoration.mark({ class: cls }).range(from, pos));
		}
	}
	prism.tokenize(text, grammar).forEach(visit);
	return pos === text.length ? Decoration.set(spans, true) : Decoration.none;
}

const instances = new WeakMap<HTMLElement, Pane>();
const access = (locked: boolean) => [EditorState.readOnly.of(locked), EditorView.editable.of(!locked)];
const wrapping = (enabled: boolean) => enabled ? EditorView.lineWrapping : [];

class Pane {
	readonly inner: EditorView;
	private timer?: number;
	private revision = 0;
	private sending = false;
	constructor(readonly outer: EditorView, readonly host: HTMLElement, private spec: PaneWidget) {
		const history = (redo: boolean) => {
			const editor = outer.state.field(editorInfoField, false)?.editor;
			if (editor && !this.spec.locked) {
				if (redo) editor.redo();
				else editor.undo();
			}
			return true;
		};
		this.inner = new EditorView({
			parent: host, doc: spec.text,
			extensions: [
				permissions.of(access(spec.locked)), wrapMode.of(wrapping(spec.wrap)), colors,
				EditorView.contentAttributes.of({ spellcheck: 'false', 'aria-label': tr('代码正文', 'Code') }),
				lineNumbers({ domEventHandlers: { mousedown: (view, line, e) => {
					if ((e as MouseEvent).button || this.spec.locked) return false;
					e.preventDefault();
					const { start, header } = this.spec;
					const next = toggleLine(header, view.state.doc.lineAt(line.from).number, view.state.doc.lines);
					if (next && outer.state.doc.lineAt(start).text === header) {
						outer.dispatch({ changes: { from: start, to: start + header.length, insert: next }, userEvent: 'input' });
					}
					return true;
				} } }),
				keymap.of([
					{ key: 'Mod-a', run: () => this.select() },
					{ key: 'Mod-z', run: () => history(false), shift: () => history(true) },
					{ key: 'Mod-y', run: () => history(true) },
					{ key: 'Escape', run: () => { outer.focus(); return true; } }
				])
			],
			dispatchTransactions: (trs, view) => {
				const change = trs.some(tr => tr.docChanged);
				if (!change) { view.update(trs); return; }
				this.forward(trs, view);
			}
		});
		host.addEventListener('focusin', () => {
			const selection = outer.state.selection.main;
			if (!selection.empty || selection.head !== this.spec.start) {
				outer.dispatch({ selection: { anchor: this.spec.start } });
			}
		});
		this.resize();
		this.highlight();
	}
	select() {
		this.inner.dispatch({ selection: { anchor: 0, head: this.inner.state.doc.length } });
		this.inner.focus();
		return true;
	}
	private forward(trs: readonly Transaction[], view: EditorView) {
		const { start, header, locked } = this.spec;
		const { doc } = this.outer.state;
		const from = doc.lineAt(start).to + 1;
		const before = view.state.doc;
		if (locked || !this.host.isConnected || doc.lineAt(start).text !== header ||
			!doc.slice(from, from + before.length).eq(before)) return;
		let changes = trs[0]!.changes;
		for (const tr of trs.slice(1)) changes = changes.compose(tr.changes);
		const next = trs[trs.length - 1]!.newDoc;
		const fence = parseHeader(header)!.ticks;
		const edits: { from: number; to: number; insert: Text }[] = [];
		let closes = false;
		changes.iterChanges((a, b, c, d, insert) => {
			edits.push({ from: from + a, to: from + b, insert });
			for (let i = next.lineAt(c).number; i <= next.lineAt(d).number; i++) {
				const line = next.line(i).text.trim();
				if (line.startsWith(fence) && /^(`+|~+)$/.test(line)) closes = true;
			}
		});
		if (closes) {
			new Notice(tr('内容包含结束标记，请恢复全文后编辑', 'Expand before inserting a closing fence.'));
			return;
		}
		// Let the note own undo/redo and persistence. Only apply an edit in the
		// inner view once the host has accepted exactly that change.
		this.sending = true;
		try {
			this.outer.dispatch({ changes: edits, userEvent: trs[0]!.annotation(Transaction.userEvent) ?? 'input' });
		} finally { this.sending = false; }
		if (!this.host.isConnected) return;
		if (this.spec.text.eq(next)) view.update(trs);
		else this.sync();
		this.highlight();
	}
	private sync() {
		const { text } = this.spec;
		const state = this.inner.state;
		if (state.doc.eq(text)) return;
		const pos = Math.min(text.length, state.selection.main.head);
		this.inner.update([state.update({ changes: { from: 0, to: state.doc.length, insert: text },
			selection: { anchor: pos } })]);
	}
	private highlight() {
		const revision = ++this.revision;
		const { text, header } = this.spec;
		const language = parseHeader(header)!.language.toLowerCase();
		const marks = marked(header, text.lines);
		const lines = Array.from(marks ?? [], n => Decoration.line({ class: 'tutu-mark' }).range(text.line(n).from));
		const render = (syntax = Decoration.none) => {
			if (revision === this.revision) this.inner.dispatch({ effects: paint.of(syntax.update({ add: lines, sort: true })) });
		};
		const win = this.host.ownerDocument.defaultView;
		win?.clearTimeout(this.timer);
		if (!language || language === 'text' || text.length > 100000) { render(); return; }
		this.timer = win?.setTimeout(() => {
			void loadPrism().then((prism: Prism) => {
				if (revision === this.revision) render(tokens(prism, language, text.toString()));
			}).catch(() => render());
		}, 90);
	}
	private resize() {
		this.host.setCssProps({ '--tutu-limit': this.spec.limit + 'px' });
		this.inner.requestMeasure();
	}
	update(spec: PaneWidget) {
		const old = this.spec;
		this.spec = spec;
		if (this.sending) return;
		if (spec.limit !== old.limit) this.resize();
		if (spec.wrap !== old.wrap || spec.locked !== old.locked) {
			this.inner.dispatch({ effects: [wrapMode.reconfigure(wrapping(spec.wrap)), permissions.reconfigure(access(spec.locked))] });
		}
		if (spec.header !== old.header || !this.inner.state.doc.eq(spec.text)) {
			this.sync();
			this.highlight();
		}
	}
	destroy() {
		this.revision++;
		this.host.ownerDocument.defaultView?.clearTimeout(this.timer);
		this.inner.destroy();
		instances.delete(this.host);
	}
}

class PaneWidget extends WidgetType {
	constructor(readonly start: number, readonly header: string, readonly text: Text,
		readonly limit: number, readonly wrap: boolean, readonly locked: boolean) { super(); }
	get estimatedHeight() { return this.limit; }
	toDOM(view: EditorView) {
		const host = view.dom.ownerDocument.createElement('div');
		host.className = 'tutu-pane';
		host.contentEditable = 'false';
		instances.set(host, new Pane(view, host, this));
		return host;
	}
	updateDOM(host: HTMLElement) {
		const pane = instances.get(host);
		pane?.update(this);
		return !!pane;
	}
	destroy(host: HTMLElement) { instances.get(host)?.destroy(); }
}

export function selectPane(bar: HTMLElement) {
	const pane = bar.closest('.tutu-block')?.querySelector<HTMLElement>('.tutu-pane');
	return pane && instances.get(pane)?.select();
}

function paneRange(state: EditorState, block: Block, limit: number) {
	const { start } = block;
	const { doc } = state;
	const { from, to } = codeRange(doc, block);
	const widget = new PaneWidget(start, doc.lineAt(start).text, doc.slice(from, to), limit,
		!state.field(unwrapped).has(start), state.readOnly || !state.facet(EditorView.editable));
	return Decoration.replace({ widget, block: true, inclusive: true }).range(from, to);
}

const panes = StateField.define<DecorationSet>({
	create: () => Decoration.none,
	update(previous, tr) {
		const state = tr.state;
		const limits = state.field(heights);
		if (!limits.size || !state.field(editorLivePreviewField, false)) return Decoration.none;
		if (!tr.docChanged && limits === tr.startState.field(heights) && !tr.reconfigured &&
			state.field(unwrapped) === tr.startState.field(unwrapped) && state.field(foldState) === tr.startState.field(foldState) &&
			state.field(editorLivePreviewField) === tr.startState.field(editorLivePreviewField)) return previous;
		const blocks = state.field(blockIndex).blocks;
		const ranges: Range<Decoration>[] = [];
		for (const [start, limit] of limits) {
			const block = blocks[firstBlock(blocks, start)];
			if (block?.start === start && !folded(state, block) && block.end > state.doc.lineAt(start).to + 1 &&
				parseHeader(state.doc.lineAt(start).text)) ranges.push(paneRange(state, block, limit));
		}
		return Decoration.set(ranges, true);
	},
	provide: field => [EditorView.decorations.from(field), EditorView.atomicRanges.of(view => view.state.field(field))]
});
export const sizedBlocks = [heights, panes];
