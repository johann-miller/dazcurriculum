// Joins the finished sheets into print/elementary.pdf, middle.pdf and high.pdf,
// in ID order. Run after "npm run build". Uses pdfunite, from poppler.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BANDS, load } from './content.mjs';

const root = join(import.meta.dirname, '..');
const { activities } = load(root);
const pdf = (a) => join(root, 'dist', `${a.slug}.pdf`);

mkdirSync(join(root, 'print'), { recursive: true });
for (const band of Object.keys(BANDS)) {
	const sheets = activities
		.filter((a) => !a.dummy && a.bands.includes(band))
		.sort((a, b) => a.id.localeCompare(b.id));
	const missing = sheets.filter((a) => !existsSync(pdf(a)));
	if (missing.length) {
		console.error(`✗ Run "npm run build" first. Not built: ${missing.map((a) => a.id).join(', ')}`);
		process.exit(1);
	}
	if (!sheets.length) continue;
	execFileSync('pdfunite', [...sheets.map(pdf), join(root, 'print', `${band}.pdf`)]);
	console.log(`✓ print/${band}.pdf: ${sheets.length} sheets`);
}
