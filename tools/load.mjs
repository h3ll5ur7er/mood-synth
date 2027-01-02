/*
 * Prints how much of one CPU core the audio thread needs in the drop of every genre. Phones in your pocket run it on
 * cores that are five times slower, so keep this well below 15%.
 */
import { openLab } from './lab/open.mjs';

const lab = await openLab(2);
const everything = await lab.pages[0].evaluate(() => window.lab.genres);
const asked = process.argv.slice(2);
const genres = asked.length ? asked : everything;
const loads = await lab.map(genres, (page, id) => page.evaluate((id) => window.lab.measureLoad(id), id));
const rows = genres.map((genre, i) => ({ genre, ...loads[i] })).sort((a, b) => b.load - a.load);
for (const { genre, load, instruments } of rows)
  console.log(`${load.toFixed(1).padStart(5)} %  ${genre.padEnd(18)} ${instruments}`);
await lab.close();
