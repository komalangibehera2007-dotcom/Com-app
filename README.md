# Family Cam Connect

A consent-based, one-to-one browser video calling starter. The admin dashboard is designed for mobile and desktop; guests join from a browser link without installing an app.

## Privacy
- Guest must open the link, tap **Allow & Join Call**, and grant camera/microphone permission.
- Admin must log in and tap **Start my camera**.
- No remote, hidden, or automatic camera activation is implemented.
- Either participant can end the call at any time.

## Firebase setup (required before use)
1. Create a Firebase project and register a **Web app**.
2. Enable **Authentication → Sign-in method → Email/Password** and **Anonymous**.
3. In Authentication → Users, manually add your admin email and password. Do not expose admin account creation on the public page.
4. Create a **Realtime Database**.
5. Copy the Web app config into `firebaseConfig` at the top of `app.js`. The web config is not a password; access must be protected by Authentication and Database Rules.
6. In Realtime Database → Rules, use this starter rule set (it permits signed-in users to access a room only when they know its long, random room ID):

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "rooms": {
      "$roomId": {
        ".read": "auth != null",
        ".write": "auth != null"
      }
    }
  }
}
```

These are starter rules, not a full production authorization model. Before wider use, add server-enforced room membership/ownership, expiry cleanup, abuse protection, and review the rules carefully.

## Publish with GitHub Pages
1. In this repository open **Settings → Pages**.
2. Under Build and deployment, choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**, then Save.
4. Wait for GitHub Pages to publish and open its HTTPS URL.

## How to test
1. Admin opens the base website URL and signs in.
2. Admin creates a guest link, then taps **Start my camera** and allows camera/microphone.
3. Share the link with a person who has agreed to join.
4. Guest opens the link, taps **Allow & Join Call**, and grants permissions.
5. Test on two separate devices and networks.

## Limitations
- This is an early one-to-one prototype. The guest needs to join after the admin has started the camera and created the offer.
- STUN-only WebRTC may fail on some mobile networks. A TURN relay is usually needed for reliable connections and may have a cost.
- GitHub Pages hosts the website only; Firebase provides authentication and signaling.
- Do not use this for covert monitoring or without informed consent.
