import { MODULE_ID } from "../constants.js";
import { getUnit } from "../units/unit.js";
import { getDivision, getTokenDivision } from "./division.js";

const MACRO_KEY = "addToDivision";

export async function addToDivision() {
  const tokens = (canvas.tokens?.controlled ?? []).map(token => token.document);
  if (!tokens.length) {
    ui.notifications.warn("Select one or more unit tokens to add to a division.");
    return;
  }

  const eligible = tokens.filter(token => getUnit(token.actor) && !getTokenDivision(token) &&
    token.canUserModify(game.user, "update"));
  if (!eligible.length) {
    ui.notifications.warn("None of the selected tokens are unassigned Axona units you can edit.");
    return;
  }

  const divisions = game.actors.contents
    .filter(candidate => getDivision(candidate) && candidate.visible && candidate.isOwner)
    .sort((a, b) => a.name.localeCompare(b.name));
  if (!divisions.length) {
    ui.notifications.warn("There are no divisions you can edit.");
    return;
  }

  const escape = foundry.utils.escapeHTML;
  const options = divisions.map(division => `<option value="${division.id}">${escape(division.name)}</option>`).join("");
  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Add to Division" },
    content: `
      <p>Add <strong>${eligible.length}</strong> unit${eligible.length === 1 ? "" : "s"} to:</p>
      <div class="form-group">
        <select name="divisionId" aria-label="Division">${options}</select>
      </div>`,
    rejectClose: false,
    ok: {
      label: "Add",
      callback: (event, button) => new foundry.applications.ux.FormDataExtended(button.form).object
    }
  });

  const division = game.actors.get(result?.divisionId);
  if (!division) return;
  if (!getDivision(division) || !division.isOwner) {
    ui.notifications.warn("You cannot edit that division.");
    return;
  }

  await canvas.scene.updateEmbeddedDocuments("Token", eligible.map(token => ({
    _id: token.id,
    [`flags.${MODULE_ID}.divisionId`]: division.id
  })));

  const skipped = tokens.length - eligible.length;
  const note = skipped ? ` ${skipped} skipped (not an unassigned unit you can edit).` : "";
  ui.notifications.info(`Added ${eligible.length} unit${eligible.length === 1 ? "" : "s"} to ${division.name}.${note}`);
}

// Creates the "Add to Division" macro once so it appears in the macro directory.
export function registerAddToDivisionMacro() {
  Hooks.once("ready", async () => {
    if (!game.user.isGM) return;
    if (game.macros.contents.some(macro => macro.getFlag(MODULE_ID, "macro") === MACRO_KEY)) return;
    await Macro.create({
      name: "Add to Division",
      type: "script",
      img: "icons/svg/combat.svg",
      command: `game.modules.get("${MODULE_ID}").api.addToDivision();`,
      flags: { [MODULE_ID]: { macro: MACRO_KEY } }
    });
  });
}
