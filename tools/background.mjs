/*
 * Checks in real time that locking the screen is inaudible: node tools/background.mjs [genre...]
 * Takes about 40 seconds.
 */
import { openLab } from './lab/open.mjs';

const genres = process.argv.length > 2 ? process.argv.slice(2) : ['trance', 'deep-house', 'solo-piano'];
const lab = await openLab(genres.length);
const reports = await lab.map(genres, (page, id) =>
  page.evaluate((id) => window.lab.measureHandover(id), id),
);
await lab.close();
console.table(
  Object.fromEntries(
    genres.map((id, i) => {
      const { slept, worst, worstAt, average } = reports[i];
      const percent = (x) => `${(x * 100).toFixed(1)} %`;
      return [
        id,
        {
          'average match': percent(average),
          'worst half second': `${percent(worst)} at ${worstAt.toFixed(1)} s`,
          'live engine slept': `${slept.toFixed(0)} s`,
        },
      ];
    }),
  ),
);
