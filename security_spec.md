# Security Specification — Pata Nobre Petshop

## Data Invariants
1. **Storefront Public Data vs. PII Separation**: `settings`, `categories`, `brands`, and `products` are publicly readable for storefront shoppers, while `orders` (customer phone/address), `customers`, `stock_movements`, `staff_users`, and `audit_logs` are strictly protected against unauthenticated reads or list scraping.
2. **Guest Checkout Integrity**: Customers can create an order in `orders/{orderId}` without signing in, but the incoming document MUST start with `status == 'awaiting_confirmation'`, `paymentStatus == 'pending'`, `stockDeducted == false`, positive quantities/totals, bounded arrays (`items.size() <= 50`), and server-verified timestamps (`request.time`).
3. **RBAC Role Isolation**: Roles (`admin`, `manager`, `attendant`) live exclusively in `staff_users/{email}` (plus bootstrapped owner `rafaelribeirodasilva7@gmail.com` with `email_verified == true`). Only `admin` can manage `staff_users`, `settings`, or read `audit_logs`. Only `admin` or `manager` can create/edit/delete `products`, `categories`, `brands`. All verified active `staff` can manage `orders` and `customers`.
4. **Immutable Audit Trail**: `audit_logs` are append-only (`allow update, delete: if false;`) and `actorEmail` must match `request.auth.token.email`.
5. **Path Variable Hardening & Strict Field Allowlists**: All document IDs (`isValidId`) and email keys (`isValidEmailId`) are regex-validated and length-bounded; every `create` and `update` passes `isValid[Entity](incoming())` and `hasOnly(...)` / `affectedKeys().hasOnly(...)`.

## The Dirty Dozen Adversarial Payloads
1. **Order Payment Forgery**: Guest creates an order with `paymentStatus: "paid"` and `status: "completed"` -> **REJECTED** (`PERMISSION_DENIED`).
2. **Order Shadow Field Injection**: Guest creates an order with extra key `discountOverride: 999` -> **REJECTED** (`hasOnly` check).
3. **Negative Total / Zero Items**: Guest submits order with `total: -50` or `items: []` -> **REJECTED**.
4. **Unauthenticated PII Scraping**: Anonymous user queries `orders` or `customers` list -> **REJECTED**.
5. **Non-Staff Email Spoofing**: Attacker signs in with unverified email matching admin -> **REJECTED** (`email_verified == true` gate).
6. **Privilege Escalation**: `attendant` attempts to create or update `staff_users/attacker@example.com` with `role: "admin"` -> **REJECTED** (admin-only).
7. **Attendant Product Tampering**: `attendant` attempts to edit `products/{id}` price to `0.01` -> **REJECTED** (`isManagerOrAdmin` gate).
8. **Manager Settings Tampering**: `manager` attempts to overwrite `settings/store` `pixKey` -> **REJECTED** (`isAdmin` gate).
9. **Audit Log Tampering**: `admin` attempts to `delete` or `update` an `audit_logs` entry -> **REJECTED** (`allow update, delete: if false`).
10. **ID Poisoning / Denial of Wallet**: Guest creates `/orders/` with a 2KB document ID or 50KB string field -> **REJECTED** (`isValidId` + `.size()` checks).
11. **Timestamp Forgery**: Client creates product or order with backdated `createdAt` not equal to `request.time` -> **REJECTED**.
12. **Terminal Order Mutation by Customer**: Signed-in customer attempts to modify their own order after submission -> **REJECTED** (only staff can update orders).
