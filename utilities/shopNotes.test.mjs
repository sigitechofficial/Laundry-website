// node --test utilities/shopNotes.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { addOnNote, noteText, shopLineNotes } from "./shopNotes.js";

test("note text", () => {
  assert.equal(noteText("  Press with crease \r\n"), "Press with crease");
  assert.equal(noteText("a\r\nb"), "a\nb");
  assert.equal(noteText(12), "12");
  for (const blank of [undefined, null, "", "   ", {}, [], true]) assert.equal(noteText(blank), "", JSON.stringify(blank));
});

test("add-on note", () => {
  assert.equal(addOnNote({ instructions: " Gold thread " }), "Gold thread");
  assert.equal(addOnNote({ instruction: "Old key" }), "Old key");
  assert.equal(addOnNote({ instructions: null }), "");
  assert.equal(addOnNote(null), "");
});

test("one line: the note as written", () => {
  assert.deepEqual(shopLineNotes({ serviceLines: [{ id: 1, lineNum: 1, items: 3, instructions: "No starch" }] }), ["No starch"]);
});

test("split service: each note says its line, in line order, blanks skipped", () => {
  assert.deepEqual(
    shopLineNotes({
      serviceLines: [
        { id: 3, lineNum: 3, instructions: "Hand finish" },
        { id: 1, lineNum: 1, items: 2, instructions: "  " },
        { id: 2, lineNum: 2, items: 1, instructions: "Button missing" },
      ],
    }),
    ["Line 2 · 1 item: Button missing", "Line 3: Hand finish"],
  );
});

test("older servers and junk: no notes", () => {
  for (const svc of [undefined, null, {}, { serviceLines: null }, { serviceLines: "x" }, { serviceLines: [null, 1, "a"] }]) {
    assert.deepEqual(shopLineNotes(svc), [], JSON.stringify(svc));
  }
  assert.deepEqual(shopLineNotes({ serviceLines: [{ lineNum: 1, items: 2 }] }), []);
});
