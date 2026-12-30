/**
 * The sites the relay reaches by default: Google and KAYAK, their asset domains, and the public IP lookup.
 * forter.com is the anti-fraud service KAYAK's pages load.
 * Country domains are listed one by one, since anyone could register an ending that Google or KAYAK has not.
 */

/** Allowed with all their subdomains. */
export const FLIGHT_SITE_DOMAINS: readonly string[] = ['google.com', 'gstatic.com', 'kayak.com', 'r9cdn.net', 'forter.com'];

/** Allowed exactly. Other googleapis.com hosts, such as storage.googleapis.com, serve files anyone can upload. */
export const FLIGHT_SITE_HOSTS: readonly string[] = ['api.ipify.org', 'fonts.googleapis.com'];

/** Google's country domains, from https://www.google.com/supported_domains on 2026-12-29. Allowed with their subdomains. */
export const GOOGLE_COUNTRY_DOMAINS: readonly string[] = [
  'google.ad', 'google.ae', 'google.al', 'google.am', 'google.as', 'google.at', 'google.az', 'google.ba', 'google.be',
  'google.bf', 'google.bg', 'google.bi', 'google.bj', 'google.bs', 'google.bt', 'google.by', 'google.ca',
  'google.cat', 'google.cd', 'google.cf', 'google.cg', 'google.ch', 'google.ci', 'google.cl', 'google.cm',
  'google.cn', 'google.co.ao', 'google.co.bw', 'google.co.ck', 'google.co.cr', 'google.co.id', 'google.co.il',
  'google.co.in', 'google.co.jp', 'google.co.ke', 'google.co.kr', 'google.co.ls', 'google.co.ma', 'google.co.mz',
  'google.co.nz', 'google.co.th', 'google.co.tz', 'google.co.ug', 'google.co.uk', 'google.co.uz', 'google.co.ve',
  'google.co.vi', 'google.co.za', 'google.co.zm', 'google.co.zw', 'google.com.af', 'google.com.ag', 'google.com.ar',
  'google.com.au', 'google.com.bd', 'google.com.bh', 'google.com.bn', 'google.com.bo', 'google.com.br',
  'google.com.bz', 'google.com.co', 'google.com.cu', 'google.com.cy', 'google.com.do', 'google.com.ec',
  'google.com.eg', 'google.com.et', 'google.com.fj', 'google.com.gh', 'google.com.gi', 'google.com.gt',
  'google.com.hk', 'google.com.jm', 'google.com.kh', 'google.com.kw', 'google.com.lb', 'google.com.ly',
  'google.com.mm', 'google.com.mt', 'google.com.mx', 'google.com.my', 'google.com.na', 'google.com.ng',
  'google.com.ni', 'google.com.np', 'google.com.om', 'google.com.pa', 'google.com.pe', 'google.com.pg',
  'google.com.ph', 'google.com.pk', 'google.com.pr', 'google.com.py', 'google.com.qa', 'google.com.sa',
  'google.com.sb', 'google.com.sg', 'google.com.sl', 'google.com.sv', 'google.com.tj', 'google.com.tr',
  'google.com.tw', 'google.com.ua', 'google.com.uy', 'google.com.vc', 'google.com.vn', 'google.cv', 'google.cz',
  'google.de', 'google.dj', 'google.dk', 'google.dm', 'google.dz', 'google.ee', 'google.es', 'google.fi', 'google.fm',
  'google.fr', 'google.ga', 'google.ge', 'google.gg', 'google.gl', 'google.gm', 'google.gr', 'google.gy', 'google.hn',
  'google.hr', 'google.ht', 'google.hu', 'google.ie', 'google.im', 'google.iq', 'google.is', 'google.it', 'google.je',
  'google.jo', 'google.kg', 'google.ki', 'google.kz', 'google.la', 'google.li', 'google.lk', 'google.lt', 'google.lu',
  'google.lv', 'google.md', 'google.me', 'google.mg', 'google.mk', 'google.ml', 'google.mn', 'google.mu', 'google.mv',
  'google.mw', 'google.ne', 'google.nl', 'google.no', 'google.nr', 'google.nu', 'google.pl', 'google.pn', 'google.ps',
  'google.pt', 'google.ro', 'google.rs', 'google.ru', 'google.rw', 'google.sc', 'google.se', 'google.sh', 'google.si',
  'google.sk', 'google.sm', 'google.sn', 'google.so', 'google.sr', 'google.st', 'google.td', 'google.tg', 'google.tl',
  'google.tm', 'google.tn', 'google.to', 'google.tt', 'google.vu', 'google.ws',
];

/**
 * KAYAK's country domains, from the site menu on https://www.kayak.com/ on 2026-12-29. Allowed with their
 * subdomains. Countries on a kayak.com subdomain, such as ca.kayak.com, are covered by kayak.com.
 */
export const KAYAK_COUNTRY_DOMAINS: readonly string[] = [
  'kayak.ae', 'kayak.bo', 'kayak.ch', 'kayak.cl', 'kayak.co.cr', 'kayak.co.id', 'kayak.co.in', 'kayak.co.jp',
  'kayak.co.kr', 'kayak.co.th', 'kayak.co.uk', 'kayak.co.ve', 'kayak.com.ar', 'kayak.com.au', 'kayak.com.br',
  'kayak.com.co', 'kayak.com.do', 'kayak.com.ec', 'kayak.com.gt', 'kayak.com.hk', 'kayak.com.hn', 'kayak.com.mx',
  'kayak.com.my', 'kayak.com.ni', 'kayak.com.pa', 'kayak.com.pe', 'kayak.com.ph', 'kayak.com.pr', 'kayak.com.py',
  'kayak.com.sv', 'kayak.com.tr', 'kayak.com.uy', 'kayak.de', 'kayak.dk', 'kayak.es', 'kayak.fr', 'kayak.ie',
  'kayak.it', 'kayak.nl', 'kayak.no', 'kayak.pl', 'kayak.pt', 'kayak.sa', 'kayak.se', 'kayak.sg',
];
