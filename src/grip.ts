import { tr } from './controls';
import { clampHeight } from './height';

interface Size { current: number; natural: number; limit: number | null; visible: number }

// Shared by reading and Live Preview. Capture on the document, since CodeMirror
// can recycle the closing line when a tall block is shortened for the first time.
export function grip(doc: Document, measure: () => Size, apply: (limit: number | null) => void) {
	const el = doc.createElement('button');
	el.type = 'button';
	el.className = 'tutu-grip';
	el.setAttribute('aria-label', tr('拖动调整代码高度，双击恢复', 'Drag to resize code. Double-click to reset.'));
	el.onmousedown = e => e.preventDefault();
	el.onclick = e => e.stopPropagation();
	el.ondblclick = e => { e.stopPropagation(); apply(null); };
	el.onkeydown = e => {
		if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(e.key)) return;
		e.preventDefault();
		e.stopPropagation();
		const { current, natural } = measure();
		const value = e.key === 'Home' ? 60 : e.key === 'ArrowUp' ? current - 32 :
			e.key === 'ArrowDown' ? current + 32 : natural;
		apply(value >= natural ? null : clampHeight(value, natural));
	};
	el.onpointerdown = down => {
		if (down.button !== 0 || !down.isPrimary) return;
		down.preventDefault();
		down.stopPropagation();
		const { current, natural, limit, visible } = measure();
		const id = down.pointerId;
		const win = doc.defaultView;
		let moved = false;
		let last = limit;
		const move = (event: PointerEvent) => {
			if (event.pointerId !== id) return;
			const delta = event.clientY - down.clientY;
			if (!moved && Math.abs(delta) < 3) return;
			moved = true;
			// A 2,000-line block should be reducible with a single upward drag.
			const base = delta < 0 && limit === null ? Math.min(current, visible) : current;
			const value = clampHeight(base + delta, natural);
			const next = value >= natural ? null : value;
			if (last !== next) { last = next; apply(next); }
		};
		const stop = () => {
			doc.removeEventListener('pointermove', move, true);
			doc.removeEventListener('pointerup', end, true);
			doc.removeEventListener('pointercancel', end, true);
			win?.removeEventListener('blur', cancel);
		};
		const cancel = () => { stop(); if (moved) apply(limit); };
		const end = (event: PointerEvent) => {
			if (event.pointerId !== id) return;
			if (event.type === 'pointercancel') cancel();
			else stop();
		};
		doc.addEventListener('pointermove', move, true);
		doc.addEventListener('pointerup', end, true);
		doc.addEventListener('pointercancel', end, true);
		win?.addEventListener('blur', cancel);
	};
	return el;
}

export function readingGrip(pre: HTMLElement) {
	let limit: number | null = null;
	let align = false;
	const el = grip(pre.ownerDocument, () => {
		const current = pre.offsetHeight;
		const natural = pre.scrollHeight + current - pre.clientHeight;
		const top = pre.closest('.markdown-preview-view')?.getBoundingClientRect().top ?? 0;
		const visible = pre.getBoundingClientRect().bottom - Math.max(top, 0) - 44;
		align = limit === null && current > visible;
		return { current, natural, limit, visible };
	}, value => {
		if (!el.isConnected) return;
		limit = value;
		pre.setCssProps({ '--tutu-limit': value === null ? 'none' : value + 'px' });
		if (align && value !== null) pre.previousElementSibling?.scrollIntoView({ block: 'start' });
		align = false;
	});
	pre.after(el);
	return () => { el.remove(); pre.setCssProps({ '--tutu-limit': '' }); };
}
