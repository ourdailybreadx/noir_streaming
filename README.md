# NOIR — static MVP

Responsive cinematic static website with homepage, sample movie/series catalogue, search, detail pages and a playback integration point. No accounts, subscriptions, payment processing or backend.

## Run locally
Open with VS Code Live Server, or run `python -m http.server 8000` in this folder and visit `http://localhost:8000`.

## Deploy free to Cloudflare Pages
1. Create a GitHub repository named `noir`.
2. Upload the *contents* of this folder to the repository root.
3. In Cloudflare: Workers & Pages → Create → Pages → Connect to Git.
4. Select the repository; choose Framework preset **None**.
5. Leave build command blank; set build output directory to `/`.
6. Deploy. Cloudflare gives you a `*.pages.dev` address. Add a custom domain later.

## Playback
Edit `js/player.js`, replacing the empty `authorisedEmbedUrl` value with the exact HTTPS embed URL provided by a provider that has approved your intended use. Never guess provider URL patterns or put secret API keys in frontend code.

## Catalogue and images
Edit `js/catalogue.js`. The included titles and images are demonstration placeholders, not a real licensed catalogue. Remote Unsplash images and Google Fonts require internet access.

## Advertising
No advertising scripts are included yet. First obtain approval from the advertising network for the actual website and content. Then add only its approved placement code. Check privacy and consent requirements.

## Important
An iframe embed is not a licence to distribute the underlying film or series. Confirm video rights and provider commercial-use terms before publishing or monetising. This is a static MVP, not a production streaming platform; it has no CMS, private content controls, backend analytics or server-side protections.
