// Checks every activity, then makes dist/: the PDFs, the pictures, activities.json
// and companions.json, which the curriculum website downloads. --check only checks.
import { execFile } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { imageSize } from 'image-size';
import { BANDS, licenseUrl, load } from './content.mjs';
import { companion, document, figureDocument, topicName } from './latex.mjs';

const run = promisify(execFile);
const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const WIDTH = 270; // of a picture on the website, at most
const HEIGHT = 300;

const { subjects, materials, activities, schedule, unscheduled, errors } = load(root);
if (errors.length) {
	console.error(errors.map((e) => `✗ ${e}`).join('\n'));
	process.exit(1);
}
const dummies = activities.filter((a) => a.dummy).length;
console.log(`✓ ${activities.length} activities checked (${dummies} dummy)`);
if (unscheduled.length)
	console.log(`  ${unscheduled.length} not on the schedule: ${unscheduled.join(', ')}`);
if (process.argv.includes('--check')) process.exit();

/** What went wrong, without the pages of log around it. */
function reason(log) {
	const lines = log.split('\n').filter((l) => !l.startsWith('Fontconfig'));
	const start = lines.findIndex((l) => l.startsWith('!'));
	return (start < 0 ? lines.slice(-15) : lines.slice(start, start + 12)).join('\n').trim();
}

/** --untrusted: a document can't run other programs. */
async function latex(dir, name) {
	try {
		await run('tectonic', ['--untrusted', '--chatter', 'minimal', `${name}.tex`], {
			cwd: dir,
			maxBuffer: 64 * 1024 * 1024
		});
	} catch (e) {
		if (e.code === 'ENOENT') throw new Error('Tectonic is not installed (see README.md)');
		throw new Error(reason(`${e.stdout}\n${e.stderr}`));
	}
}

async function pageCount(dir, name) {
	const { stdout } = await run('pdfinfo', [`${name}.pdf`], { cwd: dir });
	return Number(/^Pages:\s*(\d+)/m.exec(stdout)?.[1]);
}

/** Puts a picture in dist/ as something a website can show, and says how large to show it. */
async function publish(dir, file, name) {
	if (file.endsWith('.tex')) {
		writeFileSync(join(dir, 'picture-.tex'), figureDocument(file));
		await latex(dir, 'picture-');
		file = 'picture-.pdf';
	}
	if (file.endsWith('.pdf')) {
		await run('pdftocairo', ['-svg', file, 'picture-.svg'], { cwd: dir });
		file = 'picture-.svg';
	}
	const { width, height } = imageSize(readFileSync(join(dir, file)));
	const src = `${name}${file.slice(file.lastIndexOf('.'))}`;
	copyFileSync(join(dir, file), join(dist, src));
	const scale = Math.min(WIDTH / width, HEIGHT / height);
	return { src, width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** By slug, apart from the activities: every page of the website loads those, and this is as much text again. */
const companions = {};

/** Adds to companions, and returns the name of the PDF. */
async function buildCompanion(a, dir) {
	const c = a.companion;
	writeFileSync(join(dir, 'companion-.tex'), companion(a, subjects[a.subject].name));
	await latex(dir, 'companion-');
	const pages = await pageCount(dir, 'companion-');
	if (pages > 2) throw new Error(`The companion is ${pages} pages; it must fit on two. Shorten the text.`);
	const pdf = `${a.slug}-companion.pdf`;
	copyFileSync(join(dir, 'companion-.pdf'), join(dist, pdf));
	const pictures = [];
	for (const [i, { file, ...about }] of c.pictures.entries())
		pictures.push({ ...about, licenseUrl: licenseUrl(about.license), ...(await publish(dir, file, `${a.slug}-companion-${i + 1}`)) });
	companions[a.slug] = { ...c, pictures };
	return pdf;
}

async function build(a) {
	const about = {
		slug: a.slug,
		id: a.id,
		title: a.title,
		subject: a.subject,
		topic: topicName(a.topic),
		bands: a.bands.map((b) => BANDS[b])
	};
	if (a.dummy) return { ...about, dummy: true };
	const dir = mkdtempSync(join(tmpdir(), 'activity-'));
	try {
		cpSync(a.dir, dir, { recursive: true });
		cpSync(join(root, 'template'), dir, { recursive: true });
		writeFileSync(join(dir, 'sheet-.tex'), document(a, subjects[a.subject].name));
		await latex(dir, 'sheet-');
		const pages = await pageCount(dir, 'sheet-');
		if (pages !== 1)
			throw new Error(`The sheet is ${pages} pages; it must fit on one. Shorten the text or use fewer answer lines.`);
		copyFileSync(join(dir, 'sheet-.pdf'), join(dist, `${a.slug}.pdf`));

		const figure = a.picture ? { alt: a.figure, ...(await publish(dir, a.picture, a.slug)) } : undefined;
		return {
			...about,
			time: `${a.minutes} minutes`,
			context: a.context,
			objective: a.objective,
			materials: a.materials.length ? a.materials : undefined,
			allergens: a.allergens.length ? a.allergens : undefined,
			steps: a.steps,
			bonus: a.bonus,
			figure,
			results: a.results,
			questions: a.questions.length ? a.questions.map((q) => q.ask) : undefined,
			notes: a.notes,
			prepare: a.prepare,
			answers: a.answers,
			companion: a.companion ? await buildCompanion(a, dir) : undefined,
			pdf: `${a.slug}.pdf`
		};
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
// Several at once, but no more than half the processors.
const built = new Array(activities.length);
const queue = [...activities.entries()];
const worker = async () => {
	for (let job; (job = queue.shift()); ) {
		const [i, a] = job;
		try {
			built[i] = await build(a);
			if (!a.dummy) console.log(`✓ ${a.subject}/${a.slug}`);
		} catch (e) {
			console.error(`✗ ${a.subject}/${a.slug}\n${e.message}`);
			process.exitCode = 1;
		}
	}
};
await Promise.all(
	Array.from({ length: Math.min(4, Math.ceil(availableParallelism() / 2)) }, worker)
);
// The website refuses a format it doesn't know: raise it with a breaking change.
if (!process.exitCode) {
	const json = (name, value) => writeFileSync(join(dist, name), JSON.stringify(value, null, '\t') + '\n');
	json('activities.json', { format: 3, materials, activities: built, schedule });
	json('companions.json', Object.fromEntries(Object.entries(companions).sort(([a], [b]) => (a < b ? -1 : 1))));
}
