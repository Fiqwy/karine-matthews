// ============================================================
// KARINE S. MATTHEWS — STRUCTURED DATA (JSON-LD)
// One @graph per page, its nodes linked by @id. Pure, like the templates.
//
// ⚠️ Rules: suburb only, never a street address. No reviews or ratings (Google gives
// none for a business's own site). No opening hours until Karine confirms them. No
// products until she confirms stock. Nothing that is not also on the page, or on /areas/.
// ============================================================
import { DRIVES } from './drives.js';
import { answered, priced } from './home.js';

const at = (content, hash) => ({ '@id': content.schema.url + hash });
const businessRef = (content) => ({ '@type': 'LocalBusiness', ...at(content, '#business') });
const sameAs = (content) => content.socials.map(s => s.url).filter(u => u && !/CONFIRM/.test(u) && /^https?:/i.test(u));

// `offers` are the ids of the services described on the same page.
function business(content, offers = []) {
  const prices = content.services.flatMap(s => (s.options || []).map(o => Number(o.price)).filter(priced));
  return {
    ...content.schema,
    ...at(content, '#business'),
    // The suburbs people drive in from, as listed on /areas/. Not Brisbane: that is too far to
    // call her area. The services say for themselves what is in person and what is online.
    areaServed: content.schema.areaServed.concat(DRIVES.filter(d => d.suburb !== 'Brisbane city').map(d => (
      { '@type': 'Place', name: d.suburb, containedInPlace: { '@type': 'State', name: 'Queensland' } }))),
    // Hers to change in the dashboard, so it is read from there and never typed twice.
    ...(/^tel:/.test(content.brand.phoneHref) ? { telephone: String(content.brand.phoneHref).replace(/^tel:/, '') } : {}),
    ...(prices.length ? { priceRange: `$${Math.min(...prices)}-$${Math.max(...prices)} AUD` } : {}),
    ...(offers.length ? { makesOffer: offers.map(id => ({ '@type': 'Offer', itemOffered: { '@id': id } })) } : {}),
    sameAs: sameAs(content).concat(content.schema.sameAs || [])
  };
}

function website(content) {
  return {
    '@type': 'WebSite',
    ...at(content, '#website'),
    url: content.schema.url,
    name: content.brand.name,
    inLanguage: 'en-AU',
    publisher: at(content, '#business')
  };
}

function person(content) {
  const a = content.about;
  // Her own words about her work: the paragraph after her hello. The photo is the one on the page.
  const words = String(a.bio || '').split(/\n{2,}/).map(t => t.trim()).filter(Boolean);
  const photo = String(a.photo || '').trim();
  return {
    '@type': 'Person',
    ...at(content, '#karine'),
    name: content.brand.name,
    jobTitle: 'Psychic Medium and Reiki Healer',
    url: content.schema.url,
    ...(words.length ? { description: words[1] || words[0] } : {}),
    ...(photo ? { image: /^https?:/.test(photo) ? photo : content.schema.url + encodeURI(photo) } : {}),
    worksFor: businessRef(content),
    sameAs: sameAs(content)
  };
}

export function serviceNode(content, s) {
  const b = content.brand;
  // Where a service is offered comes from its own `formats` in content.js, so Reiki is
  // never described to search engines as online. The place names stay hers to edit.
  const offered = (format) => !s.formats || s.formats.includes(format);
  return {
    '@type': 'Service',
    ...at(content, `#service-${s.id}`),
    serviceType: s.name,
    name: s.name,
    description: s.blurb,
    provider: businessRef(content),
    areaServed: [
      ...(offered('in-person') ? [{ '@type': 'Place', name: b.servesInPerson }] : []),
      ...(offered('online') ? [{ '@type': 'Place', name: b.servesOnline }] : [])
    ],
    ...((s.options || []).some(o => priced(o.price)) ? {
      offers: s.options.filter(o => priced(o.price)).map(o => ({ '@type': 'Offer', name: o.label, price: o.price, priceCurrency: 'AUD' }))
    } : {})
  };
}

// Only ever given the questions that are visible on that page.
export function faqNode(content, pageUrl, list) {
  return {
    '@type': 'FAQPage',
    '@id': `${pageUrl}#faq`,
    isPartOf: at(content, '#website'),
    mainEntity: answered(list).map(f => ({
      '@type': 'Question', name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a }
    }))
  };
}

export function graph(content, ...nodes) {
  const offers = nodes.filter(n => n['@type'] === 'Service').map(n => n['@id']);
  return { '@context': 'https://schema.org', '@graph': [business(content, offers), website(content), ...nodes] };
}

// A page from _pages/. `service` is what its front matter says: a service id from
// content.js, `online` (readings, by video) or `parties` (no price: Karine quotes each one).
export function pageGraph(content, { url, h1, trail, description, summary, service, article, about, dates, faq }) {
  const nodes = [{
    '@type': about ? 'AboutPage' : 'WebPage', '@id': url, url, name: h1, description, inLanguage: 'en-AU',
    isPartOf: at(content, '#website'), about: at(content, '#business'), ...(about ? { mainEntity: at(content, '#karine') } : {}), breadcrumb: { '@id': `${url}#breadcrumb` }
  }, {
    '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`,
    itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: content.schema.url + t.path }))
  }];
  const own = { description: summary, url };
  if (service === 'parties') {
    const party = content.gatherings.items.find(i => i.id === 'parties');
    if (party) nodes.push({ '@type': 'Service', ...at(content, '#service-parties'), name: party.title, provider: businessRef(content), ...own });
  } else if (service === 'online') {
    const s = content.services.find(x => x.id === 'readings');
    if (s) nodes.push({
      ...serviceNode(content, { ...s, formats: ['online'] }), ...at(content, '#service-readings-online'), ...own,
      availableChannel: { '@type': 'ServiceChannel', name: content.booking.platforms.join(', '), serviceUrl: url }
    });
  } else if (service) {
    // A service she no longer offers is not described. The page itself still builds.
    const s = content.services.find(x => x.id === service);
    if (s) nodes.push({ ...serviceNode(content, s), ...own });
  }
  if (about || article) nodes.push(person(content));
  if (article) {
    nodes.push({
      '@type': 'Article', '@id': `${url}#article`, headline: h1, description, image: content.schema.image, inLanguage: 'en-AU',
      author: at(content, '#karine'), publisher: at(content, '#business'), mainEntityOfPage: { '@id': url },
      ...(dates.published ? { datePublished: dates.published } : {}), ...(dates.changed ? { dateModified: dates.changed } : {})
    });
  }
  if (faq.length) nodes.push(faqNode(content, url, faq));
  return graph(content, ...nodes);
}

export function homeGraph(content) {
  return graph(content, person(content), ...content.services.map(s => serviceNode(content, s)),
    faqNode(content, content.schema.url, content.faq));
}

export function legalGraph(content, doc) {
  const url = content.schema.url + doc.slug;
  return graph(content, {
    '@type': 'WebPage', '@id': url, url, name: doc.title, description: doc.metaDescription,
    inLanguage: 'en-AU', isPartOf: at(content, '#website'), about: at(content, '#business')
  });
}

// `<` is escaped so nothing in the copy can ever close the script tag it sits in.
export function jsonLd(data) {
  return JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
}
