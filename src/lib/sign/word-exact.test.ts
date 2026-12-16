import { test } from "node:test";
import assert from "node:assert/strict";
import { CHUNK, SIMPLE_MAX, chunks, tempName } from "./word-exact-core";

test("chunked upload: multiples of 320 KiB, covering every byte once", () => {
  assert.equal(CHUNK % (320 * 1024), 0);
  assert.ok(CHUNK < SIMPLE_MAX);
  const size = 10 * 1024 * 1024 - 7;
  const c = chunks(size);
  assert.equal(c[0]![0], 0);
  assert.equal(c.at(-1)![1], size);
  for (let i = 1; i < c.length; i++) assert.equal(c[i]![0], c[i - 1]![1]);
  assert.deepEqual(chunks(5, 10), [[0, 5]]);
});

test("the copy in the app folder never carries the client's file name", () => {
  assert.equal(tempName("1b4e28ba-2fa1-11d2-883f-0016d3cca427"), "fdsign-1b4e28ba-2fa1-11d2-883f-0016d3cca427.docx");
  assert.equal(tempName("../Acme SHA final/"), "fdsign-AcmeSHAfinal.docx");
});
