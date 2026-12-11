import type { CosecParty } from "@/lib/cosec/types";
import Icon from "./Icon";

/**
 * Whose move it is (0370): for the client, "On you" or "With Founders Doc";
 * for the team, "Waiting on client" or "With FD".
 */
export default function Who({ who, team, self }: { who: CosecParty; team: boolean; self?: boolean }) {
  /* 0375: on a dashboard its owner keeps, every step is the owner's own. */
  if (self) return null;
  const client = who === "client";
  return (
    <span className={`cs-who ${client ? "client" : "fd"}`}>
      <Icon name={client ? "user" : "building"} size={12} />
      {client ? (team ? "Waiting on client" : "On you") : team ? "With FD" : "With Founders Doc"}
    </span>
  );
}
