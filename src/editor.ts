import { type App, editorLivePreviewField } from 'obsidian';
import { EditorSelection, EditorState, Prec, type Range } from '@codemirror/state';
import { BlockWrapper, Decoration, EditorView, keymap, ViewPlugin } from '@codemirror/view';
import { foldedRanges } from '@codemirror/language';
import { blockIndex, closingBlock, codeRange, deletesFence, firstBlock, isBlankCodeLine,
	marked, parseHeader, pastedCodeEnd, removalGap, wholeBlock, virtualRowInput } from './blocks';
import { folded as isFolded } from './folds';
import { LiveGrip } from './live-grip';
import { heights } from './height';
import { hiddenHeaders, unwrapped } from './wrap';
import { canEdit, RowNumber, selectCode, Toolbar } from './widgets';

export const selectBlock = Prec.highest(keymap.of([{ key: 'Mod-a', run: view => selectCode(view) }]));

// The visual gaps are padding on the wrapper, but a click in that padding
// belongs to the adjacent paragraph. Use the actual border, including zoom.
function paragraphAtGap(view: EditorView, frame: HTMLElement, y: number) {
	const border = frame.ownerDocument.defaultView?.getComputedStyle(frame, '::after');
	if (!border) return;
	const bounds = frame.getBoundingClientRect();
	const above = y < bounds.top + parseFloat(border.top);
	const below = y >= bounds.bottom - parseFloat(border.bottom);
	const neighbor = above ? frame.previousElementSibling : below ? frame.nextElementSibling : null;
	if (!neighbor?.matches('.cm-line')) return;
	const line = view.state.doc.lineAt(view.posAtDOM(neighbor));
	return above ? line.to : line.from;
}

// Only inspect the rendered block on a click. The document offset alone
// cannot tell bottom padding from blank space after the final block.
function clickBoundary(view: EditorView, event: MouseEvent) {
	if (event.button || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
		event.detail > 1 || event.defaultPrevented) return;
	const { state } = view;
	if (!state.field(editorLivePreviewField, false) || !canEdit(view) ||
		(!state.selection.main.empty && state.field(wholeBlock) === null)) return;
	const target = event.target as HTMLElement;
	if (!target.closest || target.closest('button, input, a, .tutu-pane, .tutu-bar, .cm-gutters')) return;
	const { doc } = state;
	const blocks = state.field(blockIndex).blocks;
	const bottom = target.closest('.tutu-bottom');
	if (state.field(wholeBlock) !== null && target.closest('.tutu-row')) {
		// Some touch WebViews keep the full selection on a tap inside it.
		const row = target.closest('.tutu-row')!;
		const line = doc.lineAt(view.posAtDOM(row));
		const pos = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? line.from;
		view.dispatch({ selection: { anchor: Math.max(line.from, Math.min(pos, line.to)) }, userEvent: 'select.pointer' });
	} else if (target.matches('.tutu-block, .tutu-top, .tutu-empty')) {
		const gap = target.matches('.tutu-block') ? paragraphAtGap(view, target, event.clientY) : undefined;
		const row = target.closest('.tutu-block')?.querySelector('.tutu-empty');
		const anchor = gap ?? (row ? view.posAtDOM(row) : undefined);
		if (anchor === undefined) return;
		view.dispatch({ selection: { anchor }, userEvent: 'select.pointer' });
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
		if (deletesFence(tr)) return [];
		const pasted = pastedCodeEnd(tr);
		if (pasted !== undefined) return [tr, { sequential: true, selection: { anchor: pasted } }];
		if (state.field(wholeBlock) !== null && tr.isUserEvent('delete') && state.selection.ranges.length === 1) {
			const { from, to } = state.selection.main;
			let count = 0;
			let exact = false;
			tr.changes.iterChanges((a, b, _c, _d, insert) => {
				count++;
				exact = a === from && b === to && !insert.length;
			});
			if (count === 1 && exact) {
				return [tr, { sequential: true, changes: removalGap(state.doc, from, to) }];
			}
		}
		const firstInput = virtualRowInput(tr);
		return firstInput ? [tr, firstInput] : tr;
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
		const sized = state.field(heights).has(first.from);
		const count = last.number - first.number - 1;
		wrappers.push(frame.range(first.from, last.to));
		if (!sized && !wrap && !folded && count > 1) {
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
		const empty = count === 1 && first.to + 2 === last.from;
		const min = Math.max(first.number + 1, doc.lineAt(viewport.from).number);
		const max = Math.min(last.number - 1, doc.lineAt(viewport.to).number);
		const highlights = marked(head, count, min - first.number, max - first.number);
		for (let i = min; !sized && i <= max; i++) {
			const n = i - first.number;
			const pos = doc.line(i).from;
			let row = highlights?.has(n) ? 'tutu-row tutu-mark' : 'tutu-row';
			// Keep a single line in its existing parent during composition.
			if (!wrap && count === 1 && !empty) row += ' tutu-scroll';
			ranges.push(Decoration.line({ class: empty ? row + ' tutu-empty' : row }).range(pos));
			ranges.push(Decoration.widget({ widget: new RowNumber(first.from, n, count), side: -1 }).range(pos));
		}
		if (last.from <= viewport.to) {
			const bottom = !count ? 'tutu-bottom tutu-empty tutu-missing' : 'tutu-bottom';
			ranges.push(Decoration.line({ class: bottom }).range(last.from));
			if (count > 1 || sized) {
				ranges.push(Decoration.widget({ widget: new LiveGrip(first.from), side: -9 }).range(last.from));
			}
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
					update.startState.field(heights, false) !== update.state.field(heights, false) ||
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
