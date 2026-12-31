import { loadPrism } from 'obsidian';

interface Token {
	type: string;
	alias?: string | string[];
	content: TokenPart;
}
type TokenPart = string | Token | TokenPart[];
export interface Prism {
	languages: Record<string, object>;
	tokenize(text: string, grammar: object): TokenPart[];
}

// Vue single-file components contain markup with embedded script and style.
// Use the host grammars and build text nodes only. Never insert note HTML.
function append(parent: HTMLElement | DocumentFragment, part: TokenPart) {
	if (typeof part === 'string') {
		parent.append(part);
	} else if (Array.isArray(part)) {
		for (const token of part) append(parent, token);
	} else {
		const el = parent.ownerDocument.createElement('span');
		el.className = ['token', part.type].concat(part.alias ?? []).join(' ');
		append(el, part.content);
		parent.append(el);
	}
}

export async function highlightVue(code: HTMLElement, text: string, active: () => boolean) {
	const prism = await loadPrism() as Prism;
	if (!active() || code.querySelector('.token') || code.textContent !== text) return;
	const { vue, markup, html } = prism.languages;
	const grammar = vue ?? markup ?? html;
	if (!grammar) return;
	const output = code.ownerDocument.createDocumentFragment();
	append(output, prism.tokenize(text, grammar));
	if (output.textContent === text) code.replaceChildren(output);
}
