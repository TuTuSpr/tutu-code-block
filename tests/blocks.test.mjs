import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EditorState } from '@codemirror/state';
import { blockIndex, bodyBlock, deletesFence, removalGap, selectWhole, wholeBlock, body, closingBlock, codeRange, firstBlock, fenceSelection, inFence, isBlankCodeLine, marked, parseHeader, toggleLine, updateHeader, pastedCodeEnd, virtualRowInput } from '../src/blocks.ts';

function editor(doc) {
	return EditorState.create({ doc, extensions: [blockIndex] });
}

test('Java, Shell aliases and SQL use ordinary language identifiers', () => {
	for (const id of ['java', 'bash', 'sh', 'shell', 'sql', 'SQL']) {
		assert.equal(parseHeader('```' + id).language, id);
	}
	for (const id of ['mermaid', 'dataview', 'query', 'base', 'custom-renderer']) {
		assert.equal(parseHeader('```' + id), null);
	}
});

test('language and title edits preserve indentation, fence and other options', () => {
	const initial = '  ~~~~  bash hl:2-3 other:value';
	const next = updateHeader(initial, { language: 'java' });
	assert.equal(next, '  ~~~~  java hl:2-3 other:value');
	const titled = updateHeader(next, { title: '部署 "$&" C:\\opt' });
	assert.equal(parseHeader(titled).title, '部署 "$&" C:\\opt');
	assert.equal(updateHeader(titled, { title: '' }), next);
	assert.equal(updateHeader('```', { language: 'sql' }), '```sql');
	assert.equal(updateHeader('```', { title: 'Demo' }), '```text title:"Demo"');
	assert.equal(updateHeader('```java title:a', { title: 'b' }), '```java title:"b"');
	assert.equal(updateHeader('```sql', { title: '```' }), null);
});

test('marking lines does not change the title or rewrite unknown highlight syntax', () => {
	const a = '```java title:"hi hl:4 x"';
	const b = toggleLine(a, 3, 8);
	assert.equal(b, a + ' hl:3');
	assert.equal(toggleLine(b, 3, 8), a);
	assert.deepEqual([...marked(a + ' hl:2-4,6', 6)], [2, 3, 4, 6]);
	assert.equal(toggleLine(a + ' hl:ERROR', 1, 4), null);
	assert.equal(toggleLine(a + ' hl:9', 2, 4), null);
});

test('copy keeps empty lines, tabs, backslashes, spaces and inner fences', () => {
	for (const code of ['', '\n\tworld  \n', '  echo hello \\\n  world', '```\nx\n```', '你好，世界']) {
		const state = editor('````bash\n' + code + '\n````\n');
		const blocks = state.field(blockIndex).blocks;
		assert.equal(blocks.length, 1);
		assert.equal(body(state.doc, blocks[0]), code);
	}
});

test('shorter closings, mismatched fences and unfinished blocks are safe', () => {
	const state = editor('````java\n```\n~~~\n`````\n~~~sql\nx\n~~');
	const blocks = state.field(blockIndex).blocks;
	assert.equal(blocks.length, 1);
	assert.equal(body(state.doc, blocks[0]), '```\n~~~');
});

test('wrap selection safely when it contains a fence', () => {
	assert.equal(fenceSelection('a\n```\nb', 'java').value, '````java\na\n```\nb\n````');
	assert.equal(fenceSelection('', 'bash').value, '```bash\n\n```');
});

test('incremental index agrees with rebuilding from scratch after 400 edits', () => {
	let seed = 12345;
	const random = n => (seed = (seed * 48271) % 2147483647) % n;
	const chunks = ['```java\n', '\n', '~~~\n', '`', '\n```\n', 'x', '   ', '', '\n~~~sql\n', '中文'];
	let state = editor('intro\n```java\nx\n```\n\n~~~sql\ny\n~~~');
	for (let i = 0; i < 400; i++) {
		const from = random(state.doc.length + 1);
		const to = Math.min(from + random(5), state.doc.length);
		state = state.update({ changes: { from, to, insert: chunks[random(chunks.length)] } }).state;
		assert.deepEqual(state.field(blockIndex), editor(state.doc).field(blockIndex));
	}
});

test('multiple selections changing a line and separate fences do not duplicate markers', () => {
	let state = editor('```java\nabc\n```\n~~~sql\n123\n~~~');
	state = state.update({ changes: [
		{ from: 3, insert: 'x' }, { from: 6, insert: 'a' }, { from: 17, insert: '~~' }
	] }).state;
	assert.deepEqual(state.field(blockIndex), editor(state.doc).field(blockIndex));
});

test('do not insert inside another block, including queries or unfinished input', () => {
	const example = 'intro\n~~~dataview\nquery\n~~~\nprose\n~~~bash\n';
	assert.equal(inFence(example, 0, 0), false);
	assert.equal(inFence(example, 2, 2), true);
	assert.equal(inFence(example, 4, 4), false);
	assert.equal(inFence(example, 4, 6), true);
	assert.equal(inFence(example, 6, 6), true);
});

test('save 123 in plain and legacy Java headers while retaining other options', () => {
	for (const token of ['', ' title:Legacy', ' title: Legacy', ' title:""', " title='旧 标题'",
		' title:', ' TITLE = "部署 1"', ' title=Demo.java']) {
		const line = '```java' + token + ' hl:2';
		const next = updateHeader(line, { title: '123' });
		assert.equal(parseHeader(next).title, '123');
		assert.deepEqual([...marked(next, 3)], [2]);
		assert.equal(updateHeader(next, { title: '' }), '```java hl:2');
	}
});

test('editing a single-quoted title keeps highlight text inside the title', () => {
	const line = "```java title='demo hl:4 test' hl:1";
	assert.equal(parseHeader(line).title, 'demo hl:4 test');
	assert.equal(toggleLine(line, 2, 5), line + ',2');
	assert.equal(updateHeader(line, { title: '新的标题' }), '```java title:"新的标题" hl:1');
});

test('refuse to overwrite duplicate or unfinished titles', () => {
	for (const token of ['title:a title:b', 'title:"a" title = b', 'title:"broken', "title: 'broken"]) {
		assert.equal(updateHeader('```java ' + token, { title: '123' }), null);
	}
});

for (const id of ['java', 'sql', 'shell', 'bash', 'sh', 'javascript', 'js', 'vue', 'json', 'yaml', 'yml', 'powershell', 'ps1', 'text', '']) {
	test('select code only, preserving blank lines and spaces in ' + (id || 'untagged text'), () => {
		const raw = '  first\n\n\tlast  ';
		const state = editor('before\n```' + id + '\n' + raw + '\n```\nafter');
		const [block] = state.field(blockIndex).blocks;
		assert.ok(parseHeader(state.doc.lineAt(block.start).text));
		const range = codeRange(state.doc, block);
		assert.equal(state.doc.sliceString(range.from, range.to), raw);
		assert.equal(body(state.doc, block), raw);
	});
}

test('selection stops before the closing fence even for an empty block', () => {
	const state = editor('```sql\n\n```');
	const [block] = state.field(blockIndex).blocks;
	assert.deepEqual(codeRange(state.doc, block), { from: 7, to: 7 });
});

test('indexed lookup matches the first block ending at or after every position', () => {
	for (const doc of ['', 'plain', 'intro\n```java\na\n```\n~~~sql\n~~~\n\n```\nx\n```\nend']) {
		const { blocks } = editor(doc).field(blockIndex);
		for (let pos = 0; pos <= doc.length; pos++) {
			const expected = blocks.findIndex(block => block.end >= pos);
			assert.equal(firstBlock(blocks, pos), expected < 0 ? blocks.length : expected);
		}
	}
});

test('bottom clicks resolve to the last body line including trailing blanks', () => {
	for (const ticks of ['```', '~~~~']) {
		for (const code of ['echo ok', '', 'a\n', 'a\n\n']) {
			const state = editor('intro\n' + ticks + 'sh\n' + code + '\n' + ticks + '\nnext');
			const { blocks } = state.field(blockIndex);
			const end = state.doc.line(state.doc.lines - 1);
			for (let pos = end.from; pos <= end.to; pos++) {
				const block = closingBlock(state.doc, blocks, pos);
				assert.equal(block.end - 1, state.doc.line(end.number - 1).to);
			}
			for (const pos of [0, blocks[0].start, end.from - 1, end.to + 1]) {
				assert.equal(closingBlock(state.doc, blocks, pos), undefined);
			}
		}
	}
});

test('leave other renderers and unmatched fences alone', () => {
	for (const doc of ['```mermaid\na\n```', 'text\n~~~']) {
		const state = editor(doc);
		assert.equal(closingBlock(state.doc, state.field(blockIndex).blocks, doc.length), undefined);
	}
});

test('a virtual first row starts before the closing fence, including at EOF', () => {
	for (const doc of ['```java\n```', '~~~sql title:"Empty"\n~~~\nnext']) {
		const state = editor(doc);
		const last = state.doc.line(2);
		const block = closingBlock(state.doc, state.field(blockIndex).blocks, last.to);
		assert.equal(body(state.doc, block), '');
		assert.deepEqual(codeRange(state.doc, block), { from: last.from, to: last.from });
	}
});

test('only blank body lines in enhanced blocks need code-side caret alignment', () => {
	const state = editor([
		'', '```java', '', 'foo', '', 'bar', '', '```', '',
		'```text', '', '```', '```sql', '```', '```mermaid', '', '```', ''
	].join('\n'));
	const blocks = state.field(blockIndex).blocks;
	const aligned = [];
	for (let n = 1; n <= state.doc.lines; n++) {
		if (isBlankCodeLine(state.doc, blocks, state.doc.line(n).from)) aligned.push(n);
	}
	assert.deepEqual(aligned, [3, 5, 7, 11]);
});

test('header selection preserves the exact source independent of language or length', () => {
	for (const lang of ['java', 'sql', 'shell', 'javascript', 'vue', 'json', 'yaml', 'powershell', 'text']) {
		const source = '  ~~~~' + lang + ' title:"说明" hl:2\n\n\tx   \n\n~~~~  ';
		const state = EditorState.create({ doc: 'before\n' + source + '\n~~~\n~~~', extensions: [blockIndex, wholeBlock] });
		const block = state.field(blockIndex).blocks[0];
		const picked = state.update(selectWhole(state.doc, block)).state;
		const { from, to, head } = picked.selection.main;
		assert.equal(picked.sliceDoc(from, to), source);
		assert.equal(head, block.start);
		assert.equal(picked.field(wholeBlock), from);
		assert.equal(picked.update({ selection: { anchor: from, head: to } }).state.field(wholeBlock), null);
		assert.equal(picked.update({ changes: { from, to } }).state.field(wholeBlock), null);
	}
});

test('whole-block removal preserves neighboring content and removes redundant separators', () => {
	const code = '~~~text\n~~~';
	for (const [left, right, result] of [
		['', '', ''], ['', '\nnext', 'next'], ['', '\n\nnext', 'next'],
		['prev\n', '', 'prev'], ['prev\n\n', '', 'prev'],
		['prev\n', '\nnext', 'prev\nnext'], ['prev\n\n', '\n\nnext', 'prev\n\nnext'],
		['prev\n\n', '\nnext', 'prev\n\nnext'], ['prev\n', '\n\nnext', 'prev\n\nnext'],
		['prev\n \n', '\n\nnext', 'prev\n \n\nnext'],
		['~~~java\nx\n~~~\n', '\n~~~sql\ny\n~~~', '~~~java\nx\n~~~\n~~~sql\ny\n~~~']
	]) {
		const state = editor(left + code + right);
		const block = state.field(blockIndex).blocks.find(b => b.start === left.length);
		const { head: from, anchor: to } = selectWhole(state.doc, block).selection;
		assert.equal(state.sliceDoc(from, to), code);
		const cut = state.update({ changes: { from, to } },
			{ sequential: true, changes: removalGap(state.doc, from, to) });
		assert.equal(cut.newDoc.toString(), result);
	}
});

function liveEditor(doc) {
	const input = EditorState.transactionFilter.of(tr => {
		const anchor = pastedCodeEnd(tr);
		if (anchor !== undefined) return [tr, { sequential: true, selection: { anchor } }];
		const row = virtualRowInput(tr);
		return row ? [tr, row] : tr;
	});
	return EditorState.create({ doc, extensions: [blockIndex, input] });
}

test('paste a plain block, click the empty row and type two letters without exposing fences', () => {
	for (const header of ['```', '```text', '```txt', '```plaintext title:"备注"', '~~~~text']) {
		const close = header.startsWith('~') ? '~~~~' : '```';
		for (const blank of ['', '\n']) {
			const raw = header + '\n' + blank + close;
			const source = raw + '\n\n';
			const following = '\n```sql\nselect 1\n```';
			const pos = source.length + header.length + 1;
			let state = liveEditor(source + following);
			state = state.update({ changes: { from: source.length, insert: raw },
				selection: { anchor: source.length + raw.length }, userEvent: 'input.paste' }).state;
			assert.equal(state.selection.main.head, pos);
			assert.equal(state.doc.toString(), source + raw + following);
			state = state.update({ selection: { anchor: pos }, userEvent: 'select.pointer' }).state;
			for (const letter of 'ab') state = state.update(state.replaceSelection(letter), { userEvent: 'input.type' }).state;
			assert.equal(state.doc.toString(), source + header + '\nab\n' + close + following);
			assert.equal(state.selection.main.head, pos + 2);
			assert.equal(state.field(blockIndex).blocks.length, 3);
		}
	}
});

test('virtual first row protects the hidden marker during DOM or IME input', () => {
	const prefix = '```text\n';
	const marker = '````  ';
	for (const [start, end] of [[0, 0], [0, marker.length], [2, 2], [marker.length, marker.length]]) {
		const pos = prefix.length;
		let state = liveEditor(prefix + marker).update({ selection: { anchor: pos } }).state;
		state = state.update({ changes: { from: pos + start, to: pos + end, insert: 'a' },
			selection: { anchor: pos + start + 1 }, userEvent: 'input.type.compose.start' }).state;
		assert.equal(state.selection.main.head, pos + 1);
		state = state.update({ changes: { from: pos, to: pos + 1, insert: 'ab' }, userEvent: 'input.type.compose' }).state;
		assert.equal(state.doc.toString(), prefix + 'ab\n' + marker);
	}
});

test('paste keeps the native caret after prose, trailing newlines and unsupported or unfinished blocks', () => {
	for (const raw of ['ordinary', '```text\nabc\n```\n', '```mermaid\nflowchart LR\n```', '```text\nx', '```']) {
		const state = liveEditor('').update({ changes: { from: 0, insert: raw },
			selection: { anchor: raw.length }, userEvent: 'input.paste' }).state;
		assert.equal(state.doc.toString(), raw);
		assert.equal(state.selection.main.head, raw.length);
	}
});

test('title and line edits never consume lookalike keys inside other quoted values', () => {
	const original = '~~~java info:"line title:inside extra hl:1 end" custom=\'🌐 hl:2 test\'';
	assert.equal(parseHeader(original).title, '');
	const title = '案例 "文件" hl:2';
	const titled = updateHeader(original, { title });
	assert.equal(parseHeader(titled).title, title);
	assert.equal(toggleLine(titled, 3, 3), titled + ' hl:3');
	assert.equal(updateHeader(titled, { title: '' }), original);
	for (const suffix of [' title:"bad hl:1 x', ' title:a title:b', ' other:"oops']) {
		assert.equal(updateHeader(original + suffix, { title }), null);
		assert.equal(toggleLine(original + suffix, 2, 3), null);
	}
});

test('visible highlights are bounded by the viewport, validation still covers all lines', () => {
	const head = parseHeader('~~~java hl:1-1000000');
	assert.deepEqual([...marked(head, 1000000, 87, 89)], [87, 88, 89]);
	assert.equal(marked(head, 10, 1, 3), null);
});

test('code selection includes virtual rows but excludes prose, hidden fences and foreign processors', () => {
	for (const raw of ['', '\n', 'abc\n', 'abc\n\ndef\n']) {
		const state = editor('before\n~~~text\n' + raw + '~~~\nafter');
		const { doc } = state;
		const blocks = state.field(blockIndex).blocks;
		const block = blocks[0];
		const { from, to } = codeRange(doc, block);
		assert.equal(bodyBlock(doc, blocks, from, to), block);
		assert.equal(bodyBlock(doc, blocks, to, to), block);
		assert.equal(bodyBlock(doc, blocks, 0, 0), undefined);
		assert.equal(bodyBlock(doc, blocks, from, to + 1), undefined);
		assert.equal(bodyBlock(doc, blocks, block.start, from), undefined);
	}
	const other = editor('~~~mermaid\n~~~');
	assert.equal(bodyBlock(other.doc, other.field(blockIndex).blocks, 11, 11), undefined);
});

test('collapsed deletion cannot cross a hidden boundary, but normal deletion and cuts still work', () => {
	for (const raw of ['', '\n', 'abc\n']) {
		const state = editor('before\n~~~text\n' + raw + '~~~\nafter');
		const block = state.field(blockIndex).blocks[0];
		const { from, to } = codeRange(state.doc, block);
		for (const [anchor, start] of [[from, from - 1], [to, to]]) {
			const at = state.update({ selection: { anchor } }).state;
			assert.ok(deletesFence(at.update({ changes: { from: start, to: start + 1 }, userEvent: 'delete.forward' })));
		}
		const selected = state.update(selectWhole(state.doc, block)).state;
		assert.equal(deletesFence(selected.update(selected.replaceSelection(''), { userEvent: 'delete.cut' })), false);
		if (from < to) {
			const at = state.update({ selection: { anchor: from } }).state;
			assert.equal(deletesFence(at.update({ changes: { from, to: from + 1 }, userEvent: 'delete.forward' })), false);
		}
	}
});

test('click below a final virtual row inserts the new line outside the fence', () => {
	const original = '~~~text\n~~~';
	const at = liveEditor(original).update({ selection: { anchor: 8 } }).state;
	const tr = at.update({ changes: { from: original.length, insert: '\n' },
		selection: { anchor: original.length + 1 }, userEvent: 'input.tutu' });
	assert.equal(tr.newDoc.toString(), original + '\n');
	assert.equal(tr.newSelection.main.head, original.length + 1);
});

test('single-line index shifts agree with full parsing across edits, undo and structural changes', () => {
	let state = editor('before\n~~~text\nexample\n~~~\n~~~mermaid\ngraph LR\n~~~\nafter\n'.repeat(30));
	let seed = 20261230;
	const random = limit => (seed = (seed * 48271) % 2147483647) % limit;
	const samples = ['中', 'abc', '', ' ', '~~~', '~~~java', '🌐', '\n', '~~~\n', '    '];
	for (let i = 0; i < 500; i++) {
		const line = state.doc.line(1 + random(state.doc.lines));
		const from = line.from + random(line.length + 1);
		const to = Math.min(line.to, from + random(4));
		const tr = state.update({ changes: { from, to, insert: samples[random(samples.length)] } });
		state = tr.state;
		assert.deepEqual(state.field(blockIndex), editor(state.doc).field(blockIndex));
		if (i % 5 === 0) {
			state = state.update({ changes: tr.changes.invert(tr.startState.doc) }).state;
			assert.deepEqual(state.field(blockIndex), tr.startState.field(blockIndex));
		}
	}
});
