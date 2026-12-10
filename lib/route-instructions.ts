export const routeInstructions = [
  { value: "proceder", label: "PROCEDER" },
  { value: "emitir_informe", label: "EMITIR INFORME" },
  { value: "seguir_tramite", label: "SEGUIR TRÁMITE" },
  { value: "otro", label: "OTRO" },
] as const;
export function derivationInstruction(value: unknown, other: unknown) {
  const instruction = routeInstructions.find((item) => item.value === value);
  if (!instruction) throw new Error("Selecciona una instrucción válida.");
  if (instruction.value !== "otro") return instruction.label + ".";
  if (typeof other !== "string" || other.trim().length < 5 || other.trim().length > 1000) throw new Error("Describe la otra instrucción entre 5 y 1000 caracteres.");
  return other.trim();
}
