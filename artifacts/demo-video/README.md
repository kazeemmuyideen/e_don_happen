# E don happen Phase 1 demo

File: `e-don-happen-phase1-demo.mp4`

This video is a scripted product walkthrough generated from live local app screenshots and explanatory slides.

Covers:
- Landing/auth
- Postcode-first reporting with NIPOST entry, current location, and map link
- Nearby feed
- Live map
- Preferences/subscriptions
- Offline draft, moderation, and trust model (explained on slides)

Regenerate:
```bash
npm run db:up && npm run build && npm run demo:seed
npm run dev
node scripts/make-demo-video-simple.mjs
```
