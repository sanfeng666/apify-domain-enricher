const TECH_SIGNATURES = [
  // E-commerce
  { name: "Shopify", category: "E-commerce", headers: { "x-shopify-stage": /.+/, "x-shopid": /.+/ }, html: /cdn\.shopify\.com|Shopify\.theme|myshopify\.com/i },
  { name: "Shopify Plus", category: "E-commerce", html: /Shopify\.Checkout\.isPlus|shopify-checkout-api-token/i },
  { name: "WooCommerce", category: "E-commerce", html: /woocommerce|wc-block|\/wp-content\/plugins\/woocommerce/i },
  { name: "Magento / Adobe Commerce", category: "E-commerce", headers: { "x-magento-vary": /.+/ }, html: /Mage\.Cookies|\/static\/version\d+\/frontend\/|requirejs\/require\.js.*magento/i },
  { name: "BigCommerce", category: "E-commerce", headers: { "x-bc-storefront-type": /.+/ }, html: /cdn11\.bigcommerce\.com|bigcommerce\.com\/s-/i },
  { name: "PrestaShop", category: "E-commerce", html: /prestashop|content="PrestaShop"/i },
  { name: "Squarespace Commerce", category: "E-commerce", html: /static1\.squarespace\.com.*commerce|Squarespace\.Commerce/i },
  { name: "Stripe", category: "Payments", html: /js\.stripe\.com|stripe\.com\/v3/i },
  { name: "PayPal", category: "Payments", html: /paypalobjects\.com|paypal\.com\/sdk\/js/i },
  { name: "Klarna", category: "Payments", html: /x\.klarnacdn\.net|klarna-placement/i },
  { name: "Shop Pay", category: "Payments", html: /shop\.app\/pay|shopify-payment-button/i },
  { name: "Paddle", category: "Payments", html: /cdn\.paddle\.com/i },
  { name: "Lemon Squeezy", category: "Payments", html: /assets\.lemonsqueezy\.com/i },

  // CMS & Site Builders
  { name: "WordPress", category: "CMS", headers: { "x-pingback": /xmlrpc\.php/i }, html: /\/wp-content\/|\/wp-includes\/|<meta[^>]+name=["']generator["'][^>]+WordPress/i },
  { name: "Webflow", category: "CMS", html: /website-files\.com|data-wf-site=|content="Webflow"/i },
  { name: "Framer", category: "CMS", html: /framerusercontent\.com|<meta[^>]+name=["']generator["'][^>]+Framer/i },
  { name: "Wix", category: "CMS", headers: { "x-wix-request-id": /.+/ }, html: /static\.wixstatic\.com|wix-thunderbolt/i },
  { name: "Squarespace", category: "CMS", headers: { server: /squarespace/i }, html: /static1\.squarespace\.com|squarespace\.com/i },
  { name: "Ghost", category: "CMS", headers: { "x-ghost-cache-status": /.+/ }, html: /<meta[^>]+name=["']generator["'][^>]+Ghost/i },
  { name: "HubSpot CMS", category: "CMS", headers: { "x-hs-content-group-id": /.+/, "x-powered-by": /hubspot/i }, html: /hs-scripts\.com|hubspotusercontent/i },
  { name: "Drupal", category: "CMS", headers: { "x-drupal-cache": /.+/, "x-generator": /drupal/i }, html: /Drupal\.settings|\/sites\/default\/files\//i },
  { name: "Contentful", category: "CMS", html: /images\.ctfassets\.net|cdn\.contentful\.com/i },
  { name: "Sanity", category: "CMS", html: /cdn\.sanity\.io/i },
  { name: "Docusaurus", category: "CMS", html: /<meta[^>]+name=["']generator["'][^>]+Docusaurus/i },
  { name: "Mintlify", category: "CMS", html: /mintlify\.com|mintcdn\.com/i },
  { name: "Substack", category: "CMS", html: /substackcdn\.com|substack-post-media/i },

  // Frontend Frameworks
  { name: "Next.js", category: "Frontend", headers: { "x-powered-by": /next\.js/i, "x-nextjs-cache": /.+/ }, html: /\/_next\/static\/|__NEXT_DATA__/i },
  { name: "Nuxt.js", category: "Frontend", html: /\/_nuxt\/|__NUXT__/i },
  { name: "Astro", category: "Frontend", html: /<meta[^>]+name=["']generator["'][^>]+Astro|astro-island/i },
  { name: "Gatsby", category: "Frontend", html: /<meta[^>]+name=["']generator["'][^>]+Gatsby|___gatsby/i },
  { name: "Remix", category: "Frontend", html: /__remixContext|__remixManifest/i },
  { name: "Svelte / SvelteKit", category: "Frontend", html: /__sveltekit|svelte-[a-z0-9]{5,}/i },
  { name: "React", category: "Frontend", html: /data-reactroot|react-dom|__REACT_DEVTOOLS/i },
  { name: "Vue.js", category: "Frontend", html: /data-v-[0-9a-f]{6,}|vue\.runtime|vue\.global/i },
  { name: "Angular", category: "Frontend", html: /ng-version=["']\d+|_ngcontent-/i },
  { name: "Tailwind CSS", category: "Frontend", html: /tailwindcss|--tw-ring-inset|--tw-translate-x/i },
  { name: "Bootstrap", category: "Frontend", html: /bootstrap\.min\.(css|js)|cdn\.jsdelivr\.net\/npm\/bootstrap/i },
  { name: "jQuery", category: "Frontend", html: /jquery[\.-]\d+\.\d+|jquery\.min\.js/i },

  // Analytics & Product Telemetry
  { name: "Google Analytics 4", category: "Analytics", html: /googletagmanager\.com\/gtag\/js\?id=G-|gtag\(['"]config['"],\s*['"]G-/i },
  { name: "Google Tag Manager", category: "Analytics", html: /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{5,}/i },
  { name: "PostHog", category: "Analytics", html: /us\.i\.posthog\.com|eu\.i\.posthog\.com|app\.posthog\.com|posthog-js/i },
  { name: "Plausible", category: "Analytics", html: /plausible\.io\/js\//i },
  { name: "Mixpanel", category: "Analytics", html: /cdn\.mxpnl\.com|mixpanel\.init/i },
  { name: "Amplitude", category: "Analytics", html: /cdn\.amplitude\.com|amplitude\.getInstance/i },
  { name: "Segment", category: "Analytics", html: /cdn\.segment\.com\/analytics\.js/i },
  { name: "Hotjar", category: "Analytics", html: /static\.hotjar\.com/i },
  { name: "Microsoft Clarity", category: "Analytics", html: /clarity\.ms\/tag\//i },
  { name: "FullStory", category: "Analytics", html: /fullstory\.com\/s\/fs\.js/i },
  { name: "Heap", category: "Analytics", html: /cdn\.heapanalytics\.com/i },
  { name: "Matomo", category: "Analytics", html: /matomo\.js|piwik\.js/i },
  { name: "Fathom Analytics", category: "Analytics", html: /cdn\.usefathom\.com/i },
  { name: "Datadog RUM", category: "Analytics", html: /datadoghq-browser-agent\.com/i },
  { name: "Sentry", category: "Analytics", html: /browser\.sentry-cdn\.com|sentry\.io\/api\//i },

  // Ads & Attribution Pixels
  { name: "Meta Pixel", category: "Ads & Pixels", html: /connect\.facebook\.net\/.*\/fbevents\.js|fbq\(['"]init['"]/i },
  { name: "Google Ads", category: "Ads & Pixels", html: /googleadservices\.com\/pagead|gtag\(['"]config['"],\s*['"]AW-/i },
  { name: "LinkedIn Insight Tag", category: "Ads & Pixels", html: /snap\.licdn\.com\/li\.lms-analytics|_linkedin_partner_id/i },
  { name: "TikTok Pixel", category: "Ads & Pixels", html: /analytics\.tiktok\.com\/i18n\/pixel/i },
  { name: "X / Twitter Pixel", category: "Ads & Pixels", html: /static\.ads-twitter\.com\/uwt\.js/i },
  { name: "Reddit Pixel", category: "Ads & Pixels", html: /redditstatic\.com\/ads\/pixel\.js/i },
  { name: "Pinterest Tag", category: "Ads & Pixels", html: /s\.pinimg\.com\/ct\/core\.js/i },
  { name: "Bing UET", category: "Ads & Pixels", html: /bat\.bing\.com\/bat\.js/i },

  // CRM & Marketing Automation
  { name: "HubSpot", category: "CRM & Marketing", html: /js\.hs-scripts\.com|js\.hsforms\.net|js\.hs-analytics\.net/i },
  { name: "Salesforce / Pardot", category: "CRM & Marketing", html: /pi\.pardot\.com|force\.com\/embeddedservice/i },
  { name: "Marketo", category: "CRM & Marketing", html: /munchkin\.marketo\.net|mktoForms2/i },
  { name: "Klaviyo", category: "CRM & Marketing", html: /static\.klaviyo\.com\/onsite\/js/i },
  { name: "Mailchimp", category: "CRM & Marketing", html: /chimpstatic\.com|list-manage\.com\/subscribe/i },
  { name: "ActiveCampaign", category: "CRM & Marketing", html: /diffuser-cdn\.app-us1\.com|trackcmp\.net/i },
  { name: "Customer.io", category: "CRM & Marketing", html: /assets\.customer\.io\/assets\/track/i },
  { name: "ConvertKit / Kit", category: "CRM & Marketing", html: /f\.convertkit\.com|ck\.page/i },
  { name: "Brevo", category: "CRM & Marketing", html: /sibautomation\.com|brevo\.com/i },
  { name: "Beehiiv", category: "CRM & Marketing", html: /embeds\.beehiiv\.com|beehiiv\.com/i },
  { name: "Clearbit / Breeze", category: "CRM & Marketing", html: /tag\.clearbitscripts\.com|reveal\.clearbit\.com/i },
  { name: "6sense", category: "CRM & Marketing", html: /j\.6sc\.co/i },

  // Live Chat & Customer Support
  { name: "Intercom", category: "Chat & Support", html: /widget\.intercom\.io|intercomcdn\.com/i },
  { name: "Zendesk", category: "Chat & Support", html: /static\.zdassets\.com|zopim\.com/i },
  { name: "Drift", category: "Chat & Support", html: /js\.driftt\.com/i },
  { name: "Crisp", category: "Chat & Support", html: /client\.crisp\.chat/i },
  { name: "Freshdesk / Freshchat", category: "Chat & Support", html: /wchat\.freshchat\.com|widget\.freshworks\.com/i },
  { name: "Tidio", category: "Chat & Support", html: /code\.tidio\.co/i },
  { name: "LiveChat", category: "Chat & Support", html: /cdn\.livechatinc\.com/i },
  { name: "Help Scout", category: "Chat & Support", html: /beacon-v2\.helpscout\.net/i },
  { name: "Tawk.to", category: "Chat & Support", html: /embed\.tawk\.to/i },
  { name: "Front Chat", category: "Chat & Support", html: /chat-assets\.frontapp\.com/i },

  // CDN & Hosting
  { name: "Cloudflare", category: "CDN & Hosting", headers: { "cf-ray": /.+/, server: /cloudflare/i } },
  { name: "Vercel", category: "CDN & Hosting", headers: { "x-vercel-id": /.+/, server: /vercel/i } },
  { name: "Netlify", category: "CDN & Hosting", headers: { "x-nf-request-id": /.+/, server: /netlify/i } },
  { name: "AWS CloudFront", category: "CDN & Hosting", headers: { "x-amz-cf-id": /.+/, via: /cloudfront/i } },
  { name: "Fastly", category: "CDN & Hosting", headers: { "x-fastly-request-id": /.+/, "x-served-by": /cache-/i } },
  { name: "Akamai", category: "CDN & Hosting", headers: { "x-akamai-transformed": /.+/, server: /akamai/i } },
  { name: "BunnyCDN", category: "CDN & Hosting", headers: { server: /bunnycdn/i } },
  { name: "GitHub Pages", category: "CDN & Hosting", headers: { "x-github-request-id": /.+/, server: /github\.com/i } },
  { name: "Fly.io", category: "CDN & Hosting", headers: { "fly-request-id": /.+/, server: /fly\//i } },
  { name: "Render", category: "CDN & Hosting", headers: { "x-render-origin-server": /.+/ } },
  { name: "WP Engine", category: "CDN & Hosting", headers: { "x-powered-by": /wp engine/i, "wpe-backend": /.+/ } },
  { name: "Kinsta", category: "CDN & Hosting", headers: { "x-kinsta-cache": /.+/ } },
  { name: "Nginx", category: "CDN & Hosting", headers: { server: /nginx/i } },
  { name: "Apache", category: "CDN & Hosting", headers: { server: /apache/i } },

  // Security, Forms & Scheduling
  { name: "Google reCAPTCHA", category: "Security", html: /google\.com\/recaptcha|gstatic\.com\/recaptcha/i },
  { name: "Cloudflare Turnstile", category: "Security", html: /challenges\.cloudflare\.com\/turnstile/i },
  { name: "hCaptcha", category: "Security", html: /js\.hcaptcha\.com/i },
  { name: "OneTrust", category: "Compliance", html: /cdn\.cookielaw\.org|onetrust\.com/i },
  { name: "Cookiebot", category: "Compliance", html: /consent\.cookiebot\.com/i },
  { name: "Calendly", category: "Scheduling & Forms", html: /assets\.calendly\.com|calendly\.com\//i },
  { name: "Cal.com", category: "Scheduling & Forms", html: /app\.cal\.com\/embed|cal\.com\//i },
  { name: "Typeform", category: "Scheduling & Forms", html: /embed\.typeform\.com/i },
  { name: "Tally", category: "Scheduling & Forms", html: /tally\.so\/widgets\/embed/i },
  { name: "Chili Piper", category: "Scheduling & Forms", html: /js\.chilipiper\.com/i },
];

export function detectTechStack(pages, dnsSaasSignals = []) {
  const detected = new Map(); // name -> { name, category, evidence }

  const record = (name, category, evidence) => {
    if (!detected.has(name)) {
      detected.set(name, { name, category, evidence });
    }
  };

  for (const page of pages) {
    const headers = page.headers || {};
    const html = page.html || "";
    const cookies = (page.setCookies || []).join("; ");

    for (const sig of TECH_SIGNATURES) {
      if (detected.has(sig.name)) continue;

      if (sig.headers) {
        let matched = false;
        for (const [hKey, hRe] of Object.entries(sig.headers)) {
          const val = headers[hKey.toLowerCase()];
          if (val && hRe.test(val)) {
            record(sig.name, sig.category, `header:${hKey}`);
            matched = true;
            break;
          }
        }
        if (matched) continue;
      }

      if (sig.cookie && cookies && sig.cookie.test(cookies)) {
        record(sig.name, sig.category, "cookie");
        continue;
      }

      if (sig.html && html && sig.html.test(html)) {
        record(sig.name, sig.category, "html");
      }
    }
  }

  for (const s of dnsSaasSignals || []) {
    record(s.name, s.category, s.evidence || "dns_txt");
  }

  const all = Array.from(detected.values());
  const byCategory = (cat) => all.filter((t) => t.category === cat).map((t) => t.name);

  return {
    cms: byCategory("CMS")[0] || null,
    ecommerce: byCategory("E-commerce")[0] || null,
    cdnHosting: byCategory("CDN & Hosting"),
    frontend: byCategory("Frontend"),
    analytics: byCategory("Analytics"),
    crmMarketing: byCategory("CRM & Marketing"),
    chatSupport: byCategory("Chat & Support"),
    payments: byCategory("Payments"),
    adsPixels: byCategory("Ads & Pixels"),
    technologies: all.map((t) => t.name),
    technologiesDetailed: all,
  };
}
