import { describe, expect, it } from "vitest";
import {
  isPreviewHost,
  isValidSlug,
  normalizeCustomDomain,
  normalizeHost,
  resolveHost,
  tenantUrl,
} from "@/lib/tenant-host";
import { brandParts } from "@/lib/brand";

const ROOT = "potong.id";

describe("resolveHost", () => {
  it("domain utama & www -> platform", () => {
    expect(resolveHost({ host: "potong.id", rootDomain: ROOT })).toEqual({ kind: "platform" });
    expect(resolveHost({ host: "www.potong.id", rootDomain: ROOT })).toEqual({ kind: "platform" });
    expect(resolveHost({ host: "POTONG.ID:443", rootDomain: ROOT })).toEqual({ kind: "platform" });
  });

  it("subdomain -> toko", () => {
    expect(resolveHost({ host: "kings.potong.id", rootDomain: ROOT })).toEqual({
      kind: "tenant",
      slug: "kings",
      via: "subdomain",
    });
  });

  it("subdomain bertingkat / slug tidak valid -> invalid", () => {
    expect(resolveHost({ host: "a.kings.potong.id", rootDomain: ROOT }).kind).toBe("invalid");
    expect(resolveHost({ host: "-x.potong.id", rootDomain: ROOT }).kind).toBe("invalid");
    expect(resolveHost({ host: "a--b.potong.id", rootDomain: ROOT }).kind).toBe("invalid");
  });

  it("*.localhost untuk development", () => {
    expect(resolveHost({ host: "kings.localhost:3000" })).toMatchObject({ kind: "tenant", slug: "kings" });
  });

  it("host pratinjau: query/cookie lalu fallback default", () => {
    expect(
      resolveHost({ host: "app.vercel.app", rootDomain: ROOT, previewSlug: "kings", defaultSlug: "pole" }),
    ).toEqual({ kind: "tenant", slug: "kings", via: "preview" });
    expect(resolveHost({ host: "app.vercel.app", rootDomain: ROOT, defaultSlug: "pole" })).toMatchObject({
      slug: "pole",
    });
    expect(resolveHost({ host: "app.vercel.app", rootDomain: ROOT })).toEqual({ kind: "platform" });
    // slug pratinjau tidak valid diabaikan
    expect(resolveHost({ host: "localhost:3000", previewSlug: "../x", defaultSlug: "pole" })).toMatchObject({
      slug: "pole",
    });
  });

  it("domain lain -> domain sendiri milik toko (tanpa www)", () => {
    expect(resolveHost({ host: "kingsbarber.com", rootDomain: ROOT, defaultSlug: "pole" })).toEqual({
      kind: "custom",
      domain: "kingsbarber.com",
    });
    expect(resolveHost({ host: "WWW.KingsBarber.co.id:443", rootDomain: ROOT })).toEqual({
      kind: "custom",
      domain: "kingsbarber.co.id",
    });
    expect(resolveHost({ host: "booking.kings.com", rootDomain: ROOT, previewSlug: "pole" })).toEqual({
      kind: "custom",
      domain: "booking.kings.com",
    });
  });

  it("host teknis tetap mode pratinjau", () => {
    for (const h of ["localhost", "127.0.0.1", "pole-barber.vercel.app", "myhost"]) expect(isPreviewHost(h)).toBe(true);
    expect(isPreviewHost("kingsbarber.com")).toBe(false);
  });

  it("query pratinjau tidak berlaku di subdomain toko", () => {
    expect(resolveHost({ host: "kings.potong.id", rootDomain: ROOT, previewSlug: "pole" })).toMatchObject({
      slug: "kings",
    });
  });
});

describe("helper", () => {
  it("normalizeHost & isValidSlug", () => {
    expect(normalizeHost(" Kings.Potong.ID:3000, proxy ")).toBe("kings.potong.id");
    expect(isValidSlug("kings-barber")).toBe(true);
    expect(isValidSlug("ab")).toBe(false);
    expect(isValidSlug("Kings")).toBe(false);
  });

  it("normalizeCustomDomain", () => {
    expect(normalizeCustomDomain(" https://WWW.Kings.com/booking?x=1 ")).toBe("kings.com");
    expect(normalizeCustomDomain("booking.kings.co.id")).toBe("booking.kings.co.id");
    expect(normalizeCustomDomain("kings")).toBeNull();
    expect(normalizeCustomDomain("kings..com")).toBeNull();
    expect(normalizeCustomDomain("-kings.com")).toBeNull();
    expect(normalizeCustomDomain("kings_com.id")).toBeNull();
  });

  it("tenantUrl", () => {
    expect(tenantUrl("kings", ROOT, "/admin")).toBe("https://kings.potong.id/admin");
    expect(tenantUrl("kings", null, "/")).toBe("/?toko=kings");
  });

  it("brandParts memecah nama untuk logo", () => {
    expect(brandParts({ name: "POLE BARBER CO.", short_name: "POLE" })).toEqual({ short: "POLE", rest: "BARBER CO" });
    expect(brandParts({ name: "Kings Barber", short_name: "" })).toEqual({ short: "Kings", rest: "Barber" });
    expect(brandParts({ name: "Cukur Pak Joko", short_name: "JOKO" })).toEqual({ short: "JOKO", rest: "" });
  });
});
