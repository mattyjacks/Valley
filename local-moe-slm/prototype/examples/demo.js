import { decideRoute, compilePrompt, DEFAULT_PROFILE } from '../src/index.js';

const turns = [
  'hello!',
  '/brief',
  '/formal --save draft a thank-you note to my landlord',
  'Help me brainstorm names for my art portfolio',
  'Debug this race condition and do a security audit of the architecture',
  'Extract the fields as json: name, date, total',
];
for (const text of turns) {
  const d = decideRoute({ text });
  console.log(`\n> ${text}\n  route=${d.route} score=${d.complexityScore} grammar=${d.grammar} estCost=$${d.estCostUsd}`);
  console.log(`  reasons: ${d.reasons.join(' | ')}`);
  if (d.zeroAnswer) console.log(`  zero-token answer: ${d.zeroAnswer}`);
}
const compiled = compilePrompt(DEFAULT_PROFILE, { pinnedMemory: 'User likes art; prefers short answers in the morning.' });
console.log('\nCached prefix (L0 safety -> L3 pinned memory):\n' + compiled.prefix);
console.log('prefixHash:', compiled.prefixHash, 'sampling:', compiled.sampling);
