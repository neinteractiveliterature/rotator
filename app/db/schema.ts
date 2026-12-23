import { workClaimsTable } from "@ballast-js/jobs/claims";
import { relations } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { tsRange } from "./tsRange";

export const phoneNumbersTable = pgTable("phone_numbers", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  phoneNumber: varchar({ length: 255 }).notNull(),
  noActiveShiftMessage: text(),
  noActiveShiftTextMessage: text(),
});

export const phoneNumbersRelations = relations(
  phoneNumbersTable,
  ({ many }) => ({
    phoneNumbersSchedules: many(phoneNumbersSchedulesTable, {
      relationName: "phoneNumber",
    }),
  }),
);

export const respondersTable = pgTable("responders", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull(),
  phoneNumber: varchar({ length: 255 }).notNull(),
  email: text().notNull(),
});

export const respondersRelations = relations(respondersTable, ({ many }) => ({
  shiftAssignments: many(shiftAssignmentsTable, { relationName: "responder" }),
}));

export const schedulesTable = pgTable("schedules", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull(),
  timespan: tsRange().notNull(),
  welcomeMessage: text().notNull(),
  voicemailMessage: text().notNull(),
  callTimeout: integer().notNull(),
  voicemailSilenceTimeout: integer().notNull(),
  postCallTextTemplate: text().notNull(),
  voicemailTextTemplate: text().notNull(),
  emailFrom: text().notNull(),
  voicemailEmailSubjectTemplate: text().notNull(),
  voicemailEmailBodyTemplate: text().notNull(),
  noActiveShiftTextMessage: text().notNull(),
  textEmailSubjectTemplate: text().notNull(),
  textEmailBodyTemplate: text().notNull(),
  textResponderTemplate: text().notNull(),
  timeZone: text().notNull(),
});

export const schedulesRelations = relations(schedulesTable, ({ many }) => ({
  shifts: many(shiftsTable, { relationName: "schedule" }),
  phoneNumbersSchedules: many(phoneNumbersSchedulesTable, {
    relationName: "schedule",
  }),
}));

export const phoneNumbersSchedulesTable = pgTable(
  "phone_numbers_schedules",
  {
    phoneNumberId: bigint({ mode: "number" })
      .notNull()
      .references(() => phoneNumbersTable.id),
    scheduleId: bigint({ mode: "number" })
      .notNull()
      .references(() => schedulesTable.id),
  },
  (t) => [primaryKey({ columns: [t.phoneNumberId, t.scheduleId] })],
);

export const phoneNumbersSchedulesRelations = relations(
  phoneNumbersSchedulesTable,
  ({ one }) => ({
    phoneNumber: one(phoneNumbersTable, {
      fields: [phoneNumbersSchedulesTable.phoneNumberId],
      references: [phoneNumbersTable.id],
      relationName: "phoneNumber",
    }),
    schedule: one(schedulesTable, {
      fields: [phoneNumbersSchedulesTable.scheduleId],
      references: [schedulesTable.id],
      relationName: "schedule",
    }),
  }),
);

export const shiftsTable = pgTable(
  "shifts",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    scheduleId: bigint({ mode: "number" })
      .notNull()
      .references(() => schedulesTable.id),
    timespan: tsRange().notNull(),
  },
  (t) => [index().using("gist", t.timespan), index().on(t.scheduleId)],
);

export const shiftsRelations = relations(shiftsTable, ({ one, many }) => ({
  schedule: one(schedulesTable, {
    fields: [shiftsTable.scheduleId],
    references: [schedulesTable.id],
    relationName: "schedule",
  }),
  shiftAssignments: many(shiftAssignmentsTable, { relationName: "shift" }),
}));

export const shiftAssignmentsTable = pgTable(
  "shift_assignments",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    shiftId: bigint({ mode: "number" })
      .notNull()
      .references(() => shiftsTable.id),
    responderId: bigint({ mode: "number" })
      .notNull()
      .references(() => respondersTable.id),
    position: integer().notNull(),
  },
  (t) => [
    index().on(t.shiftId),
    index().on(t.responderId),
    uniqueIndex().on(t.shiftId, t.responderId, t.position),
  ],
);

export const shiftAssignmentsRelations = relations(
  shiftAssignmentsTable,
  ({ one }) => ({
    shift: one(shiftsTable, {
      fields: [shiftAssignmentsTable.shiftId],
      references: [shiftsTable.id],
      relationName: "shift",
    }),
    responder: one(respondersTable, {
      fields: [shiftAssignmentsTable.responderId],
      references: [respondersTable.id],
      relationName: "responder",
    }),
  }),
);

export const usersTable = pgTable(
  "users",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    // How users were identified before Better Auth, which uses accounts instead. To be dropped once there's no going back.
    provider: text(),
    uid: text(),
    email: text().notNull(),
    name: text().notNull(),
    site_admin: boolean().notNull().default(false),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp()
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex().on(t.provider, t.uid)],
);

const timestamps = {
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

const userReference = () =>
  bigint({ mode: "number" })
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" });

export const sessionsTable = pgTable(
  "sessions",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: userReference(),
    token: text().notNull().unique(),
    expiresAt: timestamp().notNull(),
    ipAddress: text(),
    userAgent: text(),
    ...timestamps,
  },
  (t) => [index().on(t.userId)],
);

/** Links a user to their Intercode user ID. Better Auth's token columns are always left empty (see auth.server.ts). */
export const accountsTable = pgTable(
  "accounts",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    userId: userReference(),
    providerId: text().notNull(),
    accountId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp(),
    refreshTokenExpiresAt: timestamp(),
    scope: text(),
    password: text(),
    ...timestamps,
  },
  (t) => [uniqueIndex().on(t.providerId, t.accountId), index().on(t.userId)],
);

export const verificationsTable = pgTable(
  "verifications",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp().notNull(),
    ...timestamps,
  },
  (t) => [index().on(t.identifier)],
);

/** No longer used. To be dropped along with users.provider and users.uid. */
export const oauth2ProvidersTable = pgTable(
  "oauth2_providers",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    url: text().notNull(),
    authorizationEndpoint: text().notNull(),
    tokenEndpoint: text().notNull(),
    codeChallengeMethod: integer(),
    tokenRevocationEndpoint: text(),
  },
  (t) => [uniqueIndex().on(t.url)],
);

/** Which notifications have been sent, so that a job that runs again doesn't send them twice */
export const workClaims = workClaimsTable();
