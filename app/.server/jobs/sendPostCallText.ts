import { Liquid } from "liquidjs";
import { defineJob } from "./defineJob";
import { sendOnce } from "./sendOnce";

export type PostCallTextTemplateVariables = {
  from: string;
};

export type SendPostCallTextPayload = {
  scheduleId: number;
  responderId: number;
  /** The caller's number */
  from: string;
  /** The schedule's number the caller dialed: the text comes from it */
  to: string;
  /** Twilio's ID for the call. Missing from jobs queued before it was added. */
  callSid?: string;
};

/** Texts a responder who just finished a call, so they can follow up */
export const sendPostCallTextJob = defineJob<SendPostCallTextPayload>({
  name: "sendPostCallText",
  async handler(payload, { db, twilioClient }) {
    const [schedule, responder] = await Promise.all([
      db.query.schedulesTable.findFirst({
        where: (tbl, { eq }) => eq(tbl.id, payload.scheduleId),
      }),
      db.query.respondersTable.findFirst({
        where: (tbl, { eq }) => eq(tbl.id, payload.responderId),
      }),
    ]);
    if (!schedule || !responder) {
      return;
    }

    const callId = payload.callSid ?? `${payload.from} ${new Date().toISOString()}`;

    await sendOnce(db, "sendPostCallText", [
      {
        key: `${callId}:text:${responder.id}`,
        send: () =>
          twilioClient.messages.create({
            from: payload.to,
            to: responder.phoneNumber,
            body: new Liquid().parseAndRenderSync(schedule.postCallTextTemplate, {
              from: payload.from,
            } satisfies PostCallTextTemplateVariables),
          }),
      },
    ]);
  },
});
