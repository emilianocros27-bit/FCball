// Datos editoriales fijos: equipos, colores reales de la equipación y países.
export const SEASON = '2026-27';
export const MONTHS = ['202608', '202609', '202610', '202611', '202612', '202701', '202702', '202703', '202704', '202705', '202706'];

// id ESPN → [abreviatura, nombre, corto, color dominante, secundario, slug FutbolFantasy, estadio]
const T = {
  96: ['ALA', 'Deportivo Alavés', 'Alavés', '#0b54a6', '#ffffff', 'alaves', 'Mendizorroza'],
  93: ['ATH', 'Athletic Club', 'Athletic', '#e2231a', '#ffffff', 'athletic', 'San Mamés'],
  1068: ['ATM', 'Atlético de Madrid', 'Atlético', '#cb3524', '#262e62', 'atletico', 'Riyadh Air Metropolitano'],
  83: ['BAR', 'FC Barcelona', 'Barcelona', '#a50044', '#004d98', 'barcelona', 'Spotify Camp Nou'],
  85: ['CEL', 'RC Celta', 'Celta', '#8ac3ee', '#c8102e', 'celta', 'Balaídos'],
  90: ['DEP', 'RC Deportivo', 'Deportivo', '#1660b5', '#ffffff', 'deportivo', 'Riazor'],
  3751: ['ELC', 'Elche CF', 'Elche', '#ffffff', '#0a6b35', 'elche', 'Martínez Valero'],
  88: ['ESP', 'RCD Espanyol', 'Espanyol', '#0a5cad', '#ffffff', 'espanyol', 'RCDE Stadium'],
  2922: ['GET', 'Getafe CF', 'Getafe', '#1048b8', '#ffffff', 'getafe', 'Coliseum'],
  1538: ['LEV', 'Levante UD', 'Levante', '#b0122f', '#16264c', 'levante', 'Ciutat de València'],
  99: ['MCF', 'Málaga CF', 'Málaga', '#6fb1e8', '#ffffff', 'malaga', 'La Rosaleda'],
  97: ['OSA', 'CA Osasuna', 'Osasuna', '#d4121f', '#14254f', 'osasuna', 'El Sadar'],
  87: ['RAC', 'Racing de Santander', 'Racing', '#ffffff', '#12913f', 'racing', 'El Sardinero'],
  101: ['RAY', 'Rayo Vallecano', 'Rayo', '#ffffff', '#e2001a', 'rayo-vallecano', 'Vallecas'],
  244: ['BET', 'Real Betis', 'Betis', '#0a9150', '#ffffff', 'betis', 'La Cartuja'],
  86: ['RMA', 'Real Madrid CF', 'Real Madrid', '#ffffff', '#febe10', 'real-madrid', 'Santiago Bernabéu'],
  89: ['RSO', 'Real Sociedad', 'Real Sociedad', '#0f4fa8', '#ffffff', 'real-sociedad', 'Reale Arena'],
  243: ['SEV', 'Sevilla FC', 'Sevilla', '#ffffff', '#c8102e', 'sevilla', 'Ramón Sánchez-Pizjuán'],
  94: ['VAL', 'Valencia CF', 'Valencia', '#ffffff', '#111111', 'valencia', 'Mestalla'],
  102: ['VIL', 'Villarreal CF', 'Villarreal', '#ffe500', '#12244d', 'villarreal', 'Estadio de la Cerámica'],
};
export const TEAMS = Object.fromEntries(Object.entries(T).map(([id, [abbr, name, short, c1, c2, slug, venue]]) =>
  [id, { id, abbr, name, short, c1, c2, slug, venue }]));

// código de FutbolFantasy → [código del juego, nombre, código flagcdn]
export const NATS = {
  ES: ['ESP', 'España', 'es'], DO: ['DOM', 'República Dominicana', 'do'], AR: ['ARG', 'Argentina', 'ar'],
  FI: ['FIN', 'Finlandia', 'fi'], DZ: ['ALG', 'Argelia', 'dz'], MA: ['MAR', 'Marruecos', 'ma'], UY: ['URU', 'Uruguay', 'uy'],
  CA: ['CAN', 'Canadá', 'ca'], GN: ['GUI', 'Guinea', 'gn'], MY: ['MAS', 'Malasia', 'my'], GH: ['GHA', 'Ghana', 'gh'],
  FR: ['FRA', 'Francia', 'fr'], MX: ['MEX', 'México', 'mx'], GW: ['GNB', 'Guinea-Bisáu', 'gw'], SI: ['SVN', 'Eslovenia', 'si'],
  KR: ['KOR', 'Corea del Sur', 'kr'], US: ['USA', 'Estados Unidos', 'us'], SK: ['SVK', 'Eslovaquia', 'sk'], NO: ['NOR', 'Noruega', 'no'],
  DK: ['DEN', 'Dinamarca', 'dk'], NG: ['NGA', 'Nigeria', 'ng'], BR: ['BRA', 'Brasil', 'br'], DE: ['GER', 'Alemania', 'de'],
  EN: ['ENG', 'Inglaterra', 'gb-eng'], EX: ['SCO', 'Escocia', 'gb-sct'], GA_: ['WAL', 'Gales', 'gb-wls'], NIR: ['NIR', 'Irlanda del Norte', 'gb-nir'],
  PT: ['POR', 'Portugal', 'pt'], HR: ['CRO', 'Croacia', 'hr'], PL: ['POL', 'Polonia', 'pl'], EG: ['EGY', 'Egipto', 'eg'],
  NL: ['NED', 'Países Bajos', 'nl'], SE: ['SWE', 'Suecia', 'se'], CO: ['COL', 'Colombia', 'co'], IE: ['IRL', 'Irlanda', 'ie'],
  RO: ['ROU', 'Rumanía', 'ro'], TR: ['TUR', 'Turquía', 'tr'], SN: ['SEN', 'Senegal', 'sn'], GA: ['GAB', 'Gabón', 'ga'],
  CM: ['CMR', 'Camerún', 'cm'], IT: ['ITA', 'Italia', 'it'], BE: ['BEL', 'Bélgica', 'be'], IL: ['ISR', 'Israel', 'il'],
  CD: ['COD', 'RD Congo', 'cd'], CL: ['CHI', 'Chile', 'cl'], RS: ['SRB', 'Serbia', 'rs'], TG: ['TOG', 'Togo', 'tg'],
  GE: ['GEO', 'Georgia', 'ge'], CI: ['CIV', 'Costa de Marfil', 'ci'], CZ: ['CZE', 'Chequia', 'cz'], AU: ['AUS', 'Australia', 'au'],
  AT: ['AUT', 'Austria', 'at'], ID: ['IDN', 'Indonesia', 'id'], AL: ['ALB', 'Albania', 'al'], AO: ['ANG', 'Angola', 'ao'],
  UA: ['UKR', 'Ucrania', 'ua'], JP: ['JPN', 'Japón', 'jp'], VE: ['VEN', 'Venezuela', 've'], IS: ['ISL', 'Islandia', 'is'],
  RU: ['RUS', 'Rusia', 'ru'], KE: ['KEN', 'Kenia', 'ke'], GR: ['GRE', 'Grecia', 'gr'], CH: ['SUI', 'Suiza', 'ch'],
  MK: ['MKD', 'Macedonia del Norte', 'mk'], GP: ['GLP', 'Guadalupe', 'gp'], ML: ['MLI', 'Mali', 'ml'], CV: ['CPV', 'Cabo Verde', 'cv'],
  HU: ['HUN', 'Hungría', 'hu'], PY: ['PAR', 'Paraguay', 'py'], EC: ['ECU', 'Ecuador', 'ec'], PE: ['PER', 'Perú', 'pe'],
  BO: ['BOL', 'Bolivia', 'bo'], CR: ['CRC', 'Costa Rica', 'cr'], PA: ['PAN', 'Panamá', 'pa'], HN: ['HON', 'Honduras', 'hn'],
  JM: ['JAM', 'Jamaica', 'jm'], TN: ['TUN', 'Túnez', 'tn'], BF: ['BFA', 'Burkina Faso', 'bf'], BJ: ['BEN', 'Benín', 'bj'],
  GM: ['GAM', 'Gambia', 'gm'], CG: ['CGO', 'Congo', 'cg'], GQ: ['EQG', 'Guinea Ecuatorial', 'gq'], MZ: ['MOZ', 'Mozambique', 'mz'],
  ZA: ['RSA', 'Sudáfrica', 'za'], ME: ['MNE', 'Montenegro', 'me'], BA: ['BIH', 'Bosnia y Herzegovina', 'ba'], XK: ['KOS', 'Kosovo', 'xk'],
  BG: ['BUL', 'Bulgaria', 'bg'], LU: ['LUX', 'Luxemburgo', 'lu'], AM: ['ARM', 'Armenia', 'am'], IR: ['IRN', 'Irán', 'ir'],
  CU: ['CUB', 'Cuba', 'cu'], SR: ['SUR', 'Surinam', 'sr'], CW: ['CUW', 'Curazao', 'cw'], LT: ['LTU', 'Lituania', 'lt'],
};
/** Nombre de país en ESPN → código de FutbolFantasy (solo para fichajes que aún no estén allí). */
export const ESPN_COUNTRY = Object.fromEntries(Object.entries({
  Spain: 'ES', Argentina: 'AR', France: 'FR', Italy: 'IT', Romania: 'RO', Netherlands: 'NL', Senegal: 'SN', Brazil: 'BR', Uruguay: 'UY',
  Portugal: 'PT', Morocco: 'MA', England: 'EN', Scotland: 'EX', Wales: 'GA_', 'Northern Ireland': 'NIR', Germany: 'DE', Belgium: 'BE',
  Croatia: 'HR', Serbia: 'RS', Colombia: 'CO', Mexico: 'MX', Sweden: 'SE', Denmark: 'DK', Norway: 'NO', Nigeria: 'NG', Ghana: 'GH',
  Türkiye: 'TR', Georgia: 'GE', Switzerland: 'CH', Austria: 'AT', Ukraine: 'UA', USA: 'US', Canada: 'CA', Japan: 'JP', Algeria: 'DZ',
  'Ivory Coast': 'CI', Cameroon: 'CM', Guinea: 'GN', Mali: 'ML', Chile: 'CL', Ecuador: 'EC', Paraguay: 'PY', Venezuela: 'VE', Poland: 'PL',
  Greece: 'GR', Czechia: 'CZ', 'Republic of Ireland': 'IE', Gabon: 'GA', Albania: 'AL', Slovenia: 'SI', Israel: 'IL',
}));
