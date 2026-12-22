# Burgers & Bites: what works, and what a live launch still needs

## Works now (front-end, saved in the visitor's browser)
Menu, search, wishlist, cart, quantity controls, coupons, GST and delivery bill, checkout with validation, order confirmation,
order tracking, registration and login, order history, reviews and ratings, contact form, newsletter, AI meal finder,
AI menu assistant, and an admin dashboard (orders, sales, best sellers, customers, feedback).

All data goes through the `Store` object at the top of `js/app.js` (`Store.get` / `Store.set`). In this version it uses the
browser's localStorage, so orders placed on one device are not visible on another.

## Needs a real service before launch
| Feature | What is needed |
|---|---|
| Shared database (orders, users, reviews, messages) | A backend such as Supabase, Firebase or a Node/Express + PostgreSQL API. Replace `Store.get/set` with API calls. |
| Secure login | Server-side authentication (Supabase Auth, Firebase Auth, Auth0). The password check and admin login in this demo run in the browser and are NOT secure. |
| Admin dashboard security | Protect it with server-side roles. Remove the demo credentials from `js/config.js`. |
| Online payment | A payment gateway (Razorpay, Stripe, PayU). Never put secret keys in front-end code. |
| WhatsApp ordering | Set `whatsapp` in `js/config.js`. For automatic messages use the WhatsApp Business API. |
| Emails (order receipts, newsletter, contact replies) | An email service (Resend, SendGrid, Brevo) called from your backend. |
| LLM-powered chatbot | The built-in assistant works offline with language rules. To use an LLM, build a small server endpoint that holds the API key, calls the model, and returns `{ "reply": "..." }`. Put that URL in `chatEndpoint` in `js/config.js`. The key stays on the server. |
| Real business details | Edit `js/config.js` (email, phone, address, hours, map query, social links) and set `placeholder: false`. |
| Legal pages | Privacy, Terms and Refund texts are templates. Have them reviewed. |

## Demo admin login
Open the site with `#admin` at the end of the address, or use the "Admin" link in the footer.
Email `admin@burgersandbites.demo`, password `Admin@123`. Use "Load sample data" in the Data tab to fill the charts.
