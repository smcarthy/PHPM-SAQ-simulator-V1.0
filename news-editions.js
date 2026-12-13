'use strict';

// The news page and the offline publication checks share these rules.
const NewsEditions = (() => {
  const sources = {
    phac: ['Public Health Agency of Canada', /^https:\/\/www\.canada\.ca\/en\/public-health\/news\//],
    hc: ['Health Canada', /^https:\/\/www\.canada\.ca\/en\/health-canada\/news\//],
    statcan: ['Statistics Canada', /^https:\/\/www(?:150)?\.statcan\.gc\.ca\/(?:n1\/)?daily-quotidien\//],
    naci: ['National Advisory Committee on Immunization', /^https:\/\/www\.canada\.ca\/en\/public-health\/services\/immunization\//],
    cig: ['Canadian Immunization Guide', /^https:\/\/www\.canada\.ca\/en\/public-health\/services\/publications\/healthy-living\/canadian-immunization-guide/],
    ccdr: ['Canada Communicable Disease Report', /^https:\/\/www\.canada\.ca\/en\/public-health\/services\/reports-publications\/canada-communicable-disease-report-ccdr\//],
    canada: ['Government of Canada', /^https:\/\/www\.canada\.ca\/(?:en|fr)\//],
    pho: ['Public Health Ontario', /^https:\/\/(?:www\.)?publichealthontario\.ca\//],
    bccdc: ['BC Centre for Disease Control', /^https:\/\/(?:www\.)?bccdc\.ca\//],
    inspq: ['Institut national de santé publique du Québec', /^https:\/\/(?:www\.)?inspq\.qc\.ca\//],
    cihi: ['Canadian Institute for Health Information', /^https:\/\/(?:www\.)?cihi\.ca\//],
    ccsa: ['Canadian Centre on Substance Use and Addiction', /^https:\/\/(?:www\.)?ccsa\.ca\//],
    camh: ['Centre for Addiction and Mental Health', /^https:\/\/(?:www\.)?camh\.ca\//],
    ccohs: ['Canadian Centre for Occupational Health and Safety', /^https:\/\/(?:www\.)?ccohs\.ca\//],
    publicsafety: ['Public Safety Canada', /^https:\/\/(?:www\.)?publicsafety\.gc\.ca\//],
    hec: ['Healthcare Excellence Canada', /^https:\/\/(?:www\.)?healthcareexcellence\.ca\//],
    cchl: ['Canadian College of Health Leaders', /^https:\/\/(?:www\.)?cchl-ccls\.ca\//],
    cpha: ['Canadian Public Health Association', /^https:\/\/(?:www\.)?cpha\.ca\//],
    fnha: ['First Nations Health Authority', /^https:\/\/(?:www\.)?fnha\.ca\//],
    fnigc: ['First Nations Information Governance Centre', /^https:\/\/(?:www\.)?fnigc\.ca\//],
    sogc: ['Society of Obstetricians and Gynaecologists of Canada', /^https:\/\/(?:www\.)?sogc\.org\//],
    mhcc: ['Mental Health Commission of Canada', /^https:\/\/(?:www\.)?mentalhealthcommission\.ca\//],
    healthreports: ['Statistics Canada · Health Reports', /^https:\/\/(?:www150\.)?statcan\.gc\.ca\/n1\/pub\/82-003-x\//],
    cps: ['Canadian Paediatric Society', /^https:\/\/(?:www\.)?cps\.ca\//],
    nccph: ['National Collaborating Centres for Public Health', /^https:\/\/(?:www\.)?(?:nccph|nccid|nccmt|nccdh|nccih|ccnpps-ncchpp|ncceh)\.ca\//],
    cmaj: ['CMAJ', /^https:\/\/(?:www\.)?cmaj\.ca\/content\//],
    cjph: ['Canadian Journal of Public Health', /^https:\/\/link\.springer\.com\/article\/10\.17269\/s41997-/],
    cochrane: ['Cochrane', /^https:\/\/(?:www\.)?(?:cochrane\.org|cochranelibrary\.com)\//],
    bmj: ['BMJ', /^https:\/\/(?:www\.)?bmj\.com\/content\//],
    lancet: ['The Lancet Public Health', /^https:\/\/(?:www\.)?thelancet\.com\/journals\/lanpub\//],
    who: ['World Health Organization', /^https:\/\/(?:www\.)?who\.int\//],
    cdc: ['US CDC', /^https:\/\/(?:www\.)?cdc\.gov\//],
    epa: ['US EPA', /^https:\/\/(?:www\.)?epa\.gov\//],
    ecdc: ['ECDC', /^https:\/\/(?:www\.)?ecdc\.europa\.eu\//]
  };

  const icons = {
    'Surveillance': 'chart', 'Emerging issues': 'alert', 'Guidance': 'book',
    'Reports': 'file', 'Policy & programs': 'building', 'Announcements': 'megaphone'
  };

  const eastern = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
    hourCycle: 'h23', hour: '2-digit'
  });

  function dateOnly(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
    const date = new Date(value);
    return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : '';
  }

  // UTC arithmetic on calendar labels avoids losing an hour at a DST transition.
  function shift(day, offset) {
    return new Date(Date.parse(day) + offset * 86400000).toISOString().slice(0, 10);
  }

  function calendar(now = new Date()) {
    const parts = Object.fromEntries(eastern.formatToParts(now).map(p => [p.type, p.value]));
    const today = [parts.year, parts.month, parts.day].join('-');
    const sinceMonday = (new Date(today).getUTCDay() + 6) % 7;
    const monday = shift(today, !sinceMonday && Number(parts.hour) < 9 ? -7 : -sinceMonday);
    return { today, monday };
  }

  function validItem(item) {
    return !!item && typeof item.title === 'string' && !!item.title.trim() &&
      typeof item.source === 'string' && Object.hasOwn(sources, item.source) &&
      typeof item.url === 'string' && sources[item.source][1].test(item.url) &&
      typeof item.category === 'string' && Object.hasOwn(icons, item.category);
  }

  function validIssue(issue, topics) {
    if (!dateOnly(issue?.date) || new Date(issue.date).getUTCDay() !== 1 ||
        !Array.isArray(issue.picks) || !issue.picks.length || issue.picks.length > 7 ||
        !Array.isArray(issue.related)) return false;
    const first = shift(issue.date, -7);
    const links = new Set();
    const titles = new Set();
    for (const item of [...issue.picks, ...issue.related]) {
      if (!validItem(item)) return false;
      const date = dateOnly(item.updated) || dateOnly(item.published);
      const key = item.url.split(/[?#]/)[0].replace(/\/$/, '');
      const title = item.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      if (date < first || date >= issue.date || links.has(key) || titles.has(title)) return false;
      titles.add(title);
      links.add(key);
    }
    return issue.picks.every(item => Object.hasOwn(topics, item.subject) &&
      ['type', 'summary', 'saq', 'oral'].every(k => typeof item[k] === 'string' && item[k].trim()) &&
      /^list\b/i.test(item.saq));
  }

  return { sources, icons, validItem, validIssue, calendar, shift, dateOnly };
})();

if (typeof module !== 'undefined') module.exports = NewsEditions;
