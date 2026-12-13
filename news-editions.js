'use strict';

// The news page and the offline publication checks share these rules.
const NewsEditions = (() => {
  const sources = {
    phac: ['Public Health Agency of Canada', /^https:\/\/(?:www\.canada\.ca\/en\/public-health\/(?:news|services\/public-health-notices)\/|travel\.gc\.ca\/travelling\/health-safety\/travel-health-notices\/)/],
    hc: ['Health Canada', /^https:\/\/(?:www\.canada\.ca\/en\/health-canada\/news|recalls-rappels\.canada\.ca\/en\/alert-recall)\//],
    statcan: ['Statistics Canada', /^https:\/\/www(?:150)?\.statcan\.gc\.ca\/(?:n1\/)?daily-quotidien\//],
    naci: ['National Advisory Committee on Immunization', /^https:\/\/www\.canada\.ca\/en\/public-health\/services\/(?:immunization\/|publications\/vaccines-immunization\/national-advisory-committee-immunization-)/],
    cig: ['Canadian Immunization Guide', /^https:\/\/www\.canada\.ca\/en\/public-health\/services\/(?:publications\/healthy-living\/canadian-immunization-guide|canadian-immunization-guide\/)/],
    ccdr: ['Canada Communicable Disease Report', /^https:\/\/www\.canada\.ca\/en\/public-health\/services\/reports-publications\/canada-communicable-disease-report-ccdr\//],
    cpho: ['Chief Public Health Officer of Canada', /^https:\/\/www\.canada\.ca\/en\/public-health\/corporate\/publications\/chief-public-health-officer-reports-state-public-health-canada\//],
    cfia: ['Canadian Food Inspection Agency', /^https:\/\/recalls-rappels\.canada\.ca\/en\/alert-recall\//],
    eccc: ['Environment and Climate Change Canada', /^https:\/\/www\.canada\.ca\/en\/environment-climate-change\//],
    hpcdp: ['Health Promotion and Chronic Disease Prevention in Canada', /^https:\/\/www\.canada\.ca\/en\/public-health\/services\/reports-publications\/health-promotion-chronic-disease-prevention-canada-research-policy-practice\//],
    canada: ['Government of Canada', /^https:\/\/www\.canada\.ca\/(?:en|fr)\//],
    pho: ['Public Health Ontario', /^https:\/\/(?:www\.)?publichealthontario\.ca\//],
    bccdc: ['BC Centre for Disease Control', /^https:\/\/(?:www\.)?bccdc\.ca\//],
    inspq: ['Institut national de santé publique du Québec', /^https:\/\/(?:www\.)?inspq\.qc\.ca\//],
    cihi: ['Canadian Institute for Health Information', /^https:\/\/(?:www\.)?cihi\.ca\//],
    ccsa: ['Canadian Centre on Substance Use and Addiction', /^https:\/\/(?:www\.)?ccsa\.ca\//],
    camh: ['Centre for Addiction and Mental Health', /^https:\/\/(?:www\.)?camh\.ca\//],
    ccohs: ['Canadian Centre for Occupational Health and Safety', /^https:\/\/(?:www\.)?ccohs\.ca\//],
    publicsafety: ['Public Safety Canada', /^https:\/\/(?:www\.publicsafety\.gc\.ca\/|www\.canada\.ca\/en\/public-safety-canada\/)/],
    hec: ['Healthcare Excellence Canada', /^https:\/\/(?:www\.)?healthcareexcellence\.ca\//],
    cchl: ['Canadian College of Health Leaders', /^https:\/\/(?:www\.)?cchl-ccls\.ca\//],
    cpha: ['Canadian Public Health Association', /^https:\/\/(?:www\.)?cpha\.ca\//],
    fnha: ['First Nations Health Authority', /^https:\/\/(?:www\.)?fnha\.ca\//],
    fnigc: ['First Nations Information Governance Centre', /^https:\/\/(?:www\.)?fnigc\.ca\//],
    sogc: ['Society of Obstetricians and Gynaecologists of Canada', /^https:\/\/(?:www\.)?sogc\.org\//],
    mhcc: ['Mental Health Commission of Canada', /^https:\/\/(?:www\.)?mentalhealthcommission\.ca\//],
    healthreports: ['Statistics Canada · Health Reports', /^https:\/\/(?:www150\.)?statcan\.gc\.ca\/n1\/pub\/82-003-x\//],
    cps: ['Canadian Paediatric Society', /^https:\/\/(?:www\.)?cps\.ca\//],
    nccph: ['National Collaborating Centres for Public Health', /^https:\/\/(?:www\.)?nccph\.ca\//],
    nccid: ['National Collaborating Centre for Infectious Diseases', /^https:\/\/(?:www\.)?nccid\.ca\//],
    nccmt: ['National Collaborating Centre for Methods and Tools', /^https:\/\/(?:www\.)?nccmt\.ca\//],
    nccdh: ['National Collaborating Centre for Determinants of Health', /^https:\/\/(?:www\.)?nccdh\.ca\//],
    nccih: ['National Collaborating Centre for Indigenous Health', /^https:\/\/(?:www\.)?nccih\.ca\//],
    ncchpp: ['National Collaborating Centre for Healthy Public Policy', /^https:\/\/(?:www\.)?ccnpps-ncchpp\.ca\//],
    ncceh: ['National Collaborating Centre for Environmental Health', /^https:\/\/(?:www\.)?ncceh\.ca\//],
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

  // All publishers are discoverable even in a quiet week. The tiers guide selection,
  // not how many articles are required from each organization.
  const tiers = {
    'Tier 1 · Canadian public health': [
      'phac', 'hc', 'statcan', 'naci', 'cig', 'cpho', 'pho', 'bccdc', 'inspq', 'cihi',
      'cfia', 'eccc', 'publicsafety', 'canada'
    ],
    'Tier 2 · Specialist organizations and journals': [
      'ccsa', 'camh', 'ccohs', 'hec', 'cchl', 'cpha', 'fnha', 'fnigc', 'sogc', 'mhcc', 'cps',
      'nccph', 'nccdh', 'ncceh', 'ncchpp', 'nccih', 'nccid', 'nccmt',
      'ccdr', 'healthreports', 'hpcdp', 'cmaj', 'cjph', 'cochrane', 'bmj', 'lancet'
    ],
    'Tier 3 · International agencies': ['who', 'cdc', 'epa', 'ecdc']
  };
  const aliases = {
    phac: 'PHAC', hc: 'HC', statcan: 'StatCan', naci: 'NACI', cig: 'CIG', ccdr: 'CCDR',
    cpho: 'CPHO', cfia: 'CFIA', eccc: 'ECCC', hpcdp: 'HPCDP', pho: 'PHO', bccdc: 'BCCDC',
    inspq: 'INSPQ', cihi: 'CIHI', ccsa: 'CCSA', camh: 'CAMH', ccohs: 'CCOHS', hec: 'HEC',
    cchl: 'CCHL', cpha: 'CPHA', fnha: 'FNHA', fnigc: 'FNIGC', sogc: 'SOGC', mhcc: 'MHCC',
    cps: 'CPS', nccph: 'NCCPH', nccid: 'NCCID', nccmt: 'NCCMT', nccdh: 'NCCDH', nccih: 'NCCIH',
    ncchpp: 'NCCHPP', ncceh: 'NCCEH', cjph: 'CJPH', who: 'WHO'
  };
  const products = [
    'News / Announcement', 'Policy / Legislation', 'Practice Guideline',
    'Surveillance Report', 'Original Research', 'Systematic Review / Meta-analysis',
    'Report / Grey Literature', 'Outbreak / Health Alert', 'Website / Toolkit'
  ];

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

  function classified(item, topics) {
    return validItem(item) && Object.hasOwn(topics, item.subject) && products.includes(item.type);
  }

  function hasDiscussion(item) {
    return typeof item?.saq === 'string' &&
      /^list (?:the )?(?:[1-9]\d*|one|two|three|four|five|six|seven|eight|nine|ten)\b\s+\S/i.test(item.saq) &&
      typeof item.oral === 'string' && !!item.oral.trim() && item.oral.trim() !== item.saq.trim();
  }

  function validIssue(issue, topics) {
    if (!dateOnly(issue?.date) || new Date(issue.date).getUTCDay() !== 1 ||
        !Array.isArray(issue.picks) || !issue.picks.length || issue.picks.length > 7 ||
        !Array.isArray(issue.related)) return false;
    const first = shift(issue.date, -7);
    const links = new Set();
    const titles = new Set();
    for (const item of [...issue.picks, ...issue.related]) {
      if (!classified(item, topics) || !hasDiscussion(item)) return false;
      const date = dateOnly(item.updated) || dateOnly(item.published);
      const key = item.url.split(/[?#]/)[0].replace(/\/$/, '');
      const title = item.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      if (date < first || date >= issue.date || links.has(key) || titles.has(title)) return false;
      titles.add(title);
      links.add(key);
    }
    return issue.picks.every(item => typeof item.summary === 'string' && item.summary.trim());
  }

  return { sources, tiers, aliases, products, icons, validItem, classified, hasDiscussion, validIssue, calendar, shift, dateOnly };
})();

if (typeof module !== 'undefined') module.exports = NewsEditions;
