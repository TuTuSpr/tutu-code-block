import { EditorView, WidgetType } from '@codemirror/view';
import { blockIndex, codeRange, firstBlock } from './blocks';
import { heights, setHeight } from './height';
import { grip } from './grip';

export class LiveGrip extends WidgetType {
	constructor(readonly start: number) { super(); }
	eq(other: LiveGrip) { return this.start === other.start; }
	toDOM(view: EditorView) {
		const start = this.start;
		const current = () => {
			const blocks = view.state.field(blockIndex).blocks;
			return blocks[firstBlock(blocks, start)];
		};
		let initial = view.state.doc;
		let align = false;
		const el = grip(view.dom.ownerDocument, () => {
			initial = view.state.doc;
			const frame = el.closest('.tutu-block')!;
			const body = frame.querySelector<HTMLElement>('.tutu-pane .cm-scroller');
			const rect = view.scrollDOM.getBoundingClientRect();
			const visible = el.getBoundingClientRect().top - Math.max(rect.top, 0) - 48;
			const limit = view.state.field(heights).get(start) ?? null;
			if (body) {
				const current = body.offsetHeight;
				return { current, natural: body.scrollHeight + current - body.clientHeight, limit, visible };
			}
			const range = codeRange(initial, current()!);
			const height = Math.ceil(view.lineBlockAt(range.to).bottom - view.lineBlockAt(range.from).top);
			align = height > visible;
			return { current: height, natural: height, limit, visible };
		}, limit => {
			if (view.state.doc !== initial || !view.dom.isConnected || current()?.start !== start) return;
			const effects = [setHeight.of({ start, limit })];
			view.dispatch({ effects: align && limit !== null ?
				[...effects, EditorView.scrollIntoView(start, { y: 'start', yMargin: 4 })] : effects });
			align = false;
		});
		return el;
	}
}
