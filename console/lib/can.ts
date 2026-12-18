/**
 * WHO MAY DO WHAT.
 *
 * Six roles see six different consoles, and the difference is not cosmetic.
 * A destination a role cannot reach is never rendered. An action it may not
 * take IS still drawn — pressing it names the person who can, because
 * "where did that button go" is a worse answer than "ask Ama".
 *
 * THIS FILE DECIDES WHAT IS DRAWN. IT DECIDES NOTHING ELSE.
 *
 * Every limit here exists a second time in the database, as row-level security
 * and as the `roles` table's own `refund_limit` and `credit_limit`. That is
 * not duplication for its own sake: a console that is the only thing stopping
 * a technician from issuing a refund is not stopping anything, because the
 * console is JavaScript on somebody else's laptop. If the two ever disagree,
 * the database is right and this file is a bug.
 */

export const ROLES = [
  'technician',
  'operator',
  'operations',
  'finance',
  'host',
  'owner',
] as const;

export type Role = (typeof ROLES)[number];

/** The seven destinations, in the order of a working day, plus the wizard,
 *  which is reached from a button on Today and on Chargers rather than from
 *  the rail. */
export const DEST = [
  { k: 'today', t: 'Today', w: 'what needs me right now' },
  {
    k: 'chargers',
    t: 'Chargers',
    w: 'the sites, every unit and bay',
    tabs: [
      ['estate', 'Working'],
      ['install', 'Being installed'],
    ],
  },
  { k: 'charging', t: 'Charging now', w: 'who is plugged in at this minute' },
  { k: 'problems', t: 'Problems', w: 'what is broken and who has it' },
  {
    k: 'money',
    t: 'Money',
    w: 'what we billed and what MoMo paid',
    tabs: [
      ['day', 'Today'],
      ['payouts', 'Payouts'],
      ['prices', 'Prices'],
      ['refunds', 'Refunds'],
    ],
  },
  { k: 'drivers', t: 'Drivers', w: 'accounts, wallets, receipts' },
  {
    k: 'settings',
    t: 'Settings',
    w: 'people, roles, history',
    tabs: [
      ['sites', 'Sites'],
      ['people', 'People'],
      ['history', 'History'],
    ],
  },
  { k: 'add', t: 'Add a charger', w: 'from the crate to a driver charging on it', off: true },
] as const;

export type DestKey = (typeof DEST)[number]['k'];

/** What appears in the rail, per role. Everything else is not merely hidden:
 *  its route refuses. */
export const RAIL: Record<Role, DestKey[]> = {
  technician: ['today', 'chargers', 'problems', 'settings'],
  operator: ['today', 'chargers', 'charging', 'problems', 'drivers', 'settings'],
  operations: ['today', 'chargers', 'charging', 'problems', 'money', 'drivers', 'settings'],
  finance: ['today', 'money', 'drivers', 'settings'],
  host: ['today', 'chargers', 'money'],
  owner: ['today', 'chargers', 'charging', 'problems', 'money', 'drivers', 'settings'],
};

/** No limit, rather than a number nobody can read. The database says null for
 *  the same thing, and `limit()` below is the only place the two meet. */
export const UNLIMITED = Number.POSITIVE_INFINITY;

export type Capability = {
  /** How far into the commissioning wizard this role may go. 0 is not at all. */
  wizard: number;
  /** Release a bay that has been held by a failed session. */
  release: boolean;
  /** Send a charger an OCPP command — reset, unlock, change availability. */
  command: boolean;
  /** End someone else's charge. */
  endCharge: boolean;
  /** In cedis. 0 is none. */
  refund: number;
  credit: number;
  /** Close the day's money. */
  closeDay: boolean;
  /** See a driver's name and number at all. A site host sees neither. */
  seePII: boolean;
  /** See OCPP identities, error codes and firmware — the technician's half. */
  seeTech: boolean;
};

export const CAN: Record<Role, Capability> = {
  technician: { wizard: 4, release: false, command: false, endCharge: false, refund: 0, credit: 0, closeDay: false, seePII: true, seeTech: true },
  operator:   { wizard: 0, release: false, command: false, endCharge: false, refund: 50, credit: 50, closeDay: false, seePII: true, seeTech: true },
  operations: { wizard: 5, release: true,  command: true,  endCharge: true,  refund: 500, credit: 500, closeDay: false, seePII: true, seeTech: true },
  finance:    { wizard: 0, release: false, command: false, endCharge: false, refund: UNLIMITED, credit: UNLIMITED, closeDay: true, seePII: true, seeTech: false },
  host:       { wizard: 0, release: false, command: false, endCharge: false, refund: 0, credit: 0, closeDay: false, seePII: false, seeTech: false },
  owner:      { wizard: 0, release: false, command: false, endCharge: false, refund: UNLIMITED, credit: UNLIMITED, closeDay: true, seePII: true, seeTech: true },
};

export function can<K extends keyof Capability>(role: Role, what: K): Capability[K] {
  return CAN[role][what];
}

/** Whether this role may reach this destination at all. The wizard is off the
 *  rail, so it is governed by how far the role may go rather than by a list. */
export function reachable(role: Role, k: DestKey): boolean {
  if (k === 'add') return CAN[role].wizard > 0;
  return RAIL[role].includes(k);
}

/**
 * The first role that may do this thing — for a refusal that names a name
 * rather than just saying no. The console looks up a person in that role; if
 * nobody holds it, the owner is always the answer.
 */
export function whoCan(what: keyof Capability): Role {
  const found = ROLES.find((r) => {
    const v = CAN[r][what];
    return typeof v === 'number' ? v === UNLIMITED || v > 0 : v;
  });
  return found ?? 'owner';
}

/**
 * The database stores a null limit for two different meanings — unlimited for
 * finance and owner, none for a technician and a host — which is a weakness in
 * the schema and the reason this exists. Read the role's own figure where the
 * database has one and fall back to the matrix, which is the agreement.
 */
export function limit(role: Role, kind: 'refund' | 'credit', fromDb: number | null): number {
  if (fromDb != null) return fromDb;
  return CAN[role][kind];
}

/** What a site host is shown in place of a driver. Not a mask over a name that
 *  arrived anyway — the query itself must not return one. */
export function anonymous(index: number, total: number): string {
  return `Driver ${index + 1} of ${total}`;
}
