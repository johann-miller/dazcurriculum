import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { label, load } from '../scripts/content.mjs';
import { document, escape, unsupported } from '../scripts/latex.mjs';

const root = join(import.meta.dirname, '..');
const HELICOPTER = 'activities/steam/paper-helicopter-drop';

/** The errors after changing a copy of the real content. */
function errorsAfter(change) {
	const dir = mkdtempSync(join(tmpdir(), 'content-'));
	try {
		for (const f of ['activities', 'materials.yaml', 'subjects.yaml'])
			cpSync(join(root, f), join(dir, f), { recursive: true });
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

test('the real content has no mistakes', () => assert.deepEqual(load(root).errors, []));

test('says what is wrong', () => {
	assert.match(edit('minutes: 30\n', ''), /"minutes" is missing/);
	assert.match(edit('bonus:', 'bonsu:'), /"bonsu" isn't a known field/);
	assert.match(edit('item: ruler', 'item: rulers'), /"rulers" isn't in materials.yaml/);
	assert.match(edit('item: ruler', 'item: paper'), /"paper" is listed twice/);
	assert.match(edit('qty: 3', 'qty: 0'), /above 0/);
	assert.match(edit('[middle, high]', '[middle, hihg]'), /"hihg" isn't a band/);
	assert.match(edit('program: academic', 'program: winter'), /academic or summer/);
	assert.match(edit('week: 14', 'week: two'), /whole number/);
	assert.match(edit('kit: one student\n', ''), /who one kit is for/);
	assert.match(edit('"Bonus: What', 'Bonus: What'), /activity\.yaml/);
	assert.match(edit('3 cm wide', '3 ㎝ wide'), /can't print: ㎝/);
	assert.match(edit('steps:', 'steps: ['), /activity\.yaml/);
	assert.match(edit('name: Ruler', 'name: Ruler\n  buy: http://x.test', 'materials.yaml'), /https/);
	assert.match(edit('size: 100', 'size: lots', 'materials.yaml'), /pack must look like/);
});

test('files, folders and the schedule', () => {
	assert.match(errorsAfter((d) => rmSync(join(d, HELICOPTER, 'figure.tex'))), /no figure file/);
	assert.match(errorsAfter((d) => rmSync(join(d, HELICOPTER, 'activity.yaml'))), /file is missing/);
	assert.match(
		errorsAfter((d) => renameSync(join(d, HELICOPTER), join(d, 'activities/steam/Paper Drop'))),
		/name the folder/
	);
	const copied = (to) => (d) => cpSync(join(d, HELICOPTER), join(d, to), { recursive: true });
	assert.match(errorsAfter(copied('activities/steam/other')), /same week for "middle"/);
	assert.match(
		errorsAfter(copied('activities/culture/paper-helicopter-drop')),
		/same folder name/
	);
	assert.match(errorsAfter(copied('activities/art/drawing')), /not in subjects.yaml/);
});

test('labels', () => {
	const paper = { name: 'Paper', unit: ['sheet', 'sheets'] };
	assert.equal(label(paper, 1), 'Paper (1 sheet)');
	assert.equal(label(paper, 2), 'Paper (2 sheets)');
	assert.equal(label({ name: 'Paper clips' }, 3), 'Paper clips (3)');
	assert.equal(label({ name: 'Ruler' }, 1), 'Ruler');
});

test('text is only ever text in LaTeX', () => {
	assert.equal(escape('50% of $5 & \\input{x}'), '50\\% of \\$5 \\& \\textbackslash{}input\\{x\\}');
	assert.equal(escape('a "big" piñata'), "a ``big'' pi\\~{n}ata");
	assert.deepEqual(unsupported('20 °C, 5 cm², ½ cup, é, 漢'), ['漢']);
});

test('without a picture, the steps use the whole width', () => {
	const a = load(root).activities[0];
	assert.match(document(a, 'STEAM'), /\\begin\{procedurefig\}/);
	assert.match(document({ ...a, picture: undefined }, 'STEAM'), /\\begin\{procedure\}/);
});
