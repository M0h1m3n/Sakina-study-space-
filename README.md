# Sakina's Study Space

A bilingual (Arabic/English) study planner for the Iraqi sixth scientific preparatory year, hosted as a static GitHub Pages site and using Supabase Auth and database storage.

## Features
- Arabic/English interface with RTL support and light/dark themes
- Subjects, lessons, dated weekly planner, focus timer, flashcards, quizzes, and journal
- Supabase email/password authentication
- Automatic progress and journal synchronization for the two explicitly configured accounts

## Sharing and privacy
The current sharing design automatically shares the student's study tasks, lessons, flashcards, quiz results, focus minutes, and journal entries with the single linked supporter account Hemo17414@gmail.com. The journal is **not private from that supporter**. The student-facing journal screen must clearly disclose this before entries are written.

The SQL migration in supabase-sharing.sql restricts the link to the intended student email sakinaalhshami7@gmail.com and supporter email Hemo17414@gmail.com. Row Level Security is intended to allow the student to write their own progress and allow only that linked supporter to read it. Anonymous access is revoked.

## Required Supabase setup
1. Open the Supabase SQL Editor for the configured project.
2. Review and run the complete supabase-sharing.sql migration.
3. In Authentication, verify both intended email accounts exist and that each account has the correct role selected in the app.
4. Test with the student account and supporter account separately.

**Important:** Updating this repository does not execute SQL in the Supabase project. Until the migration has been run successfully and the policies verified in the live project, do not treat cloud sharing or database security as confirmed.

## Deployment
GitHub Pages should deploy branch main from the repository root. The browser uses the Supabase publishable key, which is designed for frontend use. Never place a Supabase secret/service-role key in frontend files.

Study resources selected through the file picker are opened locally and are not uploaded.