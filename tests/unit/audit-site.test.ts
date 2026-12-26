import { expect, it } from "vitest";
import { linkVerdict } from "../../src/application/audit-site";

const origin = "http://127.0.0.1:5173";

it.each(["/docs/v1.2", "/users/john.doe", "/about.html", "/about"])("audits the page %s", (route) => {
  expect(linkVerdict(route, origin)).toEqual({ route, reason: null });
});

it.each(["pdf", "zip", "PNG", "json", "xml", "txt", "csv", "webmanifest"])("leaves out .%s files", (extension) => {
  expect(linkVerdict(`/files/report.${extension}`, origin).reason).toBe(`Not a page (.${extension.toLowerCase()})`);
});
