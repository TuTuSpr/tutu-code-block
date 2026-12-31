import { StateEffect, StateField } from '@codemirror/state';
import { blockIndex, firstBlock } from './blocks';

export const setHeight = StateEffect.define<{ start: number; limit: number | null }>();

// Store only an upper bound. Content can shrink naturally on reflow or deletion.
export function clampHeight(requested: number, natural: number) {
	return Math.min(natural, Math.max(60, Math.round(requested)));
}

export const heights = StateField.define<ReadonlyMap<number, number>>({
	create: () => new Map(),
	update(previous, tr) {
		let next = previous;
		if (tr.docChanged && previous.size) {
			const blocks = tr.state.field(blockIndex).blocks;
			const mapped = new Map<number, number>();
			for (const [start, limit] of previous) {
				const last = tr.startState.doc.lineAt(start).to;
				// Removing an entire block must not transfer its size to its new neighbor.
				if (tr.changes.mapPos(last + 1, -1) <= tr.changes.mapPos(start, -1)) continue;
				const pos = tr.changes.mapPos(start, 1);
				const block = blocks[firstBlock(blocks, pos)];
				if (block?.start === pos && block.end > tr.newDoc.lineAt(pos).to + 1) mapped.set(pos, limit);
			}
			next = mapped;
		}
		for (const effect of tr.effects) {
			if (!effect.is(setHeight)) continue;
			const { start, limit } = effect.value;
			const copy = new Map(next);
			if (limit === null) copy.delete(start);
			else copy.set(start, limit);
			next = copy;
		}
		return next;
	}
});
