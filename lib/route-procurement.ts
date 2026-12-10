export type RoutePurpose = "general" | "contratacion" | "pago";
export const procurementStages = [
  { code: "solicitud_inicio", label: "Solicitud de inicio", evidence: "Certificación presupuestaria" },
  { code: "preparacion", label: "Revisión de Contrataciones", evidence: "Informe de revisión de documentos" },
  { code: "autorizacion", label: "Inicio autorizado", evidence: "Autorización de RPA/RPC" },
  { code: "adjudicacion", label: "Selección y adjudicación", evidence: "Documento de adjudicación" },
  { code: "formalizacion", label: "Contrato u orden emitida", evidence: "Contrato, orden de compra o de servicio" },
  { code: "conformidad", label: "Recepción y conformidad", evidence: "Acta de recepción o informe de conformidad" },
] as const;
export const paymentStages = [
  { code: "solicitud_pago", label: "Solicitud de pago", evidence: "Solicitud dirigida a Alcaldía" },
  { code: "revision_pago", label: "Revisión financiera", evidence: "Informe o liquidación para pago" },
  { code: "pagado", label: "Pago registrado", evidence: "Comprobante de pago SIGEP o cheque pagado" },
] as const;
export function stagesForPurpose(purpose: string) { return purpose === "pago" ? paymentStages : procurementStages; }
export function nextProcessStage(purpose: string, stage: string) {
  const stages = stagesForPurpose(purpose);
  const index = stages.findIndex((item) => item.code === stage);
  return index < 0 ? undefined : stages[index + 1];
}
export function validateProcessAdvance(purpose: string, current: string, next: string, reference: string) {
  if (nextProcessStage(purpose, current)?.code !== next) throw new Error("La etapa cambió o no corresponde al siguiente paso. Actualiza el expediente.");
  if (reference.trim().length < 5) throw new Error("Registra la referencia del documento que respalda esta etapa.");
}
export function canFinishProcess(purpose: string, stage: string) {
  return purpose === "pago" ? stage === "pagado" : purpose === "contratacion" ? stage === "conformidad" : true;
}
