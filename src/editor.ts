import { App, editorLivePreviewField, Notice } from 'obsidian';
import { EditorSelection, EditorState, Prec, type Range, type Text } from '@codemirror/state';
import { BlockWrapper, Decoration, EditorView, keymap, ViewPlugin, WidgetType } from '@codemirror/view';
import { foldedRanges, foldEffect, unfoldEffect } from '@codemirror/language';
import { blockIndex, body, closingBlock, codeRange, firstBlock, isBlankCodeLine, marked, parseHeader, removalGap, selectWhole, wholeBlock, toggleLine, updateHeader } from './blocks';
import { control, copyCode, headerHandle, languageName, LanguagePicker, touchControls, tr } from './controls';

import { folded as isFolded } from './folds';
import { hiddenHeaders, toggleHeader, toggleWrap, unwrapped } from './wrap';

function selectCode(view: EditorView, start?: number) {
	const { state } = view;
	const { from, to } = state.selection.main;
	const blocks = state.field(blockIndex).blocks;
	const block = blocks[firstBlock(blocks, start ?? from)];
	if (!block || (start !== undefined ? start !== block.start : from <= state.doc.lineAt(block.start).to || to >= block.end)) return false;
	if (!parseHeader(state.doc.lineAt(block.start).text) || isFolded(state, block)) return false;
	const range = codeRange(state.doc, block);
	view.dispatch({ selection: { anchor: range.from, head: range.to }, userEvent: 'select' });
	view.focus();
	return true;
}

export const selectBlock = Prec.highest(keymap.of([{ key: 'Mod-a', run: view => selectCode(view) }]));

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
		num.setAttribute('aria-label', tr('切换行高亮', 'Toggle line highlight'));
		num.onclick = event => {
			event.stopPropagation();
			const doc = view.state.doc;
			edit(view, doc, this.start, toggleLine(doc.lineAt(this.start).text, this.number, this.length));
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

class Toolbar extends WidgetType {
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
				view.state.readOnly || !view.state.facet(EditorView.editable)) return;
			event.stopPropagation();
			const index = firstBlock(view.state.field(blockIndex).blocks, start);
			view.focus(); // Blur saves a pending title and can shift either fence.
			const block = view.state.field(blockIndex).blocks[index];
			if (block) view.dispatch(selectWhole(view.state.doc, block));
		};
		space.onclick = bar.onclick;
		title.value = this.head.title;
		title.spellcheck = false;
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
				edit(view, doc, start, next, false);
			}
		};

		control(bar, 'chevrons-up-down', tr('更改语言', 'Change language'), () => {
			const doc = view.state.doc;
			new LanguagePicker(this.app, language =>
				edit(view, doc, start, updateHeader(doc.lineAt(start).text, { language }))).open();
		}, languageName(this.head.label)).classList.add('tutu-language');

		const wrap = control(bar, 'wrap-text', tr('自动换行', 'Wrap lines'), () => {
			view.dispatch({ effects: toggleWrap.of(start) });
			view.requestMeasure();
		});
		wrap.setAttribute('aria-pressed', String(this.wrap));
		if (!this.folded && touchControls(bar)) {
			control(bar, 'text-select', tr('全选代码', 'Select code'), () => selectCode(view, start))
				.classList.add('tutu-select');
		}
		control(bar, 'copy', tr('复制代码', 'Copy code'), () => {
			const block = current();
			if (block) void copyCode(body(view.state.doc, block));
		});
		return bar;
	}
}

// Only inspect the rendered block on a click. The document offset alone
// cannot tell bottom padding from blank space after the final block.
function clickBoundary(view: EditorView, event: MouseEvent) {
	if (event.button || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
		event.detail > 1 || event.defaultPrevented) return;
	const { state } = view;
	if (!state.field(editorLivePreviewField, false) || state.readOnly || !state.facet(EditorView.editable) ||
		(!state.selection.main.empty && state.field(wholeBlock) === null)) return;
	const target = event.target as HTMLElement;
	if (!target.closest || target.closest('button, input, a, .tutu-bar, .cm-gutters')) return;
	const { doc } = state;
	const blocks = state.field(blockIndex).blocks;
	const bottom = target.closest('.tutu-bottom');
	if (state.field(wholeBlock) !== null && target.closest('.tutu-row')) {
		// Some touch WebViews keep the full selection on a tap inside it.
		const row = target.closest('.tutu-row')!;
		const line = doc.lineAt(view.posAtDOM(row));
		const pos = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? line.from;
		view.dispatch({ selection: { anchor: Math.max(line.from, Math.min(pos, line.to)) }, userEvent: 'select.pointer' });
	} else if (target.classList.contains('tutu-empty-space')) {
		const row = target.querySelector('.tutu-empty');
		if (!row) return;
		view.dispatch({ selection: { anchor: view.posAtDOM(row) }, userEvent: 'select.pointer' });
	} else if (bottom) {
		const line = doc.lineAt(view.posAtDOM(bottom));
		const block = blocks[firstBlock(blocks, line.from)];
		if (!block || block.end !== line.from) return;
		view.dispatch({ selection: { anchor: codeRange(doc, block).to }, userEvent: 'select.pointer' });
	} else {
		if (target !== view.contentDOM && !target.contains(view.contentDOM)) return;
		const last = blocks[blocks.length - 1];
		if (!last || last.end !== doc.line(doc.lines).from || view.viewport.to < doc.length ||
			!parseHeader(doc.lineAt(last.start).text)) return;
		const frame = view.contentDOM.querySelector('.tutu-block:last-child');
		if (!frame || event.clientY < frame.getBoundingClientRect().bottom) return;
		view.dispatch({ changes: { from: doc.length, insert: '\n' },
			selection: { anchor: doc.length + 1 }, userEvent: 'input.tutu' });
	}
	view.focus();
}

// Keep keyboard navigation off invisible closing markers. A nonempty
// selection must be left alone, including selecting the whole note.
export const skipClosingFence = EditorState.transactionFilter.of(tr => {
	const state = tr.startState;
	if (!state.field(editorLivePreviewField, false)) return tr;
	const blocks = state.field(blockIndex).blocks;
	if (tr.docChanged) {
		if (state.field(wholeBlock) !== null && tr.isUserEvent('delete') && state.selection.ranges.length === 1) {
			const { from, to } = state.selection.main;
			let exact = false;
			tr.changes.iterChanges((a, b, _c, _d, insert) => {
				exact = a === from && b === to && !insert.length;
			});
			if (exact && tr.newDoc.length === state.doc.length - (to - from)) {
				return [tr, { sequential: true, changes: removalGap(state.doc, from, to) }];
			}
		}
		// With adjacent fences a visual line 1 is just before the closing
		// marker. Materialize its line break only on the first insertion.
		const pos = state.selection.main.head;
		if (!tr.isUserEvent('input') || !state.selection.main.empty ||
			state.selection.ranges.length !== 1 || state.doc.lineAt(pos).from !== pos) return tr;
		const empty = closingBlock(state.doc, blocks, pos);
		if (!empty || empty.end !== state.doc.lineAt(empty.start).to + 1) return tr;
		let inserted = 0;
		tr.changes.iterChangedRanges((from, to, start, end) => {
			if (from === pos && to === pos) inserted = end - start;
		});
		if (!inserted) return tr;
		const anchor = pos + inserted;
		return [tr, { sequential: true, changes: { from: anchor, insert: '\n' }, selection: { anchor } }];
	}
	if (!tr.selection || tr.selection.ranges.length !== 1 || !tr.selection.main.empty) return tr;
	const { head, assoc } = tr.selection.main;
	// A tap on a blank line can attach the caret to the number widget
	// on its left. Use the code side of the same document position.
	if (assoc < 0 && isBlankCodeLine(state.doc, blocks, head)) {
		const caret = EditorSelection.cursor(head, 1, undefined, tr.selection.main.goalColumn);
		return [tr, { selection: EditorSelection.create([caret]) }];
	}
	const block = closingBlock(state.doc, blocks, head);
	if (!block || isFolded(state, block)) return tr;
	if (state.doc.lineAt(block.start).to + 1 === block.end) {
		return [tr, { selection: { anchor: block.end } }];
	}
	const end = state.doc.lineAt(block.end).to;
	const forward = !tr.isUserEvent('select.pointer') && state.selection.main.head < block.end;
	return [tr, { selection: { anchor: forward && end < state.doc.length ? end + 1 : block.end - 1 } }];
});

const frame = BlockWrapper.create({ tagName: 'div', attributes: { class: 'tutu-block' } });
const emptySpace = BlockWrapper.create({ tagName: 'div', attributes: { class: 'tutu-empty-space' } });
const scroll = BlockWrapper.create({ tagName: 'div', attributes: { class: 'tutu-scroll' } });
const noWrappers = BlockWrapper.set([]);

function currentBlock(state: EditorState) {
	const pos = state.selection.main.head;
	const blocks = state.field(blockIndex).blocks;
	const block = blocks[firstBlock(blocks, pos)];
	return block && block.start <= pos ? block : undefined;
}

function decorate(view: EditorView, app: App) {
	const { state, viewport } = view;
	if (!state.field(editorLivePreviewField, false)) return { decorations: Decoration.none, wrappers: noWrappers };
	const doc = state.doc;
	const ranges: Range<Decoration>[] = [];
	const wrappers: Range<BlockWrapper>[] = [];
	const active = currentBlock(state);
	const selected = state.field(wholeBlock);
	const blocks = state.field(blockIndex).blocks;
	for (let index = firstBlock(blocks, viewport.from); index < blocks.length; index++) {
		const block = blocks[index]!;
		if (block.start > viewport.to) break;
		const first = doc.lineAt(block.start);
		const last = doc.lineAt(block.end);
		const head = parseHeader(first.text);
		if (!head) continue;
		const folded = isFolded(state, block);
		const wrap = !state.field(unwrapped).has(first.from);
		wrappers.push(frame.range(first.from, last.to));
		if (!wrap && !folded && first.to + 2 < last.from) {
			wrappers.push(scroll.range(first.to + 1, last.from - 1));
		}
		if (first.from >= viewport.from) {
			const bar = new Toolbar(app, block.start, head, folded, wrap, state.field(hiddenHeaders).has(first.from));
			let top = folded ? 'tutu-top tutu-folded' : 'tutu-top';
			if (selected === first.from) top += ' tutu-whole';
			ranges.push(Decoration.line({ class: active === block ? top + ' tutu-current' : top }).range(first.from));
			// Stay outside the native replacement that hides inactive Markdown fences.
			ranges.push(Decoration.widget({ widget: bar, side: -10 }).range(first.from));
			ranges.push(Decoration.replace({}).range(first.from, first.to));
		}
		if (folded) continue;
		const count = last.number - first.number - 1;
		const empty = count === 1 && first.to + 2 === last.from;
		if (!count || empty) wrappers.push(emptySpace.range(first.to + 1, last.to));
		const highlights = marked(first.text, count);
		const min = Math.max(first.number + 1, doc.lineAt(viewport.from).number);
		const max = Math.min(last.number - 1, doc.lineAt(viewport.to).number);
		for (let i = min; i <= max; i++) {
			const n = i - first.number;
			const pos = doc.line(i).from;
			const row = highlights?.has(n) ? 'tutu-row tutu-mark' : 'tutu-row';
			ranges.push(Decoration.line({ class: empty ? row + ' tutu-empty' : row }).range(pos));
			ranges.push(Decoration.widget({ widget: new RowNumber(first.from, n, count), side: -1 }).range(pos));
		}
		if (last.from <= viewport.to) {
			const bottom = !count ? 'tutu-bottom tutu-empty tutu-missing' : 'tutu-bottom';
			ranges.push(Decoration.line({ class: bottom }).range(last.from));
			ranges.push(Decoration.replace({}).range(last.from, last.to));
		}
	}
	return { decorations: Decoration.set(ranges, true), wrappers: BlockWrapper.set(wrappers) };
}

export function liveBlocks(app: App) {
	return ViewPlugin.define(view => {
		const click = (event: MouseEvent) => clickBoundary(view, event);
		view.scrollDOM.addEventListener('click', click);
		return {
			destroy() { view.scrollDOM.removeEventListener('click', click); },
			layout: decorate(view, app),
			update(update) {
				if (update.docChanged || update.viewportChanged ||
					update.startState.field(wholeBlock) !== update.state.field(wholeBlock) ||
					(update.selectionSet && currentBlock(update.startState) !== currentBlock(update.state)) ||
					update.startState.field(hiddenHeaders, false) !== update.state.field(hiddenHeaders, false) ||
					update.startState.field(unwrapped, false) !== update.state.field(unwrapped, false) ||
					foldedRanges(update.startState) !== foldedRanges(update.state) ||
					update.startState.field(editorLivePreviewField, false) !== update.state.field(editorLivePreviewField, false)) {
					this.layout = decorate(update.view, app);
				}
			}
		};
	}, {
		decorations: value => value.layout.decorations,
		provide: plugin => EditorView.blockWrappers.of(view => view.plugin(plugin)?.layout.wrappers ?? noWrappers)
	});
}
