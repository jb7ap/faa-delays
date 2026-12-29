import { XMLParser } from "fast-xml-parser";

const ARRAY_TAGS = new Set(["Delay_type", "Program", "Ground_Delay", "Delay", "Airport"]);
const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    isArray: (name) => ARRAY_TAGS.has(name),
    parseTagValue: false,
});

export function parseDurationMinutes(text) {
    if (typeof text !== "string") return null;
    const h = /(\d+)\s*hours?/i.exec(text);
    const m = /(\d+)\s*minutes?/i.exec(text);
    if (!h && !m) return null;
    return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
}

export function severityFor(type, maxMinutes) {
    if (type === "closure" || type === "ground_stop") return "severe";
    if (maxMinutes == null) return "minor";
    if (maxMinutes >= 60) return "major";
    if (maxMinutes >= 30) return "moderate";
    return "minor";
}

function base(type, node) {
    return {
        airportCode: String(node.ARPT ?? "").trim().toUpperCase(),
        type,
        reason: String(node.Reason ?? "").trim(),
    };
}

function listFrom(dt, listKey, itemKey) {
    const items = dt?.[listKey]?.[itemKey];
    return Array.isArray(items) ? items : items ? [items] : [];
}

/** "CLSD TO <group>" only closes the airport to that group, unless the group is ALL. */
export function isPartialClosure(reason) {
    return /\b(DLY|TRANSIENT|NON SKED|EXC|CLSD TO (?!ALL\b))\b/.test(reason ?? "");
}

export function parseFaaXml(xml) {
    const root = parser.parse(xml)?.AIRPORT_STATUS_INFORMATION;
    if (!root) throw new Error("Not an FAA airport status document");
    const events = [];
    for (const dt of root.Delay_type ?? []) {
        for (const n of listFrom(dt, "Ground_Stop_List", "Program"))
            events.push({ ...base("ground_stop", n), endTime: n.End_Time ?? null, severity: severityFor("ground_stop") });
        for (const n of listFrom(dt, "Ground_Delay_List", "Ground_Delay")) {
            const avg = parseDurationMinutes(n.Avg);
            const max = parseDurationMinutes(n.Max);
            events.push({ ...base("ground_delay", n), avgMinutes: avg, maxMinutes: max, severity: severityFor("ground_delay", avg ?? max) });
        }
        for (const n of listFrom(dt, "Arrival_Departure_Delay_List", "Delay")) {
            const ad = n.Arrival_Departure ?? {};
            const max = parseDurationMinutes(ad.Max ?? n.Max);
            events.push({
                ...base("delay", n),
                direction: ad["@_Type"] ?? null,
                minMinutes: parseDurationMinutes(ad.Min ?? n.Min),
                maxMinutes: max,
                trend: n.Trend ?? ad.Trend ?? null,
                severity: severityFor("delay", max),
            });
        }
        for (const n of listFrom(dt, "Airport_Closure_List", "Airport")) {
            const partial = isPartialClosure(n.Reason);
            events.push({
              ...base("closure", n),
              reason: summarizeClosure(n.Reason),
              rawReason: String(n.Reason ?? "").trim(),
              partial,
              start: n.Start ?? null,
              reopen: n.Reopen ?? null,
              severity: partial ? "minor" : "severe",
            });
        }
    }
    return { updatedAt: root.Update_Time ?? null, events };
}

/** Turn raw NOTAM text into something readable: "CLSD TO NON SKED TRANSIENT GA ACFT EXC PPR" */
export function summarizeClosure(raw) {
    return String(raw ?? "")
      .replace(/&#x[0-9a-f]+;|&#\d+;/gi, " ")           // numeric character references like &#xd;
      .replace(/\s*\d{10}-\d{10}\s*$/, "")               // trailing YYMMDDhhmm-YYMMDDhhmm range
      .replace(/^!\S+\s+\d+\/\d+\s+\S+\s+(?:AD\s+AP\s+)?/, "") // "!SAN 10/004 SAN AD AP "
      .replace(/\b\d{3}-\d{3}-\d{4}\b/g, "")             // phone numbers
      .replace(/\s+/g, " ")
      .trim();
  }



