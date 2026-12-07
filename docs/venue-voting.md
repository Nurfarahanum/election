# In-hall voting for up to 500 voters

The optional **Undian dalam dewan** setting is under **Pelancaran**. The
application requires both an approved hall public egress IP and an approved
tablet browser to open an active ballot, sign in to vote or submit a ballot.
The existing voting schedule still controls when voting is open. Published
results follow the normal access rules after the election closes.

## Set up the hall

1. Use a dedicated hall Wi-Fi network with a stable public egress IP. Find
   the address shown on **Pelancaran** from a device connected to the hall
   network. Add every legitimate egress IP, including the IPv6 address if
   tablets use it for this site. Do not expose remote VPN access to this
   network. An IP is a network check, not a physical geolocation check.
2. Import up to 500 voter rows at once. Prepare and distribute unique voter
   credentials at check-in. Keep the credentials off shared tablet screens.
3. Set a start and end time in Malaysia time. Under **Undian dalam dewan**,
   save the hall IP list. Leaving the list blank disables this optional mode.
   Changing the list revokes all paired tablets and existing voter sessions.
4. On the officer's admin device, generate one code for each of the 10
   numbered stations. Open `/vote/station` in the tablets' voting browser
   and enter the corresponding code over hall Wi-Fi. Pairing codes are
   single-use and expire after 10 minutes. Tablet permission lasts up to
   24 hours or until revoked. Keep staff logged out of admin on tablets.
5. Rehearse using one authorised tablet, a tablet with mobile data, and an
   unpaired device. Use the exact Preview deployment address when testing
   on Vercel, and have staff sign in to Vercel beforehand. In kiosk browser
   settings, disable password saving and autofill.
6. Use one queue with check-in first, then assign available tablets. Allow
   room for a private selection and an accessible voting station. After
   each ballot the voter or officer taps **Pengundi seterusnya** to end the
   voter session and return the tablet to the sign-in screen. Revoke a
   tablet's permission from **Pelancaran** if it is lost or reassigned.
7. Follow the officer's agreed closing procedure and publish the results
   when ready. With 10 tablets, 500 voters means approximately 50 per
   tablet. At 45–60 seconds each, voting alone is approximately 38–50
   minutes at full utilisation. Allow additional time for check-in,
   queues, accessibility and connectivity interruptions.

## Test only

Run `scripts/smoke-venue.mjs` against a fresh disposable Next.js process and
PostgreSQL database with `SEED_DEMO=false` and
`KOPETRO_DISPOSABLE_TEST_DB=1`. Set `DATABASE_URL`, `ADMIN_EMAIL`,
`ADMIN_PASSWORD`, `APP_ORIGIN`, and `VENUE_TEST_APP` in the test shell.
The script targets the application directly so it can simulate two network
addresses using Caddy's trusted header. A real deployment must keep the
application behind its trusted proxy. Direct application access on the
public internet would allow a client to spoof that header.
