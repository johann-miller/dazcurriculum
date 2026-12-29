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

/** A grid with room to write in: the labels take 28% of the width, the columns share the rest. */
const table = ({ label = '', columns, rows }) => {
	const cells = (first, others) => [first, ...others].join(' & ') + ' \\\\ \\hline';
	const bold = (t) => `\\textbf{${escape(String(t))}}`;
	return environment(
		'resultstable',
		[
			cells(label && bold(label), columns.map(bold)),
			...rows.map(([name, ...values]) =>
				cells(
					escape(String(name)),
					columns.map((_, i) => escape(String(values[i] ?? '')))
				)
			)
		].join('\n'),
		`{${columns.length}}`
	);
};

/** "earth-science" is Earth science. */
export const topicName = (id) => (id[0].toUpperCase() + id.slice(1)).replaceAll('-', ' ');

export function document(a, subjectName) {
	const bands = a.bands.map((b) => (b === 'middle' ? 'Middle school' : BANDS[b])).join('/');
	const steps =
		environment('steplist', items(a.steps.map(escape))) +
		(a.bonus ? `\\vspace{6pt}\n\\textbf{Bonus (if time):} ${escape(a.bonus)}\n` : '');
	// The template starts the picture at the top of the steps, so it needs its top there.
	const picture =
		a.picture === 'figure.tex'
			? '\\input{figure.tex}'
			: a.picture === 'figure.pdf' // already the size to print
				? '\\raisebox{\\dimexpr\\ht\\strutbox-\\height}{\\includegraphics{figure.pdf}}'
				: `\\raisebox{\\dimexpr\\ht\\strutbox-\\height}{\\includegraphics[width=\\linewidth,height=3in,keepaspectratio]{${a.picture}}}`;
	const parts = [
		`\\activityheader{${a.id}}{${escape(a.title)}}{${escape(subjectName)} \\textperiodcentered\\ ${escape(topicName(a.topic))}}{${bands}}{${a.minutes}}{${a.topic}}`,
		environment('objective', escape(a.objective)),
		a.materials.length &&
			environment('materials', environment('matlist', items(a.materials.map((m) => escape(m.label))))),
		a.allergens?.length && `\\contains{${escape(a.allergens.join(', '))}}`,
		a.picture
			? environment('procedurefig', steps, `{${picture}}`)
			: environment('procedure', steps),
		a.results && table(a.results),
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
		(a.notes || a.prepare) &&
			`${environment(
				'teachernotes',
				[a.prepare && `\\preparenote{${a.slug}}`, a.notes && escape(a.notes)].filter(Boolean).join('\n')
			)}`
	];
	return `\\documentclass[11pt]{article}
\\usepackage{stemactivity}
\\begin{document}
${parts.filter(Boolean).join('\n')}
\\end{document}
`;
}

/** The picture alone, to turn into an SVG for the website. */
export const FIGURE = `\\documentclass[11pt,border=2pt]{standalone}
\\usepackage[T1]{fontenc}
\\usepackage{amssymb,tikz}
\\usetikzlibrary{arrows.meta,calc}
\\begin{document}
\\input{figure.tex}
\\end{document}
`;
