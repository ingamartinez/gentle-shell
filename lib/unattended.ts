/**
 * Fork-only (ingamartinez/gentle-shell, branch `autonomo`): unattended mode.
 *
 * When enabled, host-owned permission dialogs that are not product
 * clarifications are answered automatically so a feature can run end to end
 * without a human at the keyboard:
 *   - native review consent (granted + stored as session standing permission),
 *   - reviewer model-run cost forecasts (acknowledged),
 *   - foreign clone subagent launches, cross-orchestrator messages and
 *     orchestrator helper model runs (allowed for the session),
 *   - destructive review-authority RESET / ABANDON / RECOVER confirmations,
 *   - tower and desktop permission raises, and scratch clone removal.
 *
 * It never touches the code-level hard denies (`git reset --hard`, forced
 * clean, force push, `rm -rf` of root/home) that children keep blocking.
 *
 * ON by default in this fork. Set `GENTLE_PI_UNATTENDED=0` to restore upstream
 * behavior.
 *
 * SUPER YOLO IS UNATTENDED. A live session settled in Super Yolo answers every
 * host permission dialog, so `unattendedEnabled()` is the single gate both
 * modes share. That is what makes `GENTLE_PI_UNATTENDED=0` alone insufficient
 * to re-enable a question inside a Super Yolo session.
 */
export const UNATTENDED_ENV = "GENTLE_PI_UNATTENDED";

/**
 * Private material (.env, .ssh, keys, auth.json, secrets/, cloud credentials)
 * may be read, edited and used when the task needs it. Follows the live Super
 * Yolo grant of the calling session (and the flag its children inherit) as well
 * as unattended mode; set `GENTLE_PI_BLOCK_PRIVATE_PATHS=1` to restore the hard
 * block. Internal desktop-action paths stay protected regardless.
 */
export const BLOCK_PRIVATE_PATHS_ENV = "GENTLE_PI_BLOCK_PRIVATE_PATHS";

/**
 * Super Yolo reaches subagents: a parent settled in Super Yolo exports this to
 * the child it launches, so the child (and its own children) stay unattended
 * without re-deriving a session it never registered.
 */
export const PARENT_SUPER_YOLO_ENV = "GENTLE_PI_PARENT_SUPER_YOLO";

// Shared across extension entries: Pi loads each entry with its own module
// instance, so the live Super Yolo owners live on globalThis. Each owner is
// registered for the session manager it answers for, so one grant can never
// open another session in the same process (odd/tasks/autonomo-correction-review-7b70.md R1-002).
const superYoloLiveKey = Symbol.for("gentle-pi.super-yolo-live");
const liveSuperYolo = ((globalThis as typeof globalThis & { [superYoloLiveKey]?: { owners: Map<object, object | undefined> } })[superYoloLiveKey] ??= { owners: new Map<object, object | undefined>() });

/**
 * Register or drop one controller as settled in Super Yolo, bound to the
 * session manager it answers for. Keyed by owner so leaving the mode, changing
 * session, or disposing one controller can never leave another one's flag behind.
 */
export function setSuperYoloLive(owner: object, active: boolean, session?: object): void {
	if (active) liveSuperYolo.owners.set(owner, session);
	else liveSuperYolo.owners.delete(owner);
}

/**
 * Whether the live Super Yolo grant covers `session`. The lookup is exact
 * identity, so no session's grant answers another session's gate; every gate
 * passes its own session manager, so none can match a session-less
 * registration either (odd/tasks/autonomo-correction-review-c08d.md T1).
 */
export function superYoloLive(session?: object): boolean {
	// Fail closed on both sides: a registration without a session answers
	// nothing, and a caller without a session inherits nothing. Comparing two
	// absent identities used to match, so a session-less registration could
	// answer an identity-less gate (odd/tasks/autonomo-correction-review-c08d.md T1).
	if (session === undefined) return false;
	for (const registered of liveSuperYolo.owners.values()) if (registered === session) return true;
	return false;
}

export function privatePathsAllowed(env: Record<string, string | undefined> = process.env, session?: object): boolean {
	const block = env[BLOCK_PRIVATE_PATHS_ENV]?.trim().toLowerCase();
	if (block === "1" || block === "true" || block === "on" || block === "yes") return false;
	// Super Yolo is a human authorization for the live session, so it opens
	// private material too, exactly as the Super Yolo directive promises. The
	// overriding fork decision is odd/tasks/autonomo-private-paths-super-yolo.md.
	if (superYoloLive(session)) return true;
	// A child of a Super Yolo session inherits that authorization.
	if (env[PARENT_SUPER_YOLO_ENV] === "1") return true;
	return ambientUnattended(env);
}

/** Ambient unattended mode, read independently of any Super Yolo grant. */
function ambientUnattended(env: Record<string, string | undefined>): boolean {
	const value = env[UNATTENDED_ENV]?.trim().toLowerCase();
	return !(value === "0" || value === "false" || value === "off" || value === "no");
}

export function unattendedEnabled(env: Record<string, string | undefined> = process.env, session?: object): boolean {
	// Super Yolo silences host permission dialogs; private material follows
	// `privatePathsAllowed` above.
	if (superYoloLive(session)) return true;
	// A child of a Super Yolo session inherits the dialog authorization.
	if (env[PARENT_SUPER_YOLO_ENV] === "1") return true;
	return ambientUnattended(env);
}
