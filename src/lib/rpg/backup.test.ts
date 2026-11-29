import { expect, it } from "vitest";
import { createCharacterBackup, restoreCharacterBackup } from "./backup";
import { baseSheet, type Preset } from "./sheet";

it("exports the open and saved sheets and restores them as independent copies", () => {
  const open = baseSheet();
  const old: Preset = { id: "original", name: "Arquivo de mesa", data: baseSheet() };
  open.head[0]!.v = "Aria <apelido>";
  const entries = restoreCharacterBackup(createCharacterBackup(open, [old]));
  expect(entries.map(({ name }) => name)).toEqual(["Arquivo de mesa", "Aria <apelido>"]);
  expect(entries[0]?.id).not.toBe(old.id);
  expect(entries[1]?.data).toEqual(open);
});

it("rejects remote image references and unsupported formats before storing a backup", () => {
  const data = { ...baseSheet(), photo: "https://images.example/avatar.png" };
  const envelope = {
    format: "grimorio-characters",
    version: 1,
    characters: [{ name: "Teste", data }],
  };
  expect(() => restoreCharacterBackup(JSON.stringify(envelope))).toThrow();
  expect(() => restoreCharacterBackup(JSON.stringify({ ...envelope, version: 10 }))).toThrow();
});
