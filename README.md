# LifeHub Multi-User Workspace

A standalone, multi-user LifeHub web application built with Next.js 16 (App Router), Better Auth, Drizzle ORM, and Postgres (Neon).

## Features
- **Per-User Accounts & Strict Isolation:** Each user creates their own email/password account (or launches an isolated **Instant Investor Demo**).
- **Customizable 4 Video Categories:** Every user customizes their 4 Home video category tiles with presets or any YouTube/web stream URL, with automatic Picture-in-Picture mini player.
- **Two-Way Calendar Sync:** Per-user encrypted Google Calendar OAuth, Microsoft Outlook Calendar OAuth, and Apple iCloud CalDAV sync.
- **Unified Email ("Better Outlook"):** Read, reply, compose, and convert emails into Calendar events or To-Dos across Outlook Mail, Apple iCloud Mail (IMAP/SMTP), and Gmail.
- **Sammy Voice & Text AI:** Natural-language assistant for tasks, shopping items, notes, and cross-calendar scheduling.

## Quick Deploy on Vercel
1. Link this directory to a new Vercel project and add **Neon Postgres** from the Vercel Marketplace (`DATABASE_URL`).
2. Add environment variables from `.env.example` (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `LIFEHUB_CREDENTIAL_ENCRYPTION_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`).
3. Run Better Auth migration once against your database:
   `npx auth@latest migrate`
4. Register these Authorized Redirect URIs in Google Cloud Console & Microsoft Entra:
   - Google: `https://<your-domain>/api/calendar/callback/google`
   - Microsoft: `https://<your-domain>/api/calendar/callback/microsoft`
