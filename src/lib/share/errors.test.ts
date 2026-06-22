import { describe, it, expect } from "vitest";
import { UnknownShareFieldError, PayloadTooLargeError } from "./errors";

describe("UnknownShareFieldError", () => {
  it("name is UnknownShareFieldError", () => {
    const err = new UnknownShareFieldError("SomeField");
    expect(err.name).toBe("UnknownShareFieldError");
  });

  it("fieldName matches the constructor argument", () => {
    const err = new UnknownShareFieldError("Foo");
    expect(err.fieldName).toBe("Foo");
  });

  it("message contains the field name", () => {
    const err = new UnknownShareFieldError("Foo");
    expect(err.message).toContain("Foo");
  });

  it("is an instance of Error", () => {
    const err = new UnknownShareFieldError("Bar");
    expect(err instanceof Error).toBe(true);
  });
});

describe("PayloadTooLargeError", () => {
  it("name is PayloadTooLargeError", () => {
    const err = new PayloadTooLargeError(2_000_000, 1_048_576);
    expect(err.name).toBe("PayloadTooLargeError");
  });

  it("actualBytes matches the first constructor argument", () => {
    const err = new PayloadTooLargeError(2_000_000, 1_048_576);
    expect(err.actualBytes).toBe(2_000_000);
  });

  it("limitBytes matches the second constructor argument", () => {
    const err = new PayloadTooLargeError(2_000_000, 1_048_576);
    expect(err.limitBytes).toBe(1_048_576);
  });

  it("message contains the actual byte count", () => {
    const err = new PayloadTooLargeError(2_000_000, 1_048_576);
    expect(err.message).toContain("2000000");
  });

  it("message contains the limit byte count", () => {
    const err = new PayloadTooLargeError(2_000_000, 1_048_576);
    expect(err.message).toContain("1048576");
  });

  it("is an instance of Error", () => {
    const err = new PayloadTooLargeError(2_000_000, 1_048_576);
    expect(err instanceof Error).toBe(true);
  });
});
