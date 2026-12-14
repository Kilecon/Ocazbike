CREATE TABLE `refresh_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at_ms` integer NOT NULL,
	`revoked_at_ms` integer,
	`user_agent` text,
	`created_at_ms` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`expires_at` text GENERATED ALWAYS AS (CASE WHEN expires_at_ms IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%SZ', expires_at_ms / 1000, 'unixepoch') END) VIRTUAL,
	`revoked_at` text GENERATED ALWAYS AS (CASE WHEN revoked_at_ms IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%SZ', revoked_at_ms / 1000, 'unixepoch') END) VIRTUAL,
	`created_at` text GENERATED ALWAYS AS (CASE WHEN created_at_ms IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%SZ', created_at_ms / 1000, 'unixepoch') END) VIRTUAL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `refresh_sessions_token_hash_unique` ON `refresh_sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `refresh_sessions_user_id_idx` ON `refresh_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `refresh_sessions_expires_at_ms_idx` ON `refresh_sessions` (`expires_at_ms`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`email_lookup_hash` text NOT NULL,
	`firstname` text DEFAULT '' NOT NULL,
	`lastname` text DEFAULT '' NOT NULL,
	`encryption_salt` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text DEFAULT 'Subadmin' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`must_change_password` integer DEFAULT false NOT NULL,
	`last_login_at_ms` integer,
	`created_at_ms` integer DEFAULT 0 NOT NULL,
	`updated_at_ms` integer DEFAULT 0 NOT NULL,
	`last_login_at` text GENERATED ALWAYS AS (CASE WHEN last_login_at_ms IS NULL THEN NULL ELSE strftime('%Y/%m/%d : %H:%M:%S', last_login_at_ms / 1000, 'unixepoch') END) VIRTUAL,
	`created_at` text GENERATED ALWAYS AS (strftime('%Y/%m/%d : %H:%M:%S', created_at_ms / 1000, 'unixepoch')) VIRTUAL,
	`updated_at` text GENERATED ALWAYS AS (strftime('%Y/%m/%d : %H:%M:%S', updated_at_ms / 1000, 'unixepoch')) VIRTUAL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_encryption_salt_unique` ON `users` (`encryption_salt`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_lookup_hash_unique` ON `users` (`email_lookup_hash`);--> statement-breakpoint
CREATE TABLE `client_search_trigrams` (
	`client_id` integer NOT NULL,
	`trigram` text NOT NULL,
	PRIMARY KEY(`client_id`, `trigram`),
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `client_search_trigrams_trigram_idx` ON `client_search_trigrams` (`trigram`);--> statement-breakpoint
CREATE TABLE `clients` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`firstname` text NOT NULL,
	`lastname` text NOT NULL,
	`email` text NOT NULL,
	`phone_number` text NOT NULL,
	`address` text,
	`address_complement` text,
	`identity_card_number` text,
	`private_note` text,
	`is_professional` integer DEFAULT false NOT NULL,
	`siret` text,
	`company_name` text,
	`encryption_salt` text NOT NULL,
	`modified_by_user_id` integer,
	`last_modification_ms` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	`created_at_ms` integer DEFAULT (cast((julianday('now') - 2440587.5)*86400000 as integer)) NOT NULL,
	FOREIGN KEY (`modified_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `clients_encryption_salt_unique` ON `clients` (`encryption_salt`);--> statement-breakpoint
CREATE INDEX `clients_last_modification_ms_idx` ON `clients` (`last_modification_ms`);--> statement-breakpoint
CREATE TABLE `document_emails` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`operation_id` integer NOT NULL,
	`kind` text NOT NULL,
	`sent_on_day` text NOT NULL,
	`sent_at_ms` integer NOT NULL,
	`status` text NOT NULL,
	FOREIGN KEY (`operation_id`) REFERENCES `operations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "document_emails_kind_check" CHECK("document_emails"."kind" IN ('quote', 'invoice')),
	CONSTRAINT "document_emails_sent_check" CHECK("document_emails"."sent_at_ms" >= 0),
	CONSTRAINT "document_emails_status_check" CHECK("document_emails"."status" IN ('sending', 'sent'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `document_emails_daily_unique` ON `document_emails` (`operation_id`,`kind`,`sent_on_day`);--> statement-breakpoint
CREATE TABLE `document_sequences` (
	`kind` text NOT NULL,
	`year` integer NOT NULL,
	`last_number` integer NOT NULL,
	PRIMARY KEY(`kind`, `year`),
	CONSTRAINT "document_sequences_kind_check" CHECK("document_sequences"."kind" IN ('quote', 'invoice')),
	CONSTRAINT "document_sequences_number_check" CHECK("document_sequences"."last_number" > 0)
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`operation_id` integer NOT NULL,
	`encrypted_payload` text NOT NULL,
	`encryption_salt` text NOT NULL,
	`document_number` text NOT NULL,
	`status` text NOT NULL,
	`payment_method` text,
	`paid_at_ms` integer,
	`issued_at_ms` integer NOT NULL,
	FOREIGN KEY (`operation_id`) REFERENCES `operations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "invoices_status_check" CHECK("invoices"."status" IN ('paid', 'unpaid')),
	CONSTRAINT "invoices_payment_method_check" CHECK("invoices"."payment_method" IS NULL OR "invoices"."payment_method" IN ('card', 'cheque', 'bank_transfer', 'cash', 'free')),
	CONSTRAINT "invoices_payment_check" CHECK(("invoices"."status" = 'unpaid' AND "invoices"."payment_method" IS NULL AND "invoices"."paid_at_ms" IS NULL) OR ("invoices"."status" = 'paid' AND "invoices"."payment_method" IS NOT NULL AND "invoices"."paid_at_ms" IS NOT NULL AND "invoices"."paid_at_ms" >= "invoices"."issued_at_ms")),
	CONSTRAINT "invoices_issued_check" CHECK("invoices"."issued_at_ms" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_operation_unique` ON `invoices` (`operation_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_document_number_unique` ON `invoices` (`document_number`);--> statement-breakpoint
CREATE INDEX `invoices_status_issued_idx` ON `invoices` (`status`,`issued_at_ms`);--> statement-breakpoint
CREATE TABLE `operation_lines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`operation_id` integer NOT NULL,
	`description` text NOT NULL,
	`quantity` text NOT NULL,
	`unit_price` text NOT NULL,
	`vat_rate` text NOT NULL,
	`discount` text DEFAULT '0' NOT NULL,
	`total` text NOT NULL,
	FOREIGN KEY (`operation_id`) REFERENCES `operations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `operation_lines_operation_id_idx` ON `operation_lines` (`operation_id`);--> statement-breakpoint
CREATE TABLE `operations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`client_id` integer NOT NULL,
	`type` text NOT NULL,
	`date` text GENERATED ALWAYS AS (strftime('%Y-%m-%dT%H:%M:%SZ', date_ms / 1000, 'unixepoch')) VIRTUAL,
	`date_ms` integer NOT NULL,
	`service_start_at_ms` integer,
	`service_end_at_ms` integer,
	`comment` text,
	`status` text NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "operations_type_check" CHECK("operations"."type" IN ('repair', 'purchase', 'sale', 'rental')),
	CONSTRAINT "operations_status_check" CHECK("operations"."status" IN ('pending', 'in_progress', 'payment_pending', 'paid', 'cancelled'))
);
--> statement-breakpoint
CREATE INDEX `operations_date_ms_idx` ON `operations` (`date_ms`);--> statement-breakpoint
CREATE INDEX `operations_client_type_date_ms_idx` ON `operations` (`client_id`,`type`,`date_ms`,`id`);--> statement-breakpoint
CREATE INDEX `operations_status_type_idx` ON `operations` (`status`,`type`);--> statement-breakpoint
CREATE INDEX `operations_type_date_ms_idx` ON `operations` (`type`,`date_ms`,`id`);--> statement-breakpoint
CREATE INDEX `operations_status_date_ms_idx` ON `operations` (`status`,`date_ms`,`id`);--> statement-breakpoint
CREATE INDEX `operations_type_status_date_ms_idx` ON `operations` (`type`,`status`,`date_ms`,`id`);--> statement-breakpoint
CREATE TABLE `quotes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`operation_id` integer NOT NULL,
	`encrypted_payload` text NOT NULL,
	`encryption_salt` text NOT NULL,
	`document_number` text NOT NULL,
	`status` text NOT NULL,
	`issued_at_ms` integer NOT NULL,
	`status_changed_at_ms` integer NOT NULL,
	FOREIGN KEY (`operation_id`) REFERENCES `operations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "quotes_status_check" CHECK("quotes"."status" IN ('accepted', 'pending', 'rejected')),
	CONSTRAINT "quotes_dates_check" CHECK("quotes"."issued_at_ms" >= 0 AND "quotes"."status_changed_at_ms" >= "quotes"."issued_at_ms")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `quotes_operation_unique` ON `quotes` (`operation_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `quotes_document_number_unique` ON `quotes` (`document_number`);--> statement-breakpoint
CREATE INDEX `quotes_status_issued_idx` ON `quotes` (`status`,`issued_at_ms`);--> statement-breakpoint
CREATE TABLE `store_information` (
	`id` text PRIMARY KEY NOT NULL,
	`encrypted_payload` text NOT NULL,
	`encryption_salt` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `support_daily_sequences` (
	`date` text PRIMARY KEY NOT NULL,
	`last_number` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `support_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reference` text NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`encryption_salt` text NOT NULL,
	`status` text DEFAULT 'created' NOT NULL,
	`created_by_user_id` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`discord_notification_status` text DEFAULT 'pending' NOT NULL,
	`discord_notified_at_ms` integer,
	`discord_notification_attempt_at_ms` integer,
	FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "support_requests_type_check" CHECK("support_requests"."type" IN ('SR', 'INC', 'BUG')),
	CONSTRAINT "support_requests_status_check" CHECK("support_requests"."status" IN ('created', 'pending', 'closed')),
	CONSTRAINT "support_requests_notification_status_check" CHECK("support_requests"."discord_notification_status" IN ('pending', 'sending', 'sent', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `support_requests_reference_idx` ON `support_requests` (`reference`);--> statement-breakpoint
CREATE INDEX `support_requests_created_at_idx` ON `support_requests` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `support_requests_status_created_at_idx` ON `support_requests` (`status`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `support_requests_type_created_at_idx` ON `support_requests` (`type`,`created_at`,`id`);--> statement-breakpoint
-- Issued documents are immutable: only their status (and payment) may change.
CREATE TRIGGER quotes_content_immutable
BEFORE UPDATE OF id, operation_id, encrypted_payload, encryption_salt, issued_at_ms, document_number ON quotes
WHEN NEW.id IS NOT OLD.id OR NEW.operation_id IS NOT OLD.operation_id
  OR NEW.encrypted_payload IS NOT OLD.encrypted_payload OR NEW.encryption_salt IS NOT OLD.encryption_salt
  OR NEW.issued_at_ms IS NOT OLD.issued_at_ms OR NEW.document_number IS NOT OLD.document_number
BEGIN
  SELECT RAISE(ABORT, 'Quote content is immutable');
END;
--> statement-breakpoint
CREATE TRIGGER invoices_content_immutable
BEFORE UPDATE OF id, operation_id, encrypted_payload, encryption_salt, issued_at_ms, document_number ON invoices
WHEN NEW.id IS NOT OLD.id OR NEW.operation_id IS NOT OLD.operation_id
  OR NEW.encrypted_payload IS NOT OLD.encrypted_payload OR NEW.encryption_salt IS NOT OLD.encryption_salt
  OR NEW.issued_at_ms IS NOT OLD.issued_at_ms OR NEW.document_number IS NOT OLD.document_number
BEGIN
  SELECT RAISE(ABORT, 'Invoice content is immutable');
END;
