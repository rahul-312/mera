# MeRa

Mobile-first Next.js and TypeScript storefront backed by Django REST Framework. Local previews are available at http://localhost:3000 and http://localhost:3000/dashboard. Use a separate browser profile for staff because the Django session is shared on the same hostname.

## Run locally

From the project root in PowerShell, for a fresh checkout with Python 3.13 and Node 22 installed, run the following once.

```powershell
python -m venv .venv
.venv/Scripts/python -m pip install -r backend/requirements.txt
.venv/Scripts/python backend/manage.py migrate
npm.cmd ci --prefix frontend
```

Create your own private staff login from the project root. The password is entered interactively.

```powershell
.venv/Scripts/python backend/manage.py createsuperuser
```

Run each service in a separate terminal from the root.

```powershell
.venv/Scripts/python backend/manage.py runserver 127.0.0.1:8000
```

```powershell
npm.cmd run dev --prefix frontend
```

The catalogue starts empty. In Appearance add optional Workwear and Casual covers and an optional MP4 or WebM intro. Without a cover the newest visible product in that collection supplies the image. Without an intro the home page opens immediately. Products without a cover photo remain hidden. In Products add a cover photo and optional gallery photos, then select Add size to set opening stock for each SKU. Each colour is a separate product. Use Appearance to enable Coming soon. Zero-priced pieces also accept notification signups. Subscribers are stored for manual follow-up. Orders support manual fulfilment status and tracking URLs. The bag and wishlist are local to the browser. Signed-in buyers can save addresses and see order history. Guest orders are separate.

## Checks

Run from the root with a disposable local database for the browser test. It verifies an empty catalogue or places a test order using one available Workwear size S in demo mode. It requires Edge and both servers.

```powershell
Push-Location backend
../.venv/Scripts/python manage.py test
Pop-Location
npm.cmd run build --prefix frontend
node frontend/smoke.cjs
```

## Launch preparation

- Upload your own imagery and catalogue data. Replace draft policies. The optional admin-uploaded intro is skippable, once per tab, and respects reduced motion. Local demo checkout runs with DEBUG=1 and both Razorpay keys absent. The console email backend prints messages locally.
- Set server environment variables before starting Django. Use DEBUG=0, a private SECRET_KEY, DATABASE_URL for managed PostgreSQL, ALLOWED_HOSTS for comma-separated backend hosts and FRONTEND for comma-separated HTTPS storefront origins. Run migrations in the target environment. Set API_URL on Next.js to the backend origin without a trailing slash. Keep secrets out of client variables.
- Serve Django behind HTTPS with a production application server, configure durable uploads at /media/ and serve collected static files. Configure backups, authentication rate limits and monitoring. Run manage.py check --deploy.
- Configure RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET on Django. Enable automatic capture and send payment.captured to the backend /api/webhook/ URL. Exercise test-mode payments, retries and webhook delivery before switching keys. See [Razorpay Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhook validation](https://razorpay.com/docs/webhooks/validate-test/).
- Stock is reserved at order creation. Catalogue or checkout requests release unpaid reservations after 20 minutes. Inspect late captures marked Review before fulfilment. Cancellations and accepted whole-order returns restore stock. Refunds require payment-provider action and manual reconciliation. No shipping charge or tax breakdown is calculated. Confirm pricing, tax and shipping rules before accepting payments.
- Configure SMTP_HOST, SMTP_PORT (default 587), SMTP_USER, SMTP_PASSWORD and EMAIL_FROM. Test real delivery. Confirmation mail runs after the payment transaction commits. Monitor failures manually.
- Use MeRa-owned hosting, payments, domain, email and repository accounts. No infrastructure is provisioned by running this project.

## MeRa studio

Open [the dashboard](http://localhost:3000/dashboard) and sign in with the username and password set through createsuperuser. Django Admin remains available on port 8000 for system administration. Store staff should make stock changes in the dashboard. Never share the owner login.

- **Staff** is owner-only. Create a separate account per employee with inventory, sales or marketing permissions in any combination. Inventory includes cost and pricing. Sales includes customer information, reports, orders, payments and returns. Marketing includes subscribers, discounts and storefront content. Disable access by clearing Account enabled. Keep employee passwords private. The storefront and studio share a Django session in the same browser profile.
- **Products** supports drafts. Save a product, add each size and its unique SKU and opening quantity, then publish with a cover. Each colour has its own product. Set unit cost for gross profit calculations. Hide discontinued products by clearing Publish. Price zero enables notifications.
- **Inventory** shows available units after reservations. Adjust adds a signed quantity with a reason. Set the stock alert threshold here. Low-stock alerts appear in the dashboard. History shows the latest 500 movements. Refresh before making changes to see recent sales.
- **Excel** downloads a workbook. Only edit Change. Enter 5 to add five units or -2 to subtract two. Imports apply together or fail together. A stale balance, duplicate changed SKU, invalid quantity or negative result rejects the import. Download a new workbook before each batch.
- **Orders** supports confirmed, packed, shipped and delivered stages with tracking URLs. Cancel confirmed or packed orders to restore inventory once. Only mark shipped or delivered orders Returned after inspecting all units. This restores every unit. Partial returns require separate reconciliation. Mark refunds only after the provider processed them. A late payment in Review already released its stock and needs manual attention.
- **Reports** group sales by order creation date in India. Gross profit subtracts recorded item cost from discounted sales, excluding freight, taxes and operating costs. Missing cost data is flagged. Cancelled, returned, pending and review orders are excluded. Local demo orders are excluded by default. Use separate databases for Razorpay test and live keys.
- **Discounts** accepts one percentage coupon per checkout. Minimums are in whole INR, expiry is inclusive in India, and savings round down to whole rupees. The server recalculates the total at payment.
- **Appearance** controls headline, tagline, story, covers, intro and Coming soon mode. Refresh the storefront to see changes.

Run the isolated UI test with the Next.js development server on port 3000 using `.venv/Scripts/python backend/dashboard_smoke.py`. It uses an in-memory Django test database and headless Edge.
