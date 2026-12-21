const allowedEmoteSrc = /^https:\/\/cdn\.7tv\.app\/emote\/[A-Za-z0-9]+\/(?:1x|2x|3x|4x)\.(?:webp|png|gif)$/i;

function appendSanitized(source: Node, target: Node): void {
	if (source.nodeType === Node.TEXT_NODE) {
		target.appendChild(document.createTextNode(source.textContent ?? ''));
		return;
	}
	if (source.nodeType !== Node.ELEMENT_NODE) return;

	const element = source as Element;
	const tag = element.tagName.toLowerCase();

	if (tag === 'br') {
		target.appendChild(document.createElement('br'));
		return;
	}

	if (tag === 'img') {
		const src = element.getAttribute('src') ?? '';
		if (!allowedEmoteSrc.test(src)) return;
		const image = document.createElement('img');
		image.className = 'emote';
		image.setAttribute('src', src);
		image.setAttribute('alt', element.getAttribute('alt') ?? '');
		const title = element.getAttribute('title');
		if (title) image.setAttribute('title', title);
		image.setAttribute('loading', 'lazy');
		image.setAttribute('decoding', 'async');
		target.appendChild(image);
		return;
	}

	element.childNodes.forEach((child) => appendSanitized(child, target));
}

// Keeps plain text and safe 7TV emote images from the API quote HTML, drops everything else.
export function sanitizeQuoteHtml(html: string): string {
	if (!html) return '';
	const template = document.createElement('template');
	template.innerHTML = html;
	const output = document.createElement('div');
	template.content.childNodes.forEach((child) => appendSanitized(child, output));
	return output.innerHTML;
}
