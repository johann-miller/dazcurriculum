// Reads and checks materials.yaml, subjects.yaml, every activity and the schedule.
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
	'dummy', 'materials', 'allergens', 'bonus', 'figure', 'results', 'questions', 'notes', 'prepare', 'answers'
];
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
			for (const key of ['title', 'objective', 'bonus', 'figure', 'notes', 'prepare', 'answers'])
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

			activities.push({ ...a, slug, subject, topic, dir, bands, questions, allergens, materials: kit, picture: pictures[0] });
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
