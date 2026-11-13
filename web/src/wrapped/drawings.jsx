// The things a family's money is for, drawn by hand. Each is a flat block of colour with its ink line
// printed slightly off register, like a two-colour print: `fill` is the block, `line` the ink.
const D = {
  house: {
    tint: 'var(--color-apricot)',
    fill: 'M9 31 32 10 55 31H50V55H14V31Z',
    line: 'M7 32 32 9.5 57 31.5M14 27 14.5 55 50 54.5 50 26.5M27 55V41L36.5 40.5 37 54.5M41 14V8H47V19',
  },
  cap: {
    tint: 'var(--color-sky)',
    fill: 'M32 13 59 25 32 37 5 25Z',
    line: 'M32 13 59 25.5 32 37 5 25ZM17 31V43Q32 53 47 43V31M59 25.5V41M59 41 56.5 48M59 41 61.5 48',
  },
  chair: {
    tint: 'var(--color-daylight)',
    fill: 'M20 10H29V38H46V44H20Z',
    line: 'M20 9 20.5 50M29 11V37M20 10H29M20 38 46 37.5V50M20 44H46M20 28H42V37M9 46Q32 63 57 45',
  },
  card: {
    tint: 'var(--color-rose)',
    fill: 'M10 15H54Q59 15 59 20V44Q59 49 54 49H10Q5 49 5 44V20Q5 15 10 15Z',
    line: 'M10 15H54Q59 15 59 20V44Q59 49 54 49H10Q5 49 5 44V20Q5 15 10 15ZM5 25H59M12 33H21V40H12ZM30 40H50',
  },
  umbrella: {
    tint: 'var(--color-sky)',
    fill: 'M6 32C8 16 20 8 32 8 44 8 56 16 58 32Q53.5 27 49 32 44.5 27 40.5 32 36 27 32 32 28 27 23.5 32 19 27 15 32 10.5 27 6 32Z',
    line: 'M6 32C8 16 20 8 32 8 44 8 56 16 58 32Q53.5 27 49 32 44.5 27 40.5 32 36 27 32 32 28 27 23.5 32 19 27 15 32 10.5 27 6 32ZM32 8V4M32 32V52Q32 58 26.5 58 22 58 22 53',
  },
  jar: {
    tint: 'var(--color-daylight)',
    fill: 'M19 21Q14 23 14 29V52Q14 58 20 58H44Q50 58 50 52V29Q50 23 45 21Z',
    line: 'M19 21Q14 23 14 29V52Q14 58 20 58H44Q50 58 50 52V29Q50 23 45 21ZM18 12H46V21H18ZM24 47a8 3 0 1 0 16 0 8 3 0 1 0-16 0M24 41a8 3 0 1 0 16 0',
  },
  cloud: {
    tint: 'var(--color-plum)',
    fill: 'M18 40Q8 40 9 31 10 23 19 24 21 13 33 14 43 15 45 23 55 23 55 32 55 40 46 40Z',
    line: 'M18 40Q8 40 9 31 10 23 19 24 21 13 33 14 43 15 45 23 55 23 55 32 55 40 46 40ZM14 48a3 3 0 1 0 6 0 3 3 0 1 0-6 0M8 56a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  },
}
// The worry ids from the story, then words to recognise the subject of a path or a step from its label.
const IDS = { home: 'house', college: 'cap', retirement: 'chair', debt: 'card', protection: 'umbrella', other: 'cloud' }
const WORDS = [
  ['house', /home|house|mortgage/i], ['cap', /college|school|educat|kids|children/i], ['card', /card|debt|loan/i],
  ['umbrella', /umbrella|cover|insur|protect/i], ['chair', /retire|withdraw/i],
]

// `of` is a worry id or a label. Anything about money that is none of the above is a jar of savings.
export function Drawing({ of, tint, className }) {
  const d = D[IDS[of] ?? WORDS.find(([, re]) => re.test(of))?.[0] ?? 'jar']
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden>
      <path d={d.fill} fill={tint ?? d.tint} transform="translate(-2.5 2.5)" />
      <path d={d.line} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
