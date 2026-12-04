/*
 * Renders the owner rows from the JSON block #aviso-legal in legal.html, twice:
 * with Spanish labels in the aviso legal (#titular) and with English labels in
 * the Operator section (#operator). That block is the only copy of the owner
 * details. Edit it, not this file. While a required field is empty, or the JSON
 * is invalid, each list adds a "Pendiente" / "Pending" row, and
 * `python3 website/check-site.py --publish` fails.
 * The correo uses the same address rule as the support address (contact.js).
 */
const AVISO_FIELDS = [
  { key: "nombre", label: "Nombre y apellidos", labelEn: "Name", required: true },
  { key: "nif", label: "NIF o NIE", labelEn: "Tax id (NIF or NIE)", required: true },
  { key: "domicilio", label: "Domicilio a efectos de notificaciones", labelEn: "Address for notices", required: true },
  { key: "correo", label: "Correo electrónico", labelEn: "Email", required: true },
  { key: "registro", label: "Datos registrales", labelEn: "Registration", required: false },
];

const AVISO_LISTS = [
  { id: "titular", labelKey: "label", missingLabel: "Datos del titular", missingValue: "Pendiente" },
  { id: "operator", labelKey: "labelEn", missingLabel: "Operator details", missingValue: "Pending" },
];

function avisoData() {
  const block = document.getElementById("aviso-legal");
  if (!block) return null;
  try {
    const data = JSON.parse(block.textContent);
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function avisoValue(data, key) {
  const raw = data ? data[key] : null;
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (value === "") return null;
  if (key === "correo") return typeof supportAddress === "function" ? supportAddress(value) : null;
  return value;
}

function avisoRow(label, value, mail) {
  const row = document.createElement("div");
  const dt = document.createElement("dt");
  const dd = document.createElement("dd");
  dt.textContent = label;
  if (mail) {
    const a = document.createElement("a");
    a.href = `mailto:${value}`;
    a.textContent = value;
    dd.appendChild(a);
  } else {
    dd.textContent = value;
  }
  row.append(dt, dd);
  return row;
}

function renderAviso() {
  const data = avisoData();
  AVISO_LISTS.forEach((target) => {
    const list = document.getElementById(target.id);
    if (!list) return;
    let missing = data === null;
    AVISO_FIELDS.forEach((field) => {
      const value = avisoValue(data, field.key);
      if (value === null) {
        if (field.required) missing = true;
        return;
      }
      list.appendChild(avisoRow(field[target.labelKey], value, field.key === "correo"));
    });
    if (missing) list.appendChild(avisoRow(target.missingLabel, target.missingValue, false));
  });
}

renderAviso();
