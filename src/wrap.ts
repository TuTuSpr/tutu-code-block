import { editorLivePreviewField } from 'obsidian';
import { StateEffect, StateField } from '@codemirror/state';
import { BlockWrapper, EditorView } from '@codemirror/view';
import { blockIndex } from './blocks';

export const toggleWrap = StateEffect.define<number>();

// Positions follow edits. Only the code rows move horizontally, never the toolbar.
export const unwrapped = StateField.define<ReadonlySet<number>>({
	create: () => new Set<number>(),
	update(previous, tr) {
		let next = previous;
		if (tr.docChanged && previous.size) {
			const mapped = new Set([...previous].map(p => tr.changes.mapPos(p)));
			next = new Set(tr.state.field(blockIndex).blocks.map(b => b.start).filter(p => mapped.has(p)));
		}
		for (const effect of tr.effects) {
			if (!effect.is(toggleWrap)) continue;
			const copy = new Set(next);
			if (!copy.delete(effect.value)) copy.add(effect.value);
			next = copy;
		}
		return next;
	},
	provide: field => EditorView.blockWrappers.compute([field, blockIndex, editorLivePreviewField], state => {
		const ranges = [];
		const nowrap = state.field(field);
		if (nowrap.size && state.field(editorLivePreviewField, false)) {
			const wrapper = BlockWrapper.create({ tagName: 'div', attributes: { class: 'tutu-scroll' } });
			for (const block of state.field(blockIndex).blocks) {
				const from = state.doc.lineAt(block.start).to + 1;
				if (nowrap.has(block.start) && from < block.end) ranges.push(wrapper.range(from, block.end));
			}
		}
		return BlockWrapper.set(ranges);
	})
});
