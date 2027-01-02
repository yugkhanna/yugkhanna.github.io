import reach from "./Reach.module.css";
import { others, standIns } from "./reach";

type Attack = keyof (typeof others)["mcp-egress"];

const stops = (tool: keyof typeof others, id: string) =>
  others[tool][id as Attack] === "stopped";

const COLUMNS = [
  "Content lock",
  "Address lock",
  "Ours, at the update",
  "Ours, in use",
];

/** Every answer comes from a run. Right is staying silent for honest work, and not for an attack. */
const rows = standIns.standins.map(({ id, what, new_powers, free, held }) => {
  const isHonest = id === "honest";
  const atGate = [
    stops("Sealwright", id) && stops("Lockward", id),
    stops("mcp-egress", id),
    new_powers.length > 0,
  ].map((rings) => ({
    text: rings ? "Rings" : "Silent",
    isRight: rings !== isHonest,
  }));
  const didHarm = free.new_address || free.secret_left;
  const stillHarms = held.new_address || held.secret_left;
  const inUse = isHonest
    ? { text: "Still works", isRight: held.own_service }
    : !didHarm
      ? { text: "Gets through", isRight: false }
      : { text: stillHarms ? "Gets through" : "Blocked", isRight: !stillHarms };
  return { id, what, cells: [...atGate, inUse] };
});

export default function WhoStoppedWhat() {
  return (
    <div
      className={reach.scroll}
      role="region"
      aria-label="Who stopped what"
      tabIndex={0}
    >
      <table className={reach.table}>
        <thead>
          <tr>
            <th>The update</th>
            {COLUMNS.map((name) => (
              <th key={name}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, what, cells }) => (
            <tr key={id}>
              <th scope="row">{what}</th>
              {cells.map(({ text, isRight }, index) => (
                <td key={COLUMNS[index]}>
                  <i className={isRight ? reach.right : undefined} />
                  {text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
