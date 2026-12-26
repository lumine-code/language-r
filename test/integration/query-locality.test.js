const { describe, beforeEach, afterEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { Point } = require("lumine");

describe("R highlight query locality", () => {
  let editor;

  beforeEach(async () => {
    await lumine.packages.activatePackage("language-r");
    editor = await lumine.workspace.open("strings.r");
  });

  afterEach(() => editor?.destroy());

  async function setUp(text) {
    editor.setText(text);
    await editor.languageMode.ready;
    await editor.languageMode.atTransactionEnd();
  }

  async function capturesForRows(startRow, endRow) {
    const query = await editor.getGrammar().getQuery("highlightsQuery");
    return query.captures(editor.languageMode.tree.rootNode, {
      startPosition: new Point(startRow, 0),
      endPosition: new Point(endRow, 0),
    });
  }

  it("preserves escape and empty-string scopes with a leaf capture", async () => {
    await setUp('escaped <- "line\\nnext"\nempty <- ""');

    assert.ok(
      editor
        .scopeDescriptorForBufferPosition([0, 16])
        .getScopesArray()
        .includes("constant.character.escape.r"),
    );
    assert.ok(
      editor
        .scopeDescriptorForBufferPosition([1, 10])
        .getScopesArray()
        .includes("string.quoted.double.r"),
    );
  });

  it("keeps escapes local inside a 6000-row string", async () => {
    const lines = ['value <- "'];
    for (let index = 0; index < 6000; index++) lines.push(`  value_${index}\\n`);
    lines.push('"');
    await setUp(lines.join("\r\n"));

    assert.equal(editor.languageMode.tree.rootNode.hasError, false);
    const captures = await capturesForRows(3000, 3006);
    assert.ok(captures.length <= 32);
    const escapes = captures.filter((capture) => capture.name === "constant.character.escape.r");
    assert.equal(escapes.length, 6);
    assert.equal(
      escapes.every(
        (capture) =>
          capture.node.startPosition.row >= 3000 && capture.node.startPosition.row < 3006,
      ),
      true,
    );

    const query = fs.readFileSync(
      path.join(__dirname, "../..", "grammars", "r-highlights.scm"),
      "utf8",
    );
    assert.ok(query.includes("(escape_sequence) @constant.character.escape.r"));
    assert.ok(!query.includes("(string (string_content (escape_sequence)"));
  });
});
