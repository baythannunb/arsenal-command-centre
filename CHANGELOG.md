# Changelog

Numbering: v1 is the first deployment, then 1.2, 1.3, 1.4... A change the owner calls "major" starts the next whole number.

## v1.8
- Settings: Check for updates, one-tap Update, and Force a fresh reload (clears this phone's saved copy of the app, keeps your data)

## v1.7
- Bottom tabs redesigned as proper buttons: two rows of three, bordered, larger tap targets, active one in red

## v1.6
- Approvals grouped by day. One tap approves and schedules a whole day's waiting posts (with a full preview first); individual Yes/No on each post still works

## v1.5
- Scheduled posting: approve once, the server posts at the planned time (checked every 5 minutes, never more than 90 minutes late, max 8 posts per day)
- Research read of followed accounts' recent posts (one call), stored privately for format ideas

## v1.4
- Fixtures tab: Arsenal's 38 Premier League fixtures for 2026/27 stored with source and fetch date. Kick-offs left blank until announced. No results or stats yet.

## v1.3
- Approvals tab: read each waiting post, then Yes (post now), Yes (post later) or No
- x-post function: posts only an approved draft whose text matches the approval, once, owner only

## v1.2
- Branding: Home Screen icon and header logo from the owner's own image; black, red and gold theme
- X sync moved to OAuth 2.0 (new X apps no longer support OAuth 1.0a); rotating refresh token kept in a private table
- Daily automatic snapshot (about 06:07 UK time), read-only
- Impressions now recorded from X for recent posts

## v1
- Private login (single owner), dark/light mode, installable PWA
- Overview with period selector and manual follower snapshots (unavailable metrics shown as "Unavailable", never zero)
- Content planner with approval queue; approvals enforced in the database
- Read-only X sync function and Money page (balance, spend, runway)
