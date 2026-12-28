// Turns the stored content into the pages.
//
// Every part of a page staff can edit sits between a pair of comments in the HTML file:
//
//     <!--cms:strip--> ... <!--/cms-->
//
// applyContent() swaps what is between them for markup made from the database. It is one pure
// function over a string, so the Worker, the tests and sync-fallback.mjs all run the same code.
// What sits in the file is the fallback. A part whose content is missing or whose renderer fails
// is left exactly as the file has it, so a page can never come out blank.

import { clock, DAYS } from '../admin/model.js';

const text = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s) => text(s).replace(/"/g, '&quot;');
const paras = (s, pad) => String(s || '').split(/\n{2,}/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
  .map((p) => `${pad}<p>${text(p)}</p>`).join('\n');

export const photoUrl = (src) => (src.startsWith('site/') ? `/api/site/photo/${src.slice(5)}` : src);
function img(p, cls, style = '') {
  const at = p.at ? `object-position:${p.at[0]}% ${p.at[1]}%;` : '';
  const st = at + style;
  return `<img${cls ? ` class="${cls}"` : ''} src="${attr(photoUrl(p.src))}" width="${p.w}" height="${p.h}" alt="${attr(p.alt)}"${st ? ` style="${st}"` : ''}>`;
}

/** Today at the church, as YYYY-MM-DD. */
export const churchDay = (now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Indiana/Indianapolis', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));

const badge = (day, under) => `<div class="day-badge"><div class="d">${day.slice(0, 3).toUpperCase()}</div><div class="t">${text(under)}</div></div>`;
const row = (day, under, name, words) => `          <div class="event-item">
            ${badge(day, under)}
            <div class="ev-body"><h4>${text(name)}</h4><p>${text(words)}</p></div>
          </div>`;

/** Opening hours for Google. Services that run into each other on one day are one stretch. */
export function hours(services) {
  const runs = [];
  for (const day of DAYS) {
    const list = services.filter((s) => s.day === day).sort((a, b) => (a.start < b.start ? -1 : 1));
    for (const s of list) {
      const last = runs[runs.length - 1];
      if (last && last.day === day && s.start <= last.closes) { if (s.end > last.closes) last.closes = s.end; } else runs.push({ day, opens: s.start, closes: s.end });
    }
  }
  return runs;
}

const cards = (list) => list.map((c) => `        <div class="min-card fade-up">
          ${img(c.photo, `min-photo${c.whole ? ' graphic' : ''}`)}
          <h3>${text(c.name)}</h3>
${[c.text && `          <p>${text(c.text.replace(/\s*\n\s*/g, ' '))}</p>`,
    c.points.length && `          <ul class="min-list">\n${c.points.map((p) => `            <li>${text(p)}</li>`).join('\n')}\n          </ul>`].filter(Boolean).join('\n')}
        </div>`).join('\n');

const banner = (b, style = '') => `<div class="focus-img">
          ${img(b.photo, 'focus-photo', style)}
        </div>
        <div class="focus-text">
          <span class="section-label">${text(b.label)}</span>
          <h3>${text(b.heading)}</h3>
          <p>${text(b.verse)}</p>
          <span class="ref">${text(b.ref)}</span>
        </div>`;

// Sizes come from the count, so a row is never left with a gap in it. The first photo runs the
// full width, then rows of two and three take whatever is left.
export function gallerySizes(n) {
  if (n <= 0) return [];
  let rest = n - 1;
  if (rest === 1) return ['wide', 'wide'];
  const pairs = rest % 3 === 0 ? 0 : rest % 3 === 2 ? 1 : 2;
  const out = ['wide'];
  for (let i = 0; i < pairs * 2; i += 1) out.push('big');
  rest -= pairs * 2;
  for (let i = 0; i < rest; i += 1) out.push('');
  return out;
}

const ICONS = [
  '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  '<rect x="1" y="3" width="15" height="13"/><path d="M16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
];
const PIN = '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>';
const PHONE = '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>';
const MAIL = '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 7l-10 6L2 7"/>';
const HOUSE = '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';
const visitRow = (icon, label, value) => `            <li>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${icon}</svg>
              <div><span class="ct-label">${text(label)}</span><span class="ct-val">${value}</span></div>
            </li>`;

const tel = (p) => p.replace(/\D/g, '');
const js = (s) => JSON.stringify(String(s)).replace(/</g, '\\u003c');
const USPS = { indiana: 'IN', ohio: 'OH', michigan: 'MI', illinois: 'IL', kentucky: 'KY' };

const REGIONS = {
  notice(d, x) {
    const n = d.notice.bar;
    if (!n.on || !n.text || !n.until || n.until < x.today) return '';
    return `<div class="site-notice" role="region" aria-label="Notice"><p>${text(n.text.replace(/\s*\n\s*/g, ' '))}</p></div>`;
  },
  hero: (d) => `<h1 class="hero-title">${text(d.home.hero.title)}</h1>
      <p>${text(d.home.hero.text.replace(/\s*\n\s*/g, ' '))}</p>`,
  strip: (d) => d.schedule.services.map((s) => `      <div class="svc"><span class="lbl">${text(s.strip)}</span><span class="time">${clock(s.start)}</span></div>`)
    .join('\n      <div class="divider"></div>\n').trim(),
  welcome(d) {
    const w = d.home.welcome;
    return `<div class="welcome-text fade-up">
        <span class="section-label">${text(w.label)}</span>
        <h2>${text(w.heading)}</h2>
        <p class="lead">${text(w.lead)}</p>
${paras(w.text, '        ')}
        <a class="btn btn-outline" href="beliefs.html">What We Believe</a>
      </div>
      <div class="fade-up">
        <div class="photo-frame">
          ${img({ ...w.photo, at: null }, '', 'width:100%;height:auto;display:block;')}
        </div>
      </div>`;
  },
  banner: (d) => banner(d.home.banner, 'object-fit:cover;padding:0;'),
  schedule(d) {
    const { services, events } = d.schedule;
    return `<div class="sched-grid" style="--rows:${Math.max(services.length, events.length) + 1}">
        <div class="fade-up">
          <h3 class="col-head">Weekly Services</h3>
${services.map((s) => row(s.day, clock(s.start).slice(-2), s.name, `${clock(s.start)}. ${s.detail}`)).join('\n')}
        </div>
        <div class="fade-up">
          <h3 class="col-head">Regular Events</h3>
${events.map((e) => row(e.day, e.when, e.name, e.detail)).join('\n')}
        </div>
      </div>`;
  },
  expect: (d) => d.visit.expect.map((e, i) => visitRow(ICONS[i], e.label, text(e.text))).join('\n').trim(),
  contact(d) {
    const c = d.visit.contact;
    const map = encodeURIComponent(`${c.street} ${c.city} ${c.state} ${c.zip}`).replace(/%20/g, '+');
    return [
      visitRow(PIN, 'Address', `${text(c.street)}<br>${text(`${c.city}, ${c.state} ${c.zip}`)}`),
      visitRow(PHONE, 'Phone', `<a href="tel:${tel(c.phone)}">${text(c.phone)}</a>`),
      visitRow(MAIL, 'Email', `<a href="mailto:${attr(c.email)}">${text(c.email)}</a>`),
      visitRow(HOUSE, 'Get Directions', `<a href="https://maps.google.com/?q=${attr(map)}" target="_blank" rel="noopener">Open in Google Maps</a>`),
    ].join('\n').trim();
  },
  pastor(d) {
    const p = d.church.pastor;
    return `<div class="section-header">
        <span class="section-label">Our Pastor</span>
        <h2><span class="underline">${text(p.heading)}</span></h2>
      </div>
      <div class="pastor-grid">
        <div class="pastor-photo fade-up">
          ${img({ ...p.photo, at: null }, 'pastor-pic')}
        </div>
        <div class="pastor-bio fade-up">
          <p class="role">${text(p.role)}</p>
${paras(p.text, '          ')}
        </div>
      </div>`;
  },
  staff(d) {
    const list = d.church.staff;
    if (!list.length) return '';
    // Four across, unless that would leave one person alone on a row.
    const three = [3, 5, 6, 9].includes(list.length);
    return `<div class="section-header" style="margin-top: 52px;">
        <span class="section-label">Our Staff</span>
        <h2><span class="underline">Meet Our Staff</span></h2>
      </div>
      <div class="staff-grid"${three ? ' style="--cols:3"' : ''}>
${list.map((s) => `        <div class="staff-card fade-up">
          ${img(s.photo, 'staff-photo')}
          <div class="staff-body"><h4>${text(s.name)}</h4><p class="role">${text(s.role)}</p><p>${text(s.text.replace(/\s*\n\s*/g, ' '))}</p></div>
        </div>`).join('\n')}
      </div>`;
  },
  gallery(d) {
    const list = d.gallery.photos;
    const size = gallerySizes(list.length);
    return list.map((g, i) => `        ${img(g.photo, `gallery-photo${size[i] ? ` ${size[i]}` : ''} fade-up`)}`).join('\n').trim();
  },
  'ministries-intro': (d) => text(d.ministries.intro.text),
  ministries: (d) => cards(d.ministries.cards).trim(),
  'outreach-intro': (d) => text(d.outreach.intro.text),
  outreach: (d) => cards(d.outreach.cards).trim(),
  'outreach-banner': (d) => banner(d.outreach.banner),
  'gospel-contact': (d) => `<a class="btn btn-white" href="tel:${tel(d.visit.contact.phone)}">Call ${text(d.visit.contact.phone)}</a>
        <a class="btn btn-gold" href="mailto:${attr(d.visit.contact.email)}">Email Us</a>`,
  'foot-social': (d) => `<a href="${attr(d.visit.contact.facebook)}" rel="noopener">Find us on Facebook</a>`,
  'foot-times': (d) => `${d.schedule.services.map((s) => `          <li>${text(s.name)}: ${clock(s.start)}</li>`).join('\n').trim()}
          <li style="margin-top:10px;"><a href="tel:${tel(d.visit.contact.phone)}">${text(d.visit.contact.phone)}</a></li>`,
  'foot-address': (d, x) => `${text(`${d.visit.contact.street}, ${d.visit.contact.city}, ${d.visit.contact.state} ${d.visit.contact.zip}`)} &middot; Copyright &copy; ${x.today.slice(0, 4)}`,
  // The home page's descriptions for Google and for shared links name the main service time.
  'worship-time'(d, x, inner) {
    const main = d.schedule.services.filter((s) => s.day === 'Sunday' && s.start < '12:30').sort((a, b) => (a.start < b.start ? 1 : -1))[0] || d.schedule.services[0];
    return inner.replace(/worship at \d{1,2}:\d\d [AP]M/, `worship at ${clock(main.start)}`);
  },
  jsonld(d) {
    const c = d.visit.contact;
    return `<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Church",
  "name": "Roanoke Baptist Church",
  "alternateName": "The Church That Ministers",
  "description": "Independent, King James Bible Baptist church in Roanoke, Indiana, ministering in Northeast Indiana since 1968.",
  "url": "https://roanokebaptistonline.com/",
  "logo": "https://roanokebaptistonline.com/img/roanoke-baptist-church-logo.png",
  "image": "https://roanokebaptistonline.com/img/church-exterior-front.jpg",
  "telephone": ${js(`+1-${c.phone.replace(/[()]/g, '').replace(' ', '-')}`)},
  "email": ${js(c.email)},
  "foundingDate": "1968",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": ${js(c.street)},
    "addressLocality": ${js(c.city)},
    "addressRegion": ${js(USPS[c.state.toLowerCase()] || c.state)},
    "postalCode": ${js(c.zip)},
    "addressCountry": "US"
  },
  "areaServed": "Roanoke, Indiana and Northeast Indiana",
  "sameAs": [${js(c.facebook)}],
  "openingHoursSpecification": [
${hours(d.schedule.services).map((h) => `    { "@type": "OpeningHoursSpecification", "dayOfWeek": "${h.day}", "opens": "${h.opens}", "closes": "${h.closes}" }`).join(',\n')}
  ]
}
</script>`;
  },
};
export const REGION_NAMES = Object.keys(REGIONS);

const MARK = /<!--cms:([a-z-]+)-->([\s\S]*?)<!--\/cms-->/g;

/** Fill a page's marked parts. { html, filled, kept } where kept are the parts left as the file has them. */
export function applyContent(html, docs, { today = churchDay() } = {}) {
  const filled = []; const kept = [];
  const out = html.replace(MARK, (whole, name, inner) => {
    try {
      const made = REGIONS[name](docs, { today }, inner);
      if (typeof made !== 'string' || /undefined|\[object/.test(made)) throw new Error('came out incomplete');
      filled.push(name);
      return `<!--cms:${name}-->${made}<!--/cms-->`;
    } catch (e) {
      kept.push(name);
      return whole;
    }
  });
  return { html: out, filled, kept };
}
