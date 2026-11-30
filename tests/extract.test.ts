import { describe, expect, it } from "vitest";
import { extractCoursera, extractCredly } from "../lib/extract";

const page = (state: object) => `<html><script>window.__APOLLO_STATE__ = ${JSON.stringify(state)};</script></html>`;

describe("D2 extraction (rules)", () => {
  it("reads a course certificate", () => {
    const html = page({ a: { linked: { __typename: "LinkedAccomplishmentData",
      p: { __typename: "AccomplishmentsSignatureTrackProfile", firstName: "Shi Min", middleName: null, lastName: "Yap" },
      m: { __typename: "AccomplishmentsVCMembership", certificateCode: "ABC123DEF456", grantedAt: 1700000000000 } } },
      c: { __typename: "Course_Course", name: "Excel Basics for Data Analysis", slug: "excel" } });
    const x = extractCoursera(html, "ABC123DEF456", "course");
    expect(x.found).toBe(true);
    expect(x.holderName).toBe("Shi Min Yap");
    expect(x.title).toBe("Excel Basics for Data Analysis");
    expect(x.issuedAt).toBe("2023-11-14");
  });
  it("detects professional certificates from the program description", () => {
    const html = page({
      p: { __typename: "AccomplishmentsSignatureTrackProfile", firstName: "A", lastName: "B" },
      s: { __typename: "AccomplishmentsOnDemandSpecialization", name: "IBM Data Analyst", "metadata@x": { __typename: "M", certificateDescription: "completed the IBM Data Analyst Professional Certificate" } },
      c: { __typename: "CertificateV1", verifyCode: "XYZ", grantedAt: 1 } });
    const x = extractCoursera(html, "XYZ", "specialization");
    expect(x.credentialType).toBe("professional_certificate");
  });
  it("reports not-found when the code is absent", () => {
    expect(extractCoursera(page({ q: { __typename: "Query" } }), "NOPE", "course").found).toBe(false);
    expect(extractCoursera("<html>no state</html>", "NOPE", "course").found).toBe(false);
  });
  it("reads Credly and marks expiry", () => {
    const x = extractCredly(`<meta property="og:title" content="AWS Certified Cloud Practitioner (Expired) was issued by Amazon Web Services Training and Certification to Lim Wei Jie.">`);
    expect(x).toMatchObject({ found: true, holderName: "Lim Wei Jie", title: "AWS Certified Cloud Practitioner", expired: true });
    expect(extractCredly("<title>Credly</title>").found).toBe(false);
  });
});
