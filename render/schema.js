// ============================================================
// KARINE S. MATTHEWS — STRUCTURED DATA (JSON-LD)
// One @graph per page, its nodes linked by @id. Pure, like the templates.
//
// ⚠️ Rules: suburb only, never a street address. No reviews or ratings (Google gives
// none for a business's own site). No opening hours until Karine confirms them. No
// products until she confirms stock. Nothing that is not also on the page.
// ============================================================

const at = (content, hash) => ({ '@id': content.schema.url + hash });
const businessRef = (content) => ({ '@type': 'LocalBusiness', ...at(content, '#business') });
const sameAs = (content) => content.socials.map(s => s.url).filter(u => u && !/CONFIRM/.test(u));

function business(content) {
  const prices = content.services.flatMap(s => (s.options || []).map(o => o.price));
  return {
    ...content.schema,
    ...at(content, '#business'),
    // Hers to change in the dashboard, so it is read from there and never typed twice.
    telephone: String(content.brand.phoneHref).replace(/^tel:/, ''),
    ...(prices.length ? { priceRange: `$${Math.min(...prices)}-$${Math.max(...prices)} AUD` } : {}),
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
  return {
    '@type': 'Person',
    ...at(content, '#karine'),
    name: content.brand.name,
    jobTitle: 'Psychic Medium and Reiki Healer',
    url: content.schema.url,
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
    ...(s.options && s.options.length ? {
      offers: s.options.map(o => ({ '@type': 'Offer', name: o.label, price: o.price, priceCurrency: 'AUD' }))
    } : {})
  };
}

// Only ever given the questions that are visible on that page.
export function faqNode(content, pageUrl, list) {
  return {
    '@type': 'FAQPage',
    '@id': `${pageUrl}#faq`,
    isPartOf: at(content, '#website'),
    mainEntity: list.map(f => ({
      '@type': 'Question', name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a }
    }))
  };
}

export function graph(content, ...nodes) {
  return { '@context': 'https://schema.org', '@graph': [business(content), website(content), ...nodes] };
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
