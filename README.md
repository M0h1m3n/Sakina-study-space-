# Sakina's Study Space

A free, static, bilingual (Arabic/English) study planner for the Iraqi sixth scientific preparatory year.

## Publish
Enable GitHub Pages from **Settings → Pages → Deploy from a branch**, choose `main` and `/ (root)`.

## Included
- Arabic/English switch with RTL support and light/dark theme
- Iraqi sixth scientific year subjects
- Lesson list and local file opening (files are not uploaded)
- Task planner and completion tracking
- 25/5 focus timer
- Flashcards and self-check quiz
- Private journal stored in this browser

## Privacy and limitations
This version stores data in the browser's local storage on this device. It does not sync between devices or provide secure separate student/supporter accounts. Journal entries stay local to this browser. Do not use it for sensitive information on a shared device. Files are opened locally and are not uploaded. There is no AI tutor or cloud backup in this free static build.

## Supabase authentication
- Email/password sign-up and sign-in are handled by Supabase Auth.
- Study data is stored locally in this browser and namespaced by the signed-in user.
- This does not yet sync data across devices or implement supporter report-sharing permissions.
- The Supabase publishable key is intended for browser use. Never add a secret or service-role key to frontend files.
