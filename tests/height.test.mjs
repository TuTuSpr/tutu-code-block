import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createJiti } from 'jiti';
import { EditorState } from '@codemirror/state';

const jiti = createJiti(import.meta.url);
const { clampHeight, heights, setHeight } = await jiti.import('../src/height.ts');
const { blockIndex } = await jiti.import('../src/blocks.ts');

test('a height limit never stretches short or empty content', () => {
	for (const natural of [0, 22, 59, 60, 165, 42420]) {
		assert.equal(clampHeight(natural * 2, natural), natural);
		assert.equal(clampHeight(-200, natural), Math.min(60, natural));
	}
	assert.equal(clampHeight(132, 400), 132);
});

test('independent height limits survive edits and are removed on reset or deletion', () => {
	const example = '~~~sql\nselect 1;\nselect 2;\n~~~';
	const doc = example + '\n' + example;
	const second = example.length + 1;
	let state = EditorState.create({ doc, extensions: [blockIndex, heights] });
	state = state.update({ effects: [setHeight.of({ start: 0, limit: 81 }), setHeight.of({ start: second, limit: 95 })] }).state;
	assert.equal(state.doc.toString(), doc);
	state = state.update({ changes: { from: 7, insert: '--\n' } }).state;
	assert.deepEqual([...state.field(heights)], [[0, 81], [second + 3, 95]]);
	state = state.update({ effects: setHeight.of({ start: 0, limit: null }) }).state;
	assert.deepEqual([...state.field(heights)], [[second + 3, 95]]);
	state = state.update({ changes: { from: second + 3, to: state.doc.length } }).state;
	assert.equal(state.field(heights).size, 0);
});

test('deleting the first block leaves its adjacent neighbor at natural height', () => {
	const example = '~~~text\nalpha\nbeta\n~~~\n';
	let state = EditorState.create({ doc: example.repeat(2), extensions: [blockIndex, heights] });
	state = state.update({ effects: setHeight.of({ start: 0, limit: 60 }) }).state;
	state = state.update({ changes: { from: 0, to: example.length } }).state;
	assert.equal(state.field(heights).size, 0);
});
