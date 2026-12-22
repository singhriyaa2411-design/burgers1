/* BURGERS & BITES: site configuration. Edit this file only.
   Everything marked PLACEHOLDER is sample text, not a real business detail.
   When you have the real details, fill them in and set placeholder:false to hide the "Placeholder" tags.
   NEVER put secret API keys in this file: it is public. Secrets belong on a server (see README-INTEGRATIONS.md). */
window.BB_CONFIG = {
  whatsapp: '',               // e.g. '919876543210' (country code, no +). Empty = WhatsApp buttons open the contact form instead
  chatEndpoint: '',           // optional: URL of YOUR backend that calls an LLM API and returns { reply: "..." }. Empty = built-in on-device assistant
  business: {
    placeholder: true,        // true = show "Placeholder" tags next to the details below
    email:   'hello@burgersandbites.example',
    phone:   '+91 00000 00000',
    address: ['Shop No. 00, Sample Road', 'Near City Centre, Raipur', 'Chhattisgarh 492001'],
    mapQuery: 'Raipur, Chhattisgarh',            // used for the Google Maps link and embed
    instagram: 'https://www.instagram.com/',     // replace with your profile URL
    facebook:  'https://www.facebook.com/',      // replace with your page URL
    hours: { open: '11:00', close: '23:00', days: 'Every day' },   // 24h format; used for the open/closed badge
  },
  pricing: { gstRate: 0.05, deliveryFee: 40, freeDeliveryOver: 499, minOrder: 0 },
  admin: { demoEmail: 'admin@burgersandbites.demo', demoPassword: 'Admin@123' }   // DEMO ONLY: real admin login needs a server
};
