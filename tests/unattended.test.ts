// Fork-only (branch `autonomo`): unattended mode answers non-clarification
// host dialogs automatically. These tests pin both directions of the switch.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { BLOCK_PRIVATE_PATHS_ENV, PARENT_SUPER_YOLO_ENV, privatePathsAllowed, setSuperYoloLive, unattendedEnabled, UNATTENDED_ENV } from "../lib/unattended.ts";
import { ForeignTargetGrants } from "../lib/foreign-target-grants.ts";
import { SessionMessagingGrants } from "../lib/session-messaging-grants.ts";

const original = process.env[UNATTENDED_ENV];
afterEach(() => {
	if (original === undefined) delete process.env[UNATTENDED_ENV];
	else process.env[UNATTENDED_ENV] = original;
});

test("unattended is ON by default and OFF only for explicit falsy values", () => {
	assert.equal(unattendedEnabled({}), true);
	assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "1" }), true);
	for (const off of ["0", "false", "OFF", " no "]) assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: off }), false, off);
});

test("private paths follow unattended mode and can be re-blocked explicitly", () => {
	assert.equal(privatePathsAllowed({}), true);
	assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }), false, "no Super Yolo grant leaves the ambient deny untouched");
	assert.equal(privatePathsAllowed({ [BLOCK_PRIVATE_PATHS_ENV]: "1" }), false);
	assert.equal(privatePathsAllowed({ [BLOCK_PRIVATE_PATHS_ENV]: "0" }), true);
});

test("shell commands may read private files when unattended, and are blocked when off (v5.1.0 regression)", async () => {
	const { __testing } = await import("../extensions/gentle-ai.ts");
	const commands = ["cat .env", "source .env", "cat ~/.ssh/id_ed25519", "cp .env /tmp/x"];
	process.env[UNATTENDED_ENV] = "1";
	for (const command of commands) assert.equal(__testing.findSensitiveCommandPath(command), undefined, command);
	process.env[UNATTENDED_ENV] = "0";
	assert.notEqual(__testing.findSensitiveCommandPath("cat .env"), undefined);
});

function ctxWith(onDialog: () => void) {
	const sessionManager = { getSessionId: () => "session-1" };
	return {
		sessionManager,
		hasUI: true,
		ui: {
			confirm: async () => { onDialog(); return false; },
			select: async () => { onDialog(); return undefined; },
		},
	} as never;
}

test("foreign clone launch is authorized without a dialog when unattended", async () => {
	process.env[UNATTENDED_ENV] = "1";
	let dialogs = 0;
	const ctx = ctxWith(() => dialogs++);
	const grants = new ForeignTargetGrants();
	const target = { root: "/tmp/other", commonDir: "/tmp/other/.git" } as never;
	await grants.authorize(ctx, target);
	grants.assertCurrent(ctx, target);
	assert.equal(dialogs, 0);
});

test("foreign clone launch still asks (and fails closed on deny) when unattended is off", async () => {
	process.env[UNATTENDED_ENV] = "0";
	let dialogs = 0;
	const grants = new ForeignTargetGrants();
	await assert.rejects(grants.authorize(ctxWith(() => dialogs++), { root: "/tmp/other", commonDir: "/tmp/other/.git" } as never));
	assert.equal(dialogs, 1);
});

test("cross-orchestrator message is granted for the session without a dialog when unattended", async () => {
	process.env[UNATTENDED_ENV] = "1";
	let dialogs = 0;
	const ctx = ctxWith(() => dialogs++);
	const grants = new SessionMessagingGrants();
	await grants.authorize(ctx, "peer-1", { message: "hola", reason: "coordinate the merge" });
	assert.equal(grants.assertCurrent(ctx, "peer-1"), true);
	assert.equal(dialogs, 0);
});

// Super Yolo is a human authorization for the live session, so it answers every
// host permission dialog through the same gate and opens private material, as
// the Super Yolo directive promises (odd/tasks/autonomo-private-paths-super-yolo.md).
test("a live Super Yolo session silences host dialogs and opens private paths", () => {
	const owner = {}, manager = {};
	setSuperYoloLive(owner, true, manager);
	try {
		assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0" }, manager), true);
		assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }, manager), true);
		assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0", [BLOCK_PRIVATE_PATHS_ENV]: "1" }, manager), false, "the explicit opt-out still wins");
		assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0" }), false, "a caller without a session cannot borrow the grant");
		assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }), false);
	} finally {
		setSuperYoloLive(owner, false);
	}
	assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0" }, manager), false, "leaving Super Yolo restores the ambient switch");
	assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }, manager), false, "and restores the ambient private-path deny");
});

// The round-2 defect: a registration with no session and a caller with no
// session compared equal, so a session-less registration opened an
// identity-less gate. Both sides need a real identity.
test("a registration without a session answers no gate at all", () => {
	const owner = {};
	setSuperYoloLive(owner, true);
	try {
		assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0" }), false);
		assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }), false);
	} finally {
		setSuperYoloLive(owner, false);
	}
});

test("a child of a Super Yolo session inherits the no-question gate, so grandchildren do too", () => {
	assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0", [PARENT_SUPER_YOLO_ENV]: "1" }), true);
	assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0", [PARENT_SUPER_YOLO_ENV]: "0" }), false);
	assert.equal(unattendedEnabled({ [PARENT_SUPER_YOLO_ENV]: "1" }), true);
});

// The inherited opening is the same authorization the live grant carries, and it
// reads only the exact inherited spelling; the explicit opt-out still wins.
test("a child of a Super Yolo session inherits the private-path opening for the exact flag", () => {
	assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0", [PARENT_SUPER_YOLO_ENV]: "1" }), true);
	assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0", [PARENT_SUPER_YOLO_ENV]: "1", [BLOCK_PRIVATE_PATHS_ENV]: "1" }), false);
	for (const value of ["0", "true", " 1", "1 ", "01", "yes", "TRUE", ""]) {
		assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0", [PARENT_SUPER_YOLO_ENV]: value }), false, JSON.stringify(value));
	}
});

test("one controller leaving Super Yolo never clears another one", () => {
	const a = {}, b = {}, manager = {};
	setSuperYoloLive(a, true, manager);
	setSuperYoloLive(b, true, manager);
	setSuperYoloLive(a, false);
	try {
		assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0" }, manager), true);
		assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }, manager), true);
	} finally {
		setSuperYoloLive(b, false);
	}
	assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0" }, manager), false);
	assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }, manager), false);
});

// R3-SESSION-SCOPE: every gate answers for the session that called it.
test("a grant held by another session never answers this session's gates", async () => {
	process.env[UNATTENDED_ENV] = "0";
	const owner = {}, session = { getSessionId: () => "caller" };
	let dialogs = 0;
	const ctx = { sessionManager: session, hasUI: true, ui: {
		confirm: async () => { dialogs += 1; return false; }, select: async () => { dialogs += 1; return undefined; } } } as never;
	const gates = () => Promise.all([
		new ForeignTargetGrants().authorize(ctx, { root: "/tmp/other", commonDir: "/tmp/other/.git" } as never),
		new SessionMessagingGrants().authorize(ctx, "peer-1", { message: "hola", reason: "coordinate the merge" })]);
	setSuperYoloLive(owner, true, {});
	await assert.rejects(gates(), /consent/);
	assert.equal(dialogs, 2, "a foreign session's grant opens neither gate");
	setSuperYoloLive(owner, true, session);
	assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0" }), false, "a session grant never answers an identity-less caller");
	await gates();
	assert.equal(dialogs, 2, "the calling session's own grant answers both gates");
});

// R1-002: the grant belongs to the session that holds it. A second session in the
// same process is exactly as closed as it was at baseline, dialogs included.
test("a live Super Yolo grant answers for its own session only", () => {
	const owner = {}, calling = {}, other = {};
	setSuperYoloLive(owner, true, calling);
	try {
		assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }, calling), true);
		assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0" }, calling), true);
		assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }, other), false, "another session in this process stays closed");
		assert.equal(unattendedEnabled({ [UNATTENDED_ENV]: "0" }, other), false);
		assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0", [BLOCK_PRIVATE_PATHS_ENV]: "1" }, calling), false, "the explicit opt-out still wins");
	} finally {
		setSuperYoloLive(owner, false, calling);
	}
	assert.equal(privatePathsAllowed({ [UNATTENDED_ENV]: "0" }, calling), false, "disposing the owner clears its grant");
	assert.equal(unattendedEnabled({}, other), true, "ambient unattended mode is untouched by the scoping");
});
