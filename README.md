# GodaamPe website

The public website for **godaampe.com** and **godaampe.in** has five pages styled like the WinUI 3 app.

_Last updated: 2 January 2027._

| Address | Page | What's on it |
|---|---|---|
| `/` | [index.html](index.html) | How GodaamPe facilitates trade partnerships, with 15 feature cards and four MSME scenarios |
| `/about` | [about/index.html](about/index.html) | What GodaamPe is, the three portals and what you need to run it |
| `/downloads` | [downloads/index.html](downloads/index.html) | Microsoft Store, Google Play placeholder for Android, and web availability |
| `/support` | [support/index.html](support/index.html) | Support email, phone, WhatsApp and hours; what to include; exporting or deleting your data; the app's FAQs |
| `/privacy` | [privacy/index.html](privacy/index.html) | The privacy policy the app shows before registering, word for word, and the app's On This PC notes |

It is plain HTML and one stylesheet. There is no build step, no JavaScript (the web dialog uses an HTML popover and the Android notice uses CSS `:target`), no cookies, no web fonts and nothing loaded from another site, so the pages themselves collect nothing (the host may still keep its own access logs).

```
website/
├── index.html              /            public homepage
├── about/index.html        /about
├── downloads/index.html    /downloads
├── support/index.html      /support
├── privacy/index.html      /privacy     (its policy text is generated: see below)
├── privacy-policy/index.html            opens /privacy: the address the app links to today
├── assets/
│   ├── site.css            every style, for all pages
│   ├── godaampe-logo.svg       the app's GodaamPeLogo.svg (wordmark and tagline)
│   ├── godaampe-logo-dark.svg  the same with a light tagline, for dark theme
│   ├── godaampe-mark.svg       the round crate mark (godaampe-g-2b-crate-round-120.svg): footer and tab icon
│   └── microsoft-store.svg     the Microsoft Store icon, on the downloads page's Microsoft Store button
├── favicon.ico             the app's AppIcon.ico
├── robots.txt, sitemap.xml
└── build_privacy.py        copies the privacy policy from the app into privacy/index.html
```

## Look and feel

The purple heading bar stays in place while three cards explain how GodaamPe facilitates trade partnerships. The first three cover connecting retailers, shared catalogues and order processing. One card slides up every six seconds. All 15 repeat after 90 seconds. Use **Pause** or **Browse all 15** to read at your own pace. Hovering over the list or giving it keyboard focus also pauses the loop. With reduced motion enabled, the list is scrollable from the start.

Keep the cards in reading order in `index.html`, with `--slot` values from 1 to 15. If the count changes, update the timing of `trade-loop` in `assets/site.css`, the controls and the tests together.

The four MSME scenarios rotate independently. Each heading and its three cards stay together for 20 seconds. The 80-second loop covers hardware orders, food distribution, textile pricing and festive gift boxes. Hover over the scenario or use keyboard focus to hold it in place. With reduced motion enabled, all four examples appear in reading order.

All five pages use the same Segoe UI Variable typography in `assets/site.css`. Page titles scale from 28 to 36 px. Section and card titles use 18 px, body text 14 px and captions 12 px. The navigation, Mica-like background and rounded controls follow the app’s WinUI 3 styling.

- **Light and dark** follow the visitor's system theme, as the app follows Windows.
- **Accent:** GodaamPe green (`#518059`) with purple download and web actions. Links, pills and buttons fill with the app's own accent hover. To change the accent, edit the `--accent-*` values in both themes at the top of `site.css`.
- **High contrast:** in Windows' contrast themes the pages use the system colours, with visible edges.

## Preview

The pages link to `/assets/…` from the site's root, so serve the folder rather than opening the files directly:

```powershell
cd website
python -m http.server 8080
```

Then open <http://localhost:8080/>.

## Publish

Upload the folder's contents (exclude `README.md`, `build_privacy.py`, `tests/` and Git metadata) to the root of any static host: Azure Static Web Apps, Amazon S3 with CloudFront, GitHub Pages, Netlify, Cloudflare Pages, or an IIS, nginx or Apache folder. Each page is a folder with an `index.html`, so `/about`, `/downloads`, `/support` and `/privacy` work on all of them.

- **One address for both domains.** Every page's canonical link is `https://godaampe.com/…`. Serve the same files on godaampe.in and www, or better, have the host or DNS provider redirect `godaampe.in`, `www.godaampe.in` and `www.godaampe.com` to `https://godaampe.com` with a permanent (301) redirect.
- **The app's link.** The app opens `https://www.godaampe.com/privacy-policy` (`Company:PrivacyStatementUrl` in `src/App/appsettings.json`). Keep www.godaampe.com working and retain the redirect to `/privacy/`. Use a permanent redirect for this legacy path if the host supports it.
- **HTTPS.** The app's link and every canonical link are `https://`, so the host needs a certificate for each domain it serves.

## Search visibility

Serve `/` directly with HTTP 200. Remove any old hosting rule that redirects it to `/about/`. The homepage includes JSON-LD describing the website and company. This is static data. Keep the company name, logo, profiles and support contacts in sync with the visible pages.

Keep [robots.txt](robots.txt) and [sitemap.xml](sitemap.xml) at the domain root. Include each public page once in the sitemap using its canonical HTTPS address. Omit redirects such as `/privacy-policy/`.

After publishing, check [the homepage](https://godaampe.com/), [robots.txt](https://godaampe.com/robots.txt) and [the sitemap](https://godaampe.com/sitemap.xml). The sitemap should list five pages including the homepage. In the verified [Google Search Console](https://search.google.com/search-console/) property, submit the sitemap and inspect the homepage URL. Use the Performance report to compare impressions and clicks for brand, inventory and billing searches over time.

## Keeping it in step with the app

The website repeats what the app says, so a change in the app updates the website in the same piece of work:

| When this changes in the app… | Update on the website |
|---|---|
| The privacy policy (`src/App/Helpers/PrivacyPolicy.cs`) or what the app keeps on the PC (`LegalNotices.OnThisPc`) | Run `python website/build_privacy.py`. It rewrites the policy, its date and version, the contents list and On This PC in `privacy/index.html`, between the `generated:` markers. `python website/build_privacy.py --check` only compares, and exits 1 if the page is out of date. |
| The FAQs (`src/App/Helpers/Faqs.cs`) | The Expanders under **Frequently asked questions** in `support/index.html`, word for word |
| Support email, phone, WhatsApp or hours, or the company's legal name (`Company` in `src/App/appsettings.json`) | The contact cards in `support/index.html`, the support hours on `about/index.html`, and the copyright line in every page's footer |
| What the support dialog asks people to include (`SupportContent.xaml`, each portal's account code location) | **To help us find your account quickly, include** in `support/index.html` |
| Where Export My Data and Delete My Data are (each portal's **Your Data**), or who may use them (the account owner only, the privacy policy's section 6.3) | **Export or delete your data** in `support/index.html`, and the **Your data, your control** card on `about/index.html` |
| A portal's name, tagline or description (`Tagline` and `Description` in each portal's `*Module.cs`) | That portal's card on `about/index.html` |
| The app's logos (`src/App/Assets`) | Copy them into `assets/` again, and make `godaampe-logo-dark.svg` from `GodaamPeLogo.svg` with the tagline's `#4B5356` changed to `#C9CED1` |

## Downloads and verification

Search for **GOOGLE_PLAY_URL** in `downloads/index.html`. Replace `href="#google-play"` with the published Google Play URL. Remove the temporary notice and its CSS, then update launch wording in About, Downloads and Support, including metadata. Android covers Retailer and Supplier. Sales Hub is Windows only.

Run `node --test website/tests/site.test.cjs` and `python website/build_privacy.py --check` from the Windows workspace before publishing.

With Edge installed and `playwright-core` available to Node, run `node --test website/tests/carousel.browser.cjs` to check the loop across phone and desktop widths, the controls and reduced motion. These tools are only for testing.

The Windows download links to [GodaamPe on the Microsoft Store](https://apps.microsoft.com/detail/9n1v76mk1cr8). When the web app launches, replace its button with a link and remove the web app dialog. Update the copyright year in the footers each January.
