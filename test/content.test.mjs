import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { label, licenseUrl, load } from '../scripts/content.mjs';
import { companion, document, escape, unsupported } from '../scripts/latex.mjs';

const root = join(import.meta.dirname, '..');
const fixture = join(import.meta.dirname, 'fixture');
const HELICOPTER = 'activities/steam/physics/paper-helicopter-drop';

/** The errors after changing a copy of the tests' own content, so editing the real one can't break them. */
function errorsAfter(change) {
	const dir = mkdtempSync(join(tmpdir(), 'content-'));
	try {
		for (const f of ['activities', 'schedule', 'materials.yaml', 'subjects.yaml'])
			cpSync(join(fixture, f), join(dir, f), { recursive: true });
		change(dir);
		return load(dir).errors.join('\n');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}
const edit = (from, to, file = `${HELICOPTER}/activity.yaml`) =>
	errorsAfter((dir) => {
		const path = join(dir, file);
		const text = readFileSync(path, 'utf8');
		assert.ok(text.includes(from), `"${from}" is in ${file}`);
		writeFileSync(path, text.replace(from, to));
	});

test('the real content has no mistakes', () => {
	assert.deepEqual(load(root).errors, []);
	assert.deepEqual(load(fixture).errors, []);
});

test('says what is wrong', () => {
	assert.match(edit('minutes: 30\n', ''), /"minutes" is missing/);
	assert.match(edit('id: M', 'id: X'), /id must look like/);
	assert.match(edit('id: M', 'id: M01 # '), /already used by/);
	assert.match(edit('bonus:', 'bonsu:'), /"bonsu" isn't a known field/);
	assert.match(edit('item: ruler', 'item: rulers'), /"rulers" isn't in materials.yaml/);
	assert.match(edit('item: ruler', 'item: paper'), /"paper" is listed twice/);
	assert.match(edit('qty: 3', 'qty: 0'), /above 0/);
	assert.match(edit('[Drop 1, Drop 2, Drop 3]', '[]'), /results needs columns/);
	assert.match(edit('rows: [Long', 'row: [Long'), /"row" isn't a known field/);
	assert.match(edit('[middle, high]', '[middle, hihg]'), /"hihg" isn't a band/);
	assert.match(edit('minutes: 30', 'minutes: soon'), /whole number/);
	assert.match(edit('minutes: 30', 'minutes: 45'), /at most 30/);
	assert.match(edit('title:', 'dummy: false\ntitle:'), /remove "dummy"/);
	assert.match(edit('"Bonus: What', 'Bonus: What'), /activity\.yaml/);
	assert.match(edit('3 cm wide', '3 ㎝ wide'), /can't print: ㎝/);
	assert.match(edit('steps:', 'steps: ['), /activity\.yaml/);
	assert.match(edit('name: Ruler', 'name: Ruler\n  buy: http://x.test', 'materials.yaml'), /https/);
	assert.match(edit('steps:', 'allergens: [peanuts]\nsteps:'), /"peanuts" isn't used/);
	assert.match(edit('rows: [Long wings', 'rows: [[Long wings, 1, 2, 3, 4]'), /more values than columns/);
	assert.match(edit('qty: 3 }', 'qty: 3, shared: 1 }'), /shared must be/);
	assert.match(edit('reusable: true', 'reusable: 1', 'materials.yaml'), /reusable must be/);
	assert.match(edit('size: 100', 'size: lots', 'materials.yaml'), /pack must look like/);
});

test('files and folders', () => {
	assert.match(errorsAfter((d) => rmSync(join(d, HELICOPTER, 'figure.tex'))), /no figure file/);
	assert.match(errorsAfter((d) => rmSync(join(d, HELICOPTER, 'activity.yaml'))), /file is missing/);
	assert.match(
		errorsAfter((d) => renameSync(join(d, HELICOPTER), join(d, 'activities/steam/physics/Paper Drop'))),
		/name the folder/
	);
	const copied = (to) => (d) => cpSync(join(d, HELICOPTER), join(d, to), { recursive: true });
	assert.match(
		errorsAfter(copied('activities/steam/biology/paper-helicopter-drop')),
		/same folder name/
	);
	assert.match(errorsAfter(copied('activities/art/ink/drawing')), /not in subjects.yaml/);
	assert.match(errorsAfter(copied('activities/steam/magic/wand')), /topic isn't in subjects.yaml/);
});

test('the schedule is separate from the activities', () => {
	const change = (from, to) => edit(from, to, 'schedule/steam.yaml');
	assert.match(change('all: egg-drop', 'all: egg-dorp'), /week 3: no steam activity "egg-dorp"/);
	assert.match(change('1: { elementary:', '1: { high:'), /isn't for "high"/);
	assert.match(change('3: { all: egg-drop }', '3: { all: egg-drop, high: egg-drop }'), /can't be combined/);
	assert.match(change('3: { all: egg-drop }', '3: { adults: egg-drop }'), /"adults" isn't a level/);
	assert.match(change('academic:', 'winter:'), /academic or summer/);
	assert.match(change('  3: {', '  1: {'), /unique/i);
	// Moving an activity, using it twice or leaving it out needs no change to the activity.
	assert.equal(change('  3: {', '  40: {'), '');
	assert.equal(change('  1: { all: egg-drop }', '  2: { all: egg-drop }'), '');
	assert.equal(change('  3: { all: egg-drop }\n', ''), '');
	assert.equal(load(fixture).schedule.steam.academic[14].Middle, 'paper-helicopter-drop');
});

test('every activity has a picture, and every topic an icon', () => {
	const { activities, subjects } = load(root);
	assert.deepEqual(activities.filter((a) => !a.dummy && !a.picture).map((a) => a.slug), []);
	const template = readFileSync(join(root, 'template/stemactivity.sty'), 'utf8');
	for (const topic of subjects.steam.topics) assert.ok(template.includes(`\\topicdraw{${topic}}`), topic);
});

const COMPANION = `background: [The wings push on the air.]
connections: [Maple seeds spin as they fall.]
history: [Someone tested this.]
vocabulary: [{ term: Drag, meaning: the push of air against motion. }]
pictures: [{ file: companion-seed.jpg, kind: context, alt: A seed, caption: A seed., credit: Someone, license: CC BY-SA 4.0, source: "https://x.test/a" }]
`;
const withCompanion = (from = '', to = '', change = () => {}) => (dir) => {
	assert.ok(COMPANION.includes(from));
	writeFileSync(join(dir, HELICOPTER, 'companion.yaml'), COMPANION.replace(from, to));
	writeFileSync(join(dir, HELICOPTER, 'companion-seed.jpg'), '');
	change(dir);
};

test('companions', () => {
	const after = (from, to) => errorsAfter(withCompanion(from, to));
	assert.equal(after('', ''), '');
	assert.match(after('history: [Someone tested this.]\n', ''), /"history" is missing/);
	assert.match(after('history:', 'histroy:'), /"histroy" isn't a known field/);
	assert.match(after('[Someone tested this.]', 'Someone tested this.'), /history must be a list/);
	assert.match(after('meaning: the', 'means: the'), /"means" isn't a known field/);
	assert.match(after('kind: context, ', ''), /kind must be context or history/);
	assert.match(after('kind: context', 'kind: portrait'), /kind must be context or history/);
	assert.match(after('CC BY-SA 4.0', 'Fair use'), /license must be/);
	assert.match(after('credit: Someone, ', ''), /credit must be text/);
	assert.match(after('source: "https://x.test/a"', 'source: a book'), /source must be a link/);
	assert.match(after('companion-seed.jpg', 'seed.jpg'), /file must look like/);
	const extra = (dir) => writeFileSync(join(dir, HELICOPTER, 'companion-other.png'), '');
	assert.match(errorsAfter(withCompanion('', '', extra)), /companion-other.png isn't listed/);
});

test('a companion has every section, the credit, and the notes of its activity', () => {
	const a = load(root).activities.find((x) => x.slug === 'kepler-ellipses');
	const pdf = companion(a, 'STEAM');
	for (const name of ['Background', 'In real life', 'History', 'Vocabulary', "Instructor's notes"])
		assert.ok(pdf.includes(`\\companionsection{${name}}`), name);
	const order = ['{Background}', 'companion-orbit.tex', '{In real life}', '{History}', 'companion-portrait.jpg', '{Vocabulary}'].map((s) => pdf.indexOf(s));
	assert.ok(order[0] >= 0);
	assert.deepEqual(order, order.toSorted((x, y) => x - y), 'each picture is in the section of its kind');
	assert.ok(pdf.includes(escape(a.notes)));
	assert.match(companion({ ...a, prepare: 'Boil the water.' }, 'STEAM'), /Advance preparation:\} Boil the water\./);
	assert.match(pdf, /\\companioncredit\{Picture: .*, via \\href\{https:\/\/commons.*\}\{Wikimedia Commons\}\. Public domain\.\}/);
	assert.equal(licenseUrl('Public domain'), undefined);
	assert.equal(licenseUrl('CC BY-SA 4.0'), 'https://creativecommons.org/licenses/by-sa/4.0/');
	assert.equal(licenseUrl('CC BY-SA 3.0 de'), 'https://creativecommons.org/licenses/by-sa/3.0/de/');
	assert.ok(document(a, 'STEAM').includes(escape(a.context)));
});

test('labels', () => {
	const paper = { name: 'Paper', unit: ['sheet', 'sheets'] };
	assert.equal(label(paper, 1), 'Paper (1 sheet)');
	assert.equal(label(paper, 2), 'Paper (2 sheets)');
	assert.equal(label({ name: 'Paper clips' }, 3), 'Paper clips (3)');
	assert.equal(label({ name: 'Ruler' }, 1), 'Ruler');
	assert.equal(label({ name: 'Fan' }, 1, true), 'Fan (shared)');
	assert.equal(label({ name: 'Clips' }, 12, true), 'Clips (12, shared)');
});

test('text is only ever text in LaTeX', () => {
	assert.equal(escape('50% of $5 & \\input{x}'), '50\\% of \\$5 \\& \\textbackslash{}input\\{x\\}');
	assert.equal(escape('a "big" piñata'), "a ``big'' pi\\~{n}ata");
	assert.deepEqual(unsupported('20 °C, 5 cm², ½ cup, é, 漢'), ['漢']);
});

test('without a picture, the steps use the whole width', () => {
	const a = load(fixture).activities.find((x) => x.picture);
	assert.match(document(a, 'STEAM'), /\\begin\{procedurefig\}/);
	assert.match(document({ ...a, picture: undefined }, 'STEAM'), /\\begin\{procedure\}/);
});

test('the sheet has filled-in boxes and allergens, and points to the website for preparation', () => {
	const a = load(fixture).activities.find((x) => x.picture);
	const sheet = document(
		{
			...a,
			allergens: ['milk'],
			prepare: 'Boil the water.',
			answers: 'The long wings.',
			results: { label: 'Star', columns: ['Distance', 'String'], rows: [['Dubhe', 123], ['Merak']] }
		},
		'STEAM'
	);
	assert.match(sheet, /Dubhe & 123 & {2}\\\\/);
	assert.match(sheet, /\\activityheader\{M\d\d\}\{Paper Helicopter Drop\}\{STEAM \\textperiodcentered\\ Physics\}.*\{physics\}/);
	assert.match(sheet, /\\contains\{milk\}/);
	assert.match(sheet, /\\preparenote\{paper-helicopter-drop\}/);
	assert.doesNotMatch(sheet, /Boil the water|The long wings\./);
	assert.doesNotMatch(document(a, 'STEAM'), /preparenote|contains/);
});

test('reusable comes from materials.yaml unless the activity says otherwise', () => {
	const kit = load(fixture).activities.find((x) => x.picture).materials;
	assert.equal(kit.find((m) => m.item === 'scissors').reusable, true);
	assert.equal(kit.find((m) => m.item === 'paper').reusable, false);
});
