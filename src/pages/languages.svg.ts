import type { APIRoute } from 'astro';
import data from '../data/languages.json';

// Static version of the language chart, embedded in the GitHub profile README.
const WIDTH = 480;
const ROW = 28;
const TOP = 66;
const BAR_X = 122;
const BAR_MAX = 270;
const LIMIT = 8;

export const GET: APIRoute = () => {
  const languages = data.languages.slice(0, LIMIT);
  const max = Math.max(...languages.map((language) => language.lines));
  const height = TOP + languages.length * ROW + 34;
  const label = languages.map((l) => `${l.name} ${l.lines.toLocaleString('en-GB')}`).join(', ');

  const rows = languages
    .map((language, index) => {
      const y = TOP + index * ROW;
      const width = Math.max(3, Math.round((language.lines / max) * BAR_MAX));
      return `<text x="24" y="${y + 13}" fill="#e7e7ea">${language.name}</text>
<rect x="${BAR_X}" y="${y + 1}" width="${width}" height="16" rx="3" fill="#e8b339"/>
<text x="${WIDTH - 24}" y="${y + 13}" fill="#e7e7ea" text-anchor="end">${language.lines.toLocaleString('en-GB')}</text>`;
    })
    .join('\n');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="Lines of code by language: ${label}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="13">
<rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${height - 1}" rx="6" fill="#14171d" stroke="#262b34"/>
<text x="24" y="32" fill="#f5c85c" font-size="16" font-weight="600">What I build with</text>
<text x="24" y="50" fill="#9296a3" font-size="11">lines of code across ${data.repoCount} public repos</text>
${rows}
<text x="24" y="${height - 14}" fill="#9296a3" font-size="11">updated ${data.updated}, click for the interactive version</text>
</svg>`;

  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
};
