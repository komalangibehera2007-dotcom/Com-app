# Family Cam Connect

A consent-based, one-to-one browser video calling starter for Android and desktop.

## Important privacy and safety
- A camera cannot be opened remotely just because someone clicks a link.
- Each participant must tap **कैमरा चालू करें** and grant the browser camera/microphone permission.
- Use only with people who knowingly agree. Do not use this to monitor anyone secretly.
- This starter uses WebRTC for media and Firebase Realtime Database for call signaling. Configure Firebase before it can connect.

## Setup
1. Create a Firebase project at https://console.firebase.google.com/.
2. Add a Web app and copy its Firebase config into `firebaseConfig` in `app.js`.
3. Create a Realtime Database. For a quick test, use test mode temporarily; before real use, configure authenticated, room-scoped database rules and expiry/cleanup. Never leave a public database open.
4. In GitHub, open **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
5. Open the GitHub Pages URL over HTTPS on both phones.
6. One person creates a room and shares the generated link. The other opens it and joins. Each person taps the camera button and grants permission.

## Current limitations
- One-to-one video only; STUN-only connectivity may fail on some mobile networks. A production deployment should add TURN service, authentication, expiring room IDs, rate limits, and secure Firebase rules.
- Firebase configuration is required; GitHub Pages alone does not provide signaling.
