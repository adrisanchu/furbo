import { describe, expect, it } from "vitest";
import { discoverySearch, formatDistance, parseDiscoveryParams, roundCoord } from "./discovery";

describe("parseDiscoveryParams", () => {
  it("falls back to defaults", () => {
    expect(parseDiscoveryParams({})).toEqual({ q: "", near: null, zone: null, km: 25, level: [1, 10], sort: "miembros", view: "lista" });
  });

  it("reads a rounded centre, radius, level range and view", () => {
    expect(
      parseDiscoveryParams({ q: " elipa ", lat: "40.42345", lng: "-3.65678", zona: "Madrid", km: "10", nivel: "4-7", vista: "mapa" }),
    ).toEqual({
      q: "elipa",
      near: { lng: -3.66, lat: 40.42 },
      zone: "Madrid",
      km: 10,
      level: [4, 7],
      sort: "distancia",
      view: "mapa",
    });
  });

  it("ignores invalid values", () => {
    const f = parseDiscoveryParams({ lat: "95", lng: "-3.6", km: "7", nivel: "abc", vista: "satélite" });
    expect(f).toMatchObject({ near: null, km: 25, level: [1, 10], view: "lista" });
    expect(parseDiscoveryParams({ lat: "40.4" }).near).toBeNull();
    expect(parseDiscoveryParams({ lat: "", lng: "" }).near).toBeNull();
    expect(parseDiscoveryParams({ zona: "Getafe" }).zone).toBeNull(); // a name without a centre means nothing
  });

  it("clamps and orders the level range", () => {
    expect(parseDiscoveryParams({ nivel: "8-3" }).level).toEqual([3, 8]);
    expect(parseDiscoveryParams({ nivel: "0-12" }).level).toEqual([1, 10]);
  });
});

describe("sort", () => {
  it("defaults to distance with a centre and to members without one", () => {
    expect(parseDiscoveryParams({ lat: "40.4", lng: "-3.7" }).sort).toBe("distancia");
    expect(parseDiscoveryParams({}).sort).toBe("miembros");
  });

  it("reads a valid order and drops distance without a centre", () => {
    expect(parseDiscoveryParams({ orden: "nivel-asc" }).sort).toBe("nivel-asc");
    expect(parseDiscoveryParams({ lat: "40.4", lng: "-3.7", orden: "nombre" }).sort).toBe("nombre");
    expect(parseDiscoveryParams({ orden: "distancia" }).sort).toBe("miembros");
    expect(parseDiscoveryParams({ orden: "random" }).sort).toBe("miembros");
  });

  it("keeps only non-default orders in the URL", () => {
    const base = parseDiscoveryParams({});
    expect(discoverySearch({ ...base, sort: "nombre" })).toBe("?orden=nombre");
    expect(discoverySearch({ ...base, sort: "miembros" })).toBe("");
    // Removing the centre drops a distance order instead of keeping a dead param.
    expect(discoverySearch({ ...base, sort: "distancia" })).toBe("");
    const near = parseDiscoveryParams({ lat: "40.4", lng: "-3.7" });
    expect(discoverySearch({ ...near, sort: "miembros" })).toBe("?lat=40.4&lng=-3.7&orden=miembros");
  });
});

describe("discoverySearch", () => {
  it("round-trips and leaves defaults out", () => {
    expect(discoverySearch(parseDiscoveryParams({}))).toBe("");
    const filters = parseDiscoveryParams({
      q: "elipa",
      lat: "40.4211",
      lng: "-3.6522",
      zona: "Getafe",
      km: "50",
      nivel: "3-6",
      vista: "mapa",
    });
    const search = discoverySearch(filters);
    expect(search).toBe("?q=elipa&lat=40.42&lng=-3.65&zona=Getafe&km=50&nivel=3-6&vista=mapa");
    expect(parseDiscoveryParams(Object.fromEntries(new URLSearchParams(search)))).toEqual(filters);
  });

  it("drops the radius without a centre", () => {
    expect(discoverySearch({ q: "", near: null, zone: null, km: 5, level: [1, 10], sort: "miembros", view: "lista" })).toBe("");
  });
});

describe("roundCoord", () => {
  it("keeps two decimals (≈1 km)", () => {
    expect(roundCoord(40.416775)).toBe(40.42);
    expect(roundCoord(-3.703790)).toBe(-3.7);
  });
});

describe("formatDistance", () => {
  it("uses metres up close and km further away", () => {
    expect(formatDistance(40)).toBe("100 m");
    expect(formatDistance(830)).toBe("800 m");
    expect(formatDistance(3240)).toBe("3,2 km");
    expect(formatDistance(23600)).toBe("24 km");
  });
});
