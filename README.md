# Midlands 1000 dashboard

A static, passphrase-protected dashboard of Midlands scaling companies, published
for the Midlands 1000 group by the ScaleUp Institute.

Four views: the 500+ cohort and the mid-market cohort, each seen by head-office
location and by trading location.

## What is in this repository

Everything here is the built output. The four datasets are AES-256-GCM
ciphertext over gzip, with the key derived from a passphrase by PBKDF2-SHA-256
at 600,000 rounds. `js/gate.js` asks for the passphrase and decrypts in the
browser; there is no server and no login to bypass, because there is no
plaintext anywhere in the repository to reach.

The datasets carry only the columns the dashboard draws. No source workbook, no
build script and no internal working file is published here.

## What the passphrase does and does not protect

It keeps the data away from the public web. It cannot keep the rows away from
someone who has it: the browser decrypts the tables in order to draw them, so
anyone who can open the dashboard can read the underlying rows. Treat the
passphrase as the access control and send it separately from the link.

The ciphertext is public, so an attacker can grind at it offline with no rate
limit and keep a copy forever. That is why the passphrase is 100 bits of
randomness rather than something memorable, and why it must not be shortened,
reused or posted anywhere alongside the link.

## Rebuilding

From the project working folder, not from here:

    py tools/make_dash_deploy.py --out dashdeploy --clean --passphrase "XXXX-..."

Passing the existing passphrase reuses the salt, so a page someone already has
open stays unlocked across the update. Omit `--passphrase` only when a new key
is wanted; the old link then stops working for everyone.
