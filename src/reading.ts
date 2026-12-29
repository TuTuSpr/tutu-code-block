import { MarkdownRenderChild, type MarkdownPostProcessorContext } from 'obsidian';
import { marked, parseHeader } from './blocks';
import { control, copyCode, languageName, tr } from './controls';

// Keep Prism's token spans (including multiline comments) and original newline characters.
export function numberLines(code: HTMLElement, header: string) {
	const content = code.textContent ?? '';
	if (!content || code.firstElementChild?.classList.contains('tutu-read-line')) return;
	const count = content.split('\n').length - Number(content.endsWith('\n'));
	const highlights = marked(header, count);
	const doc = code.ownerDocument;
	const output = doc.createDocumentFragment();
	let n = 0;
	function row() {
		const el = doc.createElement('span');
		el.className = 'tutu-read-line';
		el.dataset.line = String(++n);
		el.classList.toggle('tutu-mark', !!highlights?.has(n));
		output.append(el);
		return el;
	}
	let current = row();
	const walker = doc.createTreeWalker(code, 4 /* SHOW_TEXT */);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		for (const part of node.textContent?.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
			if (!part) continue;
			let text: Node = doc.createTextNode(part);
			for (let el = node.parentElement; el && el !== code; el = el.parentElement) {
				const clone = el.cloneNode(false);
				clone.appendChild(text);
				text = clone;
			}
			current.append(text);
			if (part.endsWith('\n') && n < count) current = row();
		}
	}
	if (output.textContent === content) code.replaceChildren(output);
}

export function decorateReading(el: HTMLElement, ctx: MarkdownPostProcessorContext) {
	const code = el.querySelector<HTMLElement>('pre > code');
	const pre = code?.parentElement;
	if (!code || !pre || pre.classList.contains('tutu-read') || el.querySelectorAll('pre > code').length !== 1) return;
	const section = ctx.getSectionInfo(pre);
	if (!section) return;
	const lines = section.text.split('\n');
	const start = lines.length === section.lineEnd - section.lineStart + 1 ? 0 : section.lineStart;
	const end = start + section.lineEnd - section.lineStart;
	const header = lines[start] ?? '';
	const head = parseHeader(header);
	if (!head) return;
	const closing = lines[end]?.trim();
	if (!closing || !closing.startsWith(head.ticks) || !/^(`+|~+)$/.test(closing)) return;
	const raw = lines.slice(start + 1, end).join('\n');
	if (code.textContent !== raw && code.textContent !== raw + '\n') return;
	const bar = pre.ownerDocument.createElement('div');
	bar.className = 'tutu-bar tutu-read-bar';
	const fold = control(bar, 'chevron-down', tr('折叠或展开', 'Toggle folding'), () => {
		const closed = pre.classList.toggle('tutu-closed');
		fold.setAttribute('aria-expanded', String(!closed));
	});
	fold.setAttribute('aria-expanded', 'true');
	bar.createSpan({ cls: 'tutu-title', text: head.title });
	bar.createSpan({ cls: 'tutu-language', text: languageName(head.label) });
	const wrap = control(bar, 'wrap-text', tr('自动换行', 'Wrap lines'), () => {
		wrap.setAttribute('aria-pressed', String(pre.classList.toggle('tutu-wrap')));
	});
	wrap.setAttribute('aria-pressed', 'false');
	control(bar, 'copy', tr('复制代码', 'Copy code'), () => { void copyCode(raw); });
	pre.before(bar);
	pre.classList.add('tutu-read');
	const child = new MarkdownRenderChild(bar);
	ctx.addChild(child);
	// Obsidian can finish syntax highlighting after this post-processor.
	const render = () => numberLines(code, header);
	render();
	const observer = new MutationObserver(render);
	observer.observe(code, { childList: true });
	child.register(() => {
		observer.disconnect();
		bar.remove();
		pre.classList.remove('tutu-read', 'tutu-closed', 'tutu-wrap');
		for (const span of Array.from(code.querySelectorAll(':scope > .tutu-read-line'))) {
			span.replaceWith(...Array.from(span.childNodes));
		}
	});
}
