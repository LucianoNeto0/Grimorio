import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { baseSheet, type Preset } from "@/lib/rpg/sheet";
import { KEYS, load, save } from "@/lib/rpg/storage";
import { RpgProvider } from "@/lib/rpg/store";
import { useRpg } from "@/lib/rpg/useRpg";
import { ExpandedCard, Hand } from "./RoomHand";

vi.mock("./AiDialog", () => ({ AiDialog: () => null }));
const check = vi.fn();
function Selected({ id }: { id: string }) {
  const { presets, ready } = useRpg();
  if (!ready) return null;
  const p = presets.find((item) => item.id === id)!;
  return <ExpandedCard card={{ id, name: p.name, sheet: p.data }} close={() => {}} check={check} />;
}
beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
  check.mockReset();
  const first = baseSheet();
  save(KEYS.sheet, first);
  save(KEYS.active, "A");
  save(KEYS.presets, [
    { id: "A", name: "Lia", data: first },
    { id: "B", name: "Caio", data: baseSheet() },
  ]);
});
afterEach(() => vi.unstubAllGlobals());
it.each(["A", "B"])("saves XP in %s without overwriting the other sheet", (id) => {
  render(
    <RpgProvider>
      <Selected id={id} />
    </RpgProvider>,
  );
  fireEvent.change(screen.getByLabelText("XP recebido"), { target: { value: "125" } });
  fireEvent.click(screen.getByText("Somar XP"));
  const presets = load<Preset[]>(KEYS.presets, []);
  expect(presets.find((p) => p.id === id)?.data.head.at(-1)).toMatchObject({ l: "XP", v: "125" });
  expect(presets.find((p) => p.id !== id)?.data.head.some((f) => f.l === "XP")).toBe(false);
  expect(load(KEYS.sheet, null)).toEqual(presets[0]?.data);
  fireEvent.click(screen.getByLabelText("Rolar d20 para FOR"));
  expect(check).toHaveBeenCalledWith("FOR", 20, 0);
});
it("shows all five cards and opens the selected character", () => {
  const cards = ["Ana", "Bia", "Caio", "Lia", "Rui"].map((name) => ({
    id: name,
    name,
    sheet: baseSheet(),
  }));
  const open = vi.fn();
  render(<Hand cards={cards} open={open} />);
  expect(screen.getAllByRole("button")).toHaveLength(5);
  fireEvent.click(screen.getByTitle("Caio"));
  expect(open).toHaveBeenCalledWith(cards[2]);
});
