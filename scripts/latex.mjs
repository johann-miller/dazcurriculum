// Turns plain text into LaTeX, and an activity into the document to print.
import { BANDS, licenseUrl } from './content.mjs';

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
	'¿': '?`', '¡': '!`', '\u00a0': '~',
	ø: '\\o{}', Ø: '\\O{}', ł: '\\l{}', Ł: '\\L{}'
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
		a.context && `\\activitycontext{${escape(a.context)}}`,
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

const link = (url, text) => (url ? `\\href{${url.replace(/[%#&]/g, '\\$&')}}{${escape(text)}}` : escape(text));

/** Who made a picture, where it is from and its license. The links work on a screen; the words also work on paper. */
function pictureCredit({ credit, license, source }) {
	const from = new URL(source).hostname === 'commons.wikimedia.org' ? 'Wikimedia Commons' : new URL(source).hostname;
	return `Picture: ${escape(credit)}, via ${link(source, from)}. ${link(licenseUrl(license), license)}.`;
}

/** The background reading: one or two pages. The instructor's notes are the ones in activity.yaml. */
export function companion(a, subjectName) {
	const c = a.companion;
	const bands = a.bands.map((b) => (b === 'middle' ? 'Middle school' : BANDS[b])).join('/');
	const paragraphs = (list) => list.map((t) => `${escape(t)}\\par`).join('\n');
	const section = (name, body) => `\\companionsection{${name}}\n${body}\n`;
	const picture = (p) => {
		const image = p.file.endsWith('.tex')
			? `\\input{${p.file}}`
			: `\\includegraphics[width=\\linewidth,height=2.2in,keepaspectratio]{${p.file}}`;
		const credit = p.file.endsWith('.tex') ? '' : `\\companioncredit{${pictureCredit(p)}}`;
		return `\\companionpicture{${image}}{${escape(p.caption)}}{${credit}}`;
	};
	/** A section's paragraphs, with its pictures after the first one. */
	const illustrated = (list, kind) =>
		[paragraphs(list.slice(0, 1)), ...c.pictures.filter((p) => p.kind === kind).map(picture), paragraphs(list.slice(1))]
			.filter(Boolean)
			.join('\n');
	// The sheet only has room to say that there is preparation. Here it is.
	const notes = [a.prepare && `\\textbf{Advance preparation:} ${escape(a.prepare)}`, a.notes && escape(a.notes)]
		.filter(Boolean)
		.join('\\par\n');
	return `\\documentclass[11pt]{article}
\\usepackage{stemactivity}
\\begin{document}
\\companionheader{${a.id}}{${escape(a.title)}}{${escape(subjectName)} \\textperiodcentered\\ ${escape(topicName(a.topic))}}{${bands}}{${a.topic}}
${environment(
	'companionbody',
	[
		section('Background', illustrated(c.background, 'context')),
		section('In real life', environment('companionlist', items(c.connections.map(escape)))),
		section('History', illustrated(c.history, 'history')),
		section(
			'Vocabulary',
			environment('vocabulary', c.vocabulary.map((v) => `\\item[${escape(v.term)}] ${escape(v.meaning)}`).join('\n'))
		),
		notes && section("Instructor's notes", `${notes}\\par`)
	]
		.filter(Boolean)
		.join('\n')
)}
\\end{document}
`;
}

/** The picture alone, to turn into an SVG for the website. */
export const figureDocument = (file) => `\\documentclass[11pt,border=2pt]{standalone}
\\usepackage[T1]{fontenc}
\\usepackage{amssymb,tikz}
\\usetikzlibrary{arrows.meta,calc}
\\begin{document}
\\input{${file}}
\\end{document}
`;
