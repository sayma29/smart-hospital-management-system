# MediCare+ Mobile (React Native / Expo)

A mobile shell for the MediCare+ platform. It talks to the same Express API as the website and is role aware:

| Role | Screens |
|------|---------|
| Patient | Find doctors, appointments (cancel), invoices (pay by card through Stripe Checkout), insurance policies, profile |
| Doctor | Schedule (confirm / cancel), beds and wards overview, profile |
| Receptionist, Admin | All appointments, beds and wards overview, profile |

## Run it

This project uses Expo SDK 58, which needs Node.js 22 or newer.

```
cd mobile
npm install
npx expo start
```

Scan the QR code with the Expo Go app on your phone, or press `a` for an Android emulator.

By default the app uses the deployed backend. To use a backend running on your computer, set its LAN address first
(a phone cannot reach `localhost`):

```
EXPO_PUBLIC_API_URL=http://192.168.0.10:5000/api npx expo start
```

On Windows PowerShell:

```
$env:EXPO_PUBLIC_API_URL="http://192.168.0.10:5000/api"; npx expo start
```

## Card payments

"Pay with card" asks the backend for a Stripe Checkout session and opens it in the phone's browser. Stripe returns the
patient to the website's payment result page; pull down on the Invoices screen to see the updated status.
