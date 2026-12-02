import { describe, expect, it } from "vitest";
import { parseHeroTitle, parseSite, promoActive, promoKey, sectionText, themeCss, themeVars } from "@/lib/site";

describe("parseSite", () => {
  it("data kosong -> bawaan Neon dengan semua section", () => {
    const s = parseSite(null);
    expect(s.template).toBe("neon");
    expect(s.sections.map((x) => x.id)).toContain("faq");
    expect(s.sections.find((x) => x.id === "booking")?.visible).toBe(true);
    expect(s.sections.find((x) => x.id === "gallery")?.visible).toBe(false);
  });
  it("membuang nilai berbahaya / tidak valid", () => {
    const s = parseSite({
      template: "hack",
      accent: "red;}body{display:none",
      logo_url: "javascript:alert(1)",
      gallery: ["https://a.test/x.jpg", "data:image/png;base64,xx", "https://b.test/y.jpg') "],
      sections: [{ id: "faq", visible: true }, { id: "faq", visible: false }, { id: "nope" }],
      testimonials: [
        { name: "A", text: "" },
        { name: "B", text: "Mantap", rating: 9 },
      ],
    });
    expect(s.template).toBe("neon");
    expect(s.accent).toBeNull();
    expect(s.logo_url).toBeNull();
    expect(s.gallery).toEqual(["https://a.test/x.jpg"]);
    expect(s.sections[0]).toEqual({ id: "faq", visible: true });
    expect(s.sections.filter((x) => x.id === "faq")).toHaveLength(1);
    expect(s.testimonials).toEqual([{ name: "B", text: "Mantap", rating: 5 }]);
  });
  it("urutan section mengikuti data tersimpan", () => {
    const s = parseSite({ sections: [{ id: "locations", visible: true, title: "Datang" }] });
    expect(s.sections[0]).toEqual({ id: "locations", visible: true, title: "Datang" });
    expect(s.sections).toHaveLength(11);
  });
});

describe("hero & tema", () => {
  it("*kata* dan _kata_ jadi warna aksen", () => {
    expect(parseHeroTitle("Potong\n*tegas.* Antri _jelas._")).toEqual([
      [{ text: "Potong", tone: "plain" }],
      [
        { text: "tegas.", tone: "primary" },
        { text: " Antri ", tone: "plain" },
        { text: "jelas.", tone: "secondary" },
      ],
    ]);
  });
  it("template minimal membalik warna & aksen kustom dipakai", () => {
    const v = themeVars(parseSite({ template: "minimal", accent: "#123456" }));
    expect(v["--color-ink"]).toBe("#fafaf9");
    expect(v["--color-pole-red"]).toBe("#123456");
    expect(themeCss(parseSite({ template: "minimal" }))).toContain("color-scheme:light");
  });
});

describe("teks section & promo", () => {
  it("teks kosong memakai bawaan, isian owner menimpa", () => {
    const s = parseSite({ sections: [{ id: "capster", visible: true, eyebrow: "Barberman", button: "" }] });
    expect(sectionText(s, "capster")).toMatchObject({
      eyebrow: "Barberman",
      title: "Kenalan dulu.",
      button: "Semua capster",
      nav: "Capster",
    });
    expect(s.sections[0]).toEqual({ id: "capster", visible: true, eyebrow: "Barberman" });
  });
  it("tautan promo hanya https, /path, atau #anchor", () => {
    expect(parseSite({ promo: { button_url: "javascript:alert(1)" } }).promo.button_url).toBe("");
    expect(parseSite({ promo: { button_url: "#booking" } }).promo.button_url).toBe("#booking");
    expect(parseSite({ promo: { button_url: "https://wa.me/62812" } }).promo.button_url).toBe("https://wa.me/62812");
  });
  it("promo aktif sesuai tanggal & isinya", () => {
    const p = parseSite({
      promo: { enabled: true, title: "Diskon", starts_on: "2026-12-01", ends_on: "2026-12-31" },
    }).promo;
    expect(promoActive(p, "2026-11-30")).toBe(false);
    expect(promoActive(p, "2026-12-15")).toBe(true);
    expect(promoActive(p, "2027-01-01")).toBe(false);
    expect(promoActive({ ...p, title: "" }, "2026-12-15")).toBe(false);
    expect(promoKey(p)).not.toBe(promoKey({ ...p, title: "Diskon 30%" }));
  });
});
