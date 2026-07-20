const MAP = {
  "Pending": "stamp-pending",
  "Under Investigation": "stamp-investigating",
  "Resolved": "stamp-resolved",
  "Closed": "stamp-closed",
  "At Large": "stamp-atlarge",
  "Arrested": "stamp-arrested",
  "In Custody": "stamp-custody",
  "Released": "stamp-released",
  "active": "stamp-active",
  "suspended": "stamp-suspended",
};

export default function StatusPill({ status }) {
  const cls = MAP[status] || "stamp-pending";
  return <span className={`stamp ${cls}`}>{status}</span>;
}
