# QuestAI V2

Knowledge Hub · RBAC · Live Collaboration · Questionnaire Workspace

---

## How to upload to Lovable

1. Go to [lovable.dev](https://lovable.dev) and create a new project.
2. In Lovable, choose **"Import from GitHub"** or drag-and-drop this folder.
3. Lovable will detect the Vite + React + TypeScript setup automatically.
4. Connect your **Supabase** project (Lovable has a native Supabase integration):
   - In Lovable: Settings → Integrations → Supabase → paste your Project URL and Anon key.
   - These map to `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

---

## Supabase setup (required before the app works)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run the full contents of:
   ```
   supabase/migrations/001_initial_schema.sql
   ```
3. In **Authentication → Providers**, enable **Email** sign-in.
4. Create your first admin user:
   - Go to **Authentication → Users → Invite user** (or use the sign-up form).
   - Then in SQL Editor run:
     ```sql
     UPDATE public.users SET role = 'admin' WHERE email = 'your@email.com';
     ```

---

## Local development

```bash
cp .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY

npm install
npm run dev
```

---

## Feature map

| Feature | Where |
|---|---|
| Login / auth | `src/pages/Login.tsx` + `src/hooks/useAuth.ts` |
| Questionnaire list | `src/pages/Questionnaires.tsx` |
| Answer review workspace | `src/pages/ReviewAnswers.tsx` |
| Status badges | `src/components/StatusBadge.tsx` |
| Source panel (expandable) | `src/components/SourcePanel.tsx` |
| Live presence bar | `src/components/PresenceBar.tsx` |
| Row locking | `src/hooks/useCollaboration.ts` |
| Knowledge Hub (admin) | `src/pages/KnowledgeHub.tsx` |
| Knowledge Gaps | `src/pages/KnowledgeGaps.tsx` |
| DB schema + RLS | `supabase/migrations/001_initial_schema.sql` |

---

## RBAC

| Action | Admin | Reviewer |
|---|---|---|
| View Knowledge Hub | Yes | No |
| Toggle document sync | Yes | No |
| Add / edit / delete KB entries | Yes | No |
| Upload questionnaire | Yes | Yes |
| Edit / approve / flag answers | Yes | Yes |
| View knowledge gaps | Yes | Yes |
