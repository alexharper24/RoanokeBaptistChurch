// What church staff can edit, described once.
//
// The editor builds its forms from this and the Worker checks every save against it, so a
// field cannot exist on one side and not the other. Plain data and one function, no imports,
// because it runs in the browser, in the Worker and in the tests.
//
// WHAT IS DELIBERATELY NOT HERE: What We Believe, The Gospel, and the Zelle address. Doctrine
// changes go through the pastor and the developer, and a changed giving address is the one edit
// a thief would want to make.

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const t = (key, label, max, more = {}) => ({ key, label, type: 'text', max, req: true, ...more });
const area = (key, label, max, more = {}) => ({ key, label, type: 'area', max, req: true, ...more });
const photo = (label, shape, more = {}) => ({ key: 'photo', label, type: 'photo', req: true, shape, ...more });

const banner = {
  key: 'banner', label: 'Verse banner', kind: 'fields', region: 'banner',
  fields: [
    t('label', 'Small line above', 40),
    t('heading', 'Heading', 50),
    area('verse', 'Verse', 400, { hint: 'Copy it exactly from the King James Bible, with its quotation marks.' }),
    t('ref', 'Reference', 40, { place: 'Galatians 5:1' }),
    photo('Banner photo', [{ label: 'Banner', ratio: 1.75 }]),
  ],
};
const ministryCard = [
  t('name', 'Name', 40),
  area('text', 'Description', 400, { req: false, hint: 'A sentence or two. Leave it blank if the list below says it all.' }),
  { key: 'points', label: 'List', type: 'lines', max: 90, most: 8, hint: 'One item on each line.' },
  photo('Photo', [{ label: 'Card', ratio: 4 / 3 }]),
  { key: 'whole', label: 'This is a logo or graphic, so show all of it', type: 'check' },
];

export const SECTIONS = {
  notice: {
    title: 'Notice', page: 'index.html', region: 'notice',
    blurb: 'A line across the top of every page, for a snow cancellation or a special service.',
    parts: [{
      key: 'bar', label: 'Notice', kind: 'fields', region: 'notice',
      fields: [
        { key: 'on', label: 'Show the notice', type: 'check' },
        area('text', 'What it says', 160, { req: false, place: 'No services tonight because of the snow.' }),
        { key: 'until', label: 'Last day to show it', type: 'date', hint: 'It comes down by itself after this day.' },
      ],
    }],
  },
  schedule: {
    title: 'Services and events', page: 'index.html', region: 'schedule',
    blurb: 'Service times show in the black strip, the weekly schedule, the foot of every page and Google. Change one here and it changes in all of them.',
    parts: [
      {
        key: 'services', label: 'Weekly services', kind: 'list', one: 'service', min: 1, most: 6, title: 'name', region: 'strip',
        fields: [
          t('name', 'Name', 32),
          t('strip', 'Name in the black strip', 24),
          { key: 'day', label: 'Day', type: 'select', options: DAYS, req: true },
          { key: 'start', label: 'Starts', type: 'time', req: true },
          { key: 'end', label: 'Ends, about', type: 'time', req: true, hint: 'Only Google sees this.' },
          area('detail', 'Description', 160),
        ],
      },
      {
        key: 'events', label: 'Regular events', kind: 'list', one: 'event', min: 0, most: 8, title: 'name', region: 'schedule',
        fields: [
          t('name', 'Name', 40),
          { key: 'day', label: 'Day', type: 'select', options: DAYS, req: true },
          t('when', 'Under the day', 5, { hint: 'Up to 5 letters, such as PM, 7 PM or MO. for monthly.' }),
          area('detail', 'Description', 160),
        ],
      },
    ],
  },
  home: {
    title: 'Home page', page: 'index.html', region: 'welcome',
    blurb: 'The headline, the welcome and the verse on the front page.',
    parts: [
      {
        key: 'hero', label: 'Top of the page', kind: 'fields', region: 'hero',
        fields: [t('title', 'Headline', 45), area('text', 'Words under it', 240)],
      },
      {
        key: 'welcome', label: 'Welcome', kind: 'fields', region: 'welcome',
        fields: [
          t('label', 'Small line above', 40),
          t('heading', 'Heading', 70),
          t('lead', 'First line', 120),
          area('text', 'Welcome words', 1200, { hint: 'Leave a blank line between paragraphs.' }),
          photo('Picture beside it', null, { hint: 'The yearly theme goes here. It shows whole, never cropped.' }),
        ],
      },
      banner,
    ],
  },
  church: {
    title: 'Pastor and staff', page: 'our-church.html', region: 'pastor',
    blurb: 'Who people will meet, on Our Church and at the top of the Torch.',
    parts: [
      {
        key: 'pastor', label: 'Pastor', kind: 'fields', region: 'pastor',
        fields: [
          t('heading', 'Heading', 50),
          t('role', 'Role', 60),
          area('text', 'About', 1200, { hint: 'Leave a blank line between paragraphs.' }),
          photo('Photo', null),
        ],
      },
      {
        key: 'staff', label: 'Staff', kind: 'list', one: 'person', min: 0, most: 12, title: 'name', sub: 'role', region: 'staff',
        fields: [t('name', 'Name', 50), t('role', 'Role', 60), area('text', 'About', 260), photo('Photo', [{ label: 'Card', ratio: 1 }])],
      },
      {
        key: 'torch', label: 'Faces on the Torch page', kind: 'list', one: 'face', min: 0, most: 8, title: 'name', sub: 'role',
        fields: [t('name', 'Name', 40), t('role', 'Role', 40), photo('Photo', [{ label: 'Torch', ratio: 1 }])],
      },
    ],
  },
  gallery: {
    title: 'Church photos', page: 'our-church.html', region: 'gallery',
    blurb: 'Life At Roanoke Baptist, on Our Church. The first photo runs the full width and the rest arrange themselves.',
    parts: [{
      key: 'photos', label: 'Photos', kind: 'list', one: 'photo', min: 1, most: 18, grid: true, title: 'photo', region: 'gallery',
      fields: [photo('Photo', [{ label: 'First', ratio: 12 / 5 }, { label: 'Others', ratio: 3 / 2 }])],
    }],
  },
  ministries: {
    title: 'Ministries', page: 'ministries.html', region: 'ministries',
    blurb: 'The cards on the Ministries page.',
    parts: [
      { key: 'intro', label: 'Opening line', kind: 'fields', region: 'ministries-intro', fields: [area('text', 'Opening line', 200)] },
      { key: 'cards', label: 'Ministries', kind: 'list', one: 'ministry', min: 1, most: 12, title: 'name', region: 'ministries', fields: ministryCard },
    ],
  },
  outreach: {
    title: 'Outreach', page: 'outreach.html', region: 'outreach',
    blurb: 'The cards and the verse on the Outreach page.',
    parts: [
      { key: 'intro', label: 'Opening line', kind: 'fields', region: 'outreach-intro', fields: [area('text', 'Opening line', 200)] },
      { key: 'cards', label: 'Outreach', kind: 'list', one: 'outreach card', min: 1, most: 9, title: 'name', region: 'outreach', fields: ministryCard },
      { ...banner, region: 'outreach-banner' },
    ],
  },
  visit: {
    title: 'Visit and contact', page: 'index.html', region: 'expect',
    blurb: 'What to expect, and how to reach the church. The phone, email and address change everywhere they appear.',
    parts: [
      {
        key: 'expect', label: 'What to expect', kind: 'list', one: 'item', fixed: true, min: 4, most: 4, title: 'label', region: 'expect',
        fields: [t('label', 'Heading', 40), area('text', 'Words', 180)],
      },
      {
        key: 'contact', label: 'Contact and location', kind: 'fields', region: 'contact',
        fields: [
          t('street', 'Street', 60), t('city', 'City', 40), t('state', 'State', 20),
          { key: 'zip', label: 'ZIP', type: 'text', max: 10, req: true, like: '^\\d{5}(-\\d{4})?$', say: 'five digits' },
          { key: 'phone', label: 'Phone', type: 'text', max: 20, req: true, like: '^\\(\\d{3}\\) \\d{3}-\\d{4}$', say: 'written like (260) 478-5500' },
          { key: 'email', label: 'Email', type: 'text', max: 80, req: true, like: '^[^\\s@<>"]+@[^\\s@<>"]+\\.[a-zA-Z]{2,}$', say: 'an email address' },
          { key: 'facebook', label: 'Facebook page', type: 'text', max: 120, req: true, like: '^https://(www\\.)?facebook\\.com/[^\\s<>"]+$', say: 'a link that starts with https://www.facebook.com/' },
        ],
      },
    ],
  },
};

export const isPhotoSrc = (s) => /^img\/[a-z0-9][a-z0-9-]*\.(jpg|png|webp)$/.test(s) || /^site\/[a-f0-9]{24}\.jpg$/.test(s);

// The house rule for visible words: no dash joining two clauses. A dash inside a range of
// numbers stays. Same rule as tidyCopy in worker/torch.js, kept line by line here so a blank
// line between paragraphs survives.
export function tidy(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n').split('\n').map((line) => line
    .replace(/(\S)\s*[\u2014\u2013]\s*(\S)/g, (m, a, b) => (/[\dm]/i.test(a) && /\d/.test(b) ? `${a}\u2013${b}` : `${a}${/[A-Z]/.test(b) ? '. ' : ', '}${b}`))
    .replace(/[ \t]{2,}/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function cleanField(f, raw, where, errors) {
  const bad = (m) => { errors.push(`${where}: ${m}`); };
  if (f.type === 'check') return raw === true;
  if (f.type === 'lines') {
    const list = (Array.isArray(raw) ? raw : String(raw ?? '').split('\n')).map((x) => tidy(x).replace(/\n/g, ' ')).filter(Boolean);
    if (list.length > f.most) bad(`${f.label} has room for ${f.most} lines.`);
    if (list.some((x) => x.length > f.max)) bad(`one line of ${f.label} is longer than ${f.max} letters.`);
    return list;
  }
  if (f.type === 'photo') {
    const p = raw && typeof raw === 'object' ? raw : null;
    if (!p || !p.src) { if (f.req) bad('add a photo.'); return null; }
    const w = Number(p.w); const h = Number(p.h);
    if (!isPhotoSrc(String(p.src)) || !(w > 0 && w < 10000 && h > 0 && h < 10000)) { bad('that photo did not come from this editor.'); return null; }
    const alt = tidy(p.alt).replace(/\n/g, ' ');
    if (!alt) bad('say what the photo shows, for people who cannot see it.');
    if (alt.length > 160) bad('the words describing the photo are longer than 160 letters.');
    const at = Array.isArray(p.at) && p.at.length === 2 && p.at.every((n) => Number.isFinite(n) && n >= 0 && n <= 100) ? p.at.map((n) => Math.round(n)) : null;
    return { src: String(p.src), w: Math.round(w), h: Math.round(h), alt, at };
  }
  const v = f.type === 'area' ? tidy(raw) : tidy(raw).replace(/\n/g, ' ');
  if (!v) { if (f.req) bad(`${f.label} is blank.`); return ''; }
  if (f.max && v.length > f.max) bad(`${f.label} is ${v.length} letters, and there is room for ${f.max}.`);
  if (f.options && !f.options.includes(v)) bad(`choose a ${f.label.toLowerCase()} from the list.`);
  if (f.type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) bad(`${f.label} needs a time.`);
  if (f.type === 'date' && (!/^\d{4}-\d\d-\d\d$/.test(v) || Number.isNaN(Date.parse(v)))) bad(`${f.label} needs a date.`);
  if (f.like && !new RegExp(f.like).test(v)) bad(`${f.label} needs to be ${f.say}.`);
  return v;
}

const fieldsOf = (part, raw, where, errors) => {
  const out = {};
  for (const f of part.fields) out[f.key] = cleanField(f, raw?.[f.key], where, errors);
  return out;
};

/** Check a whole section and hand back only what the site knows about. { doc, errors } */
export function clean(section, raw) {
  const def = SECTIONS[section];
  if (!def) return { doc: null, errors: ['There is no such part of the site.'] };
  const errors = [];
  const doc = {};
  for (const part of def.parts) {
    if (part.kind === 'fields') { doc[part.key] = fieldsOf(part, raw?.[part.key], part.label, errors); continue; }
    const list = Array.isArray(raw?.[part.key]) ? raw[part.key] : [];
    if (list.length < part.min) errors.push(`${part.label}: keep at least ${part.min}.`);
    if (list.length > part.most) errors.push(`${part.label}: there is room for ${part.most}.`);
    doc[part.key] = list.slice(0, part.most + 1).map((x, i) => fieldsOf(part, x, `${part.label}, ${(typeof x?.[part.title] === 'string' && x[part.title]) || `number ${i + 1}`}`, errors));
  }
  if (section === 'notice' && doc.bar.on) {
    if (!doc.bar.text) errors.push('Notice: write what it says, or turn it off.');
    if (!doc.bar.until) errors.push('Notice: choose the last day to show it.');
  }
  if (section === 'schedule') for (const s of doc.services) if (s.start && s.end && s.end <= s.start) errors.push(`${s.name}: it ends before it starts.`);
  if (section === 'ministries' || section === 'outreach') for (const c of doc.cards) if (!c.text && !c.points.length) errors.push(`${c.name || 'A card'}: add a description or a list.`);
  return { doc, errors };
}

/** Every photo a section uses. */
export function photosIn(value, out = []) {
  if (Array.isArray(value)) value.forEach((v) => photosIn(v, out));
  else if (value && typeof value === 'object') { if (typeof value.src === 'string') out.push(value.src); else Object.values(value).forEach((v) => photosIn(v, out)); }
  return out;
}

/** '19:00' to '7:00 PM'. */
export function clock(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
