# Changelog

Numbering: v1 is the first deployment, then 1.2, 1.3, 1.4... A change the owner calls "major" starts the next whole number.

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
