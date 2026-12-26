# The club's Supabase backend

Both apps depend on this. It is a copy of what was live on 26 December 2026. It holds no member data, messages, passwords or keys.

| Part | What it does |
| --- | --- |
| `schema.sql` | Tables, database functions, access rules, the media bucket and the two timers |
| `functions/member-auth` | Sign-up, PIN password resets, organiser invites and account deletion |
| `functions/push-send` | Notifications to members' and organisers' phones |
| `functions/meta-post` | Posting to Facebook and Instagram |
| `migrations` | Database changes made since the copy, in order. `schema.sql` already includes them |
| `config.toml` | Function settings |

**Saving a change here does not change the live app.** Deploy a function with `supabase functions deploy <name>`, and make database changes in Supabase. Then update these files so they keep matching.

## Kept outside the repository

- `META_PAGE_TOKEN`, a function secret set in Supabase, is needed for Facebook and Instagram.
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are supplied by Supabase.
- The notification key pair is made by `push-send` on first use and stored in the database.

## Rebuilding in a new project

1. Change the project address, `lycxezozibarezcwlrrd`, in `schema.sql`, `config.toml`, `index.html` and `admin/index.html`, and the public key in both HTML files.
2. Run `schema.sql` on the empty project, then deploy the three functions.
3. Restore the club's content from a backup saved in the organiser app, and add the first organiser to `club_admins` with the role `master`.
