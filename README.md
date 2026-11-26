# MobileProgramingProject

## Environment setup

Copy each `.env.example` to `.env` in its project folder and fill in the values:

- `my-app/.env.example` for Firebase, optional Google sign-in, and the Express API URL.
- `backend-express/.env.example` for the database connection and Express port.

Keep `.env` files private; only commit the `.env.example` templates. `EXPO_PUBLIC_*`
values are bundled into the client app and are not secrets. Never put database
credentials or private server keys in `my-app/.env` or any `EXPO_PUBLIC_*` variable.

## Firebase setup

The app uses Firebase Authentication and Firestore. The default no-Blaze mode
uses Firestore directly for teacher applications and approvals, teacher and
admin dashboards, and LKPD submissions. Deploy the security rules from the
repository root; this does not deploy Cloud Functions:

```powershell
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules
```

Without Cloud Functions, LKPD answers are stored as student-submitted data and
are not independently verified. The Admin dashboard lists Firestore profiles,
not every Firebase Authentication account, and cannot disable Authentication
accounts. These privileged operations still require Cloud Functions on the
Blaze plan.

The all-time leaderboard publishes only a player's display name and lifetime
points. Rules restrict account and leaderboard writes to the signed-in owner,
limit point changes to fixed one-time rewards, and validate story purchases.
Admin access is restricted to the verified `hauraamnun@gmail.com` account.
Students request teacher access from Profile; an Admin must approve it. Teacher
data is scoped to the school recorded in the student's profile. School names
are self-reported rather than verified enrollment, so this scope is suitable for
classroom progress tracking only after the school identity has been confirmed.
Students earn 10 points once per completed lesson and once per UTC day for the
daily quiz.

`.firebaserc` selects the Firebase project. Confirm it is the intended project
before deploying rules. The leaderboard displays the top 50 all-time scores;
weekly and monthly score totals are not tracked.

## Android APK

Install dependencies and build the internal-test APK with EAS from `my-app`:

```powershell
cd my-app
npm install
npx eas-cli login
npx eas-cli build:configure
npx eas-cli build --platform android --profile preview
```

The `preview` profile in `my-app/eas.json` is configured to produce an APK; EAS
prints a download link when the build finishes. The `production` profile creates
an Android App Bundle instead. EAS may ask to create/link an Expo project and
configure Android signing credentials the first time.

Google sign-in also requires a matching Android OAuth client in Google Cloud:
use package `com.namakamu.belajaralgoritma` and the SHA-1 fingerprint of the
signing certificate used by EAS, and set the Android client ID in
`my-app/.env`. Check that Google is enabled as a provider in Firebase
Authentication. Rebuild the APK after changing app code, native configuration,
or `EXPO_PUBLIC_*` values; correcting only a Google Cloud OAuth client setting
does not itself require a rebuild.