-- Smart Cendekia QC Remediation Non-Destructive Upgrade Migration (DEF-022 / P0-6)
-- Safe & idempotent for pre-existing populated PostgreSQL 16 / PGlite databases.
BEGIN;

-- 1. New columns
ALTER TABLE "accounting_journals" ADD COLUMN IF NOT EXISTS "is_reversed" boolean DEFAULT false NOT NULL;
ALTER TABLE "accounting_journals" ADD COLUMN IF NOT EXISTS "reversed_journal_id" integer;
ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "school_id" integer;
ALTER TABLE "canteen_sales" ADD COLUMN IF NOT EXISTS "idempotency_key" text;
ALTER TABLE "canteen_settlements" ADD COLUMN IF NOT EXISTS "idempotency_key" text;
ALTER TABLE "letter_format_settings" ADD COLUMN IF NOT EXISTS "last_letter_seq" integer DEFAULT 0 NOT NULL;
ALTER TABLE "payment_transactions" ADD COLUMN IF NOT EXISTS "idempotency_key" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "token_version" integer DEFAULT 1 NOT NULL;

-- 2. Upgrade monetary columns from integer to bigint
ALTER TABLE "accounting_journal_lines" ALTER COLUMN "debit" TYPE bigint;
ALTER TABLE "accounting_journal_lines" ALTER COLUMN "credit" TYPE bigint;
ALTER TABLE "accounting_journals" ALTER COLUMN "total_amount" TYPE bigint;
ALTER TABLE "assets" ALTER COLUMN "unit_price" TYPE bigint;
ALTER TABLE "canteen_products" ALTER COLUMN "price" TYPE bigint;
ALTER TABLE "canteen_sales" ALTER COLUMN "total_amount" TYPE bigint;
ALTER TABLE "canteen_sales" ALTER COLUMN "commission_amount" TYPE bigint;
ALTER TABLE "canteen_sales" ALTER COLUMN "net_stand_amount" TYPE bigint;
ALTER TABLE "canteen_settlements" ALTER COLUMN "amount" TYPE bigint;
ALTER TABLE "canteen_stands" ALTER COLUMN "balance" TYPE bigint;
ALTER TABLE "chart_of_accounts" ALTER COLUMN "opening_balance" TYPE bigint;
ALTER TABLE "fee_categories" ALTER COLUMN "default_amount" TYPE bigint;
ALTER TABLE "hr_payrolls" ALTER COLUMN "base_salary" TYPE bigint;
ALTER TABLE "hr_payrolls" ALTER COLUMN "allowance" TYPE bigint;
ALTER TABLE "hr_payrolls" ALTER COLUMN "jtm_honor" TYPE bigint;
ALTER TABLE "hr_payrolls" ALTER COLUMN "deductions" TYPE bigint;
ALTER TABLE "hr_payrolls" ALTER COLUMN "take_home_pay" TYPE bigint;
ALTER TABLE "hr_salary_settings" ALTER COLUMN "base_salary" TYPE bigint;
ALTER TABLE "hr_salary_settings" ALTER COLUMN "position_allowance" TYPE bigint;
ALTER TABLE "hr_salary_settings" ALTER COLUMN "honor_per_jtm" TYPE bigint;
ALTER TABLE "hr_salary_settings" ALTER COLUMN "absence_penalty_per_day" TYPE bigint;
ALTER TABLE "library_loans" ALTER COLUMN "fine_amount" TYPE bigint;
ALTER TABLE "library_settings" ALTER COLUMN "fine_per_day" TYPE bigint;
ALTER TABLE "library_settings" ALTER COLUMN "lost_book_fine" TYPE bigint;
ALTER TABLE "online_payment_verifications" ALTER COLUMN "transfer_amount" TYPE bigint;
ALTER TABLE "payment_transactions" ALTER COLUMN "amount_paid" TYPE bigint;
ALTER TABLE "ppdb_waves" ALTER COLUMN "registration_fee" TYPE bigint;
ALTER TABLE "savings_transactions" ALTER COLUMN "amount" TYPE bigint;
ALTER TABLE "savings_transactions" ALTER COLUMN "balance_after" TYPE bigint;
ALTER TABLE "smart_tarif_matrix" ALTER COLUMN "amount" TYPE bigint;
ALTER TABLE "student_bills" ALTER COLUMN "amount" TYPE bigint;
ALTER TABLE "student_bills" ALTER COLUMN "paid_amount" TYPE bigint;
ALTER TABLE "student_profiles" ALTER COLUMN "savings_balance" TYPE bigint;

-- 3. Update FK delete behaviors (restrict / set null) & tenant-scoped CoA uniqueness
ALTER TABLE "chart_of_accounts" DROP CONSTRAINT IF EXISTS "chart_of_accounts_code_unique";
ALTER TABLE "accounting_journal_lines" DROP CONSTRAINT IF EXISTS "accounting_journal_lines_account_id_chart_of_accounts_id_fk";
ALTER TABLE "accounting_journal_lines" ADD CONSTRAINT "accounting_journal_lines_account_id_chart_of_accounts_id_fk" FOREIGN KEY (account_id) REFERENCES chart_of_accounts(id) ON DELETE RESTRICT;
ALTER TABLE "audit_logs" DROP CONSTRAINT IF EXISTS "audit_logs_user_id_users_id_fk";
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE "payment_transactions" DROP CONSTRAINT IF EXISTS "payment_transactions_bill_id_student_bills_id_fk";
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_bill_id_student_bills_id_fk" FOREIGN KEY (bill_id) REFERENCES student_bills(id) ON DELETE RESTRICT;
ALTER TABLE "schedules" DROP CONSTRAINT IF EXISTS "schedules_time_slot_id_time_slots_id_fk";
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_time_slot_id_time_slots_id_fk" FOREIGN KEY (time_slot_id) REFERENCES time_slots(id) ON DELETE RESTRICT;

-- 4. Add new CHECK, UNIQUE and FK constraints idempotently
DO $$ BEGIN ALTER TABLE "accounting_journal_lines" ADD CONSTRAINT "acct_lines_nonneg" CHECK (((debit >= 0) AND (credit >= 0))); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_school_id_schools_id_fk" FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE SET NULL; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "canteen_products" ADD CONSTRAINT "canteen_products_stock_nonneg" CHECK (((stock >= 0) AND (price >= 0))); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "canteen_sales" ADD CONSTRAINT "canteen_sales_idempotency_key_unique" UNIQUE (idempotency_key); EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "canteen_settlements" ADD CONSTRAINT "canteen_settlements_idempotency_key_unique" UNIQUE (idempotency_key); EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "canteen_stands" ADD CONSTRAINT "canteen_stands_balance_nonneg" CHECK ((balance >= 0)); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "library_books" ADD CONSTRAINT "lib_books_copies_valid" CHECK (((available_copies >= 0) AND (available_copies <= total_copies))); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_idempotency_key_unique" UNIQUE (idempotency_key); EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_tx_amount_pos" CHECK ((amount_paid > 0)); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "savings_transactions" ADD CONSTRAINT "savings_tx_nonneg" CHECK (((amount > 0) AND (balance_after >= 0))); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "student_bills" ADD CONSTRAINT "student_bills_amounts_valid" CHECK (((amount >= 0) AND (paid_amount >= 0) AND (paid_amount <= amount))); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_savings_nonneg" CHECK ((savings_balance >= 0)); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_tarif_category_id_tarif_categories_id_fk" FOREIGN KEY (tarif_category_id) REFERENCES tarif_categories(id) ON DELETE SET NULL; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 5. Add missing tenant & operational indexes
CREATE INDEX IF NOT EXISTS academic_years_school_active_idx ON public.academic_years USING btree (school_id, is_active);
CREATE INDEX IF NOT EXISTS acct_lines_account_idx ON public.accounting_journal_lines USING btree (account_id);
CREATE INDEX IF NOT EXISTS acct_journals_school_date_idx ON public.accounting_journals USING btree (school_id, entry_date);
CREATE INDEX IF NOT EXISTS alumni_school_year_idx ON public.alumni USING btree (school_id, graduation_year);
CREATE UNIQUE INDEX IF NOT EXISTS attendances_school_user_date_uniq ON public.attendances USING btree (school_id, user_id, date);
CREATE INDEX IF NOT EXISTS audit_logs_school_idx ON public.audit_logs USING btree (school_id, created_at);
CREATE INDEX IF NOT EXISTS audit_logs_user_idx ON public.audit_logs USING btree (user_id);
CREATE INDEX IF NOT EXISTS bk_cases_student_idx ON public.bk_cases USING btree (student_profile_id);
CREATE INDEX IF NOT EXISTS calendar_memos_school_date_idx ON public.calendar_memos USING btree (school_id, date);
CREATE INDEX IF NOT EXISTS canteen_products_school_idx ON public.canteen_products USING btree (school_id);
CREATE UNIQUE INDEX IF NOT EXISTS canteen_sales_idempotency_key_unique ON public.canteen_sales USING btree (idempotency_key);
CREATE INDEX IF NOT EXISTS canteen_sales_stand_idx ON public.canteen_sales USING btree (stand_id);
CREATE UNIQUE INDEX IF NOT EXISTS canteen_settlements_idempotency_key_unique ON public.canteen_settlements USING btree (idempotency_key);
CREATE INDEX IF NOT EXISTS canteen_settlements_school_idx ON public.canteen_settlements USING btree (school_id);
CREATE UNIQUE INDEX IF NOT EXISTS cbt_attempts_exam_student_uniq ON public.cbt_attempts USING btree (exam_id, student_user_id);
CREATE INDEX IF NOT EXISTS cbt_attempts_student_idx ON public.cbt_attempts USING btree (student_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS coa_school_code_uniq ON public.chart_of_accounts USING btree (school_id, code);
CREATE INDEX IF NOT EXISTS coa_school_idx ON public.chart_of_accounts USING btree (school_id);
CREATE INDEX IF NOT EXISTS classrooms_school_idx ON public.classrooms USING btree (school_id);
CREATE INDEX IF NOT EXISTS cms_programs_school_idx ON public.cms_programs USING btree (school_id);
CREATE INDEX IF NOT EXISTS cms_sliders_school_idx ON public.cms_sliders USING btree (school_id);
CREATE INDEX IF NOT EXISTS cms_teams_school_idx ON public.cms_teams USING btree (school_id);
CREATE INDEX IF NOT EXISTS fee_categories_school_idx ON public.fee_categories USING btree (school_id);
CREATE INDEX IF NOT EXISTS guest_logs_school_status_idx ON public.guest_logs USING btree (school_id, status);
CREATE INDEX IF NOT EXISTS holidays_school_start_idx ON public.holidays USING btree (school_id, start_date);
CREATE UNIQUE INDEX IF NOT EXISTS hr_payrolls_school_staff_period_uniq ON public.hr_payrolls USING btree (school_id, staff_profile_id, period_year, period_month);
CREATE INDEX IF NOT EXISTS hr_payrolls_staff_idx ON public.hr_payrolls USING btree (staff_profile_id);
CREATE UNIQUE INDEX IF NOT EXISTS hr_salary_school_role_uniq ON public.hr_salary_settings USING btree (school_id, role_key);
CREATE INDEX IF NOT EXISTS leave_requests_school_status_idx ON public.leave_requests USING btree (school_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS letters_school_dir_no_uniq ON public.letters USING btree (school_id, direction, letter_no);
CREATE INDEX IF NOT EXISTS lib_loans_book_idx ON public.library_loans USING btree (book_id);
CREATE INDEX IF NOT EXISTS lib_loans_borrower_idx ON public.library_loans USING btree (borrower_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS lms_submissions_mat_stu_uniq ON public.lms_submissions USING btree (material_id, student_profile_id);
CREATE INDEX IF NOT EXISTS lms_submissions_student_idx ON public.lms_submissions USING btree (student_profile_id);
CREATE INDEX IF NOT EXISTS op_rules_school_day_idx ON public.operational_rules USING btree (school_id, day_of_week);
CREATE UNIQUE INDEX IF NOT EXISTS payment_transactions_idempotency_key_unique ON public.payment_transactions USING btree (idempotency_key);
CREATE INDEX IF NOT EXISTS payment_tx_bill_idx ON public.payment_transactions USING btree (bill_id);
CREATE INDEX IF NOT EXISTS ppdb_app_user_idx ON public.ppdb_applicants USING btree (user_id);
CREATE INDEX IF NOT EXISTS ppdb_app_wave_idx ON public.ppdb_applicants USING btree (wave_id);
CREATE INDEX IF NOT EXISTS public_posts_school_idx ON public.public_posts USING btree (school_id);
CREATE INDEX IF NOT EXISTS rooms_school_idx ON public.rooms USING btree (school_id);
CREATE INDEX IF NOT EXISTS savings_tx_school_created_idx ON public.savings_transactions USING btree (school_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS schedules_ay_class_slot_uniq ON public.schedules USING btree (academic_year_id, classroom_id, day_of_week, time_slot_id);
CREATE UNIQUE INDEX IF NOT EXISTS schedules_ay_teacher_slot_uniq ON public.schedules USING btree (academic_year_id, teacher_id, day_of_week, time_slot_id);
CREATE INDEX IF NOT EXISTS schedules_classroom_idx ON public.schedules USING btree (classroom_id);
CREATE INDEX IF NOT EXISTS schedules_school_day_idx ON public.schedules USING btree (school_id, day_of_week);
CREATE INDEX IF NOT EXISTS schedules_teacher_idx ON public.schedules USING btree (teacher_id);
CREATE UNIQUE INDEX IF NOT EXISTS stm_school_fee_tarif_uniq ON public.smart_tarif_matrix USING btree (school_id, fee_category_id, tarif_category_id);
CREATE INDEX IF NOT EXISTS stm_school_idx ON public.smart_tarif_matrix USING btree (school_id);
CREATE INDEX IF NOT EXISTS staff_profiles_school_idx ON public.staff_profiles USING btree (school_id);
CREATE INDEX IF NOT EXISTS student_bills_fee_idx ON public.student_bills USING btree (fee_category_id);
CREATE UNIQUE INDEX IF NOT EXISTS student_bills_school_stu_fee_period_uniq ON public.student_bills USING btree (school_id, student_profile_id, fee_category_id, period_label);
CREATE INDEX IF NOT EXISTS student_guardians_guardian_idx ON public.student_guardians USING btree (guardian_user_id);
CREATE UNIQUE INDEX IF NOT EXISTS student_guardians_pair_uniq ON public.student_guardians USING btree (student_profile_id, guardian_user_id);
CREATE INDEX IF NOT EXISTS student_guardians_school_idx ON public.student_guardians USING btree (school_id);
CREATE INDEX IF NOT EXISTS student_profiles_classroom_idx ON public.student_profiles USING btree (classroom_id);
CREATE INDEX IF NOT EXISTS student_profiles_school_idx ON public.student_profiles USING btree (school_id);
CREATE INDEX IF NOT EXISTS student_profiles_school_status_idx ON public.student_profiles USING btree (school_id, status);
CREATE INDEX IF NOT EXISTS subjects_school_idx ON public.subjects USING btree (school_id);
CREATE INDEX IF NOT EXISTS tarif_categories_school_idx ON public.tarif_categories USING btree (school_id);
CREATE INDEX IF NOT EXISTS ta_school_ay_idx ON public.teaching_assignments USING btree (school_id, academic_year_id);
CREATE INDEX IF NOT EXISTS ta_teacher_idx ON public.teaching_assignments USING btree (teacher_id);
CREATE INDEX IF NOT EXISTS teaching_journals_school_date_idx ON public.teaching_journals USING btree (school_id, date);
CREATE INDEX IF NOT EXISTS teaching_journals_teacher_idx ON public.teaching_journals USING btree (teacher_id);
CREATE INDEX IF NOT EXISTS time_slots_school_day_idx ON public.time_slots USING btree (school_id, day_of_week);
ALTER TABLE public.cbt_exams ADD COLUMN IF NOT EXISTS show_results_to_students boolean NOT NULL DEFAULT false;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS has_custom_password boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS student_profiles_nis_idx ON public.student_profiles USING btree (nis);
CREATE UNIQUE INDEX IF NOT EXISTS student_profiles_school_nis_uniq ON public.student_profiles USING btree (school_id, lower(trim(nis)));

-- Custom dynamic role & permission table (additive, zero impact on built-in 20 roles)
CREATE TABLE IF NOT EXISTS public.custom_roles (
  id serial PRIMARY KEY NOT NULL,
  name varchar(80) NOT NULL,
  code varchar(48) NOT NULL,
  description text,
  scope varchar(16) DEFAULT 'UNIT' NOT NULL,
  school_id integer,
  allowed_paths jsonb DEFAULT '[]'::jsonb NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT custom_roles_code_unique UNIQUE (code)
);
CREATE INDEX IF NOT EXISTS custom_roles_school_idx ON public.custom_roles USING btree (school_id, is_active);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'custom_roles_school_id_schools_id_fk'
  ) THEN
    ALTER TABLE public.custom_roles
      ADD CONSTRAINT custom_roles_school_id_schools_id_fk
      FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
END $$;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS custom_role_id integer;
CREATE INDEX IF NOT EXISTS users_custom_role_idx ON public.users USING btree (custom_role_id);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_custom_role_id_custom_roles_id_fk'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_custom_role_id_custom_roles_id_fk
      FOREIGN KEY (custom_role_id) REFERENCES public.custom_roles(id) ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS custom_allowed_paths jsonb;

COMMIT;
