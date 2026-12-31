# Customer registration backend contract

Proposed implementation; not deployed.

- Require authenticated, confirmed email account.
- Accept only name, contact phone, city and street address.
- Validate name length 1–100, phone as 10 digits starting 6–9, city as Avanigadda or Vijayawada, address length 1–500.
- Derive ownership from verified authentication, never from client input.
- Existing customer accounts require administrator-verified linking; never auto-link by phone.
- New customer requests require administrator approval before activation.
- New subscription rate is server-controlled at 10000 paise per litre.
- Do not accept role, rate, payment, status or customer ID from the browser.
- Use a separate pending registration request record rather than automatically creating an active customer.
- Keep existing customer records and admin policies unchanged.

## Acceptance tests
Unauthenticated request denied; invalid city denied; duplicate request prevented; customer A cannot read customer B; client cannot modify rate or role; existing admin functionality unchanged.
