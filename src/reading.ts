import { type App, MarkdownRenderChild, type MarkdownPostProcessorContext } from 'obsidian';
import { readingGrip } from './grip';
import { highlightVue } from './vue';
import { folds, stamp } from './folds';
import { marked, parseHeader } from './blocks';
import { control, copyCode, headerHandle, languageName, touchControls, tr } from './controls';

// Keep Prism's token spans (including multiline comments) and original newline characters.
export function numberLines(code: HTMLElement, header: string) {
	if (code.firstElementChild?.classList.contains('tutu-read-line')) return;
	const content = code.textContent ?? '';
	if (!content) return;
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

// Section info can hold an entire note. Share one split across a synchronous
// render batch, then release both references even if the note stays open.
let sectionCache: { text: string; lines: string[] } | undefined;
function sectionLines(text: string) {
	if (sectionCache?.text === text) return sectionCache.lines;
	if (!sectionCache) queueMicrotask(() => { sectionCache = undefined; });
	const lines = text.split(/\r?\n/);
	sectionCache = { text, lines };
	return lines;
}

export function decorateReading(el: HTMLElement, ctx: MarkdownPostProcessorContext, app: App) {
	const code = el.querySelector<HTMLElement>('pre > code');
	const pre = code?.parentElement;
	if (!code || !pre || pre.classList.contains('tutu-read') || el.querySelectorAll('pre > code').length !== 1) return;
	const section = ctx.getSectionInfo(pre);
	if (!section) return;
	const lines = sectionLines(section.text);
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
	const setHidden = headerHandle(bar, false, () => setHidden(!bar.classList.contains('tutu-compact')));
	const memory = folds(app, ctx.sourcePath);
	const closedAtStart = memory.load()[section.lineStart] === stamp(raw);
	pre.classList.toggle('tutu-closed', closedAtStart);
	const fold = control(bar, 'chevron-down', tr('折叠或展开', 'Toggle folding'), () => {
		const closed = pre.classList.toggle('tutu-closed');
		fold.setAttribute('aria-expanded', String(!closed));
		const saved = memory.load();
		const line = ctx.getSectionInfo(pre)?.lineStart ?? section.lineStart;
		if (closed) saved[line] = stamp(raw);
		else delete saved[line];
		memory.save(saved);
	});
	fold.setAttribute('aria-expanded', String(!closedAtStart));
	bar.createSpan({ cls: 'tutu-title', text: head.title });
	bar.createSpan({ cls: 'tutu-language', text: languageName(head.label) });
	const wrap = control(bar, 'wrap-text', tr('自动换行', 'Wrap lines'), () => {
		wrap.setAttribute('aria-pressed', String(pre.classList.toggle('tutu-wrap')));
	});
	pre.classList.add('tutu-wrap');
	pre.classList.toggle('tutu-read-empty', !raw);
	wrap.setAttribute('aria-pressed', 'true');
	const originalTabIndex = pre.getAttribute('tabindex');
	pre.tabIndex = 0;
	const select = () => {
		const selection = code.ownerDocument.getSelection();
		if (!selection) return;
		const range = code.ownerDocument.createRange();
		range.selectNodeContents(code);
		selection.removeAllRanges();
		selection.addRange(range);
	};
	const keydown = (event: KeyboardEvent) => {
		if (event.key.toLowerCase() !== 'a' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
		event.preventDefault();
		event.stopPropagation();
		select();
	};
	pre.addEventListener('keydown', keydown);
	if (touchControls(bar)) control(bar, 'text-select', tr('全选代码', 'Select code'), select).classList.add('tutu-select');
	control(bar, 'copy', tr('复制代码', 'Copy code'), () => { void copyCode(raw); });
	pre.before(bar);
	pre.classList.add('tutu-read');
	const child = new MarkdownRenderChild(bar);
	ctx.addChild(child);
	const removeGrip = raw.includes('\n') ? readingGrip(pre) : undefined;
	// Obsidian can finish syntax highlighting after this post-processor.
	let active = true;
	let pending = false;
	const render = () => {
		if (pending || code.firstElementChild?.classList.contains('tutu-read-line')) return;
		const text = code.textContent ?? '';
		if (head.language.toLowerCase() !== 'vue' || !text || text.length > 100000 || code.querySelector('.token')) {
			numberLines(code, header);
			return;
		}
		pending = true;
		const finish = () => {
			pending = false;
			if (active) numberLines(code, header);
		};
		void highlightVue(code, text, () => active).then(finish, finish);
	};
	const Observer = code.ownerDocument.defaultView?.MutationObserver ?? MutationObserver;
	const observer = new Observer(render);
	observer.observe(code, { childList: true });
	render();
	child.register(() => {
		active = false;
		observer.disconnect();
		removeGrip?.();
		pre.removeEventListener('keydown', keydown);
		if (originalTabIndex === null) pre.removeAttribute('tabindex');
		else pre.setAttribute('tabindex', originalTabIndex);
		bar.remove();
		pre.classList.remove('tutu-read', 'tutu-closed', 'tutu-wrap', 'tutu-read-empty');
		for (const span of Array.from(code.querySelectorAll(':scope > .tutu-read-line'))) {
			while (span.firstChild) code.insertBefore(span.firstChild, span);
			span.remove();
		}
	});
}
