import { describe, expect, it } from "vitest";
import { formatNominatimResults, formatPhotonPlace, formatPhotonResults, isValidLngLat, PLACE_LABEL_MAX, type PhotonFeature } from "./geo";

const at = (properties: PhotonFeature["properties"], coordinates: unknown = [-3.65, 40.42]): PhotonFeature => ({
  geometry: { type: "Point", coordinates },
  properties,
});

describe("formatPhotonPlace", () => {
  it("shows a venue with its street and city", () => {
    const place = formatPhotonPlace(
      at({
        osm_type: "W",
        osm_id: 319017692,
        name: "Polideportivo Los Cedros",
        street: "Calle de Ignacio Ellacuría",
        locality: "La Elipa",
        district: "Ciudad Lineal",
        city: "Madrid",
        state: "Comunidad de Madrid",
        countrycode: "ES",
      }),
    );
    expect(place).toEqual({
      id: "W319017692",
      title: "Polideportivo Los Cedros",
      subtitle: "Calle de Ignacio Ellacuría, Madrid",
      label: "Polideportivo Los Cedros, Calle de Ignacio Ellacuría, Madrid",
      lng: -3.65,
      lat: 40.42,
    });
  });

  it("uses street and number as the title of an address", () => {
    const place = formatPhotonPlace(
      at({ housenumber: "50", street: "Calle de Alcalá", city: "Madrid", state: "Comunidad de Madrid", countrycode: "ES" }),
    );
    expect(place).toMatchObject({ title: "Calle de Alcalá, 50", subtitle: "Madrid" });
  });

  it("falls back to the neighbourhood and region outside a city", () => {
    expect(formatPhotonPlace(at({ name: "Getafe", state: "Comunidad de Madrid", countrycode: "ES" }))).toMatchObject({
      title: "Getafe",
      subtitle: "Comunidad de Madrid",
    });
    expect(
      formatPhotonPlace(at({ name: "Campo Municipal", locality: "Valdemorillo", state: "Comunidad de Madrid" })),
    ).toMatchObject({ subtitle: "Valdemorillo, Comunidad de Madrid" });
  });

  it("adds the country only abroad and never repeats parts", () => {
    expect(formatPhotonPlace(at({ name: "Getafe", state: "Bohol", country: "Philippines", countrycode: "PH" }))).toMatchObject({
      label: "Getafe, Bohol, Philippines",
    });
    expect(formatPhotonPlace(at({ name: "Madrid", city: "Madrid", countrycode: "ES" }))).toMatchObject({
      label: "Madrid",
      subtitle: "",
    });
  });

  it("rejects features without coordinates or any name", () => {
    expect(formatPhotonPlace(at({ name: "X" }, null))).toBeNull();
    expect(formatPhotonPlace(at({ name: "X" }, [200, 40]))).toBeNull();
    expect(formatPhotonPlace(at({ countrycode: "ES" }))).toBeNull();
  });

  it("caps the label at the form limit", () => {
    const place = formatPhotonPlace(at({ name: "P".repeat(200), city: "Madrid" }))!;
    expect(place.label).toHaveLength(PLACE_LABEL_MAX);
  });
});

describe("formatPhotonResults", () => {
  it("drops unusable features and repeated labels", () => {
    const body = {
      features: [
        at({ osm_type: "N", osm_id: 1, name: "Campo A", city: "Madrid" }),
        at({ osm_type: "N", osm_id: 2, name: "Campo A", city: "Madrid" }),
        at({ name: "Sin coordenadas" }, null),
        at({ osm_type: "N", osm_id: 3, name: "Campo B", city: "Madrid" }),
      ],
    };
    expect(formatPhotonResults(body).map((p) => p.id)).toEqual(["N1", "N3"]);
    expect(formatPhotonResults(null)).toEqual([]);
    expect(formatPhotonResults({ features: "nope" })).toEqual([]);
  });
});

describe("isValidLngLat", () => {
  it("checks ranges and finite numbers", () => {
    expect(isValidLngLat({ lng: -3.7, lat: 40.4 })).toBe(true);
    expect(isValidLngLat({ lng: 181, lat: 0 })).toBe(false);
    expect(isValidLngLat({ lng: 0, lat: -91 })).toBe(false);
    expect(isValidLngLat({ lng: Number.NaN, lat: 0 })).toBe(false);
    expect(isValidLngLat({ lng: "1", lat: 0 })).toBe(false);
    expect(isValidLngLat(null)).toBe(false);
  });
});

describe("formatNominatimResults", () => {
  it("formats results like Photon's", () => {
    const body = [
      {
        osm_type: "relation",
        osm_id: 342563,
        lat: "38.3436365",
        lon: "-0.4881708",
        name: "Alacant / Alicante",
        address: { city: "Alacant / Alicante", province: "Alacant / Alicante", state: "Comunitat Valenciana", country: "España", country_code: "es" },
      },
      { osm_type: "way", osm_id: 7, lat: "40.4", lon: "-3.7", name: "", address: { road: "Calle de Alcalá", house_number: "50", city: "Madrid", country_code: "es" } },
      { osm_type: "node", osm_id: 9, lat: "nope", lon: "-3.7", name: "Sin punto" },
    ];
    expect(formatNominatimResults(body)).toEqual([
      { id: "R342563", title: "Alacant / Alicante", subtitle: "", label: "Alacant / Alicante", lng: -0.4881708, lat: 38.3436365 },
      { id: "W7", title: "Calle de Alcalá, 50", subtitle: "Madrid", label: "Calle de Alcalá, 50, Madrid", lng: -3.7, lat: 40.4 },
    ]);
    expect(formatNominatimResults({ error: "x" })).toEqual([]);
  });
});
