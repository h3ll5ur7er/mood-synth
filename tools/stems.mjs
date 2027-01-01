/* Prints the loudness of every channel in the drop of every genre. Helps to balance a new genre. */
import { openLab } from './lab/open.mjs';

const lab = await openLab();
const genres =
  process.argv.length > 2 ? process.argv.slice(2) : await lab.pages[0].evaluate(() => window.lab.genres);
const stems = await lab.map(genres, (page, id) => page.evaluate((id) => window.lab.measureStems(id), id));
console.table(Object.fromEntries(genres.map((id, i) => [id, stems[i]])));
await lab.close();
