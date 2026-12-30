// Reads and checks materials.yaml, subjects.yaml, every activity, its companion and the schedule.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseDocument } from 'yaml';
import { unsupported } from './latex.mjs';

export const BANDS = { elementary: 'Elementary', middle: 'Middle', high: 'High school' };
const PROGRAMS = ['academic', 'summer'];
const MAX_MINUTES = 30;
const ID = /^[EMH]\d{2,}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const REQUIRED = ['id', 'title', 'bands', 'minutes', 'objective', 'steps'];
/** A dummy only holds a place: no PDF, and the website says it's in progress. */
const DUMMY_REQUIRED = ['id', 'title', 'bands'];
const OPTIONAL = [
	'dummy', 'context', 'materials', 'allergens', 'bonus', 'figure', 'results', 'questions', 'notes', 'prepare', 'answers'
];
const COMPANION = ['background', 'connections', 'history', 'vocabulary', 'pictures'];
const PICTURE = ['file', 'kind', 'alt', 'caption', 'credit', 'license', 'source'];
/** Which section a picture belongs to: context is Background, history is History. */
const KINDS = ['context', 'history'];
/** Licenses that let anyone publish a picture, if the credit is given. */
const LICENSE = /^(Public domain|CC0|CC BY(-SA)? [1-4]\.\d( [a-z]{2})?)$/;
/** The page with a license's terms. Public domain has none. */
export function licenseUrl(license) {
	if (license === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/';
	const [, kind, version, country] = /^CC (BY(?:-SA)?) (\S+)(?: (\S+))?$/.exec(license) ?? [];
	return kind && `https://creativecommons.org/licenses/${[kind.toLowerCase(), version, country].filter(Boolean).join('/')}/`;
}
/** What an activity may contain, if it says so. Peanuts, tree nuts, eggs and the like aren't used at all. */
const ALLERGENS = ['milk', 'soy', 'wheat'];

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isPair = (v) => Array.isArray(v) && v.length === 2 && v.every(isText);
const isCount = (v) => Number.isInteger(v) && v > 0;
const folders = (dir) =>
	existsSync(dir)
		? readdirSync(dir, { withFileTypes: true })
				.filter((e) => e.isDirectory())
				.map((e) => e.name)
				.sort()
		: [];

/** "Paper (1 sheet)", "Paper clips (3)", "Scissors", "Fan (shared)" */
export const label = ({ name, unit }, qty, shared = false) => {
	const amount = unit ? `${qty} ${unit[qty === 1 ? 0 : 1]}` : qty === 1 ? '' : String(qty);
	const details = [amount, shared ? 'shared' : ''].filter(Boolean).join(', ');
	return details ? `${name} (${details})` : name;
};

export function load(root) {
	const errors = [];
	const read = (path) => {
		const where = relative(root, path);
		if (!existsSync(path)) {
			errors.push(`${where}: this file is missing`);
			return {};
		}
		const doc = parseDocument(readFileSync(path, 'utf8'));
		if (doc.errors.length) {
			for (const e of doc.errors) errors.push(`${where}: ${e.message}`);
			return null;
		}
		const value = doc.toJS();
		if (isObject(value)) return value;
		errors.push(`${where}: expected "name: value" lines`);
		return null;
	};

	const subjects = read(join(root, 'subjects.yaml')) ?? {};
	const materials = read(join(root, 'materials.yaml')) ?? {};
	for (const [id, m] of Object.entries(materials)) {
		const bad = (message) => errors.push(`materials.yaml: ${id}: ${message}`);
		if (!SLUG.test(id)) bad('use lowercase letters, numbers and dashes for the short name');
		if (!isObject(m) || !isText(m.name)) {
			bad('needs a name');
			materials[id] = { name: id };
			continue;
		}
		for (const key of Object.keys(m))
			if (!['name', 'unit', 'pack', 'buy', 'reusable'].includes(key)) bad(`"${key}" isn't a known field`);
		if (m.reusable !== undefined && typeof m.reusable !== 'boolean') bad('reusable must be true or false');
		if (m.unit !== undefined && !isPair(m.unit)) {
			bad('unit must look like [sheet, sheets]');
			delete m.unit;
		}
		if (m.pack !== undefined && !(isObject(m.pack) && isCount(m.pack.size) && isPair(m.pack.name)))
			bad('pack must look like { size: 100, name: [box, boxes] }');
		if (m.buy !== undefined && !(isText(m.buy) && /^https:\/\/\S+$/.test(m.buy)))
			bad('buy must be a link starting with https://');
	}

	for (const [id, s] of Object.entries(subjects))
		if (!isObject(s) || !isText(s.name) || !Array.isArray(s.topics) || !s.topics.every((t) => SLUG.test(t))) {
			errors.push(`subjects.yaml: ${id}: needs a name and a list of topics`);
			subjects[id] = { name: id, topics: [] };
		}

	const activities = [];
	for (const subject of folders(join(root, 'activities'))) {
		if (!subjects[subject]) errors.push(`activities/${subject}: not in subjects.yaml`);
		const topics = folders(join(root, 'activities', subject));
		for (const topic of topics)
			if (subjects[subject] && !subjects[subject].topics.includes(topic))
				errors.push(`activities/${subject}/${topic}: this topic isn't in subjects.yaml`);
		const inside = topics.flatMap((topic) =>
			folders(join(root, 'activities', subject, topic)).map((slug) => [topic, slug])
		);
		for (const [topic, slug] of inside) {
			const dir = join(root, 'activities', subject, topic, slug);
			const where = relative(root, join(dir, 'activity.yaml'));
			const bad = (message) => errors.push(`${where}: ${message}`);
			const a = read(join(dir, 'activity.yaml'));
			if (!a) continue;
			if (!SLUG.test(slug)) bad('name the folder with lowercase letters, numbers and dashes');
			if (a.dummy !== undefined && a.dummy !== true) bad('remove "dummy" once this is real');
			if (a.id != null && !ID.test(a.id)) bad(`id must look like E20, M05 or H14`);
			for (const key of a.dummy ? DUMMY_REQUIRED : REQUIRED) if (a[key] == null) bad(`"${key}" is missing`);
			for (const key of Object.keys(a))
				if (![...REQUIRED, ...OPTIONAL].includes(key)) bad(`"${key}" isn't a known field`);

			const text = (value, name) => {
				if (value == null) return;
				if (!isText(value)) return bad(`${name} must be text (put it in "quotes" if it has a colon)`);
				const odd = unsupported(value);
				if (odd.length) bad(`${name} has characters the PDF can't print: ${odd.join(' ')}`);
			};
			for (const key of ['title', 'context', 'objective', 'bonus', 'figure', 'notes', 'prepare', 'answers'])
				text(a[key], key);
			const list = (key) => {
				if (a[key] == null) return [];
				if (Array.isArray(a[key]) && a[key].length) return a[key];
				bad(`${key} must be a list, one "- " line each`);
				return [];
			};
			list('steps').forEach((s, i) => text(s ?? '', `step ${i + 1}`));
			const questions = list('questions').map((q, i) => {
				const { ask, lines = 1 } = isObject(q) ? q : { ask: q };
				text(ask ?? '', `question ${i + 1}`);
				if (!isCount(lines) || lines > 20) bad(`question ${i + 1}: lines must be from 1 to 20`);
				return { ask, lines };
			});
			if (a.results != null) {
				const { label, columns, rows, ...rest } = isObject(a.results) ? a.results : {};
				for (const key of Object.keys(rest)) bad(`results: "${key}" isn't a known field`);
				text(label, 'results label');
				const cell = (t, name) => text(typeof t === 'number' ? String(t) : (t ?? ''), name);
				const size = (list, name, most) => {
					if (!Array.isArray(list) || !list.length || list.length > most)
						return bad(`results needs ${name}: a list of 1 to ${most}`);
					list.forEach((t, i) => cell(t, `results ${name} ${i + 1}`));
				};
				size(columns, 'columns', 6);
				// A row is its label, or [label, value, …] with some boxes already filled in.
				const table = Array.isArray(rows) ? rows.map((r) => (Array.isArray(r) ? r : [r])) : rows;
				size(Array.isArray(table) ? table.map((r) => r[0]) : table, 'rows', 10);
				if (Array.isArray(table) && Array.isArray(columns))
					table.forEach((r, i) => {
						if (r.length > columns.length + 1) bad(`results row ${i + 1} has more values than columns`);
						r.slice(1).forEach((v) => v != null && cell(v, `results row ${i + 1}`));
					});
				if (isObject(a.results)) a.results = { ...a.results, rows: table };
			}
			const bands = list('bands');
			for (const b of bands)
				if (!Object.hasOwn(BANDS, b))
					bad(`"${b}" isn't a band; use ${Object.keys(BANDS).join(', ')}`);
			const allergens = list('allergens');
			for (const x of allergens)
				if (!ALLERGENS.includes(x)) bad(`allergens can only be ${ALLERGENS.join(', ')}; "${x}" isn't used in activities`);
			if (a.minutes != null && !(isCount(a.minutes) && a.minutes <= MAX_MINUTES))
				bad(`minutes must be a whole number, at most ${MAX_MINUTES}`);

			const used = [];
			const kit = list('materials').flatMap((m, i) => {
				const name = `material ${i + 1}`;
				if (!isObject(m) || !isText(m.item)) {
					bad(`${name} must look like { item: paper, qty: 1 }`);
					return [];
				}
				for (const key of Object.keys(m))
					if (!['item', 'qty', 'reusable', 'shared'].includes(key))
						bad(`${name}: "${key}" isn't a known field`);
				if (!Object.hasOwn(materials, m.item)) {
					bad(`"${m.item}" isn't in materials.yaml; add it there first`);
					return [];
				}
				if (used.includes(m.item)) bad(`"${m.item}" is listed twice`);
				used.push(m.item);
				if (typeof m.qty !== 'number' || !(m.qty > 0) || !Number.isFinite(m.qty)) {
					bad(`${name}: qty must be a number above 0`);
					return [];
				}
				if (m.reusable !== undefined && typeof m.reusable !== 'boolean')
					bad(`${name}: reusable must be true or false`);
				if (m.shared !== undefined && typeof m.shared !== 'boolean')
					bad(`${name}: shared must be true or false`);
				const shared = m.shared === true;
				text(materials[m.item].name, `the name of "${m.item}"`);
				return [
					{
						item: m.item,
						qty: m.qty,
						reusable: m.reusable ?? materials[m.item].reusable ?? false,
						shared,
						label: label(materials[m.item], m.qty, shared)
					}
				];
			});

			const pictures = ['figure.tex', 'figure.pdf', 'figure.png', 'figure.jpg'].filter((f) =>
				existsSync(join(dir, f))
			);
			if (pictures.length > 1) bad(`keep only one of ${pictures.join(', ')}`);
			if (a.figure && !pictures.length) bad('figure is described, but there is no figure file');
			if (!a.figure && pictures.length)
				bad(`describe ${pictures[0]} for people who can't see it, in "figure"`);

			const companion = readCompanion(root, read, dir, errors);
			activities.push({ ...a, slug, subject, topic, dir, bands, questions, allergens, materials: kit, picture: pictures[0], companion });
		}
	}

	// One ID and one page address each.
	const byId = new Map();
	for (const a of activities) {
		if (a.id == null) continue;
		if (byId.has(a.id)) errors.push(`${a.slug}: the id ${a.id} is already used by ${byId.get(a.id)}`);
		else byId.set(a.id, a.slug);
	}
	const bySlug = new Map();
	for (const a of activities) {
		const other = bySlug.get(a.slug);
		if (other)
			errors.push(`${a.subject}/${a.topic}/${a.slug}: same folder name as ${other.subject}/${other.topic}/${other.slug}`);
		else bySlug.set(a.slug, a);
	}

	const { schedule, scheduled } = readSchedule(root, read, subjects, bySlug, errors);
	const unscheduled = activities.filter((a) => !scheduled.has(a.slug)).map((a) => a.slug);
	return { subjects, materials, activities, schedule, unscheduled, errors };
}

/** companion.yaml, beside activity.yaml: the background reading. Undefined if there is none. */
function readCompanion(root, read, dir, errors) {
	const path = join(dir, 'companion.yaml');
	if (!existsSync(path)) return undefined;
	const bad = (message) => errors.push(`${relative(root, path)}: ${message}`);
	const c = read(path);
	if (!c) return undefined;
	const text = (value, name) => {
		if (!isText(value)) return bad(`${name} must be text (put it in "quotes" if it has a colon)`);
		const odd = unsupported(value);
		if (odd.length) bad(`${name} has characters the PDF can't print: ${odd.join(' ')}`);
	};
	/** Every entry of a list, with only the fields it may have. */
	const entries = (key, fields) =>
		(c[key] ?? []).filter((e, i) => {
			if (!isObject(e)) {
				bad(`${key} ${i + 1} must have ${fields.join(' and ')}`);
				return false;
			}
			for (const f of Object.keys(e)) if (!fields.includes(f)) bad(`${key} ${i + 1}: "${f}" isn't a known field`);
			return true;
		});
	for (const key of Object.keys(c)) if (!COMPANION.includes(key)) bad(`"${key}" isn't a known field`);
	for (const key of COMPANION) {
		if (Array.isArray(c[key]) && c[key].length) continue;
		bad(c[key] == null ? `"${key}" is missing` : `${key} must be a list, one "- " line each`);
		c[key] = [];
	}
	for (const key of ['background', 'connections', 'history'])
		c[key].forEach((t, i) => text(t, `${key} ${i + 1}`));
	const vocabulary = entries('vocabulary', ['term', 'meaning']);
	vocabulary.forEach((v, i) => {
		text(v.term, `vocabulary ${i + 1}: term`);
		text(v.meaning, `vocabulary ${i + 1}: meaning`);
	});
	const pictures = entries('pictures', PICTURE);
	pictures.forEach((p, i) => {
		const name = `picture ${i + 1}`;
		if (!KINDS.includes(p.kind)) bad(`${name}: kind must be ${KINDS.join(' or ')}`);
		text(p.alt, `${name}: alt`);
		text(p.caption, `${name}: caption`);
		if (!isText(p.file) || !/^companion-[a-z0-9-]+\.(tex|jpg|png)$/.test(p.file))
			return bad(`${name}: file must look like companion-portrait.jpg, .png or .tex`);
		if (!existsSync(join(dir, p.file))) bad(`${name}: ${p.file} is missing`);
		// A .tex picture is drawn for its activity. Anything else came from somewhere.
		if (p.file.endsWith('.tex')) return;
		text(p.credit, `${name}: credit`);
		if (!LICENSE.test(p.license ?? ''))
			bad(`${name}: license must be Public domain, CC0, CC BY 4.0, CC BY-SA 4.0 or similar`);
		if (!/^https:\/\/\S+$/.test(p.source ?? '')) bad(`${name}: source must be a link starting with https://`);
	});
	const listed = pictures.map((p) => p.file);
	for (const f of readdirSync(dir))
		if (/^companion-/.test(f) && !listed.includes(f)) bad(`${f} isn't listed under pictures`);
	return { ...c, vocabulary, pictures };
}

/** schedule/<subject>.yaml: program, week, level, activity. Activities don't know their weeks. */
function readSchedule(root, read, subjects, bySlug, errors) {
	const schedule = {};
	const scheduled = new Set();
	const dir = join(root, 'schedule');
	const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort() : [];
	for (const file of files) {
		const subject = file.slice(0, -'.yaml'.length);
		const bad = (message) => errors.push(`schedule/${file}: ${message}`);
		if (!subjects[subject]) bad('no such subject in subjects.yaml');
		schedule[subject] = {};
		for (const [program, weeks] of Object.entries(read(join(dir, file)) ?? {})) {
			if (!PROGRAMS.includes(program)) bad(`"${program}" must be ${PROGRAMS.join(' or ')}`);
			if (!isObject(weeks)) {
				bad(`${program} must be a list of weeks`);
				continue;
			}
			schedule[subject][program] = {};
			for (const [week, levels] of Object.entries(weeks)) {
				const where = `${program} week ${week}`;
				if (!/^[1-9]\d*$/.test(week)) bad(`${where}: the week must be a number`);
				if (!isObject(levels)) {
					bad(`${where}: must look like { elementary: egg-drop }`);
					continue;
				}
				if ('all' in levels && Object.keys(levels).length > 1)
					bad(`${where}: "all" can't be combined with other levels`);
				const places =
					'all' in levels ? Object.keys(BANDS).map((b) => [b, levels.all]) : Object.entries(levels);
				const row = (schedule[subject][program][week] = {});
				for (const [band, slug] of places) {
					const a = bySlug.get(slug);
					if (!Object.hasOwn(BANDS, band)) bad(`${where}: "${band}" isn't a level`);
					else if (!a || a.subject !== subject) bad(`${where}: no ${subject} activity "${slug}"`);
					else if (!a.bands.includes(band)) bad(`${where}: ${slug} isn't for "${band}"`);
					else {
						row[BANDS[band]] = slug;
						scheduled.add(slug);
					}
				}
			}
		}
	}
	return { schedule, scheduled };
}
