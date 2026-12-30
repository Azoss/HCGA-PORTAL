# Sign in with NRP and PIN inside the portal

Many employees have no company email, and Cloudflare Access identifies people by email or an identity provider. The portal therefore keeps its own accounts, with an NRP and a six-digit PIN.

## Consequences

A six-digit PIN is weak on its own. Five wrong PINs lock the account for 15 minutes, and the stored hash also depends on `PIN_PEPPER`, a secret kept outside the database. Changing or losing `PIN_PEPPER` makes every PIN invalid.
