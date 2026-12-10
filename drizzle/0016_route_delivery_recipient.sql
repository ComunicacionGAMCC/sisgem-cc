ALTER TABLE "derivaciones" ADD COLUMN "destinatario_personal_id" integer;--> statement-breakpoint
ALTER TABLE "derivaciones" ADD COLUMN "destinatario_nombre" varchar(300);--> statement-breakpoint
ALTER TABLE "derivaciones" ADD COLUMN "destinatario_cargo" varchar(240);--> statement-breakpoint
ALTER TABLE "derivaciones" ADD COLUMN "recibido_por_nombre" varchar(220);--> statement-breakpoint
ALTER TABLE "derivaciones" ADD CONSTRAINT "derivaciones_destinatario_personal_id_rrhh_personal_id_fk" FOREIGN KEY ("destinatario_personal_id") REFERENCES "public"."rrhh_personal"("id") ON DELETE set null ON UPDATE no action;