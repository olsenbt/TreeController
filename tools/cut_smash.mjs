// Run from TreeController with ffmpeg and cwebp installed. Times are the
// announcer attacks in ssbu.mp4, in screen order including alternate fighters.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const attacks = [
  7.46,9.30,11.24,12.94,14.58,17.04,19.14,20.68,22.56,24.60,26.76,28.62,31.14,
  33.36,35.72,38.10,40.20,42.86,45.28,47.52,49.84,52.42,54.34,56.52,58.82,61.04,
  63.14,65.64,68.04,70.38,73.62,75.84,77.58,80.06,82.86,85.14,87.42,89.40,92.30,
  94.78,97.22,99.48,102.26,104.74,107.08,109.52,111.92,114.32,116.62,118.82,121.54,124.06,127.28,130.04,
  132.68,134.88,137.22,139.82,142.26,145.40,147.64,149.72,151.72,153.84,156.14,158.14,159.94,163.18,165.58,168.22,171.08,173.28,176.12,
  178.70,181.68,184.22,187.44,189.86,191.90,194.40,196.66,198.60,201.06,204.36,207.12,209.54,
  211.62,214.28,216.30,219.28,221.54,224.76,226.72,229.06,231.88,234.58,237.30,240.30,
];
const out = 'assets/smash';
const temp = mkdtempSync(join(tmpdir(), 'smash-'));
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-loglevel','error','-y', ...args.map(String)]);
const webp = name => execFileSync('cwebp', ['-quiet','-q','89',temp+'/'+name+'.png','-o',out+'/'+name+'.webp']);
const movie = '../ssbu.mp4';
mkdirSync(out, { recursive: true });
try {
  ffmpeg('-i','../smash-menu-theme.mp3','-vn','-map_metadata',-1,'-c:a','copy',out+'/menu.mp3');
  ffmpeg('-ss',5.65,'-i',movie,'-frames:v',1,temp+'/select.png');
  webp('select');
  // Grab each settled P1 panel in one decode pass. Omit the upload's banner.
  const frames = attacks.map(t => 'eq(n\\,' + Math.round((t+.73)*30000/1001) + ')');
  ffmpeg('-i',movie,'-vf','select='+frames.join('+')+',crop=912:380:0:700',
    '-fps_mode','passthrough','-start_number',0,temp+'/%d.png');
  for (const [i, t] of attacks.entries()) {
    webp(i);
    const start = t - .09;
    const length = (attacks[i+1] ?? 242.5) - .14 - start;
    ffmpeg('-ss',start,'-i',movie,'-vn','-t',length,'-ac',1,'-ar',32000,
      '-af','afade=t=out:st='+(length-.11)+':d=0.11','-b:a','80k',out+'/'+i+'.mp3');
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
