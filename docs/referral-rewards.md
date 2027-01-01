# Referral rewards (admin ledger)
- ₹500 per genuine distinct new customer registered from January 1, 2027.
- Referrer and referred customer are selected by an administrator. One referral per referred customer; no self-referrals; no deletion or duplicate settlement.
- Conservative eligibility: full service month from customer start date, closed calendar billing cycles covering that month, no pending first-month deliveries, actual delivered milk and payment covering each affected bill. Administrator confirms genuine referral and completed service. Mid-month starts can qualify only after the second billing cycle closes.
- Cash or bill discount settlement is recorded **after** the farm has granted it. The feature is a separate audit ledger; no automatic invoice credit or transfer. Existing bill, payment and expense calculations remain unchanged.
- Deployment gate: apply the additive SQL once only after tests pass, update daily business JSON backup coverage to include referral_rewards, verify RLS, and then deploy the reviewed frontend with rollback preserved.
- Rollback frontend only; keep the ledger and its audit history. Never drop or overwrite settled rewards. A financial reversal or automatic bill adjustment would require a separately reviewed workflow.
