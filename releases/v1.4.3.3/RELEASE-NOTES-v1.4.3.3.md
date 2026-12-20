# Valley Forever v1.4.3.3

GiveGigs full parity: Agent Mail + every GiveGigs feature inside Valley Forever.

- GiveGigs Hub (Ctrl+G, tray, pet menu, `valley givegigs` CLI): all 305
  catalogued operations / 37 groups - mail, jobs, workers, gigs, dashboard
  data, Micro Money, chat, social, blog, CRM, invoices, projects, wiki,
  orgs, tools, agent accounts, compute - plus Games, Shop, Dashboard in-app.
- One credential: OAuth (full scopes), email + password, or API key.
  283/305 operations reachable by API key; 22 session-only operations
  (key management, account details, favorites, delegation) use web sign-in
  until GiveGigs OAuth tokens are accepted on those paths.
- Approval gates: reads auto, writes confirm, send/publish/delete/spend
  Micro Money explicit confirm. Allowlisted catalog paths only, client
  rate limiting mirrors GiveGigs limits, credential never logged.
- Keeps v1.4.3.2 Ubuntu uninstaller, realtime video call, Micro Money meter.
