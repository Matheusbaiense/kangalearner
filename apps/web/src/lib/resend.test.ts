import { expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  }
}));

import { resend } from "./resend";

const mail = { from: "a@b.co", to: "c@d.co", subject: "s", html: "h" };

it("throws when Resend returns an error, resolves otherwise", async () => {
  vi.stubEnv("RESEND_API_KEY", "test");
  send.mockResolvedValueOnce({ data: null, error: { name: "validation_error", message: "x" } });
  await expect(resend.emails.send(mail)).rejects.toThrow("validation_error");

  send.mockResolvedValueOnce({ data: { id: "1" }, error: null });
  await expect(resend.emails.send(mail)).resolves.toMatchObject({ data: { id: "1" } });
});
