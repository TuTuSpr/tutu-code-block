import { type App, editorLivePreviewField, Notice } from 'obsidian';
import type { Text } from '@codemirror/state';
import { EditorView, WidgetType } from '@codemirror/view';
import { foldEffect, unfoldEffect } from '@codemirror/language';
import { type Header, blockIndex, body, bodyBlock, codeRange, firstBlock, parseHeader,
	selectWhole, wholeBlock, toggleLine, updateHeader } from './blocks';
import { control, copyCode, headerHandle, languageName, LanguagePicker, touchControls, tr } from './controls';
import { folded as isFolded } from './folds';
import { selectPane } from './pane';
import { toggleHeader, toggleWrap } from './wrap';

export function canEdit(view: EditorView) {
	return !view.state.readOnly && view.state.facet(EditorView.editable);
}

export function selectCode(view: EditorView, start?: number) {
	const { state } = view;
	const { from, to } = state.selection.main;
	const blocks = state.field(blockIndex).blocks;
	if (!state.field(editorLivePreviewField, false)) return false;
	if (start === undefined && state.selection.ranges.length !== 1) return false;
	const block = start === undefined ? bodyBlock(state.doc, blocks, from, to) : blocks[firstBlock(blocks, start)];
	if (!block || (start !== undefined && start !== block.start) || isFolded(state, block)) return false;
	const range = codeRange(state.doc, block);
	view.dispatch({ selection: { anchor: range.from, head: range.to }, userEvent: 'select' });
	view.focus();
	return true;
}

function editHeader(view: EditorView, doc: Text, pos: number, line: string | null, focus = true) {
	if (!canEdit(view)) return;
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

export class RowNumber extends WidgetType {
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
		num.setAttribute('aria-label', tr('切换行高亮', 'Toggle line highlight'));
		num.onclick = event => {
			event.stopPropagation();
			const doc = view.state.doc;
			editHeader(view, doc, this.start, toggleLine(doc.lineAt(this.start).text, this.number, this.length));
		};
		return num;
	}
}

// Older WebViews do not yet size text inputs to their content.
function sizeTitle(input: HTMLInputElement) {
	if (!input.ownerDocument.defaultView?.CSS.supports('field-sizing', 'content')) {
		input.size = input.value.replace(/[^\x20-\x7e]/g, 'xx').length + 1;
	}
}

export class Toolbar extends WidgetType {
	constructor(
		readonly app: App, readonly start: number, readonly head: Header, readonly folded: boolean, readonly wrap: boolean, readonly hidden: boolean
	) { super(); }

	private sameControls(other: Toolbar) {
		return this.hidden === other.hidden && this.start === other.start && this.folded === other.folded && this.wrap === other.wrap && this.head.label === other.head.label;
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
		sizeTitle(input);
		return true;
	}

	toDOM(view: EditorView) {
		const { start } = this;
		const current = () => {
			const blocks = view.state.field(blockIndex).blocks;
			const block = blocks[firstBlock(blocks, start)];
			return block?.start === start ? block : undefined;
		};
		const bar = view.dom.ownerDocument.createElement('span');
		bar.className = 'tutu-bar';
		if (!this.folded) {
			headerHandle(bar, this.hidden, () => {
				view.dispatch({ effects: toggleHeader.of(start) });
				view.requestMeasure();
			});
			if (this.hidden) return bar;
		}
		bar.addEventListener('focusin', () => {
			if (view.state.field(wholeBlock) !== null) {
				view.dispatch({ selection: { anchor: start } });
			}
		});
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

		// Obsidian turns aria-label into a tooltip. Use a native label instead.
		const label = bar.createEl('label', { cls: 'tutu-title-label' });
		label.createSpan({ text: tr('代码块标题', 'Code block title') }).className = 'tutu-sr';
		const title = label.createEl('input', { type: 'text', cls: 'tutu-title' });
		// A separate hit surface keeps touch browsers from snapping taps
		// in the gap to the nearest input or language control.
		const space = label.createSpan({ cls: 'tutu-pick' });
		const plainClick = (event: MouseEvent) => (event.target === bar || event.target === space) &&
			!event.button && event.detail <= 1 && !event.defaultPrevented &&
			!event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
		bar.onmousedown = event => {
			// Committing the title on mousedown can replace this widget before click.
			if (plainClick(event)) event.preventDefault();
		};
		bar.onclick = event => {
			if (!plainClick(event)) return;
			event.preventDefault();
			if (!current() || !view.state.field(editorLivePreviewField, false) ||
				!canEdit(view)) return;
			event.stopPropagation();
			const index = firstBlock(view.state.field(blockIndex).blocks, start);
			view.focus(); // Blur saves a pending title and can shift either fence.
			const block = view.state.field(blockIndex).blocks[index];
			if (block) view.dispatch(selectWhole(view.state.doc, block));
		};
		space.onclick = bar.onclick;
		title.value = this.head.title;
		title.spellcheck = false;
		title.readOnly = !canEdit(view);
		sizeTitle(title);
		title.oninput = () => sizeTitle(title);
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
			sizeTitle(title);
			if (!doc || value === previous) return;
			const next = updateHeader(line, { title: value });
			if (doc !== view.state.doc) {
				new Notice(tr('笔记已变化，请重试', 'The note changed. Try again.'));
			} else if (next === null) {
				new Notice(value.includes('`') ? tr('标题不能包含反引号', 'Remove backticks from the title')
					: tr('首行标题参数重复或引号不完整，已保留原文', 'Duplicate or incomplete title. Original text kept.'));
			} else {
				title.value = value;
				sizeTitle(title);
				editHeader(view, doc, start, next, false);
			}
		};

		control(bar, 'chevrons-up-down', tr('更改语言', 'Change language'), () => {
			if (!canEdit(view)) return;
			const doc = view.state.doc;
			new LanguagePicker(this.app, language =>
				editHeader(view, doc, start, updateHeader(doc.lineAt(start).text, { language }))).open();
		}, languageName(this.head.label)).classList.add('tutu-language');

		const wrap = control(bar, 'wrap-text', tr('自动换行', 'Wrap lines'), () => {
			view.dispatch({ effects: toggleWrap.of(start) });
			view.requestMeasure();
		});
		wrap.setAttribute('aria-pressed', String(this.wrap));
		if (!this.folded && touchControls(bar)) {
			control(bar, 'text-select', tr('全选代码', 'Select code'), () => selectPane(bar) || selectCode(view, start))
				.classList.add('tutu-select');
		}
		control(bar, 'copy', tr('复制代码', 'Copy code'), () => {
			const block = current();
			if (block) void copyCode(body(view.state.doc, block));
		});
		return bar;
	}
}
