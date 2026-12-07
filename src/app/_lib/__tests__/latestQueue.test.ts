import assert from "node:assert/strict";
import {test} from "node:test";
import {latestQueue} from "../ui/latestQueue";

// Skica kola's Pušački stolovi (DECISIONS 127): one request at a time, the newest only, and settle() for Objavi kolo

// a send that waits until the test lets it finish, and remembers what was sent
function controlledSend() {
  const sent: string[] = [];
  const open: (() => void)[] = [];
  const send = (value: string) =>
    new Promise<void>((resolve) => {
      sent.push(value);
      open.push(resolve);
    });
  // let the oldest send on its way finish, and the queue move on
  const finish = async () => {
    open.shift()?.();
    await new Promise((r) => setTimeout(r, 0));
  };
  return {send, sent, finish};
}

const tick = () => new Promise((r) => setTimeout(r, 0));

test("values pushed while a send is on its way wait for it, and only the newest of them is sent", async () => {
  const c = controlledSend();
  const q = latestQueue(c.send);
  q.push("1, 2");
  await tick();
  assert.deepEqual(c.sent, ["1, 2"]);
  // two taps while the first is on its way: the middle one is never sent
  q.push("2");
  q.push("2, 3");
  await tick();
  assert.deepEqual(c.sent, ["1, 2"], "nothing goes before the first answer");
  await c.finish();
  assert.deepEqual(c.sent, ["1, 2", "2, 3"]);
  await c.finish();
  assert.deepEqual(c.sent, ["1, 2", "2, 3"]);
});

test("settle resolves only after the last value pushed has been sent", async () => {
  const c = controlledSend();
  const q = latestQueue(c.send);
  let settled = false;
  q.push("1");
  await tick();
  q.push("2");
  void q.settle().then(() => (settled = true));
  await tick();
  assert.equal(settled, false);
  await c.finish();
  assert.deepEqual(c.sent, ["1", "2"]);
  assert.equal(settled, false, "the newest value is still on its way");
  await c.finish();
  await tick();
  assert.equal(settled, true);
});

test("values pushed before the queue gets to them: only the last is sent", async () => {
  const c = controlledSend();
  const q = latestQueue(c.send);
  q.push("1");
  q.push("2");
  const done = q.settle();
  await tick();
  await c.finish();
  await done;
  assert.deepEqual(c.sent, ["2"]);
});

test("with nothing pushed settle resolves at once, and a send that throws doesn't stop the next one", async () => {
  await latestQueue(async () => undefined).settle();
  const sent: string[] = [];
  const q = latestQueue(async (v: string) => {
    sent.push(v);
    if (v === "bad") throw new Error("Pušački stolovi nisu spremljeni.");
  });
  q.push("bad");
  await q.settle();
  q.push("1");
  await q.settle();
  assert.deepEqual(sent, ["bad", "1"]);
});
