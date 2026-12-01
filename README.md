# NoteFlow — iPad-first notebook web app

A first working starter version of a Nebo-inspired notes app. It includes a responsive notebook library, an Express + SQLite backend, finger/stylus canvas input, ink colors, highlighter, eraser, quick geometric shapes, editable typed text, and a handwriting OCR experiment.

## Run locally

Requires Node.js 18 or newer.

```bash
npm install
npm start
```

Open `http://localhost:3000` on your computer. To test on an iPad on the same Wi-Fi, open `http://YOUR-COMPUTER-LAN-IP:3000` in Safari. Your computer firewall may need to allow Node.js on the private network.

The database is stored at `data/noteflow.sqlite`. Set `DATA_DIR` to a persistent directory when deploying.

## Add to iPad Home Screen

1. Open the deployed HTTPS URL in Safari.
2. Tap Share.
3. Choose **Add to Home Screen**.

This creates an app-like Home Screen icon. A true interactive iPadOS Home Screen widget requires a native iOS WidgetKit extension; a website alone cannot create one.

## Current feature notes

- Finger and Apple Pencil input use Pointer Events and a touch-enabled canvas. Actual Apple Pencil pressure/tilt fidelity depends on the browser and device.
- The recognition dialog uses Tesseract.js OCR against a canvas image. This is an experimental fallback, not Nebo-grade handwriting recognition. Handwriting OCR quality can be limited. A production-grade experience should connect MyScript iink or another dedicated handwriting-recognition service and configure its credentials on the server.
- Text correction in this starter is manual: review/edit the OCR result before inserting. Automatic language-model correction is not connected yet.
- The app saves notebook and note data in SQLite through the backend. This is a single-user starter; authentication and secure multi-device cloud sync must be added before public deployment.
- Export currently opens a print-friendly typed-note view. Browser Print → Save as PDF works; handwritten canvas export is a next-step enhancement.
- The search button currently searches notebook names and subjects, not full note contents.

## Production checklist

Before exposing this app publicly, add authentication, HTTPS, per-user data isolation, backups, rate limiting, CSRF/security headers, server-side handwriting recognition credentials, and a persistent database volume. Do not deploy the SQLite file on an ephemeral filesystem.
