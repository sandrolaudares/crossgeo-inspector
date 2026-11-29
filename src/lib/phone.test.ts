import assert from "node:assert/strict";
import test from "node:test";
import { parseBrMobile } from "./phone";

test("aceita celular de Belo Horizonte em vários formatos", () => {
  assert.equal(parseBrMobile("31987654321"), "+5531987654321");
  assert.equal(parseBrMobile("(31) 98765-4321"), "+5531987654321");
  assert.equal(parseBrMobile("+55 31 98765-4321"), "+5531987654321");
});

test("recusa fixo, DDD inexistente e número sem o nono dígito", () => {
  assert.equal(parseBrMobile("3133334444"), null);
  assert.equal(parseBrMobile("00987654321"), null);
  assert.equal(parseBrMobile("3187654321"), null);
});
