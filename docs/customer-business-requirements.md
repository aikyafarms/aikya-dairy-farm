# Aikya Farms customer portal requirements

Confirmed 2026-12-31.

- Preferred domain: aikyafarms.com (availability and registration unverified).
- Buffalo milk: INR 100 per litre; proposed proportional 500 ml price INR 50.
- Billing: monthly, based on actual delivered quantities (proposed implementation).
- Delivery cities: Avanigadda and Vijayawada.
- Customer authentication: email/password and mobile OTP.
- Currency: INR. Business timezone: Asia/Kolkata.

## Implementation constraints

Keep production admin deployment unchanged during development. Enforce customer isolation and server-controlled pricing before enabling ordering. Mobile OTP requires SMS provider configuration and cost review. Do not register domains or activate paid services without approval.
