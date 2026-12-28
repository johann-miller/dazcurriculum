// Checks every activity, then makes dist/: the PDFs, the pictures and
// activities.json, which the curriculum website downloads. --check only checks.
import { execFile } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { imageSize } from 'image-size';
import { BANDS, load } from './content.mjs';
import { document, FIGURE } from './latex.mjs';

const run = promisify(execFile);
const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const WIDTH = 270; // of a picture on the website

const { subjects, materials, activities, errors } = load(root);
if (errors.length) {
	console.error(errors.map((e) => `✗ ${e}`).join('\n'));
	process.exit(1);
}
console.log(`✓ ${activities.length} activities checked`);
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

async function build(a) {
	const dir = mkdtempSync(join(tmpdir(), 'activity-'));
	try {
		cpSync(a.dir, dir, { recursive: true });
		copyFileSync(join(root, 'template/stemactivity.sty'), join(dir, 'stemactivity.sty'));
		const handout = existsSync(join(dir, 'handout.tex'));
		if (handout) await latex(dir, 'handout');
		writeFileSync(join(dir, 'sheet-.tex'), document({ ...a, handout }, subjects[a.subject]));
		await latex(dir, 'sheet-');
		copyFileSync(join(dir, 'sheet-.pdf'), join(dist, `${a.slug}.pdf`));

		let figure;
		if (a.picture) {
			let file = a.picture;
			if (file === 'figure.tex') {
				writeFileSync(join(dir, 'figure-.tex'), FIGURE);
				await latex(dir, 'figure-');
				file = 'figure.svg';
				await run('pdftocairo', ['-svg', 'figure-.pdf', file], { cwd: dir });
			}
			const { width, height } = imageSize(readFileSync(join(dir, file)));
			const src = `${a.slug}${file.slice(file.lastIndexOf('.'))}`;
			copyFileSync(join(dir, file), join(dist, src));
			figure = { src, alt: a.figure, width: WIDTH, height: Math.round((WIDTH * height) / width) };
		}
		return {
			slug: a.slug,
			title: a.title,
			for: {
				subject: a.subject,
				bands: a.bands.map((b) => BANDS[b]),
				program: a.program,
				week: a.week
			},
			time: `${a.minutes} minutes`,
			objective: a.objective,
			kit: a.kit,
			materials: a.materials.length ? a.materials : undefined,
			steps: a.steps,
			bonus: a.bonus,
			figure,
			questions: a.questions.length ? a.questions.map((q) => q.ask) : undefined,
			notes: a.notes,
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
			console.log(`✓ ${a.subject}/${a.slug}`);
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
if (!process.exitCode)
	writeFileSync(
		join(dist, 'activities.json'),
		JSON.stringify({ format: 1, materials, activities: built }, null, '\t') + '\n'
	);
