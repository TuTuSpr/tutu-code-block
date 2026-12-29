import { App, editorLivePreviewField, Notice } from 'obsidian';
import { type Range, type Text } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view';
import { foldedRanges, foldEffect, unfoldEffect } from '@codemirror/language';
import { blockIndex, body, marked, parseHeader, toggleLine, updateHeader } from './blocks';
import { control, copyCode, languageName, LanguagePicker, tr } from './controls';

type Header = NonNullable<ReturnType<typeof parseHeader>>;

function edit(view: EditorView, doc: Text, pos: number, line: string | null, focus = true) {
	if (view.state.doc !== doc || !view.dom.isConnected) {
		new Notice(tr('笔记已变化，请重试', 'The note changed. Try again.'));
		return;
	}
	if (line === null) {
		new Notice(tr('已有参数无法安全修改，请检查源码', 'Check existing parameters in source mode.'));
		return;
	}
	const old = doc.lineAt(pos);
	if (line !== old.text) {
		view.dispatch({ changes: { from: old.from, to: old.to, insert: line }, userEvent: 'input' });
	}
	if (focus) view.focus();
}

class RowNumber extends WidgetType {
	constructor(readonly start: number, readonly number: number, readonly length: number) {
		super();
	}
	eq(other: RowNumber) {
		return this.start === other.start && this.number === other.number && this.length === other.length;
	}
	toDOM(view: EditorView) {
		const num = view.dom.ownerDocument.createElement('button');
		num.className = 'tutu-number';
		num.type = 'button';
		num.tabIndex = -1;
		num.textContent = String(this.number);
		num.title = tr('切换行高亮', 'Toggle line highlight');
		num.onclick = event => {
			event.stopPropagation();
			const doc = view.state.doc;
			edit(view, doc, this.start, toggleLine(doc.lineAt(this.start).text, this.number, this.length));
		};
		return num;
	}
}

class Toolbar extends WidgetType {
	constructor(
		readonly app: App, readonly start: number, readonly head: Header, readonly folded: boolean
	) { super(); }

	private sameControls(other: Toolbar) {
		return this.start === other.start && this.folded === other.folded && this.head.label === other.head.label;
	}
	eq(other: Toolbar) {
		return this.sameControls(other) && this.head.title === other.head.title;
	}

	// A blur can save the title between pointerdown and click on a neighbouring button.
	// Retain the button and always look up the current end of the block when clicked.
	updateDOM(dom: HTMLElement, _view: EditorView, previous: this) {
		if (!previous || !this.sameControls(previous)) return false;
		const input = dom.querySelector('input');
		if (!input || input === dom.ownerDocument.activeElement) return false;
		input.value = this.head.title;
		return true;
	}

	toDOM(view: EditorView) {
		const { start } = this;
		const current = () => view.state.field(blockIndex).blocks.find(b => b.start === start);
		const bar = view.dom.ownerDocument.createElement('span');
		bar.className = 'tutu-bar';
		const fold = control(bar, 'chevron-down',
			this.folded ? tr('展开代码', 'Expand code') : tr('折叠代码', 'Fold code'), () => {
				const block = current();
				if (!block) return;
				const { doc, selection } = view.state;
				const range = { from: doc.lineAt(start).to, to: doc.lineAt(block.end).to };
				const cursor = selection.main.head;
				const move = !this.folded && cursor > range.from && cursor <= range.to;
				const restore = this.folded && cursor >= start && cursor <= range.from;
				view.dispatch({
					effects: (this.folded ? unfoldEffect : foldEffect).of(range),
					selection: move ? { anchor: start } : restore ? { anchor: range.from + 1 } : undefined
				});
				view.focus();
			});
		fold.setAttribute('aria-expanded', String(!this.folded));

		const title = bar.createEl('input', {
			type: 'text', cls: 'tutu-title', placeholder: tr('添加标题', 'Add title')
		});
		title.setAttribute('aria-label', tr('代码块标题', 'Code block title'));
		title.value = this.head.title;
		title.spellcheck = false;
		let before: Text | undefined;
		title.onfocus = () => { before = view.state.doc; };
		title.onkeydown = event => {
			event.stopPropagation();
			if (event.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
			event.preventDefault();
			if (event.key === 'Escape') before = undefined;
			title.blur();
			view.focus();
		};
		title.onblur = () => {
			const doc = before;
			before = undefined;
			if (!bar.isConnected || !current()) return;
			const line = view.state.doc.lineAt(start).text;
			const previous = parseHeader(line)?.title ?? '';
			const value = title.value.trim();
			title.value = previous;
			if (!doc || value === previous) return;
			const next = updateHeader(line, { title: value });
			if (doc !== view.state.doc) {
				new Notice(tr('笔记已变化，请重试', 'The note changed. Try again.'));
			} else if (next === null) {
				new Notice(value.includes('`') ? tr('标题不能包含反引号', 'Remove backticks from the title')
					: tr('首行标题参数重复或引号不完整，已保留原文', 'Duplicate or incomplete title. Original text kept.'));
			} else {
				title.value = value;
				edit(view, doc, start, next, false);
			}
		};

		control(bar, 'chevrons-up-down', tr('更改语言', 'Change language'), () => {
			const doc = view.state.doc;
			new LanguagePicker(this.app, language =>
				edit(view, doc, start, updateHeader(doc.lineAt(start).text, { language }))).open();
		}, languageName(this.head.label)).classList.add('tutu-language');

		control(bar, 'copy', tr('复制代码', 'Copy code'), () => {
			const block = current();
			if (block) void copyCode(body(view.state.doc, block));
		});
		return bar;
	}
}

function decorate(view: EditorView, app: App) {
	const { state, viewport } = view;
	if (!state.field(editorLivePreviewField, false)) return Decoration.none;
	const doc = state.doc;
	const ranges: Range<Decoration>[] = [];
	for (const block of state.field(blockIndex).blocks) {
		if (block.end < viewport.from) continue;
		if (block.start > viewport.to) break;
		const first = doc.lineAt(block.start);
		const last = doc.lineAt(block.end);
		const head = parseHeader(first.text);
		if (!head) continue;
		let folded = false;
		foldedRanges(state).between(first.to, first.to, (from, to) => {
			if (from === first.to && to === last.to) folded = true;
		});
		// Keep the toolbar at the start of a note and when focus returns after folding.
		const editing = state.selection.ranges.some(r => r.head > first.from && r.head < first.to);
		if ((!editing || folded) && first.from >= viewport.from) {
			ranges.push(Decoration.line({ class: folded ? 'tutu-top tutu-folded' : 'tutu-top' }).range(first.from));
			ranges.push(Decoration.replace({ widget: new Toolbar(app, block.start, head, folded) })
				.range(first.from, first.to));
		}
		if (folded) continue;
		const count = last.number - first.number - 1;
		const highlights = marked(first.text, count);
		const min = Math.max(first.number + 1, doc.lineAt(viewport.from).number);
		const max = Math.min(last.number - 1, doc.lineAt(viewport.to).number);
		for (let i = min; i <= max; i++) {
			const n = i - first.number;
			const pos = doc.line(i).from;
			ranges.push(Decoration.line({ class: highlights?.has(n) ? 'tutu-row tutu-mark' : 'tutu-row' }).range(pos));
			ranges.push(Decoration.widget({ widget: new RowNumber(first.from, n, count), side: -1 }).range(pos));
		}
		if (last.from <= viewport.to && !state.selection.ranges.some(r => r.head >= last.from && r.head <= last.to)) {
			ranges.push(Decoration.line({ class: 'tutu-bottom' }).range(last.from));
			ranges.push(Decoration.replace({}).range(last.from, last.to));
		}
	}
	return Decoration.set(ranges, true);
}

export function liveBlocks(app: App) {
	return ViewPlugin.define(view => ({
		decorations: decorate(view, app),
		update(update) {
			if (update.docChanged || update.viewportChanged || update.selectionSet ||
				foldedRanges(update.startState) !== foldedRanges(update.state) ||
				update.startState.field(editorLivePreviewField, false) !== update.state.field(editorLivePreviewField, false)) {
				this.decorations = decorate(update.view, app);
			}
		}
	}), { decorations: value => value.decorations });
}
