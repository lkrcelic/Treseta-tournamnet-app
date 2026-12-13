// Tournament admin messages put the number of Kolos and teams in correct Croatian (#34): 1 kolo, 2 kola; 1 ekipa, 3 ekipe
import assert from "node:assert/strict";
import {test} from "node:test";
import {nextKoloOnlyError, publishedKolaError, registeredTeamsLabel} from "@/app/_lib/tournaments";

test("adding a Kolo out of order names the tournament's Kolos with the noun agreeing", () => {
  assert.equal(nextKoloOnlyError(1), "Turnir ima 1 kolo: novo je Kolo 2.");
  assert.equal(nextKoloOnlyError(3), "Turnir ima 3 kola: novo je Kolo 4.");
  assert.equal(nextKoloOnlyError(5), "Turnir ima 5 kola: novo je Kolo 6.");
});

test("lowering Broj kola below the published Kolos says how many were published in agreeing form", () => {
  assert.equal(publishedKolaError(1), "Objavljeno je već 1 kolo: broj kola ne može biti manji.");
  assert.equal(publishedKolaError(2), "Objavljena su već 2 kola: broj kola ne može biti manji.");
  assert.equal(publishedKolaError(5), "Objavljeno je već 5 kola: broj kola ne može biti manji.");
});

test("Prijave counts the registered teams with ekipa in the right form, and capacity as X / Y ekipa", () => {
  assert.equal(registeredTeamsLabel(1, null), "1 ekipa");
  assert.equal(registeredTeamsLabel(3, null), "3 ekipe");
  assert.equal(registeredTeamsLabel(5, null), "5 ekipa");
  assert.equal(registeredTeamsLabel(22, 24), "22 / 24 ekipa");
  assert.equal(registeredTeamsLabel(24, 24), "24 / 24 ekipa · pun");
});
