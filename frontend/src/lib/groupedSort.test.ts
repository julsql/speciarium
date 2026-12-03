import { sortGroupedRows } from "./groupedSort";

const rows = [
  { name: "Total en commun", isTotal: true, collection_1: 3 },
  { name: "2021", collection_1: 5 },
  { name: "Non spécifié", collection_1: 9 },
  { name: "2019", collection_1: 12 },
  { name: "2024", collection_1: 1 },
];

describe("sortGroupedRows", () => {
  it("sans tri : ordre de l’API", () => {
    expect(sortGroupedRows(rows, null)).toBe(rows);
  });

  it("par nom : années dans l’ordre, « Non spécifié » en dernier, total en tête", () => {
    const asc = sortGroupedRows(rows, { sort: "name", direction: "asc" }).map(
      (r) => r.name,
    );
    expect(asc).toEqual([
      "Total en commun",
      "2019",
      "2021",
      "2024",
      "Non spécifié",
    ]);
    const desc = sortGroupedRows(rows, { sort: "name", direction: "desc" }).map(
      (r) => r.name,
    );
    expect(desc).toEqual([
      "Total en commun",
      "2024",
      "2021",
      "2019",
      "Non spécifié",
    ]);
  });

  it("par effectif d’une collection", () => {
    const asc = sortGroupedRows(rows, {
      sort: "collection_1",
      direction: "asc",
    }).map((r) => r.name);
    expect(asc).toEqual([
      "Total en commun",
      "2024",
      "2021",
      "Non spécifié",
      "2019",
    ]);
  });
});
