// Reads and checks materials.yaml, subjects.yaml and every activity.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseDocument } from 'yaml';
import { unsupported } from './latex.mjs';

export const BANDS = { elementary: 'Elementary', middle: 'Middle', high: 'High school' };
const PROGRAMS = ['academic', 'summer'];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const REQUIRED = ['title', 'bands', 'program', 'week', 'minutes', 'objective', 'steps'];
const OPTIONAL = ['kit', 'materials', 'bonus', 'figure', 'questions', 'notes'];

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

/** "Paper (1 sheet)", "Paper clips (3)", "Scissors" */
export const label = (material, qty) => {
	if (material.unit) return `${material.name} (${qty} ${material.unit[qty === 1 ? 0 : 1]})`;
	return qty === 1 ? material.name : `${material.name} (${qty})`;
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
			if (!['name', 'unit', 'pack', 'buy'].includes(key)) bad(`"${key}" isn't a known field`);
		if (m.unit !== undefined && !isPair(m.unit)) {
			bad('unit must look like [sheet, sheets]');
			delete m.unit;
		}
		if (m.pack !== undefined && !(isObject(m.pack) && isCount(m.pack.size) && isPair(m.pack.name)))
			bad('pack must look like { size: 100, name: [box, boxes] }');
		if (m.buy !== undefined && !(isText(m.buy) && /^https:\/\/\S+$/.test(m.buy)))
			bad('buy must be a link starting with https://');
	}

	const activities = [];
	for (const subject of folders(join(root, 'activities'))) {
		if (!isText(subjects[subject])) errors.push(`activities/${subject}: not in subjects.yaml`);
		for (const slug of folders(join(root, 'activities', subject))) {
			const dir = join(root, 'activities', subject, slug);
			const where = relative(root, join(dir, 'activity.yaml'));
			const bad = (message) => errors.push(`${where}: ${message}`);
			const a = read(join(dir, 'activity.yaml'));
			if (!a) continue;
			if (!SLUG.test(slug)) bad('name the folder with lowercase letters, numbers and dashes');
			for (const key of REQUIRED) if (a[key] == null) bad(`"${key}" is missing`);
			for (const key of Object.keys(a))
				if (![...REQUIRED, ...OPTIONAL].includes(key)) bad(`"${key}" isn't a known field`);

			const text = (value, name) => {
				if (value == null) return;
				if (!isText(value)) return bad(`${name} must be text (put it in "quotes" if it has a colon)`);
				const odd = unsupported(value);
				if (odd.length) bad(`${name} has characters the PDF can't print: ${odd.join(' ')}`);
			};
			for (const key of ['title', 'objective', 'kit', 'bonus', 'figure', 'notes'])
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
			const bands = list('bands');
			for (const b of bands)
				if (!Object.hasOwn(BANDS, b))
					bad(`"${b}" isn't a band; use ${Object.keys(BANDS).join(', ')}`);
			if (a.program != null && !PROGRAMS.includes(a.program))
				bad(`program must be ${PROGRAMS.join(' or ')}`);
			for (const key of ['week', 'minutes'])
				if (a[key] != null && !isCount(a[key])) bad(`${key} must be a whole number`);

			const used = [];
			const kit = list('materials').flatMap((m, i) => {
				const name = `material ${i + 1}`;
				if (!isObject(m) || !isText(m.item)) {
					bad(`${name} must look like { item: paper, qty: 1 }`);
					return [];
				}
				for (const key of Object.keys(m))
					if (!['item', 'qty', 'reusable'].includes(key))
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
				text(materials[m.item].name, `the name of "${m.item}"`);
				return [
					{
						item: m.item,
						qty: m.qty,
						reusable: m.reusable === true,
						label: label(materials[m.item], m.qty)
					}
				];
			});
			if (kit.length && !a.kit) bad('say who one kit is for, such as "kit: one student"');

			const pictures = ['figure.tex', 'figure.png', 'figure.jpg'].filter((f) =>
				existsSync(join(dir, f))
			);
			if (pictures.length > 1) bad(`keep only one of ${pictures.join(', ')}`);
			if (a.figure && !pictures.length) bad('figure is described, but there is no figure file');
			if (!a.figure && pictures.length)
				bad(`describe ${pictures[0]} for people who can't see it, in "figure"`);

			activities.push({ ...a, slug, subject, dir, bands, questions, materials: kit, picture: pictures[0] });
		}
	}

	// One page address and one place on the schedule each.
	const seen = new Map();
	const claim = (key, a, message) => {
		if (seen.has(key)) errors.push(`${a.subject}/${a.slug}: ${message} as ${seen.get(key)}`);
		else seen.set(key, `${a.subject}/${a.slug}`);
	};
	for (const a of activities) {
		claim(a.slug, a, 'has the same folder name');
		for (const b of new Set(a.bands))
			claim([a.subject, a.program, a.week, b].join('|'), a, `is on the same week for "${b}"`);
	}
	return { subjects, materials, activities, errors };
}
