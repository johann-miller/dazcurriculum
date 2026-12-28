// Turns plain text into LaTeX, and an activity into the document to print.
import { BANDS } from './content.mjs';

const SPECIAL = {
	'\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', $: '\\$', '&': '\\&', '#': '\\#',
	_: '\\_', '%': '\\%', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
	'<': '\\ensuremath{<}', '>': '\\ensuremath{>}', '|': '\\ensuremath{|}',
	'‘': '`', '’': "'", '“': '``', '”': "''", '–': '--', '—': '---', '…': '\\ldots{}',
	'°': '\\ensuremath{^\\circ}', '²': '\\textsuperscript{2}', '³': '\\textsuperscript{3}',
	'₂': '\\textsubscript{2}', '×': '\\ensuremath{\\times}', '÷': '\\ensuremath{\\div}',
	'±': '\\ensuremath{\\pm}', '≤': '\\ensuremath{\\le}', '≥': '\\ensuremath{\\ge}',
	'≈': '\\ensuremath{\\approx}', π: '\\ensuremath{\\pi}', µ: '\\ensuremath{\\mu}',
	μ: '\\ensuremath{\\mu}', Ω: '\\ensuremath{\\Omega}', '→': '\\ensuremath{\\rightarrow}',
	'½': '\\ensuremath{\\frac12}', '¼': '\\ensuremath{\\frac14}', '¾': '\\ensuremath{\\frac34}',
	'¿': '?`', '¡': '!`', '\u00a0': '~'
};
const ACCENTS = { '\u0301': "'", '\u0300': '`', '\u0302': '^', '\u0308': '"', '\u0303': '~', '\u0327': 'c' };

const convert = (c) => {
	if (Object.hasOwn(SPECIAL, c)) return SPECIAL[c];
	if (/^[\x20-\x7e\n\t]$/.test(c)) return c;
	const [base, accent, ...rest] = c.normalize('NFD');
	if (/[A-Za-z]/.test(base) && Object.hasOwn(ACCENTS, accent ?? '') && !rest.length)
		return `\\${ACCENTS[accent]}{${base}}`;
	return null;
};
const letters = (text) => [...text.normalize('NFC')];

export const unsupported = (text) => [...new Set(letters(text).filter((c) => convert(c) === null))];
export const escape = (text) =>
	letters(text.trim().replace(/(^|[\s(])"/g, '$1“').replace(/"/g, '”')).map(convert).join('');

const items = (list) => list.map((t) => `\\item ${t}`).join('\n');
const environment = (name, body, argument = '') =>
	`\\begin{${name}}${argument}\n${body}\n\\end{${name}}\n`;

export function document(a, subjectName) {
	const bands = a.bands.map((b) => (b === 'middle' ? 'Middle school' : BANDS[b])).join('/');
	const steps =
		environment('steplist', items(a.steps.map(escape))) +
		(a.bonus ? `\\vspace{6pt}\n\\textbf{Bonus (if time):} ${escape(a.bonus)}\n` : '');
	// The template starts the picture at the top of the steps, so it needs its top there.
	const picture =
		a.picture === 'figure.tex'
			? '\\input{figure.tex}'
			: `\\raisebox{\\dimexpr\\ht\\strutbox-\\height}{\\includegraphics[width=\\linewidth,height=3in,keepaspectratio]{${a.picture}}}`;
	const parts = [
		`\\activityheader{${escape(a.title)}}{${bands}}{${a.minutes}}`,
		environment('objective', escape(a.objective)),
		a.materials.length &&
			environment('materials', environment('matlist', items(a.materials.map((m) => escape(m.label))))),
		a.picture
			? environment('procedurefig', steps, `{${picture}}`)
			: environment('procedure', steps),
		a.questions.length &&
			environment(
				'questions',
				environment(
					'qlist',
					items(
						a.questions.map(
							(q) =>
								`${escape(q.ask).replace(/^Bonus:/, '\\textbf{Bonus:}')} \\answerlines{${q.lines}}`
						)
					)
				)
			),
		a.notes && `\\vfill\n${environment('teachernotes', escape(a.notes))}`,
		a.handout && '\\includepdf[pages=-]{handout.pdf}'
	];
	return `\\documentclass[11pt]{article}
\\usepackage{stemactivity}
\\usepackage{graphicx,pdfpages}
% Tectonic's default font has no bold small caps, which the headings use.
\\DeclareFontFamily{T1}{lmr}{}
\\DeclareFontShape{T1}{lmr}{bx}{sc}{<->ssub*cmr/bx/sc}{}
\\DeclareFontShape{T1}{lmr}{b}{sc}{<->ssub*cmr/bx/sc}{}
\\lhead{\\textsc{ETSS ${escape(subjectName)} activity series}}
\\begin{document}
${parts.filter(Boolean).join('\n')}
\\end{document}
`;
}

/** The picture alone, to turn into an SVG for the website. */
export const FIGURE = `\\documentclass[11pt,border=2pt]{standalone}
\\usepackage[T1]{fontenc}
\\usepackage{amssymb,tikz}
\\usetikzlibrary{arrows.meta}
\\begin{document}
\\input{figure.tex}
\\end{document}
`;
