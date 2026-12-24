const WORDS = [
  'fuck', 'motherfuck', 'shit', 'bullshit', 'bitch', 'cunt', 'asshole', 'arsehole', 'whore', 'slut', 'pussy',
  'nigger', 'nigga', 'faggot', 'retard', 'tranny', 'kike', 'rapist', 'kys',
]
const LOOKALIKES: Record<string, string> = { a: '[a@4]', e: '[e3]', i: '[i1!]', o: '[o0]', s: '[s$5]', t: '[t7]' }

// "fuuuck" matches, and doubled letters stay required so that "Niger" does not.
const pattern = (word: string) =>
  word.replace(/(.)\1*/g, (run, letter: string) => `${LOOKALIKES[letter] ?? letter}{${run.length},}`)

// Whole words only, so Scunthorpe, shiitake and similar pass untouched.
const BAD = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${WORDS.map(pattern).join('|')})(?:e?s|ed|ers?|ing?|y)?(?![\\p{L}\\p{N}])`, 'giu')

export const filterChat = (text: string) => text.replace(BAD, (word) => '*'.repeat(word.length))
