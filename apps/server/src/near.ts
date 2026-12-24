/** Country codes by continent, close enough to guess which players will have a quick connection. */
const CONTINENTS = [
  'AE AF AM AZ BD BH BN BT CC CN CX CY GE HK ID IL IN IO IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  'AD AL AT AX BA BE BG BY CH CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK',
  'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  'AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI',
  'AR BO BR CL CO EC FK GF GY PE PY SR UY VE',
  'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS',
]
const continentOf = new Map(CONTINENTS.flatMap((list, i) => list.split(' ').map((code) => [code, i] as const)))

/** 0 is the same country, 1 the same continent, 2 anywhere. */
export type Reach = 0 | 1 | 2

/** Cloudflare's CF-IPCountry header, or undefined when it does not name a country. */
export function countryFrom(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && continentOf.has(value) ? value : undefined
}

/** Someone whose country is unknown is not kept waiting for it. */
export function distance(a: string | undefined, b: string | undefined): Reach {
  if (a === undefined || b === undefined || a === b) return 0
  return continentOf.get(a) === continentOf.get(b) ? 1 : 2
}
