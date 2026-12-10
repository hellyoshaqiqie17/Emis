CREATE TYPE "public"."alumni_status" AS ENUM('KULIAH', 'BEKERJA', 'WIRAUSAHA', 'MENCARI_KERJA', 'LAINNYA');--> statement-breakpoint
CREATE TYPE "public"."attendance_source" AS ENUM('KIOSK_RFID', 'MANUAL', 'MOBILE_GPS');--> statement-breakpoint
CREATE TYPE "public"."attendance_status" AS ENUM('HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPA');--> statement-breakpoint
CREATE TYPE "public"."bill_status" AS ENUM('BELUM_LUNAS', 'CICILAN', 'LUNAS');--> statement-breakpoint
CREATE TYPE "public"."billing_type" AS ENUM('BULANAN', 'BEBAS');--> statement-breakpoint
CREATE TYPE "public"."cms_post_category" AS ENUM('PENGUMUMAN', 'AGENDA', 'BERITA');--> statement-breakpoint
CREATE TYPE "public"."coa_account_type" AS ENUM('ASET', 'KEWAJIBAN', 'MODAL', 'PENDAPATAN', 'BEBAN');--> statement-breakpoint
CREATE TYPE "public"."employment_status" AS ENUM('PNS', 'PPPK', 'GTY', 'GTT');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('L', 'P');--> statement-breakpoint
CREATE TYPE "public"."guest_status" AS ENUM('INSIDE', 'CHECKED_OUT');--> statement-breakpoint
CREATE TYPE "public"."journal_status" AS ENUM('BERLANGSUNG', 'SELESAI', 'INVAL');--> statement-breakpoint
CREATE TYPE "public"."landing_kind" AS ENUM('PILLAR', 'MODULE');--> statement-breakpoint
CREATE TYPE "public"."leave_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."leave_type" AS ENUM('SAKIT', 'IZIN_TERENCANA', 'DINAS_LUAR');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('TUNAI', 'TRANSFER', 'TABUNGAN', 'QRIS');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('SUPER_ADMIN', 'ADMIN_YAYASAN', 'KETUA_YAYASAN', 'DIREKTUR', 'BENDAHARA_YAYASAN', 'KEPALA_SEKOLAH', 'ADMIN_LEMBAGA', 'TATA_USAHA', 'BENDAHARA_LEMBAGA', 'SARPRAS', 'SATPAM', 'ADMIN_PESANTREN', 'USTADZ', 'GURU', 'WALI_KELAS', 'BK', 'PUSTAKAWAN', 'SISWA', 'CALON_SISWA', 'ORANG_TUA');--> statement-breakpoint
CREATE TYPE "public"."savings_tx_type" AS ENUM('SETOR', 'TARIK');--> statement-breakpoint
CREATE TYPE "public"."school_level" AS ENUM('TK', 'SD', 'SMP', 'SMA', 'SMK', 'PESANTREN');--> statement-breakpoint
CREATE TYPE "public"."semester" AS ENUM('GANJIL', 'GENAP');--> statement-breakpoint
CREATE TYPE "public"."student_status" AS ENUM('AKTIF', 'PINDAH', 'KELUAR', 'LULUS');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."wa_log_status" AS ENUM('QUEUED', 'SENT', 'FAILED');--> statement-breakpoint
CREATE TABLE "academic_years" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"name" varchar(20) NOT NULL,
	"semester" "semester" NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "accounting_journal_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"journal_id" integer NOT NULL,
	"account_id" integer NOT NULL,
	"debit" bigint DEFAULT 0 NOT NULL,
	"credit" bigint DEFAULT 0 NOT NULL,
	"memo" text,
	CONSTRAINT "acct_lines_nonneg" CHECK ("accounting_journal_lines"."debit" >= 0 AND "accounting_journal_lines"."credit" >= 0)
);
--> statement-breakpoint
CREATE TABLE "accounting_journals" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer,
	"journal_no" varchar(48) NOT NULL,
	"entry_date" varchar(10) NOT NULL,
	"description" text NOT NULL,
	"reference" varchar(64),
	"source_type" varchar(24) DEFAULT 'MANUAL' NOT NULL,
	"total_amount" bigint NOT NULL,
	"is_reversed" boolean DEFAULT false NOT NULL,
	"reversed_journal_id" integer,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounting_journals_journal_no_unique" UNIQUE("journal_no")
);
--> statement-breakpoint
CREATE TABLE "alumni" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"full_name" text NOT NULL,
	"nisn" varchar(32),
	"gender" "gender" NOT NULL,
	"phone" varchar(32),
	"graduation_year" integer NOT NULL,
	"status" "alumni_status" NOT NULL,
	"institution_name" text,
	"role_or_major" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_theme_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"accent_preset" varchar(24) DEFAULT 'EMERALD' NOT NULL,
	"radius_preset" varchar(16) DEFAULT 'MD' NOT NULL,
	"sidebar_style" varchar(20) DEFAULT 'INSET' NOT NULL,
	"default_mode" varchar(16) DEFAULT 'SYSTEM' NOT NULL,
	"updated_by" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_theme_settings_foundation_id_unique" UNIQUE("foundation_id")
);
--> statement-breakpoint
CREATE TABLE "asset_categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"code" varchar(24) NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "asset_loans" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"asset_id" integer NOT NULL,
	"borrower_name" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"loan_date" varchar(10) NOT NULL,
	"expected_return_date" varchar(10) NOT NULL,
	"returned_date" varchar(10),
	"purpose" text,
	"status" varchar(20) DEFAULT 'DIPINJAM' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assets" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"category_id" integer,
	"inventory_no" varchar(48) NOT NULL,
	"name" text NOT NULL,
	"funding_source" varchar(40) DEFAULT 'YAYASAN' NOT NULL,
	"location" text NOT NULL,
	"condition" varchar(24) DEFAULT 'BAIK' NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_price" bigint DEFAULT 0 NOT NULL,
	"acquired_date" varchar(10) NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assets_inventory_no_unique" UNIQUE("inventory_no")
);
--> statement-breakpoint
CREATE TABLE "attendances" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"date" varchar(10) NOT NULL,
	"check_in_time" timestamp with time zone,
	"check_out_time" timestamp with time zone,
	"status" "attendance_status" DEFAULT 'HADIR' NOT NULL,
	"source" "attendance_source" DEFAULT 'MANUAL' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"school_id" integer,
	"action" varchar(64) NOT NULL,
	"entity" varchar(64),
	"entity_id" varchar(64),
	"ip" varchar(64),
	"meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bk_cases" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"student_profile_id" integer NOT NULL,
	"rule_id" integer,
	"occurred_at" varchar(24) NOT NULL,
	"points" integer DEFAULT 5 NOT NULL,
	"chronology" text NOT NULL,
	"follow_up" text,
	"status" varchar(20) DEFAULT 'TERCATAT' NOT NULL,
	"recorded_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bk_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"name" text NOT NULL,
	"category" varchar(16) DEFAULT 'RINGAN' NOT NULL,
	"points" integer DEFAULT 5 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "boarding_report_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"foundation_title" text NOT NULL,
	"madrasah_name" text NOT NULL,
	"nsm" varchar(32),
	"address" text,
	"contact" text,
	"headmaster_name" text,
	"headmaster_nip" varchar(32),
	"arabic_title" text DEFAULT 'كشف الدرجات' NOT NULL,
	"label_number" text DEFAULT 'الرقم' NOT NULL,
	"label_word" text DEFAULT 'اللفظ' NOT NULL,
	"label_total" text DEFAULT 'الجملة' NOT NULL,
	"label_average" text DEFAULT 'المتوسط' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "boarding_report_settings_school_id_unique" UNIQUE("school_id")
);
--> statement-breakpoint
CREATE TABLE "calendar_memos" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"school_id" integer,
	"date" varchar(10) NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "canteen_products" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"stand_id" integer NOT NULL,
	"sku" varchar(32) NOT NULL,
	"name" text NOT NULL,
	"category" varchar(32) DEFAULT 'MAKANAN' NOT NULL,
	"price" bigint NOT NULL,
	"stock" integer DEFAULT 20 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "canteen_products_stock_nonneg" CHECK ("canteen_products"."stock" >= 0 AND "canteen_products"."price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "canteen_sales" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"stand_id" integer NOT NULL,
	"receipt_no" varchar(48) NOT NULL,
	"idempotency_key" varchar(120),
	"student_profile_id" integer,
	"buyer_name" text NOT NULL,
	"payment_method" varchar(24) DEFAULT 'TUNAI' NOT NULL,
	"total_amount" bigint NOT NULL,
	"commission_amount" bigint DEFAULT 0 NOT NULL,
	"net_stand_amount" bigint DEFAULT 0 NOT NULL,
	"items_json" jsonb NOT NULL,
	"cashier_id" integer,
	"sold_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canteen_sales_receipt_no_unique" UNIQUE("receipt_no"),
	CONSTRAINT "canteen_sales_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "canteen_settlements" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"stand_id" integer NOT NULL,
	"idempotency_key" varchar(120),
	"amount" bigint NOT NULL,
	"settled_date" varchar(10) NOT NULL,
	"notes" text,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canteen_settlements_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "canteen_stands" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"name" text NOT NULL,
	"owner_name" text NOT NULL,
	"phone" varchar(32),
	"commission_pct" integer DEFAULT 10 NOT NULL,
	"balance" bigint DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canteen_stands_balance_nonneg" CHECK ("canteen_stands"."balance" >= 0)
);
--> statement-breakpoint
CREATE TABLE "cbt_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"exam_id" integer NOT NULL,
	"student_user_id" integer NOT NULL,
	"participant_type" varchar(24) DEFAULT 'SISWA' NOT NULL,
	"started_at" varchar(24) NOT NULL,
	"finished_at" varchar(24),
	"status" varchar(24) DEFAULT 'MENGERJAKAN' NOT NULL,
	"cheat_count" integer DEFAULT 0 NOT NULL,
	"cheat_log" text,
	"answers_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"score" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cbt_exams" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"bank_id" integer NOT NULL,
	"classroom_id" integer,
	"title" text NOT NULL,
	"exam_type" varchar(32) DEFAULT 'UTS' NOT NULL,
	"token" varchar(12) NOT NULL,
	"duration_minutes" integer DEFAULT 60 NOT NULL,
	"passing_score" integer DEFAULT 75 NOT NULL,
	"start_at" varchar(24) NOT NULL,
	"end_at" varchar(24) NOT NULL,
	"status" varchar(24) DEFAULT 'TERJADWAL' NOT NULL,
	"show_results_to_students" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cbt_question_banks" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"teacher_id" integer,
	"code" varchar(32) NOT NULL,
	"title" text NOT NULL,
	"grade_level" varchar(24) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cbt_questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"bank_id" integer NOT NULL,
	"question_type" varchar(24) DEFAULT 'PG' NOT NULL,
	"prompt" text NOT NULL,
	"option_a" text,
	"option_b" text,
	"option_c" text,
	"option_d" text,
	"correct_answer" varchar(8) DEFAULT 'A' NOT NULL,
	"weight" integer DEFAULT 10 NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chart_of_accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"school_id" integer,
	"code" varchar(32) NOT NULL,
	"name" text NOT NULL,
	"account_type" "coa_account_type" NOT NULL,
	"normal_balance" varchar(12) DEFAULT 'DEBIT' NOT NULL,
	"report_group" varchar(24) DEFAULT 'NERACA' NOT NULL,
	"opening_balance" bigint DEFAULT 0 NOT NULL,
	"parent_code" varchar(32),
	"level" integer DEFAULT 2 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "classrooms" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"name" text NOT NULL,
	"grade_level" varchar(24) NOT NULL,
	"homeroom_teacher_id" integer,
	"room_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms_pages" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"slug" varchar(64) NOT NULL,
	"eyebrow" varchar(64) DEFAULT 'PROFIL YAYASAN' NOT NULL,
	"title" text NOT NULL,
	"subtitle" text NOT NULL,
	"body" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cms_pages_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "cms_programs" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"school_id" integer,
	"category" varchar(48) DEFAULT 'AKADEMIK' NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"highlight_metric" varchar(64),
	"sort_order" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms_sliders" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"school_id" integer,
	"eyebrow" varchar(64),
	"title" text NOT NULL,
	"subtitle" text,
	"cta_label" varchar(64),
	"cta_href" text,
	"image_url" text,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms_teams" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"school_id" integer,
	"full_name" text NOT NULL,
	"role_title" text NOT NULL,
	"division" varchar(64) DEFAULT 'PIMPINAN' NOT NULL,
	"bio" text,
	"photo_url" text,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "custom_roles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(80) NOT NULL,
	"code" varchar(48) NOT NULL,
	"description" text,
	"scope" varchar(16) DEFAULT 'UNIT' NOT NULL,
	"school_id" integer,
	"allowed_paths" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "custom_roles_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "custom_translations" (
	"id" serial PRIMARY KEY NOT NULL,
	"key_code" varchar(96) NOT NULL,
	"group_name" varchar(40) DEFAULT 'SHELL' NOT NULL,
	"value_id" text NOT NULL,
	"value_en" text NOT NULL,
	"value_pt" text NOT NULL,
	"value_tet" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "custom_translations_key_code_unique" UNIQUE("key_code")
);
--> statement-breakpoint
CREATE TABLE "erapor_kkms" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"grade_level" varchar(24) NOT NULL,
	"kkm_score" integer DEFAULT 75 NOT NULL,
	"weight_daily" integer DEFAULT 50 NOT NULL,
	"weight_midterm" integer DEFAULT 25 NOT NULL,
	"weight_final" integer DEFAULT 25 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "erapor_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"academic_year_id" integer,
	"active_semester" "semester" DEFAULT 'GANJIL' NOT NULL,
	"period_start" varchar(10) NOT NULL,
	"period_end" varchar(10) NOT NULL,
	"report_issue_date" varchar(10) NOT NULL,
	"issue_city" text DEFAULT 'Jakarta' NOT NULL,
	"principal_note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "erapor_settings_school_id_unique" UNIQUE("school_id")
);
--> statement-breakpoint
CREATE TABLE "fee_categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"name" text NOT NULL,
	"default_amount" bigint NOT NULL,
	"coa_code" varchar(32),
	"billing_type" "billing_type" DEFAULT 'BULANAN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "foundations" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"short_name" text,
	"system_name" text,
	"tagline" text,
	"hero_title" text,
	"hero_subtitle" text,
	"version_tag" varchar(32),
	"address" text,
	"phone" varchar(32),
	"email" text,
	"logo_url" text,
	"chairman_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guest_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"visitor_name" text NOT NULL,
	"institution" text,
	"phone" varchar(32),
	"purpose" text NOT NULL,
	"host_person" text,
	"qr_code" varchar(48) NOT NULL,
	"status" "guest_status" DEFAULT 'INSIDE' NOT NULL,
	"check_in_at" timestamp with time zone DEFAULT now() NOT NULL,
	"check_out_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guest_logs_qr_code_unique" UNIQUE("qr_code")
);
--> statement-breakpoint
CREATE TABLE "holidays" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer,
	"title" text NOT NULL,
	"start_date" varchar(10) NOT NULL,
	"end_date" varchar(10) NOT NULL,
	"is_national" boolean DEFAULT false NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hr_payrolls" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"staff_profile_id" integer NOT NULL,
	"period_month" integer NOT NULL,
	"period_year" integer NOT NULL,
	"jtm_count" integer DEFAULT 0 NOT NULL,
	"present_days" integer DEFAULT 0 NOT NULL,
	"absent_days" integer DEFAULT 0 NOT NULL,
	"base_salary" bigint DEFAULT 0 NOT NULL,
	"allowance" bigint DEFAULT 0 NOT NULL,
	"jtm_honor" bigint DEFAULT 0 NOT NULL,
	"deductions" bigint DEFAULT 0 NOT NULL,
	"take_home_pay" bigint DEFAULT 0 NOT NULL,
	"status" varchar(20) DEFAULT 'DRAFT' NOT NULL,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hr_salary_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"role_key" varchar(40) NOT NULL,
	"role_label" text NOT NULL,
	"base_salary" bigint DEFAULT 2500000 NOT NULL,
	"position_allowance" bigint DEFAULT 500000 NOT NULL,
	"honor_per_jtm" bigint DEFAULT 35000 NOT NULL,
	"absence_penalty_per_day" bigint DEFAULT 50000 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "landing_contents" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"kind" "landing_kind" NOT NULL,
	"key_slug" varchar(48) NOT NULL,
	"label" text NOT NULL,
	"tag" varchar(32) NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"icon_key" varchar(32) NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	CONSTRAINT "landing_contents_key_slug_unique" UNIQUE("key_slug")
);
--> statement-breakpoint
CREATE TABLE "leave_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"type" "leave_type" NOT NULL,
	"start_date" varchar(10) NOT NULL,
	"end_date" varchar(10) NOT NULL,
	"reason" text NOT NULL,
	"attachment_name" text,
	"latitude" double precision,
	"longitude" double precision,
	"status" "leave_status" DEFAULT 'PENDING' NOT NULL,
	"reviewed_by" integer,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "letter_categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"code" varchar(24) NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "letter_format_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"number_pattern" varchar(80) DEFAULT '{SEQ}/{CAT}/{UNIT}/{ROMAN_MONTH}/{YEAR}' NOT NULL,
	"last_letter_seq" integer DEFAULT 0 NOT NULL,
	"header_layout" varchar(24) DEFAULT 'LOGO_KIRI' NOT NULL,
	"header_title" text NOT NULL,
	"header_subtitle" text,
	"footer_note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "letter_format_settings_school_id_unique" UNIQUE("school_id")
);
--> statement-breakpoint
CREATE TABLE "letter_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"category_id" integer,
	"name" text NOT NULL,
	"paper_format" varchar(16) DEFAULT 'A4' NOT NULL,
	"body_html" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "letters" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"direction" varchar(8) NOT NULL,
	"category_id" integer,
	"letter_no" varchar(64) NOT NULL,
	"letter_date" varchar(10) NOT NULL,
	"sender_or_recipient" text NOT NULL,
	"subject" text NOT NULL,
	"signer_name" text,
	"disposition_note" text,
	"attachment_url" text,
	"status" varchar(24) DEFAULT 'DITERIMA' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_books" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"category_id" integer,
	"rack_id" integer,
	"code" varchar(32) NOT NULL,
	"isbn" varchar(32),
	"title" text NOT NULL,
	"author" text NOT NULL,
	"publisher" text,
	"publish_year" integer,
	"total_copies" integer DEFAULT 1 NOT NULL,
	"available_copies" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lib_books_copies_valid" CHECK ("library_books"."available_copies" >= 0 AND "library_books"."available_copies" <= "library_books"."total_copies")
);
--> statement-breakpoint
CREATE TABLE "library_categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"code" varchar(24) NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_ebooks" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"category_id" integer,
	"source_type" varchar(16) DEFAULT 'SEKOLAH' NOT NULL,
	"title" text NOT NULL,
	"author" text NOT NULL,
	"description" text,
	"file_url" text NOT NULL,
	"cover_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_loans" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"loan_code" varchar(48) NOT NULL,
	"book_id" integer NOT NULL,
	"borrower_user_id" integer,
	"borrower_name" text NOT NULL,
	"loan_date" varchar(10) NOT NULL,
	"due_date" varchar(10) NOT NULL,
	"return_date" varchar(10),
	"fine_amount" bigint DEFAULT 0 NOT NULL,
	"status" varchar(20) DEFAULT 'DIPINJAM' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_loans_loan_code_unique" UNIQUE("loan_code")
);
--> statement-breakpoint
CREATE TABLE "library_racks" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"code" varchar(24) NOT NULL,
	"name" text NOT NULL,
	"location" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"fine_per_day" bigint DEFAULT 1000 NOT NULL,
	"max_books" integer DEFAULT 3 NOT NULL,
	"max_days" integer DEFAULT 7 NOT NULL,
	"lost_book_fine" bigint DEFAULT 50000 NOT NULL,
	"fine_billing_type" varchar(24) DEFAULT 'TUNAI' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_settings_school_id_unique" UNIQUE("school_id")
);
--> statement-breakpoint
CREATE TABLE "lms_materials" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"classroom_id" integer,
	"teacher_user_id" integer,
	"title" text NOT NULL,
	"material_type" varchar(24) DEFAULT 'MODUL' NOT NULL,
	"content_summary" text NOT NULL,
	"resource_url" text,
	"due_date" varchar(10),
	"is_published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lms_submissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"material_id" integer NOT NULL,
	"student_profile_id" integer NOT NULL,
	"answer_text" text NOT NULL,
	"attachment_url" text,
	"score" integer,
	"feedback" text,
	"status" varchar(24) DEFAULT 'DIKUMPULKAN' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mading_submissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"author_user_id" integer,
	"author_name" text NOT NULL,
	"classroom_label" varchar(48),
	"category" varchar(32) DEFAULT 'OPINI' NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"status" varchar(24) DEFAULT 'PENDING' NOT NULL,
	"moderator_note" text,
	"moderated_by" integer,
	"moderated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "master_options" (
	"id" serial PRIMARY KEY NOT NULL,
	"category" varchar(48) NOT NULL,
	"code" varchar(64) NOT NULL,
	"label" text NOT NULL,
	"extra_value" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "online_payment_verifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"bill_id" integer NOT NULL,
	"student_profile_id" integer NOT NULL,
	"transfer_amount" bigint NOT NULL,
	"bank_name" text NOT NULL,
	"sender_name" text NOT NULL,
	"proof_ref" text NOT NULL,
	"status" "verification_status" DEFAULT 'PENDING' NOT NULL,
	"rejection_note" text,
	"reviewed_by" integer,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "operational_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"grade_scope" varchar(16) DEFAULT 'GLOBAL' NOT NULL,
	"day_of_week" integer NOT NULL,
	"open_time" varchar(5) DEFAULT '07:00' NOT NULL,
	"close_time" varchar(5) DEFAULT '14:00' NOT NULL,
	"scan_in_start" varchar(5) DEFAULT '06:00' NOT NULL,
	"scan_in_end" varchar(5) DEFAULT '08:00' NOT NULL,
	"late_tolerance_min" integer DEFAULT 15 NOT NULL,
	"scan_out_start" varchar(5) DEFAULT '13:00' NOT NULL,
	"scan_out_end" varchar(5) DEFAULT '17:00' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"bill_id" integer NOT NULL,
	"student_profile_id" integer NOT NULL,
	"receipt_no" varchar(48) NOT NULL,
	"idempotency_key" varchar(120),
	"amount_paid" bigint NOT NULL,
	"method" "payment_method" DEFAULT 'TUNAI' NOT NULL,
	"cashier_id" integer,
	"notes" text,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_transactions_receipt_no_unique" UNIQUE("receipt_no"),
	CONSTRAINT "payment_transactions_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "payment_tx_amount_pos" CHECK ("payment_transactions"."amount_paid" > 0)
);
--> statement-breakpoint
CREATE TABLE "ppdb_applicants" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"wave_id" integer,
	"user_id" integer,
	"registration_no" varchar(32) NOT NULL,
	"full_name" text NOT NULL,
	"nisn" varchar(32),
	"gender" "gender" NOT NULL,
	"origin_school" text NOT NULL,
	"track" varchar(24) DEFAULT 'ZONASI' NOT NULL,
	"parent_name" text NOT NULL,
	"parent_phone" varchar(32) NOT NULL,
	"address" text NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"distance_km" double precision,
	"report_score" double precision DEFAULT 80 NOT NULL,
	"cbt_score" double precision,
	"doc_kk" boolean DEFAULT false NOT NULL,
	"doc_akta" boolean DEFAULT false NOT NULL,
	"doc_rapor" boolean DEFAULT false NOT NULL,
	"doc_photo" boolean DEFAULT false NOT NULL,
	"verification_status" varchar(24) DEFAULT 'PENDING' NOT NULL,
	"selection_status" varchar(24) DEFAULT 'MENUNGGU' NOT NULL,
	"verification_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ppdb_applicants_registration_no_unique" UNIQUE("registration_no")
);
--> statement-breakpoint
CREATE TABLE "ppdb_selection_exams" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"wave_id" integer,
	"cbt_exam_id" integer,
	"title" text NOT NULL,
	"exam_date" varchar(10) NOT NULL,
	"start_time" varchar(5) DEFAULT '08:00' NOT NULL,
	"duration_minutes" integer DEFAULT 60 NOT NULL,
	"passing_score" integer DEFAULT 70 NOT NULL,
	"room_name" text,
	"status" varchar(24) DEFAULT 'TERJADWAL' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ppdb_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"is_open" boolean DEFAULT true NOT NULL,
	"max_zone_radius_km" double precision DEFAULT 5 NOT NULL,
	"min_average_score" double precision DEFAULT 75 NOT NULL,
	"require_kk" boolean DEFAULT true NOT NULL,
	"require_akta" boolean DEFAULT true NOT NULL,
	"require_rapor" boolean DEFAULT true NOT NULL,
	"require_photo" boolean DEFAULT true NOT NULL,
	"announcement_note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ppdb_settings_school_id_unique" UNIQUE("school_id")
);
--> statement-breakpoint
CREATE TABLE "ppdb_waves" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"name" text NOT NULL,
	"academic_year" varchar(20) DEFAULT '2026/2027' NOT NULL,
	"start_date" varchar(10) NOT NULL,
	"end_date" varchar(10) NOT NULL,
	"quota" integer DEFAULT 60 NOT NULL,
	"registration_fee" bigint DEFAULT 150000 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "public_posts" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"school_id" integer,
	"category" "cms_post_category" DEFAULT 'PENGUMUMAN' NOT NULL,
	"slug" varchar(96) NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"content" text NOT NULL,
	"published_date" varchar(10) NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "public_posts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"name" text NOT NULL,
	"code" varchar(32),
	"capacity" integer DEFAULT 32 NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "savings_transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"student_profile_id" integer NOT NULL,
	"type" "savings_tx_type" NOT NULL,
	"amount" bigint NOT NULL,
	"balance_after" bigint NOT NULL,
	"notes" text,
	"operator_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "savings_tx_nonneg" CHECK ("savings_transactions"."amount" > 0 AND "savings_transactions"."balance_after" >= 0)
);
--> statement-breakpoint
CREATE TABLE "schedules" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"academic_year_id" integer NOT NULL,
	"classroom_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"teacher_id" integer NOT NULL,
	"room_id" integer,
	"day_of_week" integer NOT NULL,
	"time_slot_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schools" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"name" text NOT NULL,
	"level" "school_level" NOT NULL,
	"npsn" varchar(16),
	"address" text,
	"open_time" varchar(5) DEFAULT '07:00' NOT NULL,
	"close_time" varchar(5) DEFAULT '14:00' NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"zone_radius_m" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "smart_tarif_matrix" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"fee_category_id" integer NOT NULL,
	"tarif_category_id" integer NOT NULL,
	"amount" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_profiles" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"school_id" integer NOT NULL,
	"front_title" varchar(32),
	"back_title" varchar(32),
	"nip" varchar(32),
	"nuptk" varchar(32),
	"gender" "gender" NOT NULL,
	"birth_place" text,
	"birth_date" varchar(10),
	"address" text,
	"education" varchar(64),
	"rank_grade" varchar(32),
	"children_count" integer DEFAULT 0 NOT NULL,
	"sk_number" varchar(64),
	"sk_date" varchar(10),
	"sk_valid_until" varchar(10),
	"employment_status" "employment_status" DEFAULT 'GTY' NOT NULL,
	"position_title" text DEFAULT 'Guru Mata Pelajaran' NOT NULL,
	"school_status" varchar(24) DEFAULT 'INDUK' NOT NULL,
	"join_date" varchar(10) NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_profiles_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "student_bills" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"student_profile_id" integer NOT NULL,
	"fee_category_id" integer NOT NULL,
	"period_label" varchar(32) NOT NULL,
	"title" text NOT NULL,
	"amount" bigint NOT NULL,
	"paid_amount" bigint DEFAULT 0 NOT NULL,
	"due_date" varchar(10) NOT NULL,
	"status" "bill_status" DEFAULT 'BELUM_LUNAS' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_bills_amounts_valid" CHECK ("student_bills"."amount" >= 0 AND "student_bills"."paid_amount" >= 0 AND "student_bills"."paid_amount" <= "student_bills"."amount")
);
--> statement-breakpoint
CREATE TABLE "student_guardians" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"student_profile_id" integer NOT NULL,
	"guardian_user_id" integer NOT NULL,
	"relationship" varchar(24) DEFAULT 'WALI' NOT NULL,
	"is_primary" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_profiles" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"school_id" integer NOT NULL,
	"classroom_id" integer,
	"nis" varchar(32) NOT NULL,
	"nisn" varchar(32),
	"gender" "gender" NOT NULL,
	"birth_place" text,
	"birth_date" varchar(10),
	"religion" varchar(24),
	"family_status" varchar(32),
	"child_order" integer,
	"address" text,
	"previous_school" text,
	"entry_year" varchar(10),
	"entry_date" varchar(10),
	"accepted_grade" varchar(24),
	"father_name" text,
	"father_job" text,
	"mother_name" text,
	"mother_job" text,
	"parent_address" text,
	"guardian_name" text NOT NULL,
	"guardian_whatsapp" varchar(32) NOT NULL,
	"guardian_job" text,
	"guardian_address" text,
	"status" "student_status" DEFAULT 'AKTIF' NOT NULL,
	"spp_subsidy_percent" integer DEFAULT 0 NOT NULL,
	"tarif_category_id" integer,
	"savings_balance" bigint DEFAULT 0 NOT NULL,
	"has_doc_kk" boolean DEFAULT false NOT NULL,
	"has_doc_ijazah" boolean DEFAULT false NOT NULL,
	"has_doc_skl" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_profiles_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "student_profiles_savings_nonneg" CHECK ("student_profiles"."savings_balance" >= 0)
);
--> statement-breakpoint
CREATE TABLE "subjects" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"code" varchar(24) NOT NULL,
	"name" text NOT NULL,
	"group_name" varchar(64) DEFAULT 'Umum' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "system_maintenance_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_type" varchar(32) NOT NULL,
	"status" varchar(20) DEFAULT 'SUCCESS' NOT NULL,
	"summary" text NOT NULL,
	"details_json" jsonb,
	"executed_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "system_phases" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"phase_number" integer NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	CONSTRAINT "system_phases_phase_number_unique" UNIQUE("phase_number")
);
--> statement-breakpoint
CREATE TABLE "tarif_categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_assignments" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"academic_year_id" integer NOT NULL,
	"teacher_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"classroom_id" integer NOT NULL,
	"weekly_hours" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teaching_journals" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"schedule_id" integer,
	"teacher_id" integer NOT NULL,
	"classroom_id" integer NOT NULL,
	"subject_id" integer NOT NULL,
	"date" varchar(10) NOT NULL,
	"topic" text NOT NULL,
	"notes" text,
	"check_in_at" timestamp with time zone DEFAULT now() NOT NULL,
	"check_out_at" timestamp with time zone,
	"status" "journal_status" DEFAULT 'BERLANGSUNG' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time_slots" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer NOT NULL,
	"day_of_week" integer NOT NULL,
	"slot_number" integer NOT NULL,
	"start_time" varchar(5) NOT NULL,
	"end_time" varchar(5) NOT NULL,
	"is_break" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"username" varchar(64) NOT NULL,
	"email" text,
	"password_hash" text NOT NULL,
	"role" "role" NOT NULL,
	"custom_role_id" integer,
	"custom_allowed_paths" jsonb,
	"school_id" integer,
	"rfid" varchar(64),
	"phone" varchar(32),
	"is_active" boolean DEFAULT true NOT NULL,
	"has_custom_password" boolean DEFAULT false NOT NULL,
	"token_version" integer DEFAULT 1 NOT NULL,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username"),
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_rfid_unique" UNIQUE("rfid")
);
--> statement-breakpoint
CREATE TABLE "wa_broadcast_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"school_id" integer,
	"target_audience" varchar(32) NOT NULL,
	"recipient_phone" varchar(32) NOT NULL,
	"recipient_name" text NOT NULL,
	"message" text NOT NULL,
	"status" "wa_log_status" DEFAULT 'SENT' NOT NULL,
	"provider_response" text,
	"sent_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wa_gateway_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"foundation_id" integer NOT NULL,
	"provider_name" varchar(64) NOT NULL,
	"api_url" text NOT NULL,
	"api_token" text NOT NULL,
	"is_connected" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_journal_lines" ADD CONSTRAINT "accounting_journal_lines_journal_id_accounting_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."accounting_journals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_journal_lines" ADD CONSTRAINT "accounting_journal_lines_account_id_chart_of_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."chart_of_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_journals" ADD CONSTRAINT "accounting_journals_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounting_journals" ADD CONSTRAINT "accounting_journals_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alumni" ADD CONSTRAINT "alumni_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_theme_settings" ADD CONSTRAINT "app_theme_settings_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_theme_settings" ADD CONSTRAINT "app_theme_settings_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_categories" ADD CONSTRAINT "asset_categories_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_category_id_asset_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."asset_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bk_cases" ADD CONSTRAINT "bk_cases_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bk_cases" ADD CONSTRAINT "bk_cases_student_profile_id_student_profiles_id_fk" FOREIGN KEY ("student_profile_id") REFERENCES "public"."student_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bk_cases" ADD CONSTRAINT "bk_cases_rule_id_bk_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."bk_rules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bk_cases" ADD CONSTRAINT "bk_cases_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bk_rules" ADD CONSTRAINT "bk_rules_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boarding_report_settings" ADD CONSTRAINT "boarding_report_settings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_memos" ADD CONSTRAINT "calendar_memos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_memos" ADD CONSTRAINT "calendar_memos_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_products" ADD CONSTRAINT "canteen_products_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_products" ADD CONSTRAINT "canteen_products_stand_id_canteen_stands_id_fk" FOREIGN KEY ("stand_id") REFERENCES "public"."canteen_stands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_sales" ADD CONSTRAINT "canteen_sales_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_sales" ADD CONSTRAINT "canteen_sales_stand_id_canteen_stands_id_fk" FOREIGN KEY ("stand_id") REFERENCES "public"."canteen_stands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_sales" ADD CONSTRAINT "canteen_sales_student_profile_id_student_profiles_id_fk" FOREIGN KEY ("student_profile_id") REFERENCES "public"."student_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_sales" ADD CONSTRAINT "canteen_sales_cashier_id_users_id_fk" FOREIGN KEY ("cashier_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_settlements" ADD CONSTRAINT "canteen_settlements_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_settlements" ADD CONSTRAINT "canteen_settlements_stand_id_canteen_stands_id_fk" FOREIGN KEY ("stand_id") REFERENCES "public"."canteen_stands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_settlements" ADD CONSTRAINT "canteen_settlements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canteen_stands" ADD CONSTRAINT "canteen_stands_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbt_attempts" ADD CONSTRAINT "cbt_attempts_exam_id_cbt_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."cbt_exams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbt_attempts" ADD CONSTRAINT "cbt_attempts_student_user_id_users_id_fk" FOREIGN KEY ("student_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbt_exams" ADD CONSTRAINT "cbt_exams_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbt_exams" ADD CONSTRAINT "cbt_exams_bank_id_cbt_question_banks_id_fk" FOREIGN KEY ("bank_id") REFERENCES "public"."cbt_question_banks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbt_exams" ADD CONSTRAINT "cbt_exams_classroom_id_classrooms_id_fk" FOREIGN KEY ("classroom_id") REFERENCES "public"."classrooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbt_question_banks" ADD CONSTRAINT "cbt_question_banks_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbt_question_banks" ADD CONSTRAINT "cbt_question_banks_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbt_question_banks" ADD CONSTRAINT "cbt_question_banks_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cbt_questions" ADD CONSTRAINT "cbt_questions_bank_id_cbt_question_banks_id_fk" FOREIGN KEY ("bank_id") REFERENCES "public"."cbt_question_banks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chart_of_accounts" ADD CONSTRAINT "chart_of_accounts_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chart_of_accounts" ADD CONSTRAINT "chart_of_accounts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_homeroom_teacher_id_users_id_fk" FOREIGN KEY ("homeroom_teacher_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_pages" ADD CONSTRAINT "cms_pages_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_programs" ADD CONSTRAINT "cms_programs_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_programs" ADD CONSTRAINT "cms_programs_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_sliders" ADD CONSTRAINT "cms_sliders_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_sliders" ADD CONSTRAINT "cms_sliders_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_teams" ADD CONSTRAINT "cms_teams_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms_teams" ADD CONSTRAINT "cms_teams_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erapor_kkms" ADD CONSTRAINT "erapor_kkms_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erapor_kkms" ADD CONSTRAINT "erapor_kkms_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erapor_settings" ADD CONSTRAINT "erapor_settings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "erapor_settings" ADD CONSTRAINT "erapor_settings_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fee_categories" ADD CONSTRAINT "fee_categories_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guest_logs" ADD CONSTRAINT "guest_logs_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payrolls" ADD CONSTRAINT "hr_payrolls_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_payrolls" ADD CONSTRAINT "hr_payrolls_staff_profile_id_staff_profiles_id_fk" FOREIGN KEY ("staff_profile_id") REFERENCES "public"."staff_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_salary_settings" ADD CONSTRAINT "hr_salary_settings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "landing_contents" ADD CONSTRAINT "landing_contents_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letter_categories" ADD CONSTRAINT "letter_categories_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letter_format_settings" ADD CONSTRAINT "letter_format_settings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letter_templates" ADD CONSTRAINT "letter_templates_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letter_templates" ADD CONSTRAINT "letter_templates_category_id_letter_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."letter_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "letters" ADD CONSTRAINT "letters_category_id_letter_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."letter_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_books" ADD CONSTRAINT "library_books_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_books" ADD CONSTRAINT "library_books_category_id_library_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."library_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_books" ADD CONSTRAINT "library_books_rack_id_library_racks_id_fk" FOREIGN KEY ("rack_id") REFERENCES "public"."library_racks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_categories" ADD CONSTRAINT "library_categories_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_ebooks" ADD CONSTRAINT "library_ebooks_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_ebooks" ADD CONSTRAINT "library_ebooks_category_id_library_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."library_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_loans" ADD CONSTRAINT "library_loans_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_loans" ADD CONSTRAINT "library_loans_book_id_library_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."library_books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_loans" ADD CONSTRAINT "library_loans_borrower_user_id_users_id_fk" FOREIGN KEY ("borrower_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_racks" ADD CONSTRAINT "library_racks_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_settings" ADD CONSTRAINT "library_settings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lms_materials" ADD CONSTRAINT "lms_materials_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lms_materials" ADD CONSTRAINT "lms_materials_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lms_materials" ADD CONSTRAINT "lms_materials_classroom_id_classrooms_id_fk" FOREIGN KEY ("classroom_id") REFERENCES "public"."classrooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lms_materials" ADD CONSTRAINT "lms_materials_teacher_user_id_users_id_fk" FOREIGN KEY ("teacher_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lms_submissions" ADD CONSTRAINT "lms_submissions_material_id_lms_materials_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."lms_materials"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lms_submissions" ADD CONSTRAINT "lms_submissions_student_profile_id_student_profiles_id_fk" FOREIGN KEY ("student_profile_id") REFERENCES "public"."student_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mading_submissions" ADD CONSTRAINT "mading_submissions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mading_submissions" ADD CONSTRAINT "mading_submissions_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mading_submissions" ADD CONSTRAINT "mading_submissions_moderated_by_users_id_fk" FOREIGN KEY ("moderated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_payment_verifications" ADD CONSTRAINT "online_payment_verifications_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_payment_verifications" ADD CONSTRAINT "online_payment_verifications_bill_id_student_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."student_bills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_payment_verifications" ADD CONSTRAINT "online_payment_verifications_student_profile_id_student_profiles_id_fk" FOREIGN KEY ("student_profile_id") REFERENCES "public"."student_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_payment_verifications" ADD CONSTRAINT "online_payment_verifications_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operational_rules" ADD CONSTRAINT "operational_rules_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_bill_id_student_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."student_bills"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_student_profile_id_student_profiles_id_fk" FOREIGN KEY ("student_profile_id") REFERENCES "public"."student_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_cashier_id_users_id_fk" FOREIGN KEY ("cashier_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppdb_applicants" ADD CONSTRAINT "ppdb_applicants_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppdb_applicants" ADD CONSTRAINT "ppdb_applicants_wave_id_ppdb_waves_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."ppdb_waves"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppdb_applicants" ADD CONSTRAINT "ppdb_applicants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppdb_selection_exams" ADD CONSTRAINT "ppdb_selection_exams_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppdb_selection_exams" ADD CONSTRAINT "ppdb_selection_exams_wave_id_ppdb_waves_id_fk" FOREIGN KEY ("wave_id") REFERENCES "public"."ppdb_waves"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppdb_selection_exams" ADD CONSTRAINT "ppdb_selection_exams_cbt_exam_id_cbt_exams_id_fk" FOREIGN KEY ("cbt_exam_id") REFERENCES "public"."cbt_exams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppdb_settings" ADD CONSTRAINT "ppdb_settings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ppdb_waves" ADD CONSTRAINT "ppdb_waves_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_posts" ADD CONSTRAINT "public_posts_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_posts" ADD CONSTRAINT "public_posts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_transactions" ADD CONSTRAINT "savings_transactions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_transactions" ADD CONSTRAINT "savings_transactions_student_profile_id_student_profiles_id_fk" FOREIGN KEY ("student_profile_id") REFERENCES "public"."student_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_transactions" ADD CONSTRAINT "savings_transactions_operator_id_users_id_fk" FOREIGN KEY ("operator_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_classroom_id_classrooms_id_fk" FOREIGN KEY ("classroom_id") REFERENCES "public"."classrooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_time_slot_id_time_slots_id_fk" FOREIGN KEY ("time_slot_id") REFERENCES "public"."time_slots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smart_tarif_matrix" ADD CONSTRAINT "smart_tarif_matrix_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smart_tarif_matrix" ADD CONSTRAINT "smart_tarif_matrix_fee_category_id_fee_categories_id_fk" FOREIGN KEY ("fee_category_id") REFERENCES "public"."fee_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "smart_tarif_matrix" ADD CONSTRAINT "smart_tarif_matrix_tarif_category_id_tarif_categories_id_fk" FOREIGN KEY ("tarif_category_id") REFERENCES "public"."tarif_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_bills" ADD CONSTRAINT "student_bills_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_bills" ADD CONSTRAINT "student_bills_student_profile_id_student_profiles_id_fk" FOREIGN KEY ("student_profile_id") REFERENCES "public"."student_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_bills" ADD CONSTRAINT "student_bills_fee_category_id_fee_categories_id_fk" FOREIGN KEY ("fee_category_id") REFERENCES "public"."fee_categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_guardians" ADD CONSTRAINT "student_guardians_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_guardians" ADD CONSTRAINT "student_guardians_student_profile_id_student_profiles_id_fk" FOREIGN KEY ("student_profile_id") REFERENCES "public"."student_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_guardians" ADD CONSTRAINT "student_guardians_guardian_user_id_users_id_fk" FOREIGN KEY ("guardian_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_classroom_id_classrooms_id_fk" FOREIGN KEY ("classroom_id") REFERENCES "public"."classrooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_tarif_category_id_tarif_categories_id_fk" FOREIGN KEY ("tarif_category_id") REFERENCES "public"."tarif_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_maintenance_logs" ADD CONSTRAINT "system_maintenance_logs_executed_by_users_id_fk" FOREIGN KEY ("executed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_phases" ADD CONSTRAINT "system_phases_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarif_categories" ADD CONSTRAINT "tarif_categories_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_academic_year_id_academic_years_id_fk" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_classroom_id_classrooms_id_fk" FOREIGN KEY ("classroom_id") REFERENCES "public"."classrooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_journals" ADD CONSTRAINT "teaching_journals_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_journals" ADD CONSTRAINT "teaching_journals_schedule_id_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."schedules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_journals" ADD CONSTRAINT "teaching_journals_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_journals" ADD CONSTRAINT "teaching_journals_classroom_id_classrooms_id_fk" FOREIGN KEY ("classroom_id") REFERENCES "public"."classrooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_journals" ADD CONSTRAINT "teaching_journals_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_slots" ADD CONSTRAINT "time_slots_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_roles" ADD CONSTRAINT "custom_roles_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_custom_role_id_custom_roles_id_fk" FOREIGN KEY ("custom_role_id") REFERENCES "public"."custom_roles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_broadcast_logs" ADD CONSTRAINT "wa_broadcast_logs_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_broadcast_logs" ADD CONSTRAINT "wa_broadcast_logs_sent_by_users_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wa_gateway_configs" ADD CONSTRAINT "wa_gateway_configs_foundation_id_foundations_id_fk" FOREIGN KEY ("foundation_id") REFERENCES "public"."foundations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "academic_years_school_active_idx" ON "academic_years" USING btree ("school_id","is_active");--> statement-breakpoint
CREATE INDEX "acct_lines_journal_acct_idx" ON "accounting_journal_lines" USING btree ("journal_id","account_id");--> statement-breakpoint
CREATE INDEX "acct_lines_account_idx" ON "accounting_journal_lines" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "acct_journals_school_date_idx" ON "accounting_journals" USING btree ("school_id","entry_date");--> statement-breakpoint
CREATE INDEX "acct_journals_date_idx" ON "accounting_journals" USING btree ("entry_date","school_id");--> statement-breakpoint
CREATE INDEX "alumni_school_year_idx" ON "alumni" USING btree ("school_id","graduation_year");--> statement-breakpoint
CREATE INDEX "asset_categories_school_idx" ON "asset_categories" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "asset_loans_school_status_idx" ON "asset_loans" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "assets_school_deleted_idx" ON "assets" USING btree ("school_id","is_deleted");--> statement-breakpoint
CREATE INDEX "attendances_school_date_idx" ON "attendances" USING btree ("school_id","date");--> statement-breakpoint
CREATE INDEX "attendances_user_date_idx" ON "attendances" USING btree ("user_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "attendances_school_user_date_uniq" ON "attendances" USING btree ("school_id","user_id","date");--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_user_idx" ON "audit_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audit_logs_school_idx" ON "audit_logs" USING btree ("school_id","created_at");--> statement-breakpoint
CREATE INDEX "bk_cases_school_status_idx" ON "bk_cases" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "bk_cases_student_idx" ON "bk_cases" USING btree ("student_profile_id");--> statement-breakpoint
CREATE INDEX "bk_rules_school_idx" ON "bk_rules" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "calendar_memos_school_date_idx" ON "calendar_memos" USING btree ("school_id","date");--> statement-breakpoint
CREATE INDEX "canteen_products_stand_idx" ON "canteen_products" USING btree ("stand_id","is_active");--> statement-breakpoint
CREATE INDEX "canteen_products_school_idx" ON "canteen_products" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "canteen_sales_school_sold_idx" ON "canteen_sales" USING btree ("school_id","sold_at");--> statement-breakpoint
CREATE INDEX "canteen_sales_stand_idx" ON "canteen_sales" USING btree ("stand_id");--> statement-breakpoint
CREATE INDEX "canteen_settlements_stand_idx" ON "canteen_settlements" USING btree ("stand_id");--> statement-breakpoint
CREATE INDEX "canteen_settlements_school_idx" ON "canteen_settlements" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "canteen_stands_school_idx" ON "canteen_stands" USING btree ("school_id","is_active");--> statement-breakpoint
CREATE INDEX "cbt_attempts_exam_status_idx" ON "cbt_attempts" USING btree ("exam_id","status");--> statement-breakpoint
CREATE INDEX "cbt_attempts_student_idx" ON "cbt_attempts" USING btree ("student_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cbt_attempts_exam_student_uniq" ON "cbt_attempts" USING btree ("exam_id","student_user_id");--> statement-breakpoint
CREATE INDEX "cbt_exams_school_status_idx" ON "cbt_exams" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "cbt_banks_school_subject_idx" ON "cbt_question_banks" USING btree ("school_id","subject_id");--> statement-breakpoint
CREATE INDEX "cbt_questions_bank_order_idx" ON "cbt_questions" USING btree ("bank_id","sort_order");--> statement-breakpoint
CREATE INDEX "coa_type_active_idx" ON "chart_of_accounts" USING btree ("account_type","is_active");--> statement-breakpoint
CREATE INDEX "coa_school_idx" ON "chart_of_accounts" USING btree ("school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "coa_school_code_uniq" ON "chart_of_accounts" USING btree ("school_id","code");--> statement-breakpoint
CREATE INDEX "classrooms_school_idx" ON "classrooms" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "cms_programs_active_order_idx" ON "cms_programs" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE INDEX "cms_programs_school_idx" ON "cms_programs" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "cms_sliders_active_order_idx" ON "cms_sliders" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE INDEX "cms_sliders_school_idx" ON "cms_sliders" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "cms_teams_div_order_idx" ON "cms_teams" USING btree ("division","sort_order");--> statement-breakpoint
CREATE INDEX "cms_teams_school_idx" ON "cms_teams" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "custom_roles_school_idx" ON "custom_roles" USING btree ("school_id","is_active");--> statement-breakpoint
CREATE INDEX "custom_trans_group_idx" ON "custom_translations" USING btree ("group_name");--> statement-breakpoint
CREATE INDEX "erapor_kkm_school_grade_idx" ON "erapor_kkms" USING btree ("school_id","grade_level");--> statement-breakpoint
CREATE INDEX "fee_categories_school_idx" ON "fee_categories" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "guest_logs_school_status_idx" ON "guest_logs" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "holidays_school_start_idx" ON "holidays" USING btree ("school_id","start_date");--> statement-breakpoint
CREATE INDEX "hr_payrolls_period_idx" ON "hr_payrolls" USING btree ("school_id","period_year","period_month");--> statement-breakpoint
CREATE INDEX "hr_payrolls_staff_idx" ON "hr_payrolls" USING btree ("staff_profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_payrolls_school_staff_period_uniq" ON "hr_payrolls" USING btree ("school_id","staff_profile_id","period_year","period_month");--> statement-breakpoint
CREATE UNIQUE INDEX "hr_salary_school_role_uniq" ON "hr_salary_settings" USING btree ("school_id","role_key");--> statement-breakpoint
CREATE INDEX "landing_kind_order_idx" ON "landing_contents" USING btree ("kind","sort_order");--> statement-breakpoint
CREATE INDEX "leave_requests_school_status_idx" ON "leave_requests" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "letter_categories_school_idx" ON "letter_categories" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "letter_templates_school_idx" ON "letter_templates" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "letters_school_dir_idx" ON "letters" USING btree ("school_id","direction");--> statement-breakpoint
CREATE UNIQUE INDEX "letters_school_dir_no_uniq" ON "letters" USING btree ("school_id","direction","letter_no");--> statement-breakpoint
CREATE INDEX "lib_books_school_cat_idx" ON "library_books" USING btree ("school_id","category_id");--> statement-breakpoint
CREATE INDEX "lib_categories_school_idx" ON "library_categories" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "lib_ebooks_school_src_idx" ON "library_ebooks" USING btree ("school_id","source_type");--> statement-breakpoint
CREATE INDEX "lib_loans_school_status_idx" ON "library_loans" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "lib_loans_borrower_idx" ON "library_loans" USING btree ("borrower_user_id");--> statement-breakpoint
CREATE INDEX "lib_loans_book_idx" ON "library_loans" USING btree ("book_id");--> statement-breakpoint
CREATE INDEX "lib_racks_school_idx" ON "library_racks" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "lms_materials_school_subj_idx" ON "lms_materials" USING btree ("school_id","subject_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lms_submissions_mat_stu_uniq" ON "lms_submissions" USING btree ("material_id","student_profile_id");--> statement-breakpoint
CREATE INDEX "lms_submissions_student_idx" ON "lms_submissions" USING btree ("student_profile_id");--> statement-breakpoint
CREATE INDEX "mading_school_status_idx" ON "mading_submissions" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "master_options_cat_order_idx" ON "master_options" USING btree ("category","sort_order");--> statement-breakpoint
CREATE INDEX "online_verif_school_status_idx" ON "online_payment_verifications" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "op_rules_school_day_idx" ON "operational_rules" USING btree ("school_id","day_of_week");--> statement-breakpoint
CREATE INDEX "payment_tx_school_paid_idx" ON "payment_transactions" USING btree ("school_id","paid_at");--> statement-breakpoint
CREATE INDEX "payment_tx_student_idx" ON "payment_transactions" USING btree ("student_profile_id");--> statement-breakpoint
CREATE INDEX "payment_tx_bill_idx" ON "payment_transactions" USING btree ("bill_id");--> statement-breakpoint
CREATE INDEX "ppdb_app_school_verif_idx" ON "ppdb_applicants" USING btree ("school_id","verification_status");--> statement-breakpoint
CREATE INDEX "ppdb_app_school_sel_idx" ON "ppdb_applicants" USING btree ("school_id","selection_status");--> statement-breakpoint
CREATE INDEX "ppdb_app_user_idx" ON "ppdb_applicants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "ppdb_app_wave_idx" ON "ppdb_applicants" USING btree ("wave_id");--> statement-breakpoint
CREATE INDEX "ppdb_exams_school_idx" ON "ppdb_selection_exams" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "ppdb_waves_school_active_idx" ON "ppdb_waves" USING btree ("school_id","is_active");--> statement-breakpoint
CREATE INDEX "public_posts_pub_date_idx" ON "public_posts" USING btree ("is_published","published_date");--> statement-breakpoint
CREATE INDEX "public_posts_school_idx" ON "public_posts" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "rooms_school_idx" ON "rooms" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "savings_tx_student_idx" ON "savings_transactions" USING btree ("student_profile_id","created_at");--> statement-breakpoint
CREATE INDEX "savings_tx_school_created_idx" ON "savings_transactions" USING btree ("school_id","created_at");--> statement-breakpoint
CREATE INDEX "schedules_school_day_idx" ON "schedules" USING btree ("school_id","day_of_week");--> statement-breakpoint
CREATE INDEX "schedules_classroom_idx" ON "schedules" USING btree ("classroom_id");--> statement-breakpoint
CREATE INDEX "schedules_teacher_idx" ON "schedules" USING btree ("teacher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "schedules_ay_class_slot_uniq" ON "schedules" USING btree ("academic_year_id","classroom_id","day_of_week","time_slot_id");--> statement-breakpoint
CREATE UNIQUE INDEX "schedules_ay_teacher_slot_uniq" ON "schedules" USING btree ("academic_year_id","teacher_id","day_of_week","time_slot_id");--> statement-breakpoint
CREATE INDEX "stm_school_idx" ON "smart_tarif_matrix" USING btree ("school_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stm_school_fee_tarif_uniq" ON "smart_tarif_matrix" USING btree ("school_id","fee_category_id","tarif_category_id");--> statement-breakpoint
CREATE INDEX "staff_profiles_school_idx" ON "staff_profiles" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "student_bills_school_status_idx" ON "student_bills" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "student_bills_student_idx" ON "student_bills" USING btree ("student_profile_id");--> statement-breakpoint
CREATE INDEX "student_bills_fee_idx" ON "student_bills" USING btree ("fee_category_id");--> statement-breakpoint
CREATE UNIQUE INDEX "student_bills_school_stu_fee_period_uniq" ON "student_bills" USING btree ("school_id","student_profile_id","fee_category_id","period_label");--> statement-breakpoint
CREATE UNIQUE INDEX "student_guardians_pair_uniq" ON "student_guardians" USING btree ("student_profile_id","guardian_user_id");--> statement-breakpoint
CREATE INDEX "student_guardians_guardian_idx" ON "student_guardians" USING btree ("guardian_user_id");--> statement-breakpoint
CREATE INDEX "student_guardians_school_idx" ON "student_guardians" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "student_profiles_school_idx" ON "student_profiles" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "student_profiles_school_status_idx" ON "student_profiles" USING btree ("school_id","status");--> statement-breakpoint
CREATE INDEX "student_profiles_classroom_idx" ON "student_profiles" USING btree ("classroom_id");--> statement-breakpoint
CREATE INDEX "student_profiles_nis_idx" ON "student_profiles" USING btree ("nis");--> statement-breakpoint
CREATE UNIQUE INDEX "student_profiles_school_nis_uniq" ON "student_profiles" USING btree ("school_id", lower(trim("nis")));--> statement-breakpoint
CREATE INDEX "subjects_school_idx" ON "subjects" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "sys_maint_task_idx" ON "system_maintenance_logs" USING btree ("task_type","created_at");--> statement-breakpoint
CREATE INDEX "tarif_categories_school_idx" ON "tarif_categories" USING btree ("school_id");--> statement-breakpoint
CREATE INDEX "ta_school_ay_idx" ON "teaching_assignments" USING btree ("school_id","academic_year_id");--> statement-breakpoint
CREATE INDEX "ta_teacher_idx" ON "teaching_assignments" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "teaching_journals_school_date_idx" ON "teaching_journals" USING btree ("school_id","date");--> statement-breakpoint
CREATE INDEX "teaching_journals_teacher_idx" ON "teaching_journals" USING btree ("teacher_id");--> statement-breakpoint
CREATE INDEX "time_slots_school_day_idx" ON "time_slots" USING btree ("school_id","day_of_week");--> statement-breakpoint
CREATE INDEX "users_school_role_idx" ON "users" USING btree ("school_id","role");--> statement-breakpoint
CREATE INDEX "users_custom_role_idx" ON "users" USING btree ("custom_role_id");--> statement-breakpoint
CREATE INDEX "wa_logs_school_created_idx" ON "wa_broadcast_logs" USING btree ("school_id","created_at");