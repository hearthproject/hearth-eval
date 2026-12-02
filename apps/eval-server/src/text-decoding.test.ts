import { describe, expect, it } from "vitest";
import { decodeTextBuffer } from "./text-decoding.ts";

describe("text artifact decoding", () => {
  it("decodes UTF-8 with or without a BOM", () => {
    expect(decodeTextBuffer(Buffer.from("补丁"))).toBe("补丁");
    expect(decodeTextBuffer(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("补丁")]))).toBe("补丁");
  });

  it("decodes UTF-16 little and big endian BOM files", () => {
    const le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("diff", "utf16le")]);
    const beChars = Buffer.from("diff", "utf16le");
    beChars.swap16();
    const be = Buffer.concat([Buffer.from([0xfe, 0xff]), beChars]);
    expect(decodeTextBuffer(le)).toBe("diff");
    expect(decodeTextBuffer(be)).toBe("diff");
  });
});