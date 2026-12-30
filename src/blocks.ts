import { StateField, type ChangeSet, type Transaction, Text } from '@codemirror/state';

// Keep the menu short. Existing language aliases stay intact until deliberately changed.
export const languages = [
	['java', 'Java'], ['bash', 'Shell / Bash'], ['sql', 'SQL'], ['text', 'Plain text'],
	['json', 'JSON'], ['yaml', 'YAML'], ['xml', 'XML'], ['nginx', 'Nginx'],
	['dockerfile', 'Dockerfile'], ['javascript', 'JavaScript'], ['vue', 'Vue'], ['typescript', 'TypeScript'],
	['python', 'Python'], ['html', 'HTML'], ['css', 'CSS'], ['powershell', 'PowerShell'],
	['go', 'Go'], ['kotlin', 'Kotlin'], ['c', 'C'], ['cpp', 'C++'], ['csharp', 'C#'],
	['rust', 'Rust'], ['php', 'PHP'], ['properties', 'Properties'], ['diff', 'Diff']
] as const;

const labels = new Map<string, string>(languages);
for (const [alias, name] of Object.entries({
	sh: 'Shell', shell: 'Shell', zsh: 'Zsh', yml: 'YAML', js: 'JavaScript',
	ts: 'TypeScript', py: 'Python', txt: 'Plain text', plaintext: 'Plain text',
	mysql: 'MySQL', postgresql: 'PostgreSQL', pgsql: 'PostgreSQL', ps1: 'PowerShell'
})) labels.set(alias, name);

const fence = /^( {0,3})(`{3,}|~{3,})(.*)$/;
// Read common existing title formats. Only rewrite the title token on explicit edits.
const titleToken = /(?:^|\s)title\s*[:=](?:\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?![\w-]+[:=])[^\s"']+)|(?=\s*(?:$|[\w-]+[:=])))(?=\s|$)/i;
const hasTitle = /(?:^|\s)title\s*[:=]/i;

// Match metadata only outside quoted values, preserving UTF-16 offsets.
// Unmatched quotes make edits ambiguous, so leave the source alone.
function metadata(suffix: string) {
	if (!suffix) return { masked: '', title: null, value: '' };
	let complete = true;
	const masked = suffix.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|["']/g, part => {
		if (part.length === 1) {
			complete = false;
			return part;
		}
		return part.slice(0, 1) + 'x'.repeat(part.length - 2) + part.slice(-1);
	});
	if (!complete) return null;
	const title = titleToken.exec(masked);
	if (hasTitle.test(masked.replace(titleToken, ''))) return null;
	const end = title ? title.index + title[0].length : 0;
	const value = title?.[1] ? decodeTitle(suffix.slice(end - title[1].length, end)) : '';
	return { masked, title, value };
}

function decodeTitle(value: string) {
	if (value.startsWith('"')) {
		try { return String(JSON.parse(value)); } catch { return value.slice(1, -1); }
	}
	return value.startsWith("'") ? value.slice(1, -1).replace(/\\(['\\])/g, '$1') : value;
}

export function parseHeader(line: string) {
	const match = fence.exec(line);
	if (!match) return null;
	const [, indent = '', ticks = '', rest = ''] = match;
	if (ticks.startsWith('`') && rest.includes('`')) return null;
	const first = /^\s*(\S*)/.exec(rest);
	const language = first?.[1] ?? '';
	const label = language ? labels.get(language.toLowerCase()) : 'Plain text';
	if (!label) return null; // Leave Mermaid, Bases, queries and other processors alone.
	const suffix = rest.slice(first?.[0].length ?? 0);
	const meta = metadata(suffix);
	return { ticks, indent, language, label, title: meta?.value ?? '', suffix, meta };
}

export function updateHeader(line: string, edit: { language: string } | { title: string }) {
	const head = parseHeader(line);
	if (!head) return null;
	if ('language' in edit) {
		if (!labels.has(edit.language)) return null;
		const start = head.indent.length + head.ticks.length;
		if (!head.language) return line.slice(0, start) + edit.language + line.slice(start);
		return line.slice(0, -head.suffix.length - head.language.length) + edit.language + head.suffix;
	}
	const title = edit.title.trim();
	if (/[\r\n`]/.test(title)) return null;
	if (!head.meta) return null;
	const token = title ? ' title:' + JSON.stringify(title) : '';
	const match = head.meta.title;
	if (match) {
		const start = line.length - head.suffix.length + match.index;
		return line.slice(0, start) + token + line.slice(start + match[0].length);
	}
	if (!title) return line;
	return line.trimEnd() + (head.language ? '' : 'text') + token;
}

interface Marker { pos: number; ticks: string; opener: boolean; empty: boolean }
export interface Block { start: number; end: number }

// Blocks are disjoint and ordered. Start at the first block that can contain pos.
export function firstBlock(blocks: readonly Block[], pos: number) {
	let lo = 0, hi = blocks.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if (blocks[mid]!.end < pos) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}

export function isBlankCodeLine(doc: Text, blocks: readonly Block[], pos: number) {
	if (doc.lineAt(pos).length) return false;
	const block = blocks[firstBlock(blocks, pos)];
	return !!block && block.start < pos && pos < block.end && !!parseHeader(doc.lineAt(block.start).text);
}

// Only intercept the actual closing line of a block that we render.
export function closingBlock(doc: Text, blocks: readonly Block[], pos: number) {
	const line = doc.lineAt(pos);
	const block = blocks[firstBlock(blocks, line.from)];
	if (!block || block.end !== line.from) return;
	const first = doc.lineAt(block.start);
	return parseHeader(first.text) ? block : undefined;
}

function markers(doc: Text, from = 0, to = doc.length): Marker[] {
	const result: Marker[] = [];
	const first = doc.lineAt(from);
	const last = doc.lineAt(to);
	let pos = first.from;
	for (const line of doc.iterLines(first.number, last.number + 1)) {
		const m = fence.exec(line);
		if (m?.[2]) {
			const ticks = m[2];
			const rest = m[3] ?? '';
			result.push({ pos, ticks, opener: ticks[0] !== '`' || !rest.includes('`'), empty: !rest.trim() });
		}
		pos += line.length + 1;
	}
	return result;
}

// Re-read only touched lines. Pair even unsupported blocks so inner examples stay untouched.
function refresh(old: Marker[], before: Text, doc: Text, changes: ChangeSet) {
	const next: Marker[] = [];
	const affected: [number, number][] = [];
	changes.iterChangedRanges((a, b, c, d) => {
		affected.push([before.lineAt(a).from, before.lineAt(b).to]);
		for (const marker of markers(doc, c, d)) next.push(marker);
	});
	// Changed ranges and old markers are already sorted. Walk both once.
	let index = 0;
	for (const m of old) {
		while (index < affected.length && affected[index]![1] < m.pos) index++;
		if (index < affected.length && affected[index]![0] <= m.pos) continue;
		const pos = index === 0 ? m.pos : changes.mapPos(m.pos);
		next.push(pos === m.pos ? m : { ...m, pos });
	}
	return next.sort((a, b) => a.pos - b.pos).filter((m, i, all) => m.pos !== all[i - 1]?.pos);
}

function pair(items: Marker[]) {
	const blocks: Block[] = [];
	let open: Marker | undefined;
	for (const m of items) {
		if (!open) {
			if (m.opener) open = m;
		} else if (m.empty && m.ticks[0] === open.ticks[0] && m.ticks.length >= open.ticks.length) {
			blocks.push({ start: open.pos, end: m.pos });
			open = undefined;
		}
	}
	return { items, blocks };
}

// Typing on a single ordinary line cannot change fence pairing. Keep all
// unchanged objects, and shift only positions after that line. Multi-range
// and structural edits still use the full pairing logic.
function shiftIndex(index: ReturnType<typeof pair>, tr: Transaction) {
	let count = 0;
	let offset = -1;
	tr.changes.iterChangedRanges((from, to, start, end) => {
		if (++count !== 1) return;
		const before = tr.startState.doc.lineAt(from);
		const after = tr.newDoc.lineAt(start);
		if (to <= before.to && end <= after.to && !fence.test(before.text) && !fence.test(after.text)) {
			offset = from;
		}
	});
	if (count !== 1 || offset < 0) return;
	const delta = tr.newDoc.length - tr.startState.doc.length;
	if (!delta || (index.items[index.items.length - 1]?.pos ?? -1) < offset) return index;
	return {
		items: index.items.map(m => m.pos < offset ? m : { ...m, pos: m.pos + delta }),
		blocks: index.blocks.map(b => b.end < offset ? b : {
			start: b.start < offset ? b.start : b.start + delta,
			end: b.end + delta
		})
	};
}

export const blockIndex = StateField.define({
	create: state => pair(markers(state.doc)),
	update(index, tr) {
		if (!tr.docChanged) return index;
		return shiftIndex(index, tr) ?? pair(refresh(index.items, tr.startState.doc, tr.newDoc, tr.changes));
	}
});

export function body(doc: Text, block: Block) {
	const { from, to } = codeRange(doc, block);
	return doc.sliceString(from, to);
}

// Used only on explicit insertion. Never nest a fence inside another block.
export function inFence(source: string, start: number, end: number) {
	const doc = Text.of(source.split('\n'));
	const { items, blocks } = pair(markers(doc));
	const left = doc.line(start + 1).from;
	const right = doc.line(end + 1).from;
	return blocks.some(b => left <= b.end && right >= b.start) ||
		items.some(m => m.opener && m.pos <= right && m.pos > (blocks[blocks.length - 1]?.end ?? -1));
}

export function fenceSelection(code: string, language: string) {
	const lengths = code.match(/`{3,}/g) ?? [];
	const ticks = '`'.repeat(lengths.reduce((n, s) => Math.max(n, s.length + 1), 3));
	const prefix = ticks + language + '\n';
	return { value: prefix + code + (code.endsWith('\n') ? '' : '\n') + ticks };
}

// Only own numeric hl: values. Never simplify another plugin's expressions.
const highlights = /(?:^|\s)hl:(\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)\b(?=\s|$)/;
export type Header = NonNullable<ReturnType<typeof parseHeader>>;

export function marked(line: string | Header, length: number, min = 1, max = length) {
	const head = typeof line === 'string' ? parseHeader(line) : line;
	if (!head?.meta) return null;
	const meta = head.meta.masked;
	const token = highlights.exec(meta);
	if (/(^|\s)hl[:=]/i.test(meta.replace(highlights, ''))) return null;
	const lines = new Set<number>();
	if (token?.[1]) {
		for (const part of token[1].split(',')) {
			const [start = 0, end = start] = part.split('-').map(Number);
			if (!start || end < start || end > length) return null;
			for (let i = Math.max(min, start); i <= Math.min(max, end); i++) lines.add(i);
		}
	}
	return lines;
}

export function toggleLine(line: string, index: number, length: number) {
	const head = parseHeader(line);
	if (!head?.meta) return null;
	const lines = marked(head, length);
	if (!lines || index < 1 || index > length) return null;
	if (!lines.delete(index)) lines.add(index);
	const token = lines.size ? ' hl:' + [...lines].sort((a, b) => a - b).join(',') : '';
	const suffix = head.suffix;
	const match = highlights.exec(head.meta.masked);
	if (match) {
		const start = line.length - suffix.length + match.index;
		return line.slice(0, start) + token + line.slice(start + match[0].length);
	}
	return line.trimEnd() + (head.language ? '' : 'text') + token;
}

// A selection includes the code's own whitespace but neither fence nor its separator.
export function codeRange(doc: Text, block: Block) {
	const from = doc.lineAt(block.start).to + 1;
	return { from, to: Math.max(from, block.end - 1) };
}

// All editing commands share the same bounds, including the virtual
// first row (from === to === block.end for adjacent fences).
export function bodyBlock(doc: Text, blocks: readonly Block[], from: number, to: number) {
	const block = blocks[firstBlock(blocks, from)];
	if (!block || from <= block.start || to > block.end) return;
	const range = codeRange(doc, block);
	if (from < range.from || to > range.to || !parseHeader(doc.lineAt(block.start).text)) return;
	return block;
}

// A collapsed Backspace/Delete must not join visible code to a hidden
// fence. Explicit selections (including cutting a whole block) are valid.
export function deletesFence(tr: Transaction) {
	const state = tr.startState;
	const { main, ranges } = state.selection;
	if (!tr.isUserEvent('delete') || ranges.length !== 1 || !main.empty) return false;
	const block = bodyBlock(state.doc, state.field(blockIndex).blocks, main.head, main.head);
	if (!block) return false;
	const range = codeRange(state.doc, block);
	let crosses = false;
	tr.changes.iterChangedRanges((from, to) => {
		if (from <= main.head && to >= main.head && (from < range.from || to > range.to)) crosses = true;
	});
	return crosses;
}

// Native paste leaves the caret after the last character of the closing
// marker. Only move it for a complete, supported block in the pasted range.
export function pastedCodeEnd(tr: Transaction) {
	if (!tr.isUserEvent('input.paste') || tr.newSelection.ranges.length !== 1) return;
	const { head, empty } = tr.newSelection.main;
	const doc = tr.newDoc;
	const last = doc.lineAt(head);
	if (!empty || head !== last.to || !fence.test(last.text)) return;
	let start: number | undefined;
	tr.changes.iterChangedRanges((_a, _b, from, to) => {
		if (to === head && from < last.from) start = from;
	});
	if (start === undefined) return;
	const block = closingBlock(doc, tr.state.field(blockIndex).blocks, head);
	return block && block.start >= start ? codeRange(doc, block).to : undefined;
}

// A block with adjacent fences displays a virtual first row. The DOM
// selection may sit on either side of its hidden replacement. Keep only
// the typed text in the row and preserve the original closing line.
export function virtualRowInput(tr: Transaction) {
	const { doc, selection } = tr.startState;
	if (!tr.isUserEvent('input') || tr.isUserEvent('input.tutu') || selection.ranges.length !== 1 || !selection.main.empty) return;
	const pos = selection.main.head;
	const marker = doc.lineAt(pos);
	if (pos !== marker.from) return;
	const block = closingBlock(doc, tr.startState.field(blockIndex).blocks, pos);
	if (!block || block.end !== doc.lineAt(block.start).to + 1) return;
	let change: { from: number; to: number; length: number } | undefined;
	let count = 0;
	tr.changes.iterChangedRanges((from, to, start, end) => {
		count++;
		if (from >= pos && to <= marker.to && end > start) change = { from, to, length: end - start };
	});
	if (!change || count !== 1) return;
	const anchor = pos + change.length;
	const end = change.from + change.length;
	const changes = change.from === pos && change.to === pos
		? { from: anchor, insert: '\n' }
		: [{ from: pos, to: change.from }, { from: end, to: end + marker.to - change.to, insert: '\n' + marker.text }];
	return { sequential: true, changes, selection: { anchor } };
}

// Mark only explicit header clicks. A hand-made selection must retain normal
// text editing semantics, even when it happens to match the same range.
export function selectWhole(doc: Text, block: Block) {
	return {
		selection: { anchor: doc.lineAt(block.end).to, head: block.start },
		userEvent: 'select.tutuBlock'
	};
}

export const wholeBlock = StateField.define<number | null>({
	create: () => null,
	update(value, tr) {
		if (tr.docChanged) return null;
		if (!tr.selection) return value;
		return tr.isUserEvent('select.tutuBlock') ? tr.selection.main.from : null;
	}
});

// Only consume the line separator *after* the clipboard text was determined.
// Collapse a redundant pair of empty separators, never whitespace in other lines.
export function removalGap(doc: Text, from: number, to: number) {
	const before = from > 0;
	const after = to < doc.length;
	const blankBefore = before && !doc.lineAt(from - 1).length;
	const blankAfter = after && !doc.lineAt(to + 1).length;
	const left = before && (!after || (blankBefore && blankAfter)) ? 1 : 0;
	const right = after ? 1 : 0;
	const leading = !before && blankAfter && to + 1 < doc.length ? 1 : 0;
	const trailing = !after && blankBefore && from > 1 ? 1 : 0;
	return { from: from - left - trailing, to: from + right + leading };
}
