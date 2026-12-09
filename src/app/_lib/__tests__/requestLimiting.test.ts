// Guards the global /api limiter: MAX_REQUESTS per client in a fixed window that starts at the client's first request
import assert from "node:assert/strict";
import {test} from "node:test";
import {
  apiRequestKey,
  countApiRequest,
  MAX_REQUESTS,
  TIME_WINDOW,
  trackedApiClients,
} from "../rateLimiting/requestLimiting";

test("a client is stopped after MAX_REQUESTS in one window and let in again when the window ends", () => {
  const key = "10.0.0.1";
  const start = 1_000_000;
  for (let i = 0; i < MAX_REQUESTS; i++) assert.equal(countApiRequest(key, start + i), true);
  assert.equal(countApiRequest(key, start + MAX_REQUESTS), false);
  assert.equal(countApiRequest(key, start + TIME_WINDOW - 1), false);
  assert.equal(countApiRequest(key, start + TIME_WINDOW + 1), true);
});

test("steady traffic under the limit is never stopped, however long it goes on (#4)", () => {
  const key = "10.0.0.2";
  const start = 1_000_000;
  // one request every 5 s for over 83 minutes: 12 a minute, 1001 in all, never more than 1000 in a minute
  for (let i = 0; i <= MAX_REQUESTS; i++) {
    assert.equal(countApiRequest(key, start + i * 5_000), true, `request ${i + 1} was stopped`);
  }
});

test("each address counts on its own", () => {
  const start = 1_000_000;
  for (let i = 0; i < MAX_REQUESTS; i++) countApiRequest("10.0.0.3", start + i);
  assert.equal(countApiRequest("10.0.0.3", start + MAX_REQUESTS), false);
  assert.equal(countApiRequest("10.0.0.4", start + MAX_REQUESTS), true);
});

test("the key is the address, the first X-Forwarded-For hop, or one shared 'anonymous' when neither is known", () => {
  const headers = (h: Record<string, string>) => ({get: (name: string) => h[name.toLowerCase()] ?? null});
  assert.equal(apiRequestKey({ip: "1.2.3.4", headers: headers({"x-forwarded-for": "5.6.7.8"})}), "1.2.3.4");
  assert.equal(apiRequestKey({headers: headers({"x-forwarded-for": "5.6.7.8, 9.9.9.9"})}), "5.6.7.8");
  assert.equal(apiRequestKey({headers: headers({"x-forwarded-for": " 5.6.7.8 ,9.9.9.9"})}), "5.6.7.8");
  assert.equal(apiRequestKey({headers: headers({})}), "anonymous");
});

test("once 1000 clients are tracked, the ones whose window has ended are dropped", () => {
  const start = 50_000_000;
  const before = trackedApiClients();
  for (let i = 0; before + i < 1000; i++) countApiRequest(`old-${i}`, start);
  assert.equal(trackedApiClients() >= 1000, true);
  countApiRequest("10.0.0.5", start + TIME_WINDOW + 1);
  assert.equal(trackedApiClients(), 1);
});
