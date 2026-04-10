

# Plan: Fix Admin Panel Login, Live Updates, and Add Show Password

## Problems Identified

1. **Admin login always fails**: The `admin_credentials` table has an RLS policy `USING (false)` on SELECT, which blocks ALL client-side queries. The login code tries to query this table directly via the Supabase client, so it always returns no rows — making login impossible regardless of credentials.

2. **Live updates not reaching admin panel**: The `site_analytics` table has no SELECT RLS policy, meaning the realtime subscription cannot read incoming events. Also, realtime may not be enabled on the required tables (`site_analytics`, `profiles`, `rooms`).

3. **No show password button** on admin login form.

4. **File deletion**: Will be verified during testing after fixes.

---

## Implementation Steps

### Step 1: Create an edge function for admin authentication

Since `admin_credentials` correctly blocks direct SELECT access (for security), we need a server-side function to validate credentials.

- Create `supabase/functions/admin-auth/index.ts`
- Accepts POST with `{ admin_id, password }`
- Uses the service role key to query `admin_credentials` server-side
- Returns success/failure (no tokens needed, just validation)
- Update `Admin.tsx` to call this edge function instead of querying the table directly

### Step 2: Fix live updates with database changes

- Add SELECT RLS policy on `site_analytics` for authenticated users (or use a service role approach)
- Enable realtime on `site_analytics`, `profiles`, and `rooms` tables via migration:
  ```sql
  ALTER PUBLICATION supabase_realtime ADD TABLE public.site_analytics;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  ```
- Add a SELECT policy on `site_analytics` so the admin (authenticated user) can read events for the realtime subscription

### Step 3: Add show password toggle on admin login

- Add a state variable `showPassword` to Admin.tsx
- Add an eye icon toggle button next to the password input
- Toggle between `type="password"` and `type="text"`

### Step 4: Reset admin credentials

- Run a migration to ensure a known working admin credential exists in the `admin_credentials` table (e.g. admin/admin or prompt user for desired credentials)

---

## Files to Create/Modify

| File | Action |
|------|--------|
| `supabase/functions/admin-auth/index.ts` | Create — server-side credential validation |
| `src/pages/Admin.tsx` | Modify — use edge function for login, add show password toggle |
| Database migration | Add SELECT policy on `site_analytics`, enable realtime on tables, reset admin credentials |

