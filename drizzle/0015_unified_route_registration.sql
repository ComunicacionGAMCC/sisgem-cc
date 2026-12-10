CREATE TABLE "hojas_ruta_consultas" (
	"hoja_ruta_id" uuid PRIMARY KEY NOT NULL,
	"codigo_hash" varchar(64) NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"emitido_por" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" DROP CONSTRAINT "hojas_ruta_procesos_proposito_check";--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" DROP CONSTRAINT "hojas_ruta_procesos_vinculo_check";--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" ALTER COLUMN "unidad_solicitante_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "hojas_ruta_consultas" ADD CONSTRAINT "hojas_ruta_consultas_hoja_ruta_id_hojas_de_ruta_id_fk" FOREIGN KEY ("hoja_ruta_id") REFERENCES "public"."hojas_de_ruta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hojas_ruta_consultas_codigo_uidx" ON "hojas_ruta_consultas" USING btree ("codigo_hash");--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" ADD CONSTRAINT "hojas_ruta_procesos_proposito_check" CHECK ("hojas_ruta_procesos"."proposito" in ('general', 'contratacion', 'pago'));--> statement-breakpoint
ALTER TABLE "hojas_ruta_procesos" ADD CONSTRAINT "hojas_ruta_procesos_vinculo_check" CHECK ("hojas_ruta_procesos"."proposito" = 'general' or ("hojas_ruta_procesos"."proposito" = 'pago' and "hojas_ruta_procesos"."hoja_origen_id" is not null) or ("hojas_ruta_procesos"."proposito" = 'contratacion' and "hojas_ruta_procesos"."hoja_origen_id" is null));