# GodaamPe website

The public website for **godaampe.com** and **godaampe.in**: four pages that look like the app, in WinUI 3 style.

_Last updated: 7 December 2026._

| Address | Page | What's on it |
|---|---|---|
| `/about` | [about/index.html](about/index.html) | What GodaamPe is, the three portals and what you need to run it |
| `/downloads` | [downloads/index.html](downloads/index.html) | The Windows app (a **Download from the Microsoft Store** button) and the web app (**Open the web app**). Each button opens a "coming soon" dialog for now. Every page's **Download** pill, top right, opens it |
| `/support` | [support/index.html](support/index.html) | Support email, phone, WhatsApp and hours; what to include; exporting or deleting your data; the app's FAQs |
| `/privacy` | [privacy/index.html](privacy/index.html) | The privacy policy the app shows before registering, word for word, and the app's On This PC notes |

It is plain HTML and one stylesheet. There is no build step, no JavaScript (the downloads page's dialogs are HTML popovers), no cookies, no web fonts and nothing loaded from another site, so the pages themselves collect nothing (the host may still keep its own access logs).

```
website/
├── index.html              /            opens /about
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

The pages copy the app's sign-in page: the GodaamPe logo on the left of a strip with pills in the centre (the current page's pill filled with the accent colour), plus a separate **Download** pill in the top right corner, content on a Mica-like background, and the crate mark with the copyright notice at the bottom. `assets/site.css` uses WinUI 3's theme colours (each named in a comment), its type sizes (Caption 12, Body 14, Subtitle 20, Title Large 40) and corner radii (controls 4 px, cards 8 px), Segoe UI Variable, and WinUI-style cards, Expanders, an InfoBar, settings rows, ContentDialogs and focus rings.

- **Light and dark** follow the visitor's system theme, as the app follows Windows.
- **Accent:** Windows 11's default blue, which is what the app shows with the default Windows accent colour. Links, pills and buttons fill with the app's own accent hover. To change the accent, edit the `--accent-*` values in both themes at the top of `site.css`.
- **High contrast:** in Windows' contrast themes the pages use the system colours, with visible edges.

## Preview

The pages link to `/assets/…` from the site's root, so serve the folder rather than opening the files directly:

```powershell
cd website
python -m http.server 8080
```

Then open <http://localhost:8080/about/>.

## Publish

Upload the folder's contents (everything except `README.md` and `build_privacy.py`) to the root of any static host: Azure Static Web Apps, Amazon S3 with CloudFront, GitHub Pages, Netlify, Cloudflare Pages, or an IIS, nginx or Apache folder. Each page is a folder with an `index.html`, so `/about`, `/downloads`, `/support` and `/privacy` work on all of them.

- **One address for both domains.** Every page's canonical link is `https://godaampe.com/…`. Serve the same files on godaampe.in and www, or better, have the host or DNS provider redirect `godaampe.in`, `www.godaampe.in` and `www.godaampe.com` to `https://godaampe.com` with a permanent (301) redirect.
- **The app's link.** The app opens `https://www.godaampe.com/privacy-policy` (`Company:PrivacyStatementUrl` in `src/App/appsettings.json`). `privacy-policy/index.html` sends that on to `/privacy`, so keep it, and keep www.godaampe.com working, for as long as app versions with that link are in use. The root `/` opens `/about` the same way. Where the host supports redirect rules, a 301 from `/` to `/about/` and from `/privacy-policy` to `/privacy/` is better than these pages.
- **HTTPS.** The app's link and every canonical link are `https://`, so the host needs a certificate for each domain it serves.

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

The downloads page's two buttons open **coming soon** dialogs because neither destination is published. When one is ready, turn its `<button … popovertarget="…">` into an `<a href="…">` with the same class and content, pointing at the Microsoft Store listing or the web app's address, and delete its `<div class="dialog" popover>`. The Microsoft Store button goes live with stage 3 of the Store launch ([MICROSOFT-STORE.md, step 10](../docs/app/MICROSOFT-STORE.md#step-10-launch-in-three-stages)). Update the copyright year in the footers each January.
