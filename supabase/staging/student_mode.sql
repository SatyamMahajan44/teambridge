-- STAGING ONLY. NEVER RUN THIS ON THE PRODUCTION DATABASE.
--
-- Lets a staging copy of TeamBridge hold student test accounts for synthetic user testing. It lives
-- outside supabase/migrations so `supabase db push` never applies it. Pair it with the build flag
-- VITE_STUDENT_MODE=staging-test (see src/config/studentMode.ts).
--
-- Adults (coach, mentor) must still attest they are 18 or older; only the student role may not.

alter table public.profiles drop constraint profiles_role_kind_check;
alter table public.profiles add constraint profiles_role_kind_check check (role_kind in ('coach', 'mentor', 'student'));

alter table public.profiles drop constraint profiles_adult_attested_check;
alter table public.profiles add constraint profiles_adult_attested_check check (adult_attested or role_kind = 'student');
