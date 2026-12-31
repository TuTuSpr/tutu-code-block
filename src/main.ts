import { codeFolding } from '@codemirror/language';
import { Notice, Plugin } from 'obsidian';
import { blockIndex, fenceSelection, inFence, wholeBlock } from './blocks';
import { LanguagePicker, tr } from './controls';
import { rememberFolds } from './folds';
import { hiddenHeaders, unwrapped } from './wrap';
import { sizedBlocks } from './pane';
import { liveBlocks, selectBlock, skipClosingFence } from './editor';
import { decorateReading } from './reading';

export default class TuTuCodeBlock extends Plugin {
	onload() {
		this.registerEditorExtension([
			blockIndex, codeFolding(), unwrapped, hiddenHeaders, wholeBlock, skipClosingFence,
			selectBlock, sizedBlocks, liveBlocks(this.app), rememberFolds(this.app)
		]);
		this.registerMarkdownPostProcessor((el, ctx) => decorateReading(el, ctx, this.app));
		this.addCommand({
			id: 'insert-with-language',
			name: tr('插入代码块并选择语言', 'Insert code block with language'),
			editorCallback: (editor, context) => {
				const file = context.file;
				const from = editor.getCursor('from');
				const to = editor.getCursor('to');
				const source = editor.getValue();
				if (inFence(source, from.line, to.line)) {
					new Notice(tr('请在代码块外插入，已有代码可点击块头选择语言', 'Insert outside a code block. Use its header to change language.'));
					return;
				}
				const selected = editor.getSelection();
				const before = editor.getLine(from.line).slice(0, from.ch);
				const after = editor.getLine(to.line).slice(to.ch);
				new LanguagePicker(this.app, language => {
					if (this.app.workspace.activeEditor?.editor !== editor || context.file !== file || editor.getValue() !== source) {
						new Notice(tr('笔记已变化，请重试', 'The note changed. Try again.'));
						return;
					}
					const { value } = fenceSelection(selected, language);
					editor.replaceRange((before ? '\n' : '') + value + (after ? '\n' : ''), from, to);
					editor.setCursor({ line: from.line + (before ? 2 : 1), ch: 0 });
					editor.focus();
				}).open();
			}
		});
	}
}
