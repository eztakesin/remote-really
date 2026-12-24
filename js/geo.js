// Country and region names for the posting scanner.
// Data only, no network access. English names cover every UN member state plus a few
// territories that job postings name on their own. Japanese, Chinese, German and Spanish
// names cover the countries that remote postings name most often.

/**
 * Finds country and region names in a piece of text, and answers whether a country
 * belongs to a region.
 */
export class Geo {
  /**
   * One country per line: ISO code | English name | other Latin-script names (English,
   * German, Spanish), separated by ";" | Japanese and Chinese names, separated by ";".
   */
  static TABLE = `
AF|Afghanistan||
AL|Albania|Albanien|
DZ|Algeria|Algerien;Argelia|
AD|Andorra||
AO|Angola||
AG|Antigua and Barbuda||
AR|Argentina|Argentinien|アルゼンチン;阿根廷
AM|Armenia|Armenien|
AU|Australia|Australien|オーストラリア;豪州;澳大利亚;澳洲;澳大利亞
AT|Austria|Österreich|オーストリア;奥地利;奧地利
AZ|Azerbaijan|Aserbaidschan;Azerbaiyán|
BS|Bahamas|The Bahamas|
BH|Bahrain|Baréin|
BD|Bangladesh|Bangladesch;Bangladés|バングラデシュ;孟加拉国;孟加拉
BB|Barbados||
BY|Belarus|Weißrussland;Bielorrusia|
BE|Belgium|Belgien;Bélgica|ベルギー;比利时;比利時
BZ|Belize|Belice|
BJ|Benin|Benín|
BT|Bhutan|Bután|
BO|Bolivia|Bolivien|
BA|Bosnia and Herzegovina|Bosnia;Bosnien und Herzegowina|
BW|Botswana||
BR|Brazil|Brasil;Brasilien|ブラジル;巴西
BN|Brunei||
BG|Bulgaria|Bulgarien|
BF|Burkina Faso||
BI|Burundi||
CV|Cabo Verde|Cape Verde|
KH|Cambodia|Kambodscha;Camboya|カンボジア;柬埔寨
CM|Cameroon|Kamerun;Camerún|
CA|Canada|Kanada;Canadá|カナダ;加拿大
CF|Central African Republic||
TD|Chad|Tschad|
CL|Chile||チリ;智利
CN|China|Mainland China;People's Republic of China;PRC|中国大陆;中國大陸;中国;中國;大陆;内地
CO|Colombia|Kolumbien|コロンビア;哥伦比亚;哥倫比亞
KM|Comoros|Comoras|
CG|Republic of the Congo|Congo-Brazzaville|
CD|Democratic Republic of the Congo|DR Congo;DRC;Congo-Kinshasa|
CR|Costa Rica||コスタリカ;哥斯达黎加
CI|Côte d'Ivoire|Ivory Coast;Cote d'Ivoire;Elfenbeinküste;Costa de Marfil|
HR|Croatia|Kroatien;Croacia|
CU|Cuba|Kuba|
CY|Cyprus|Zypern;Chipre|
CZ|Czechia|Czech Republic;Tschechien;Chequia;República Checa|チェコ;捷克
DK|Denmark|Dänemark;Dinamarca|デンマーク;丹麦;丹麥
DJ|Djibouti|Dschibuti;Yibuti|
DM|Dominica||
DO|Dominican Republic|Dominikanische Republik;República Dominicana|
EC|Ecuador||
EG|Egypt|Ägypten;Egipto|エジプト;埃及
SV|El Salvador||エルサルバドル;萨尔瓦多
GQ|Equatorial Guinea||
ER|Eritrea||
EE|Estonia|Estland|エストニア;爱沙尼亚
SZ|Eswatini|Swaziland|
ET|Ethiopia|Äthiopien;Etiopía|
FJ|Fiji|Fidschi;Fiyi|
FI|Finland|Finnland;Finlandia|フィンランド;芬兰;芬蘭
FR|France|Frankreich;Francia|フランス;法国;法國
GA|Gabon|Gabun;Gabón|
GM|Gambia|The Gambia|
GE|Georgia|Georgien|
DE|Germany|Deutschland;Alemania|ドイツ;德国;德國
GH|Ghana||
GR|Greece|Griechenland;Grecia|ギリシャ;希腊;希臘
GD|Grenada||
GT|Guatemala||
GN|Guinea||
GW|Guinea-Bissau||
GY|Guyana||
HT|Haiti|Haití|
HN|Honduras||
HK|Hong Kong|Hongkong;Hong Kong SAR|香港
HU|Hungary|Ungarn;Hungría|ハンガリー;匈牙利
IS|Iceland|Islandia|
IN|India|Indien|インド;印度
ID|Indonesia|Indonesien|インドネシア;印度尼西亚;印尼
IR|Iran|Irán|
IQ|Iraq|Irak|
IE|Ireland|Republic of Ireland;Irland;Irlanda|アイルランド;爱尔兰;愛爾蘭
IL|Israel||イスラエル;以色列
IT|Italy|Italien;Italia|イタリア;意大利;義大利
JM|Jamaica|Jamaika|
JP|Japan|Japón|日本国内;日本
JO|Jordan|Jordanien;Jordania|
KZ|Kazakhstan|Kasachstan;Kazajistán|
KE|Kenya|Kenia|ケニア;肯尼亚
KI|Kiribati||
KP|North Korea|Nordkorea;Corea del Norte|北朝鮮;朝鲜
KR|South Korea|Korea;Republic of Korea;Südkorea;Corea del Sur|韓国;韩国;韓國
XK|Kosovo||
KW|Kuwait||
KG|Kyrgyzstan|Kirgisistan;Kirguistán|
LA|Laos||
LV|Latvia|Lettland;Letonia|
LB|Lebanon|Libanon;Líbano|
LS|Lesotho||
LR|Liberia||
LY|Libya|Libyen;Libia|
LI|Liechtenstein||
LT|Lithuania|Litauen;Lituania|リトアニア;立陶宛
LU|Luxembourg|Luxemburg;Luxemburgo|
MO|Macau|Macao|澳门;澳門
MG|Madagascar|Madagaskar|
MW|Malawi||
MY|Malaysia|Malasia|マレーシア;马来西亚;馬來西亞
MV|Maldives|Malediven;Maldivas|
ML|Mali||
MT|Malta||
MH|Marshall Islands||
MR|Mauritania|Mauretanien|
MU|Mauritius|Mauricio|
MX|Mexico|México;Méjico;Mexiko|メキシコ;墨西哥
FM|Micronesia|Federated States of Micronesia|
MD|Moldova|Moldau;Moldavia|
MC|Monaco|Mónaco|
MN|Mongolia|Mongolei|
ME|Montenegro||
MA|Morocco|Marokko;Marruecos|モロッコ;摩洛哥
MZ|Mozambique|Mosambik|
MM|Myanmar|Burma;Birmania|ミャンマー;缅甸
NA|Namibia||
NR|Nauru||
NP|Nepal||ネパール;尼泊尔
NL|Netherlands|The Netherlands;Holland;Niederlande;Países Bajos;Holanda|オランダ;荷兰;荷蘭
NZ|New Zealand|Neuseeland;Nueva Zelanda|ニュージーランド;新西兰;紐西蘭
NI|Nicaragua||
NE|Niger||
NG|Nigeria||ナイジェリア;尼日利亚
MK|North Macedonia|Macedonia;Nordmazedonien;Macedonia del Norte|
NO|Norway|Norwegen;Noruega|ノルウェー;挪威
OM|Oman|Omán|
PK|Pakistan|Pakistán|パキスタン;巴基斯坦
PW|Palau|Palaos|パラオ;帕劳
PS|Palestine|Palästina;Palestina|
PA|Panama|Panamá|パナマ;巴拿马
PG|Papua New Guinea|Papua-Neuguinea;Papúa Nueva Guinea|
PY|Paraguay||
PE|Peru|Perú|ペルー;秘鲁
PH|Philippines|The Philippines;Philippinen;Filipinas|フィリピン;菲律宾;菲律賓
PL|Poland|Polen;Polonia|ポーランド;波兰;波蘭
PT|Portugal||ポルトガル;葡萄牙
PR|Puerto Rico||
QA|Qatar|Katar;Catar|
RO|Romania|Rumänien;Rumanía;Rumania|ルーマニア;罗马尼亚
RU|Russia|Russian Federation;Russland;Rusia|ロシア;俄罗斯;俄羅斯
RW|Rwanda|Ruanda|
KN|Saint Kitts and Nevis||
LC|Saint Lucia||
VC|Saint Vincent and the Grenadines||
WS|Samoa||
SM|San Marino||
ST|São Tomé and Príncipe|Sao Tome and Principe|
SA|Saudi Arabia|KSA;Saudi-Arabien;Arabia Saudita;Arabia Saudí|サウジアラビア;沙特阿拉伯;沙特
SN|Senegal||
RS|Serbia|Serbien|
SC|Seychelles|Seychellen|
SL|Sierra Leone||
SG|Singapore|Singapur|シンガポール;新加坡
SK|Slovakia|Slowakei;Eslovaquia|
SI|Slovenia|Slowenien;Eslovenia|
SB|Solomon Islands||
SO|Somalia||
ZA|South Africa|Südafrika;Sudáfrica|南アフリカ;南非
SS|South Sudan|Südsudan;Sudán del Sur|
ES|Spain|Spanien;España|スペイン;西班牙
LK|Sri Lanka||スリランカ;斯里兰卡
SD|Sudan|Sudán|
SR|Suriname|Surinam|
SE|Sweden|Schweden;Suecia|スウェーデン;瑞典
CH|Switzerland|Schweiz;Suiza|スイス;瑞士
SY|Syria|Syrien;Siria|
TW|Taiwan|Taiwán|台湾;台灣;臺灣
TJ|Tajikistan|Tadschikistan;Tayikistán|
TZ|Tanzania|Tansania|
TH|Thailand|Tailandia|タイ;泰国;泰國
TL|Timor-Leste|East Timor|
TG|Togo||
TO|Tonga||
TT|Trinidad and Tobago||
TN|Tunisia|Tunesien;Túnez|
TR|Turkey|Türkiye;Turkiye;Türkei;Turquía|トルコ;土耳其
TM|Turkmenistan|Turkmenistán|
TV|Tuvalu||
UG|Uganda||
UA|Ukraine|Ucrania|ウクライナ;乌克兰;烏克蘭
AE|United Arab Emirates|Emirates;Vereinigte Arabische Emirate;Emiratos Árabes Unidos|アラブ首長国連邦;阿联酋;阿聯酋
GB|United Kingdom|Great Britain;Britain;England;Scotland;Wales;Northern Ireland;Großbritannien;Vereinigtes Königreich;Reino Unido|イギリス;英国;英國
US|United States|United States of America;America;Vereinigte Staaten;Estados Unidos;EE. UU.;EEUU|アメリカ;米国;美国;美國
UY|Uruguay||
UZ|Uzbekistan|Usbekistan;Uzbekistán|
VU|Vanuatu||
VA|Vatican City||
VE|Venezuela||
VN|Vietnam|Viet Nam|ベトナム;越南
YE|Yemen|Jemen|
ZM|Zambia|Sambia|
ZW|Zimbabwe|Simbabwe;Zimbabue|
`;

  /**
   * Short names written in capitals. They are matched with their case, so "us" and
   * "uk" in ordinary words never count.
   */
  static CAPITALS = {
    US: "US",
    USA: "US",
    "U.S.": "US",
    "U.S.A.": "US",
    UK: "GB",
    "U.K.": "GB",
    UAE: "AE",
    VAE: "AE",
    NZ: "NZ",
    PRC: "CN",
  };

  /**
   * Regions: key | English label | Latin-script names | Japanese and Chinese names |
   * member codes | codes that some lists count and some do not.
   */
  static REGION_TABLE = `
EU|the European Union|European Union;EU member states;EU countries;Europäische Union;Europäischen Union;Unión Europea|EU圏;欧州連合;欧盟;歐盟|AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE|
EEA|the European Economic Area|European Economic Area;Europäischer Wirtschaftsraum||AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO|CH
EUROPE|Europe|Europe;Europa;European countries|ヨーロッパ;欧州;欧洲;歐洲|AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB AL AD BA MD MC ME MK RS SM UA VA XK|TR RU BY GE AM AZ KZ
DACH|Germany, Austria and Switzerland (DACH)|DACH region;DACH-Region||DE AT CH|LI
NORDICS|the Nordic countries|Nordics;Nordic countries;Scandinavia;Skandinavien|北欧|DK FI IS NO SE|
BENELUX|Benelux|Benelux||BE NL LU|
BALTICS|the Baltic states|Baltics;Baltic states;Baltikum||EE LV LT|
CEE|Central and Eastern Europe|Central and Eastern Europe;Eastern Europe;Osteuropa;Europa del Este|東欧;东欧|PL CZ SK HU RO BG SI HR EE LV LT|UA RS BA ME MK AL MD BY XK
NORTH_AMERICA|North America|North America;Nordamerika;Norteamérica;América del Norte|北米;北美|US CA|MX PR
LATAM|Latin America|Latin America;LatAm;South America;Central America;Lateinamerika;Südamerika;Latinoamérica;América Latina;Hispanoamérica;Sudamérica;Centroamérica|中南米;ラテンアメリカ;拉丁美洲;拉美|MX GT BZ SV HN NI CR PA CU DO PR AR BO BR CL CO EC GY PY PE SR UY VE|HT JM TT BS BB
AMERICAS|the Americas|Americas;the Americas||US CA MX GT BZ SV HN NI CR PA CU DO PR AR BO BR CL CO EC GY PY PE SR UY VE HT JM TT BS BB AG DM GD KN LC VC|
APAC|Asia-Pacific|Asia-Pacific;Asia Pacific;Asien-Pazifik;Asia-Pacífico|アジア太平洋;亚太;亞太|CN JP KR TW HK MO MN BN KH ID LA MY MM PH SG TH TL VN IN PK BD LK NP BT MV AU NZ FJ PG SB VU WS TO KI TV NR PW MH FM|KZ KG TJ TM UZ
SEA|Southeast Asia|Southeast Asia;South-East Asia;South East Asia;Südostasien;Sudeste Asiático|東南アジア;东南亚;東南亞|BN KH ID LA MY MM PH SG TH TL VN|
ASIA|Asia|Asia;Asien|アジア;亚洲;亞洲|CN JP KR TW HK MO MN BN KH ID LA MY MM PH SG TH TL VN IN PK BD LK NP BT MV KZ KG TJ TM UZ|AE SA QA KW BH OM JO LB IL IQ SY YE IR PS TR GE AM AZ RU
OCEANIA|Oceania|Oceania;Ozeanien;Oceanía|オセアニア;大洋洲|AU NZ FJ PG SB VU WS TO KI TV NR PW MH FM|
ANZ|Australia and New Zealand|Australia and New Zealand;Australia & New Zealand||AU NZ|
MIDDLE_EAST|the Middle East|Middle East;Naher Osten;Oriente Medio|中東;中东|AE SA QA KW BH OM JO LB IL IQ SY YE IR PS|TR EG CY
MENA|the Middle East and North Africa|Middle East and North Africa||AE SA QA KW BH OM JO LB IL IQ SY YE IR PS EG MA TN DZ LY|TR SD MR
AFRICA|Africa|Africa;Afrika;África|アフリカ;非洲|DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW|
EMEA|Europe, the Middle East and Africa (EMEA)|Europe, Middle East and Africa;Europe, the Middle East and Africa||AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB AL AD BA MD MC ME MK RS SM UA VA XK AE SA QA KW BH OM JO LB IL IQ SY YE IR PS DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW|TR RU BY GE AM AZ KZ
`;

  /**
   * Region names written in capitals, matched with their case.
   */
  static REGION_CAPITALS = {
    EU: "EU",
    UE: "EU",
    EEA: "EEA",
    EWR: "EEA",
    DACH: "DACH",
    LATAM: "LATAM",
    APAC: "APAC",
    EMEA: "EMEA",
    MENA: "MENA",
    ANZ: "ANZ",
    CEE: "CEE",
    NA: "NORTH_AMERICA",
  };

  static countries = new Map();
  static regions = new Map();
  static latinNames = new Map();
  static cjkNames = [];
  static latinPattern = null;
  static capitalPattern = null;

  /**
   * Parse the tables once and build the matchers.
   */
  static prepare() {
    if (Geo.latinPattern) {
      return;
    }
    for (const line of Geo.TABLE.trim().split("\n")) {
      const [code, name, latin, cjk] = line.split("|");
      Geo.countries.set(code, {code: code, name: name});
      Geo.addLatin(name, {kind: "country", code: code});
      for (const other of Geo.list(latin)) {
        Geo.addLatin(other, {kind: "country", code: code});
      }
      for (const other of Geo.list(cjk)) {
        Geo.cjkNames.push({text: other, place: {kind: "country", code: code}});
      }
    }
    for (const line of Geo.REGION_TABLE.trim().split("\n")) {
      const [key, label, latin, cjk, members, unclear] = line.split("|");
      Geo.regions.set(key, {
        key: key,
        label: label,
        members: new Set(members.split(" ").filter(Boolean)),
        unclear: new Set((unclear || "").split(" ").filter(Boolean)),
      });
      for (const other of Geo.list(latin)) {
        Geo.addLatin(other, {kind: "region", code: key});
      }
      for (const other of Geo.list(cjk)) {
        Geo.cjkNames.push({text: other, place: {kind: "region", code: key}});
      }
    }
    // Longest first, so "Dominican Republic" wins over "Dominica" and 中国大陆 over 中国.
    const latin = [...Geo.latinNames.keys()].sort(Geo.longestFirst);
    Geo.latinPattern = new RegExp(`(?<![\\p{L}\\p{N}])(${latin.map(Geo.escape).join("|")})(?![\\p{L}\\p{N}])`, "giu");
    const capitals = [...Object.keys(Geo.CAPITALS), ...Object.keys(Geo.REGION_CAPITALS)].sort(Geo.longestFirst);
    // "NA" also means "not applicable", and "US" is a pronoun in capitals-only text, so
    // capitals count only next to a break, a bracket or ordinary words.
    Geo.capitalPattern = new RegExp(`(?<![\\p{L}\\p{N}.])(${capitals.map(Geo.escape).join("|")})(?![\\p{L}\\p{N}])`, "gu");
    Geo.cjkNames.sort(Geo.longestText);
  }

  static list(text) {
    return (text || "").split(";").map(Geo.trim).filter(Boolean);
  }

  static trim(text) {
    return text.trim();
  }

  static addLatin(name, place) {
    Geo.latinNames.set(name.toLowerCase(), place);
  }

  static longestFirst(a, b) {
    return b.length - a.length || a.localeCompare(b);
  }

  static longestText(a, b) {
    return b.text.length - a.text.length;
  }

  static escape(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  /**
   * Find every country and region named in a piece of text.
   *
   * :param text: The text to read, such as one sentence of a posting.
   * :return: The places in reading order, each once: {kind, code, name, at}.
   */
  static find(text) {
    Geo.prepare();
    const found = [];
    const taken = [];
    for (const match of text.matchAll(Geo.latinPattern)) {
      Geo.keep(found, taken, Geo.latinNames.get(match[1].toLowerCase()), match.index, match[1].length);
    }
    for (const match of text.matchAll(Geo.capitalPattern)) {
      const code = Geo.CAPITALS[match[1]];
      const place = code
        ? {kind: "country", code: code}
        : {kind: "region", code: Geo.REGION_CAPITALS[match[1]]};
      // "NA" is a region only when the text clearly lists regions around it.
      if (match[1] === "NA" && !/\b(EMEA|APAC|LATAM)\b/.test(text)) {
        continue;
      }
      Geo.keep(found, taken, place, match.index, match[1].length);
    }
    for (const entry of Geo.cjkNames) {
      let from = 0;
      for (;;) {
        const at = text.indexOf(entry.text, from);
        if (at < 0) {
          break;
        }
        from = at + entry.text.length;
        if (Geo.cjkBoundary(text, at, entry.text)) {
          Geo.keep(found, taken, entry.place, at, entry.text.length);
        }
      }
    }
    found.sort(Geo.byPosition);
    const seen = new Set();
    const unique = [];
    for (const place of found) {
      const key = `${place.kind}:${place.code}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(place);
      }
    }
    return unique;
  }

  static byPosition(a, b) {
    return a.at - b.at;
  }

  /**
   * Keep a match unless a longer name already covers that stretch of text.
   */
  static keep(found, taken, place, at, length) {
    for (const span of taken) {
      if (at < span[1] && at + length > span[0]) {
        return;
      }
    }
    taken.push([at, at + length]);
    found.push({
      kind: place.kind,
      code: place.code,
      name: Geo.nameOf(place),
      at: at,
    });
  }

  /**
   * Tell whether a Japanese or Chinese name stands on its own. タイ is Thailand, but not
   * inside フルタイム; インド is India, but not inside インドネシア; 中国地方 is a region of
   * Japan; 日本語 is a language.
   */
  static cjkBoundary(text, at, name) {
    const before = text[at - 1] || "";
    const after = text[at + name.length] || "";
    const katakana = /[ァ-ヶー]/;
    if (katakana.test(name[0]) && katakana.test(before)) {
      return false;
    }
    if (katakana.test(name[name.length - 1]) && katakana.test(after)) {
      return false;
    }
    const rest = text.slice(at + name.length, at + name.length + 3);
    if ((name === "中国" || name === "中國") && /^(地方|語|语|料理)/.test(rest)) {
      return false;
    }
    if (name === "日本" && /^(語|酒|円|食)/.test(rest)) {
      return false;
    }
    if (name === "印度" && /^尼/.test(rest)) {
      return false;
    }
    if ((name === "大陆" || name === "内地") && /[欧亚美非新]/.test(before)) {
      return false;
    }
    return true;
  }

  static nameOf(place) {
    Geo.prepare();
    if (place.kind === "country") {
      return Geo.countries.get(place.code).name;
    }
    return Geo.regions.get(place.code).label;
  }

  /**
   * Tell whether a country is one of a list of places.
   *
   * :param code: The country's ISO code.
   * :param places: Places from find(), countries and regions.
   * :return: "yes", "no", or "unclear" when only a region with loose borders might hold it.
   */
  static covers(places, code) {
    Geo.prepare();
    let unclear = false;
    for (const place of places) {
      if (place.kind === "country") {
        if (place.code === code) {
          return "yes";
        }
      } else {
        const region = Geo.regions.get(place.code);
        if (region.members.has(code)) {
          return "yes";
        }
        if (region.unclear.has(code)) {
          unclear = true;
        }
      }
    }
    return unclear ? "unclear" : "no";
  }

  /**
   * List every country the page's forms offer, by name.
   *
   * :return: [{code, name}], sorted by name.
   */
  static allCountries() {
    Geo.prepare();
    return [...Geo.countries.values()].sort(Geo.byName);
  }

  static byName(a, b) {
    return a.name.localeCompare(b.name);
  }

  static isCountry(code) {
    Geo.prepare();
    return Geo.countries.has(code);
  }
}
