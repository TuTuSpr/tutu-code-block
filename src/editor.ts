import { App, editorLivePreviewField, Notice } from 'obsidian';
import { type Range, type Text } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view';
import { foldedRanges, foldEffect, unfoldEffect } from '@codemirror/language';
import { blockIndex, body, marked, parseHeader, toggleLine, updateHeader, type Block } from './blocks';
import { control, copyCode, languageName, LanguagePicker, TitleDialog, tr } from './controls';

type Header = NonNullable<ReturnType<typeof parseHeader>>;

function edit(view: EditorView, doc: Text, pos: number, line: string | null) {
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
	view.focus();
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
		readonly app: App, readonly block: Block, readonly head: Header, readonly folded: boolean
	) { super(); }

	eq(other: Toolbar) {
		return this.block.start === other.block.start && this.block.end === other.block.end
			&& this.folded === other.folded && this.head.label === other.head.label
			&& this.head.title === other.head.title;
	}

	toDOM(view: EditorView) {
		const { start, end } = this.block;
		const bar = view.dom.ownerDocument.createElement('span');
		bar.className = 'tutu-bar';
		const fold = control(bar, 'chevron-down',
			this.folded ? tr('展开代码', 'Expand code') : tr('折叠代码', 'Fold code'), () => {
				const { doc, selection } = view.state;
				const range = { from: doc.lineAt(start).to, to: doc.lineAt(end).to };
				const move = !this.folded && selection.main.head > range.from && selection.main.head <= range.to;
				view.dispatch({
					effects: (this.folded ? unfoldEffect : foldEffect).of(range),
					selection: move ? { anchor: start } : undefined
				});
				view.focus();
			});
		fold.setAttribute('aria-expanded', String(!this.folded));

		const title = control(bar, '', tr('编辑标题', 'Edit title'), () => {
			const doc = view.state.doc;
			new TitleDialog(this.app, this.head.title, value =>
				edit(view, doc, start, updateHeader(doc.lineAt(start).text, { title: value }))).open();
		}, this.head.title || tr('添加标题', 'Add title'));
		title.classList.add('tutu-title');
		title.classList.toggle('tutu-untitled', !this.head.title);

		control(bar, 'chevrons-up-down', tr('更改语言', 'Change language'), () => {
			const doc = view.state.doc;
			new LanguagePicker(this.app, language =>
				edit(view, doc, start, updateHeader(doc.lineAt(start).text, { language }))).open();
		}, languageName(this.head.label)).classList.add('tutu-language');

		control(bar, 'copy', tr('复制代码', 'Copy code'), () => {
			void copyCode(body(view.state.doc, this.block));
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
		// A cursor on the opening fence always permits editing the underlying Markdown.
		const editing = state.selection.ranges.some(r => r.head >= first.from && r.head <= first.to);
		if ((!editing || folded) && first.from >= viewport.from) {
			ranges.push(Decoration.line({ class: 'tutu-top' }).range(first.from));
			ranges.push(Decoration.replace({ widget: new Toolbar(app, block, head, folded) })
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
