import assert from "node:assert/strict";
import {after, before, test} from "node:test";
import {prisma} from "@/app/_lib/prisma";
import {ForbiddenError} from "@/app/_lib/auth/forbidden";
import {allComplaints, complaintThread, createComplaint, myComplaints, resolveComplaint, sendMessage} from "@/app/_lib/service/zalbe/complaints";
import {COMPLAINT_RESOLVED, complaintState, MAX_OPEN, TOO_MANY_OPEN} from "@/app/_lib/zalbe/rules";

// Knjiga žalbi (KNJIGA_ZALBI_PLAN.md, DECISIONS 167): a player sees only their own complaints, the admin all of them;
// each message moves who wrote last and when, the player's opening reads the answer, only the admin resolves, nothing
// is written into a resolved complaint, at most MAX_OPEN open a player, and the table's CHECKs. Run with
// `npm run test:db:local`.

const tag = `kz${Date.now()}`;
const players: {id: number; player_role: string}[] = [];

before(async () => {
  const roles = ["PLAYER", "PLAYER", "ADMIN", "ORGANIZER"] as const;
  for (let i = 0; i < roles.length; i++) {
    const role = roles[i];
    players.push(
      await prisma.player.create({
        data: {username: `${tag}p${i}`, email: `${tag}p${i}@test.invalid`, password_hash: "x", player_role: role, first_name: `Igrač${i}`, last_name: tag},
        select: {id: true, player_role: true},
      })
    );
  }
});

after(async () => {
  await prisma.complaint.deleteMany({where: {player_id: {in: players.map((p) => p.id)}}});
  await prisma.player.deleteMany({where: {id: {in: players.map((p) => p.id)}}});
  await prisma.$disconnect();
});

// the earlier tests leave a player up to MAX_OPEN open complaints: a test that writes new ones closes those first
const closeOpen = (p: {id: number}) => prisma.complaint.updateMany({where: {player_id: p.id, status: "OPEN"}, data: {status: "RESOLVED", resolved_at: new Date()}});

const [ivan, marko, admin, organizer] = [0, 1, 2, 3].map((i) => () => players[i]);

test("a complaint and its thread: the admin answers, the player's opening reads it, the player writes back", async () => {
  const {id} = await createComplaint(ivan(), {title: `  ${tag}   krivi rezultat `, text: "Stol 4,\n\n\n\nkrivo upisano."});
  const first = await complaintThread(ivan(), id);
  assert.equal(first.title, `${tag} krivi rezultat`);
  assert.deepEqual(first.messages.map((m) => [m.fromAdmin, m.text]), [[false, "Stol 4,\n\nkrivo upisano."]]);
  assert.equal(complaintState(first), "waiting");

  // the admin's list has it in Čekaju with one message waiting; the player's name, not the admin's
  const listed = (await allComplaints(admin())).find((r) => r.id === id)!;
  assert.equal(listed.waiting, 1);
  assert.equal(listed.player.id, ivan().id);

  await sendMessage(admin(), id, "Provjeravam.");
  const mine = (await myComplaints(ivan())).find((r) => r.id === id)!;
  assert.equal(complaintState(mine), "new");
  // the admin reading it changes nothing for the player
  await complaintThread(admin(), id);
  assert.equal(complaintState((await myComplaints(ivan())).find((r) => r.id === id)!), "new");

  const opened = await complaintThread(ivan(), id);
  assert.equal(complaintState(opened), "answered");
  assert.deepEqual(opened.messages.map((m) => m.fromAdmin), [false, true]);

  await sendMessage(ivan(), id, "Hvala, čekam.");
  const back = (await allComplaints(admin())).find((r) => r.id === id)!;
  assert.equal(back.lastFromAdmin, false);
  assert.equal(back.waiting, 1);
});

test("a player never sees another's complaint: not in the list, not by its id, and can't write into it", async () => {
  const {id} = await createComplaint(ivan(), {title: `${tag} tuđa`, text: "Samo moja."});
  assert.equal((await myComplaints(marko())).some((r) => r.id === id), false);
  await assert.rejects(complaintThread(marko(), id), /Žalba ne postoji/);
  await assert.rejects(sendMessage(marko(), id, "upadam"), /Žalba ne postoji/);
  // the organizer is no admin here (answer 2)
  await assert.rejects(complaintThread(organizer(), id), /Žalba ne postoji/);
  await assert.rejects(allComplaints(organizer()), ForbiddenError);
  await assert.rejects(resolveComplaint(ivan(), id), ForbiddenError);
  await assert.rejects(resolveComplaint(organizer(), id), ForbiddenError);
  const after = await prisma.complaint.findUniqueOrThrow({where: {id}, select: {status: true, resolved_at: true, _count: {select: {messages: true}}}});
  assert.deepEqual(after, {status: "OPEN", resolved_at: null, _count: {messages: 1}});
});

test("only the admin resolves; a resolved complaint is read but nobody writes into it, and resolving again changes nothing", async () => {
  const {id} = await createComplaint(marko(), {title: `${tag} zatvaram`, text: "Pitanje."});
  await sendMessage(admin(), id, "Odgovor.");
  await resolveComplaint(admin(), id);
  const row = await prisma.complaint.findUniqueOrThrow({where: {id}});
  assert.equal(row.status, "RESOLVED");
  assert.equal(row.resolved_by, admin().id);
  await resolveComplaint(admin(), id);
  assert.equal((await prisma.complaint.findUniqueOrThrow({where: {id}})).resolved_at?.getTime(), row.resolved_at?.getTime());

  await assert.rejects(sendMessage(marko(), id, "Još nešto."), (e: Error) => e.message === COMPLAINT_RESOLVED);
  await assert.rejects(sendMessage(admin(), id, "I ja."), (e: Error) => e.message === COMPLAINT_RESOLVED);
  // the unread answer still shows on the resolved one until the player opens it
  assert.equal(complaintState((await myComplaints(marko())).find((r) => r.id === id)!), "new");
  const thread = await complaintThread(marko(), id);
  assert.equal(thread.messages.length, 2);
  assert.equal(complaintState(thread), "resolved");
});

test(`at most ${MAX_OPEN} open complaints a player; a resolved one makes room`, async () => {
  const p = marko();
  const open = await prisma.complaint.count({where: {player_id: p.id, status: "OPEN"}});
  const ids: number[] = [];
  for (let i = open; i < MAX_OPEN; i++) ids.push((await createComplaint(p, {title: `${tag} ${i}`, text: "x"})).id);
  await assert.rejects(createComplaint(p, {title: `${tag} previše`, text: "x"}), (e: Error) => e.message === TOO_MANY_OPEN);
  await resolveComplaint(admin(), ids[0]);
  await createComplaint(p, {title: `${tag} opet`, text: "x"});
});

test("two Nova žalba at once never make a sixth open complaint", async () => {
  const p = ivan();
  await closeOpen(p);
  for (let i = 0; i < MAX_OPEN - 1; i++) await createComplaint(p, {title: `${tag} skoro ${i}`, text: "x"});
  const results = await Promise.allSettled([0, 1, 2, 3].map((i) => createComplaint(p, {title: `${tag} istodobno ${i}`, text: "x"})));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(await prisma.complaint.count({where: {player_id: p.id, status: "OPEN"}}), MAX_OPEN);
});

test("messages written while the admin resolves land before resolved_at or are refused, never after", async () => {
  await closeOpen(marko());
  const {id} = await createComplaint(marko(), {title: `${tag} utrka`, text: "Prva."});
  const sends = [0, 1, 2, 3, 4, 5].map((i) => (i % 2 ? sendMessage(admin(), id, `admin ${i}`) : sendMessage(marko(), id, `igrač ${i}`)));
  const results = await Promise.allSettled([...sends.slice(0, 3), resolveComplaint(admin(), id), ...sends.slice(3)]);
  const refused = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
  for (const r of refused) assert.equal((r.reason as Error).message, COMPLAINT_RESOLVED);
  const row = await prisma.complaint.findUniqueOrThrow({where: {id}, select: {status: true, resolved_at: true, last_message_at: true, messages: {select: {created_at: true}}}});
  assert.equal(row.status, "RESOLVED");
  // every send either wrote its message or was refused
  assert.equal(row.messages.length, 1 + sends.length - refused.length);
  for (const m of row.messages) assert.ok(m.created_at <= row.resolved_at!, "a message after resolved_at");
  assert.ok(row.last_message_at <= row.resolved_at!);
});

test("empty or too long titles and messages are refused, also by the database", async () => {
  await closeOpen(ivan());
  await assert.rejects(createComplaint(ivan(), {title: "   ", text: "x"}), /naslov/);
  await assert.rejects(createComplaint(ivan(), {title: "x".repeat(61), text: "x"}), /najviše 60/);
  await assert.rejects(createComplaint(ivan(), {title: "Naslov", text: " \n "}), /poruku/);
  await assert.rejects(createComplaint(ivan(), {title: "Naslov", text: "x".repeat(1001)}), /najviše 1000/);
  const {id} = await createComplaint(ivan(), {title: `${tag} check`, text: "x"});
  await assert.rejects(prisma.complaint.update({where: {id}, data: {title: " "}}), /Complaint_title_check/);
  await assert.rejects(prisma.complaint.update({where: {id}, data: {status: "RESOLVED"}}), /Complaint_resolved_check/);
  await assert.rejects(prisma.complaintMessage.create({data: {complaint_id: id, from_admin: false, text: ""}}), /ComplaintMessage_text_check/);
});
