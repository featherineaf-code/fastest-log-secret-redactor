import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];

// latin1 maps bytes 1:1 to code points, so non-ASCII bytes pass through
// unchanged and every pattern class (all ASCII) sees exactly the same
// characters it would in the raw bytes.
const text = readFileSync(inDir + '/' + name, 'latin1');

// Email pass, equivalent to replacing
// /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g with '[EMAIL]', but
// anchored on '@' (indexOf) instead of trying the local-part class at
// every character -- that regex pass is ~90% of the runtime on log text.
// Equivalence: a match's local part is the run of local-class characters
// ending at its '@' (clipped to where the previous match ended), and the
// domain part is decided by the rightmost dot in the domain-class run
// after the '@' that has at least two letters after it, with the TLD
// then taking every following letter -- exactly the greedy/backtracking
// choices the regex makes. A failed '@' consumes nothing, so scanning
// simply moves to the next '@'.
const isLetter = (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
const isAlnum = (c) => isLetter(c) || (c >= 48 && c <= 57);

function redactEmails(s) {
  const len = s.length;
  let pieces = null;
  let copied = 0; // s[copied..] not yet emitted
  let pos = 0; // scan resumes here (end of previous match)
  let a = s.indexOf('@');
  while (a !== -1) {
    // Local part: [A-Za-z0-9._%+-]+ immediately before the '@'.
    let l = a;
    while (l > pos) {
      const c = s.charCodeAt(l - 1);
      if (!isAlnum(c) && c !== 46 && c !== 95 && c !== 37 && c !== 43 && c !== 45) break;
      l--;
    }
    if (l < a) {
      // Domain run: [A-Za-z0-9.-]+ after the '@'.
      let r = a + 1;
      while (r < len) {
        const c = s.charCodeAt(r);
        if (!isAlnum(c) && c !== 46 && c !== 45) break;
        r++;
      }
      // Rightmost dot with >= 2 letters after it; at least one domain
      // character must precede that dot.
      let d = r - 1;
      while (
        d >= a + 2 &&
        !(s.charCodeAt(d) === 46 && isLetter(s.charCodeAt(d + 1)) && isLetter(s.charCodeAt(d + 2)))
      ) {
        d--;
      }
      if (d >= a + 2) {
        let e = d + 3;
        while (e < len && isLetter(s.charCodeAt(e))) e++;
        if (pieces === null) pieces = [];
        pieces.push(s.slice(copied, l), '[EMAIL]');
        copied = e;
        pos = e;
        a = s.indexOf('@', e);
        continue;
      }
    }
    a = s.indexOf('@', a + 1);
  }
  if (pieces === null) return s;
  pieces.push(s.slice(copied));
  return pieces.join('');
}

const out = redactEmails(text.replace(/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]'))
  .replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');

writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out, 'latin1');
