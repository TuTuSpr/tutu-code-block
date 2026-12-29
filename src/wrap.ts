import { editorLivePreviewField } from 'obsidian';
import { StateEffect, StateField } from '@codemirror/state';
import { BlockWrapper, EditorView } from '@codemirror/view';
import { blockIndex, firstBlock } from './blocks';

export const toggleWrap = StateEffect.define<number>();
export const toggleHeader = StateEffect.define<number>();

// Both switches follow edits in this document without adding Markdown metadata.
function positions(toggle: typeof toggleWrap) {
	return StateField.define<ReadonlySet<number>>({
		create: () => new Set<number>(),
		update(previous, tr) {
			let next = previous;
			if (tr.docChanged && previous.size) {
				const blocks = tr.state.field(blockIndex).blocks;
				const mapped = new Set<number>();
				for (const position of previous) {
					const pos = tr.changes.mapPos(position, 1);
					if (blocks[firstBlock(blocks, pos)]?.start === pos) mapped.add(pos);
				}
				next = mapped;
			}
			for (const effect of tr.effects) {
				if (!effect.is(toggle)) continue;
				const copy = new Set(next);
				if (!copy.delete(effect.value)) copy.add(effect.value);
				next = copy;
			}
			return next;
		},
	});
}

export const hiddenHeaders = positions(toggleHeader);
export const unwrapped = positions(toggleWrap);
export const scrollWrappers = EditorView.blockWrappers.compute(
	[unwrapped, blockIndex, editorLivePreviewField], state => {
		const ranges = [];
		const nowrap = state.field(unwrapped);
		if (nowrap.size && state.field(editorLivePreviewField, false)) {
			const wrapper = BlockWrapper.create({ tagName: 'div', attributes: { class: 'tutu-scroll' } });
			for (const block of state.field(blockIndex).blocks) {
				if (!nowrap.has(block.start)) continue;
				const from = state.doc.lineAt(block.start).to + 1;
				if (from < block.end) ranges.push(wrapper.range(from, block.end));
			}
		}
		return BlockWrapper.set(ranges);
	});
