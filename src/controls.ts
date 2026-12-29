import { App, getLanguage, Modal, Notice, setIcon, Setting, SuggestModal } from 'obsidian';
import { languages } from './blocks';

export function tr(zh: string, en: string) {
	return getLanguage().startsWith('zh') ? zh : en;
}

export function languageName(label: string) {
	return label === 'Plain text' ? tr('纯文本', 'Plain text') : label;
}

type Choice = typeof languages[number];

export class LanguagePicker extends SuggestModal<Choice> {
	constructor(app: App, private readonly choose: (language: string) => void) {
		super(app);
		this.setPlaceholder(tr('搜索语言，如 Java、Shell、SQL', 'Search for a language'));
	}
	getSuggestions(query: string) {
		const q = query.trim().toLowerCase();
		return languages.filter(([id, label]) =>
			(id + ' ' + languageName(label)).toLowerCase().includes(q));
	}
	renderSuggestion(choice: Choice, el: HTMLElement) {
		el.setText(languageName(choice[1]));
	}
	onChooseSuggestion(choice: Choice) {
		this.choose(choice[0]);
	}
}

export class TitleDialog extends Modal {
	constructor(app: App, private readonly initial: string, private readonly save: (value: string) => void) {
		super(app);
	}
	onOpen() {
		this.setTitle(tr('代码块标题', 'Code block title'));
		const form = this.contentEl.createEl('form');
		const input = form.createEl('input', {
			type: 'text', cls: 'tutu-input', placeholder: tr('留空可清除标题', 'Leave blank to clear')
		});
		input.setAttribute('aria-label', tr('标题', 'Title'));
		input.value = this.initial;
		const submit = () => {
			if (input.value.includes('`')) {
				new Notice(tr('标题不能包含反引号', 'Remove backticks from the title'));
				return;
			}
			this.close();
			this.save(input.value);
		};
		form.onsubmit = event => { event.preventDefault(); submit(); };
		new Setting(this.contentEl).addButton(button => button
			.setButtonText(tr('保存', 'Save')).setCta().onClick(submit));
		input.focus();
		input.select();
	}
	onClose() { this.contentEl.empty(); }
}

export function control(parent: HTMLElement, icon: string, label: string, run: () => void, text?: string) {
	const el = parent.createEl('button', { cls: 'tutu-control', type: 'button' });
	el.setAttribute('aria-label', label);
	el.title = label;
	if (icon) setIcon(el, icon);
	if (text) el.createSpan({ text });
	el.onclick = event => { event.stopPropagation(); run(); };
	return el;
}

export async function copyCode(code: string) {
	try {
		await navigator.clipboard.writeText(code);
		new Notice(tr('已复制代码', 'Code copied'));
	} catch {
		new Notice(tr('无法访问剪贴板，请手动复制', 'Clipboard unavailable. Copy the code manually.'));
	}
}
