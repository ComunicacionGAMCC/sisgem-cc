CREATE TABLE "hojas_ruta_procesos" (
	"hoja_ruta_id" uuid PRIMARY KEY NOT NULL,
	"proposito" varchar(20) NOT NULL,
	"unidad_solicitante_id" uuid NOT NULL,
	"unidad_registro_id" uuid NOT NULL,
	"registrado_por" uuid NOT NULL,
	"hoja_origen_id" uuid,
	"contratacion_id" uuid,
	"etapa" varchar(40) NOT NULL,
	"referencia" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hojas_ruta_procesos_proposito_check" CHECK ("hojas_ruta_procesos"."proposito" in ('contratacion', 'pago')),
	CONSTRAINT "hojas_ruta_procesos_vinculo_check" CHECK (("hojas_ruta_procesos"."proposito" = 'pago' and "hojas_ruta_procesos"."hoja_origen_id" is not null) or ("hojas_ruta_procesos"."proposito" = 'contratacion' and "hojas_ruta_procesos"."hoja_origen_id" is null))
);
--> statement-breakpoint
CREATE TABLE "hojas_ruta_registradores" (
	"oficina" varchar(20) PRIMARY KEY NOT NULL,
	"usuario_id" uuid,
	"nombre" varchar(220) NOT NULL,
	"unidad_id" uuid NOT NULL,
	CONSTRAINT "hojas_ruta_registradores_oficina_check" CHECK ("hojas_ruta_registradores"."oficina" in ('gabinete', 'rpa'))
);
--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" ADD CONSTRAINT "hojas_ruta_procesos_hoja_ruta_id_hojas_de_ruta_id_fk" FOREIGN KEY ("hoja_ruta_id") REFERENCES "public"."hojas_de_ruta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" ADD CONSTRAINT "hojas_ruta_procesos_unidad_solicitante_id_unidades_id_fk" FOREIGN KEY ("unidad_solicitante_id") REFERENCES "public"."unidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" ADD CONSTRAINT "hojas_ruta_procesos_unidad_registro_id_unidades_id_fk" FOREIGN KEY ("unidad_registro_id") REFERENCES "public"."unidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" ADD CONSTRAINT "hojas_ruta_procesos_hoja_origen_id_hojas_de_ruta_id_fk" FOREIGN KEY ("hoja_origen_id") REFERENCES "public"."hojas_de_ruta"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" ADD CONSTRAINT "hojas_ruta_procesos_contratacion_id_contrataciones_id_fk" FOREIGN KEY ("contratacion_id") REFERENCES "public"."contrataciones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hojas_ruta_registradores" ADD CONSTRAINT "hojas_ruta_registradores_unidad_id_unidades_id_fk" FOREIGN KEY ("unidad_id") REFERENCES "public"."unidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hojas_ruta_procesos_solicitante_idx" ON "hojas_ruta_procesos" USING btree ("unidad_solicitante_id");--> statement-breakpoint
CREATE INDEX "hojas_ruta_procesos_origen_idx" ON "hojas_ruta_procesos" USING btree ("hoja_origen_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hojas_ruta_registradores_usuario_uidx" ON "hojas_ruta_registradores" USING btree ("usuario_id");