# AI Website & Business Growth Toolkit

**DEVELOPER BY ABHISHEK KUMAR**

A full-stack AI SaaS web application built with React, TypeScript, Tailwind CSS, Express, Google Gemini API (`@google/genai`), Firebase Authentication, and Cloud Firestore.

## Features
- **50 Specialized AI Tools** across 5 suites:
  - AI Writing Tools (12)
  - Business Growth Tools (10)
  - SEO Tools (8)
  - Social Media Tools (10)
  - Creative & Marketing Tools (10)
- **Clean Plain-Text Output Pipeline**: Automatically strips raw markdown clutter (`#`, `**`, `*`, `|`, `\`, etc.) for copy-ready business results.
- **Protected User Dashboard**: Usage KPIs, daily limit tracker, recent & favourite tools, cloud generation history, saved outputs, saved projects, and dark/light theme + English/Hindi language toggles.
- **Firebase Auth & Firestore**: Google Sign-in, Email/Password sign-up/login/reset, and owner-isolated Firestore rules.
- **Exports**: Copy to clipboard, Download TXT, and Download PDF (`jspdf`).

## Setup Instructions
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (`.env` or AI Studio Secrets):
   - `GEMINI_API_KEY`: Your Google Gemini API key (accessed server-side only in `server.ts`).
   - `APP_URL`: Public URL of the app.
3. Firebase configuration is stored in `firebase-applet-config.json` and security rules in `firestore.rules`.
   - Note: Google Sign-in is enabled out-of-the-box. To enable Email/Password sign-in, activate Email/Password under **Firebase Console > Authentication > Sign-in method**.
4. Run development server:
   ```bash
   npm run dev
   ```
5. Build for production:
   ```bash
   npm run build
   npm start
   ```
