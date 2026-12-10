"use client";
import { useState } from "react";
import { routeInstructions } from "../lib/route-instructions";
import type { RouteStaff } from "../lib/route-registration";
import { UiIcon } from "./ui-icons";

export function RouteDerivationFields({ units, staff, currentUnitId }: { units: Array<{ id: string; code: string; name: string }>; staff: RouteStaff[]; currentUnitId: string }) {
  const [query, setQuery] = useState("");
  const [unitId, setUnitId] = useState("");
  const [recipientId, setRecipientId] = useState("");
  const [instruction, setInstruction] = useState("");
  const availableUnits = units.filter((unit) => unit.id !== currentUnitId);
  const matches = availableUnits.filter((unit) => `${unit.name} ${unit.code}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()));
  const destination = availableUnits.find((unit) => unit.id === unitId);
  const recipients = staff.filter((person) => person.unitId === unitId);
  const recipient = recipients.find((person) => String(person.id) === recipientId);
  function chooseUnit(id: string) {
    setUnitId(id);
    const people = staff.filter((person) => person.unitId === id);
    setRecipientId(people.length === 1 ? String(people[0].id) : "");
  }
  return <>
    <fieldset className="routeDestinationPicker"><legend>Unidad de destino</legend>
      <div className="routeDestinationSearch"><UiIcon name="search" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar dirección o unidad" aria-label="Buscar dirección o unidad de destino" /></div>
      <div className="routeDestinationOptions">{matches.map((unit) => <label key={unit.id} className={unitId === unit.id ? "chosen" : ""}><input type="radio" name="destinationUnitId" value={unit.id} checked={unitId === unit.id} onChange={() => chooseUnit(unit.id)} required={!unitId} /><span>{unit.name}</span><small>{unit.code}</small></label>)}{!matches.length && <p>No se encontraron unidades.</p>}</div>
      {destination && !matches.some((unit) => unit.id === destination.id) && <input type="hidden" name="destinationUnitId" value={unitId} />}
    </fieldset>
    {destination && <><label>Quién recibe<select name="destinationStaffId" value={recipientId} onChange={(event) => setRecipientId(event.target.value)}><option value="">Recepción de la unidad</option>{recipients.map((person) => <option key={person.id} value={person.id}>{person.firstNames} {person.lastNames} · {person.position}</option>)}</select></label><div className="routeDeliveryPreview"><small>ENTREGA A</small><strong>{destination.name}</strong><span>{recipient ? `${recipient.firstNames} ${recipient.lastNames}` : "Recepción de la unidad"}</span>{recipient && <span>{recipient.position}</span>}</div></>}
    <label>Instrucción<select name="instruction" value={instruction} onChange={(event) => setInstruction(event.target.value)} required><option value="" disabled>Selecciona una instrucción</option>{routeInstructions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
    {instruction === "otro" && <label>Otra instrucción<textarea name="otherInstruction" rows={3} required minLength={5} maxLength={1000} placeholder="Describe la instrucción" /></label>}
  </>;
}
