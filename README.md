# QuickCheckout

A standalone, reusable shopping cart and checkout widget built with **HTML5**, **CSS3**, and **Vanilla JavaScript (ES6+)** with zero framework dependencies.

## Features

- **Cart Management:** Add and remove items, update quantities via dropdown or API methods, clear the cart, check for an empty cart, and recalculate totals automatically.
- **Promo Codes:** Support percentage discounts (`WELCOME10`, `SAVE20`) and fixed amounts (`FIXED5`), reject invalid codes, and prevent totals from dropping below zero.
- **Tax & Shipping:** Configure tax rates (default `19%`) and flat shipping (`shippingCost`), with clear calculation of subtotal, discount, net total, tax, and order total.
- **Smooth Dark UI:** Pure black canvas paired with dark violet-tinted surfaces, clean dividers, fluid transitions, and a checkout confirmation modal.
- **Payment-Ready Hook:** Exposes `buildOrderPayload()` and `onCheckout` so you can connect Stripe, PayPal, or your own backend without faking real charges.

## Screenshots

> Add your preview images before publishing:
> - `docs/screenshot-desktop.png`
> - `docs/screenshot-mobile.png`

## Installation

1. Clone the repository:
   ```bash
   git clone [https://github.com/your-username/QuickCheckout.git](https://github.com/your-username/QuickCheckout.git)
