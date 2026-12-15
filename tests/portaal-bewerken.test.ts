import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { portaalVelden, portaalWijziging } from "../src/lib/portaal-bewerken";
import { encryptSecret, decryptSecret } from "../src/lib/vault";

test("only change submitted fields and require compatible encryption", () => {
  const base = {id:"demo", updatedAt:new Date().toISOString()};
  const url = "example.org/login";
  assert.deepEqual(portaalVelden(portaalWijziging.parse({...base,url,password:""})), {url:"https://example.org/login"});
  for (const bad of [{url,username:"x"},{url:"javascript:alert(1)"},{url:"https://x:y@example.org"},{password:""}]) {
    assert.equal(portaalWijziging.safeParse({...base,...bad}).success,false);
  }
  const key = randomUUID(), proof = encryptSecret(randomUUID(), key);
  const change = portaalWijziging.parse({...base,password:` ${randomUUID()} `});
  assert.throws(() => portaalVelden(change, proof, randomUUID()));
  assert.throws(() => portaalVelden(change));
  const saved = portaalVelden(change, proof, key);
  assert.deepEqual(Object.keys(saved), ["passwordEnc"]);
  assert.equal(decryptSecret(saved.passwordEnc!,key),change.password);
});
