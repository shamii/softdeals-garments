# Soft Deals Garments: mobile app (Android and iOS)

A React Native app built with Expo. It uses the same backend as the website, so the shop data is identical on both.

It does the same things as the website:

- **Billing (POS):** search for a product or scan its barcode or QR code with the camera, apply item and bill discounts and GST, take cash/UPI/card payments, and look up the customer by mobile number.
- **Invoices:** view an invoice, share it as an A4 PDF or an 80mm receipt, print it, send it on WhatsApp, or cancel it (admin).
- **Products:** list, filter and sort them, change all prices at once (admin), add or edit a product with a photo from the camera or gallery, change prices, restock or adjust stock, and see stock and price history.
- **Inventory:** stock value, low-stock list and the full stock history.
- **Customers:** contacts, purchases, loyalty points, and WhatsApp offer consent, plus call or WhatsApp buttons.
- **Reports:** daily, weekly or monthly sales, profit, payment methods, categories and top products, shareable as a PDF.
- **WhatsApp offers (admin):** templates, audience, preview, sending in the app through Twilio, or click-to-send.
- **Settings:** shop details, logo, GST, invoice options, loyalty points and WhatsApp country code (admin), and change password.

## Run it on your phone (Expo Go)

1. Install **Expo Go** from the Play Store or App Store.
2. Start the app:
   ```bash
   cd mobile
   npm install
   npx expo start
   ```
3. Scan the QR code. On Android, scan it with Expo Go; on iPhone, scan it with the Camera app.

By default the app talks to the live server (`https://softdeal-garment-xi.vercel.app`, set in `app.json` → `extra.apiUrl`).

### Testing against your local backend

1. On the login screen, tap **Server** and enter your computer's LAN address, for example `http://192.168.1.20:5000`.
2. The phone and computer must be on the same Wi-Fi.
3. **Use default** switches back to the live server.

## Build installable apps (EAS)

Builds run in Expo's cloud, so you don't need Android Studio or Xcode.

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview         # .apk to install directly
npx eas-cli@latest build --platform android --profile production      # .aab for Play Store
npx eas-cli@latest build --platform ios --profile production          # needs an Apple Developer account
npx eas-cli@latest submit --platform ios                              # upload to App Store Connect
```

The app ID is `com.softdeals.garments` on both platforms. You can change it in `app.json` before your first store upload.

## Project layout

```
src/app/              screens (Expo Router: every file is a route)
  login.js
  (app)/(tabs)/       Dashboard, New Bill, Products, Sales, More
  (app)/...           invoice, product, product-form, inventory, customers,
                      customer, reports, offers, offer, settings, scan
src/components/       shared UI (ui.js), toast, customer form
src/lib/              API client, auth, hooks, formatting, billing maths, invoice HTML
```

## Checks

```bash
npx expo lint
npx expo-doctor
```
